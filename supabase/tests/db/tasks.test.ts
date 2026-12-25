import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("tasks, requirements and reminders", () => {
  let db: Db;
  let xi: string, admin: string, chair: string, member: string, other: string, alum: string, com: string;
  const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0];
  const task = async (user: string, fields: Record<string, unknown> = {}) => {
    await db.asUser(user);
    const row = { chapter_id: xi, title: "T", created_by: user, ...fields } as Record<string, unknown>;
    const keys = Object.keys(row);
    return (await one<{ id: string }>(`INSERT INTO public.tasks (${keys}) VALUES (${keys.map((_, i) => `$${i + 1}`)}) RETURNING id`, Object.values(row))).id;
  };
  const set = async (user: string, id: string, sql: string) => {
    await db.asUser(user);
    return (await db.query(`UPDATE public.tasks SET ${sql} WHERE id = $1 RETURNING id`, [id])).rows.length;
  };
  const require = async (user: string, fields: Record<string, unknown>, people: string[] = []) => {
    await db.asUser(user);
    const base = { title: "R", target: 2, starts_at: "2026-01-01T00:00:00Z", due_at: new Date(Date.now() + 3 * 86_400_000).toISOString(), audience: "all" };
    return (await one<{ id: string }>("SELECT public.save_requirement($1, NULL, $2, $3) AS id", [xi, JSON.stringify({ ...base, ...fields }), people])).id;
  };
  const standing = async (viewer: string, id: string) => {
    await db.asUser(viewer);
    return Object.fromEntries((await db.query<{ user_id: string; value: string | null; status: string }>("SELECT * FROM public.requirement_progress($1, $2)", [xi, id])).rows.map((r) => [r.user_id, [r.value === null ? null : Number(r.value), r.status]]));
  };

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    chair = await db.createUser();
    member = await db.createUser();
    other = await db.createUser();
    alum = await db.createUser({ role: "alumni" });
    await db.asSuperuser();
    xi = (await one<{ r: string }>("SELECT public.default_chapter_id() AS r")).r;
    await db.query("UPDATE public.chapter_memberships SET joined_at = '2026-01-01'");
    com = (await one<{ id: string }>("INSERT INTO public.committees (chapter_id, name) VALUES ($1, 'Service') RETURNING id", [xi])).id;
    await db.query("INSERT INTO public.committee_members VALUES ($1, $2, true), ($1, $3, false)", [com, chair, member]);
  }, 60_000);

  it("lets a chair delegate within their committee only", async () => {
    const id = await task(chair, { committee_id: com, assigned_to: member });
    await expectDenied(task(chair, { committee_id: com, assigned_to: other }), /cannot assign/);
    await expectDenied(task(member, { assigned_to: other }), /cannot assign/);
    expect(await set(chair, id, "title = 'Renamed'")).toBe(1);
    const elsewhere = await task(admin, { assigned_to: other });
    expect(await set(chair, elsewhere, "title = 'x'")).toBe(0);
  });

  it("limits an assignee to the status, and keeps alumni out", async () => {
    const id = await task(admin, { assigned_to: member });
    await expectDenied(set(member, id, "title = 'Mine now'"), /only update the status/);
    await expectDenied(set(member, id, "assigned_to = NULL"), /only update the status/);
    expect(await set(member, id, "status = 'in_progress'")).toBe(1);
    expect(await set(other, id, "status = 'completed'")).toBe(0);
    await db.asUser(member);
    expect((await db.query("DELETE FROM public.tasks WHERE id = $1 RETURNING id", [id])).rows).toEqual([]);
    await db.asUser(alum);
    expect((await db.query("SELECT 1 FROM public.tasks")).rows).toEqual([]);
    await expectDenied(task(alum), /row-level security/);
  });

  it("lets a committee member pick up an open committee task", async () => {
    const id = await task(chair, { committee_id: com });
    expect(await set(other, id, `assigned_to = '${other}'`)).toBe(0);
    expect(await set(member, id, `assigned_to = '${member}'`)).toBe(1);
  });

  it("nests subtasks, and finishes in order", async () => {
    const parent = await task(chair, { committee_id: com, assigned_to: member });
    const child = await task(member, { parent_id: parent });
    await db.asSuperuser();
    expect((await one<{ committee_id: string }>("SELECT committee_id FROM public.tasks WHERE id = $1", [child])).committee_id).toBe(com);
    await expectDenied(task(other, { parent_id: parent }), /row-level security/);
    await expectDenied(set(member, parent, "status = 'completed'"), /Finish "T" first/);
    await expectDenied(set(chair, parent, `parent_id = '${child}'`), /five levels/);
    const later = await task(member, { blocked_by: child });
    await expectDenied(set(member, later, "status = 'completed'"), /Finish/);
    await expectDenied(set(member, child, `blocked_by = '${later}'`), /wait for each other/);
    await set(member, child, "status = 'completed'");
    expect(await set(member, parent, "status = 'completed'")).toBe(1);
    let id = await task(member);
    for (let i = 0; i < 4; i++) id = await task(member, { parent_id: id });
    await expectDenied(task(member, { parent_id: id }), /five levels/);
  });

  it("starts the next one when a repeating task is done, once", async () => {
    const id = await task(member, { title: "Weekly", repeats: "weekly", due_date: "2026-01-05T15:00:00Z" });
    await set(member, id, "status = 'completed'");
    await set(member, id, "status = 'todo'");
    await set(member, id, "status = 'completed'");
    await db.asSuperuser();
    const { rows } = await db.query<{ future: boolean }>("SELECT due_date > now() AS future FROM public.tasks WHERE title = 'Weekly' AND status = 'todo'");
    expect(rows).toEqual([{ future: true }]);
  });

  it("keeps a history nobody can forge, and files within the task", async () => {
    const id = await task(admin, { assigned_to: member });
    await set(member, id, "status = 'in_progress'");
    await db.query("INSERT INTO public.task_activity (task_id, actor, kind, detail) VALUES ($1, $2, 'comment', 'On it')", [id, member]);
    await expectDenied(db.query("INSERT INTO public.task_activity (task_id, actor, kind, detail) VALUES ($1, $2, 'status', 'completed')", [id, member]), /row-level security/);
    await expectDenied(db.query("INSERT INTO public.task_activity (task_id, actor, kind, detail) VALUES ($1, $2, 'comment', 'x')", [id, admin]), /row-level security/);
    const { rows } = await db.query<{ kind: string }>("SELECT kind FROM public.task_activity WHERE task_id = $1 ORDER BY id", [id]);
    expect(rows.map((r) => r.kind)).toEqual(["created", "status", "comment"]);
    const path = `${xi}/${id}/${crypto.randomUUID()}.pdf`;
    const upload = (p: string) => db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('task-files', $1)", [p]);
    await upload(path);
    await db.query("INSERT INTO public.task_files (task_id, path, name) VALUES ($1, $2, 'a.pdf')", [id, path]);
    await db.asUser(other);
    await expectDenied(upload(path.replace(".pdf", "a.pdf").replace(/[0-9a-f]{12}a/, "0123456789ab")), /row-level security/);
    await db.asUser(alum);
    expect((await db.query("SELECT 1 FROM storage.objects WHERE name = $1", [path])).rows).toEqual([]);
  });

  it("survives deleting a committee that tasks belong to", async () => {
    await db.asSuperuser();
    const c = (await one<{ id: string }>("INSERT INTO public.committees (chapter_id, name) VALUES ($1, 'Temp') RETURNING id", [xi])).id;
    const id = await task(admin, { committee_id: c });
    await db.query("SELECT public.set_member_permission($1, $2, 'manage_members', true)", [xi, other]);
    await db.asUser(other);
    await db.query("DELETE FROM public.committees WHERE id = $1", [c]);
    await db.asSuperuser();
    expect((await one<{ committee_id: string | null }>("SELECT committee_id FROM public.tasks WHERE id = $1", [id])).committee_id).toBeNull();
  });

  it("measures requirements from attendance, signatures and credit", async () => {
    await db.asSuperuser();
    const ev = (type: string, required: boolean) => one<{ id: string }>(
      "INSERT INTO public.events (chapter_id, title, start_time, end_time, event_type, attendance_required) VALUES ($1, 'E', now() - interval '3 days', now() - interval '2 days', $2, $3) RETURNING id", [xi, type, required]);
    const [a, b, c] = [await ev("service", true), await ev("service", true), await ev("social", false)];
    for (const [u, e, s] of [[member, a.id, "present"], [member, b.id, "present"], [member, c.id, "present"], [other, a.id, "present"], [chair, a.id, "excused"], [chair, b.id, "present"]])
      await db.query("INSERT INTO public.attendance (user_id, event_id, status) VALUES ($1, $2, $3)", [u, e, s]);
    const service = await require(admin, { kind: "events", event_kind: "service" });
    expect(await standing(admin, service)).toEqual({ [admin]: [0, "open"], [member]: [2, "met"], [other]: [1, "open"], [chair]: [1, "open"] });
    const rate = await require(admin, { kind: "attendance", target: 75 });
    const r = await standing(admin, rate);
    expect([r[member], r[other], r[chair]]).toEqual([[100, "met"], [50, "open"], [100, "met"]]);

    const hours = await require(admin, { kind: "manual", target: 5, unit: "hours" }, []);
    await db.query("INSERT INTO public.requirement_records (requirement_id, user_id, kind, amount, note) VALUES ($1, $2, 'credit', 5, 'Food bank')", [hours, member]);
    await db.query("INSERT INTO public.requirement_records (requirement_id, user_id, kind, note) VALUES ($1, $2, 'exempt', 'Studying abroad')", [hours, other]);
    const h = await standing(admin, hours);
    expect([h[member], h[other], h[chair]]).toEqual([[5, "met"], [0, "exempt"], [0, "open"]]);
    // Everyone else sees only their own line, and cannot help themselves.
    expect(Object.keys(await standing(member, hours))).toEqual([member]);
    await expectDenied(db.query("INSERT INTO public.requirement_records (requirement_id, user_id, kind, amount, note) VALUES ($1, $2, 'credit', 5, 'Trust me')", [hours, member]), /row-level security/);
    expect((await db.query("SELECT 1 FROM public.requirement_records WHERE user_id = $1", [other])).rows).toEqual([]);
    await expectDenied(require(member, { kind: "manual" }), /Not authorized/);
    expect(await standing(alum, hours)).toEqual({});
    await db.asSuperuser();
    expect((await db.query("SELECT 1 FROM public.audit_log WHERE action_type = 'requirement_record_insert'")).rows).toHaveLength(2);
  });

  it("extends one person's deadline and limits a requirement to its audience", async () => {
    const past = { kind: "manual", target: 1, due_at: new Date(Date.now() - 86_400_000).toISOString() };
    const id = await require(admin, { ...past, audience: "selected" }, [member, other]);
    await db.query("INSERT INTO public.requirement_records (requirement_id, user_id, kind, new_due_at, note) VALUES ($1, $2, 'extend', now() + interval '5 days', 'Was sick')", [id, member]);
    expect(await standing(admin, id)).toEqual({ [member]: [0, "open"], [other]: [0, "missed"] });
    const byCommittee = await require(admin, { ...past, audience: "committee", committee_id: com });
    expect(Object.keys(await standing(admin, byCommittee)).sort()).toEqual([chair, member].sort());
    await expectDenied(require(admin, { ...past, audience: "selected" }, []), /at least one member/);
  });

  it("reminds each person once per deadline, in the daytime", async () => {
    await db.asSuperuser();
    await db.exec("DELETE FROM public.notifications; DELETE FROM public.tasks; DELETE FROM public.requirements; DELETE FROM public.events; UPDATE public.chapter_memberships SET status = 'active'");
    // Pretend it is noon, then midnight, wherever this runs.
    const zoneFor = (hour: number) => `(SELECT name FROM pg_timezone_names WHERE name LIKE 'Etc/GMT%' AND extract(hour FROM now() AT TIME ZONE name) = ${hour} LIMIT 1)`;
    await db.query("INSERT INTO public.tasks (chapter_id, title, assigned_to, due_date, created_at) VALUES ($1, 'Soon', $2, now() + interval '5 hours', now() - interval '2 days')", [xi, member]);
    await db.query("INSERT INTO public.events (chapter_id, title, start_time, attendance_required, created_at) VALUES ($1, 'Tonight', now() + interval '6 hours', true, now() - interval '2 days')", [xi]);
    await db.exec("DELETE FROM public.notifications");
    await db.query(`UPDATE public.chapters SET timezone = ${zoneFor(2)}`);
    expect((await one<{ n: number }>("SELECT public.send_reminders() AS n")).n).toBe(0);
    await db.query(`UPDATE public.chapters SET timezone = ${zoneFor(12)}`);
    expect((await one<{ n: number }>("SELECT public.send_reminders() AS n")).n).toBe(5);
    expect((await one<{ n: number }>("SELECT public.send_reminders() AS n")).n).toBe(0);
    const { rows } = await db.query<{ title: string }>("SELECT DISTINCT title FROM public.notifications ORDER BY 1");
    expect(rows.map((r) => r.title)).toEqual(["Coming up: Tonight", "Task due soon"]);
    await db.asUser(admin);
    await expectDenied(db.query("SELECT public.send_reminders()"), /permission denied/);
  });
});
