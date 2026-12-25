import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("organizers, objectives, sharing and notices", () => {
  let db: Db;
  let xi: string, admin: string, a: string, b: string, alum: string, outsider: string, past: string;
  const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0];
  const notes = async (user: string) => { await db.asSuperuser(); return (await db.query<{ title: string }>("SELECT title FROM public.notifications WHERE user_id = $1 ORDER BY created_at, title", [user])).rows.map((r) => r.title); };
  const event = async (when: string) => (await one<{ id: string }>(
    `INSERT INTO public.events (chapter_id, title, start_time, end_time, created_by) VALUES ($1, 'Test event', now() + interval '${when}', now() + interval '${when}' + interval '1 hour', $2) RETURNING id`, [xi, admin])).id;

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin", fullName: "Admin" });
    a = await db.createUser({ fullName: "Member A", email: "a@example.test" });
    b = await db.createUser({ fullName: "Member B", email: "b@example.test" });
    alum = await db.createUser({ role: "alumni", fullName: "Alum" });
    outsider = await db.createUser({ noChapter: true });
    await db.asSuperuser();
    xi = (await one<{ r: string }>("SELECT public.default_chapter_id() AS r")).r;
    await db.query("UPDATE public.chapter_memberships SET joined_at = now() - interval '90 days'");
    await db.asUser(admin);
    past = await event("-2 days");
  }, 60_000);

  it("lets organizers run their event only, and only chapter members be one", async () => {
    const other = await event("2 days");
    await db.asUser(a);
    const manages = async (id: string) => (await one<{ r: boolean }>("SELECT public.can_manage_event($1) AS r", [id])).r;
    expect(await manages(past)).toBe(false);
    await expectDenied(db.query("INSERT INTO public.event_organizers VALUES ($1, $2)", [past, a]), /row-level security/);
    await db.asUser(admin);
    await db.query("INSERT INTO public.event_organizers VALUES ($1, $2)", [past, a]);
    await expectDenied(db.query("INSERT INTO public.event_organizers VALUES ($1, $2)", [past, outsider]), /row-level security/);
    await db.asUser(a);
    expect([await manages(past), await manages(other)]).toEqual([true, false]);
    await db.asUser(outsider);
    expect((await db.query("SELECT 1 FROM public.event_organizers")).rows).toHaveLength(0);
    expect(await notes(a)).toContain("You're organizing an event");
  });

  it("measures objectives from tasks others assigned and events that person ran", async () => {
    await db.asUser(admin);
    const make = async (kind: string, target: number) => (await one<{ r: string }>("SELECT public.save_requirement($1, NULL, $2) AS r",
      [xi, JSON.stringify({ title: kind, kind, target, audience: "all", starts_at: new Date(Date.now() - 30 * 86_400_000), due_at: new Date(Date.now() + 86_400_000) })])).r;
    const [tasks, hosted] = [await make("tasks", 1), await make("hosted", 1)];
    await db.query("INSERT INTO public.tasks (chapter_id, title, created_by, assigned_to, status) VALUES ($1, 'Given', $2, $3, 'completed'), ($1, 'Open', $2, $3, 'todo')", [xi, admin, a]);
    await db.asUser(b);
    await db.query("INSERT INTO public.tasks (chapter_id, title, created_by, assigned_to, status) VALUES ($1, 'Made up', $2, $2, 'completed')", [xi, b]);
    await db.asUser(admin);
    const { rows } = await db.query<{ requirement_id: string; user_id: string; value: string; status: string }>("SELECT * FROM public.requirement_progress($1)", [xi]);
    const at = (id: string, user: string) => { const r = rows.find((x) => x.requirement_id === id && x.user_id === user)!; return [Number(r.value), r.status]; };
    expect([at(tasks, a), at(tasks, b), at(hosted, a), at(hosted, b)]).toEqual([[1, "met"], [0, "open"], [1, "met"], [0, "open"]]);
  });

  it("shows an email or mentoring only when that person turned it on", async () => {
    const seen = async () => (await one<{ email: string | null; mentoring: boolean }>("SELECT email, mentoring FROM public.get_directory($1) WHERE user_id = $2", [xi, b]));
    await db.asUser(a);
    expect(await seen()).toEqual({ email: null, mentoring: false });
    expect((await db.query("UPDATE public.profiles SET email_public = true WHERE user_id = $1 RETURNING id", [b])).rows).toHaveLength(0);
    await db.asUser(b);
    await db.query("UPDATE public.profiles SET email_public = true, mentoring = true WHERE user_id = $1", [b]);
    await db.asUser(a);
    expect(await seen()).toEqual({ email: "b@example.test", mentoring: true });
    await db.asAnon();
    await expectDenied(db.query("SELECT * FROM public.get_directory($1)", [xi]), /permission denied/);
  });

  it("suspends and restores access, by admins only, and never their own", async () => {
    const status = (who: string, to: string) => db.query("UPDATE public.chapter_memberships SET status = $3 WHERE chapter_id = $1 AND user_id = $2 RETURNING id", [xi, who, to]);
    await db.asUser(a);
    expect((await status(b, "suspended")).rows).toHaveLength(0);
    await db.asUser(admin);
    expect((await status(admin, "suspended")).rows).toHaveLength(0);
    expect((await status(b, "suspended")).rows).toHaveLength(1);
    await db.asUser(b);
    expect((await db.query("SELECT 1 FROM public.events")).rows).toHaveLength(0);
    const code = async () => { await db.asSuperuser(); return (await one<{ join_code: string }>("SELECT join_code FROM public.chapters WHERE id = $1", [xi])).join_code; };
    const c = await code();
    await db.asUser(b);
    await db.query("SELECT public.join_chapter_with_code($1)", [c]).catch(() => undefined);
    expect((await db.query("SELECT 1 FROM public.events")).rows).toHaveLength(0);
    await db.asUser(admin);
    expect((await status(b, "active")).rows).toHaveLength(1);
    expect(await notes(b)).toContain("Access restored");
  });

  it("tells people about role changes, corrected attendance and join requests", async () => {
    await db.asUser(admin);
    await db.query("SELECT public.set_chapter_member_role($1, $2, 'e_board')", [xi, a]);
    await db.query("SELECT public.set_member_title($1, $2, 'Historian')", [xi, a]);
    await db.query("SELECT public.set_attendance($1, $2, 'present', 'Signed the sheet')", [past, a]);
    await db.query("SELECT public.set_attendance($1, $2, 'absent', 'Wrong person')", [past, a]);
    const got = await notes(a);
    expect(got.filter((t) => t === "Your role changed")).toHaveLength(2);
    expect(got).toEqual(expect.arrayContaining(["Attendance changed to present", "Attendance changed to absent"]));
    await db.asSuperuser();
    const before = (await notes(admin)).length;
    await db.query("INSERT INTO public.chapter_memberships (chapter_id, user_id, status) VALUES ($1, $2, 'pending')", [xi, outsider]);
    expect((await notes(admin)).slice(before)).toEqual(["New join request"]);
    expect(await notes(alum)).not.toContain("New join request");
    await db.asUser(admin);
    await db.query("DELETE FROM public.events WHERE id = $1", [past]);
    expect((await notes(a)).filter((t) => t === "Attendance changed to absent")).toHaveLength(1);
  });
});
