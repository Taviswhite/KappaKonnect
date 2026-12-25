import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("folders, galleries and analytics", () => {
  let db: Db;
  let xi: string, admin: string, chair: string, member: string, other: string, alum: string, com: string;
  const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0];
  const folder = async (user: string, access: string, committee: string | null = null) => {
    await db.asUser(user);
    return (await one<{ id: string }>("INSERT INTO public.document_folders (chapter_id, name, access, committee_id, created_by) VALUES ($1, 'F', $2, $3, $4) RETURNING id", [xi, access, committee, user])).id;
  };
  const doc = async (user: string, folderId: string | null, visibility = "public") => {
    await db.asUser(user);
    return (await one<{ id: string }>("INSERT INTO public.documents (chapter_id, name, folder_id, visibility, created_by) VALUES ($1, 'D', $2, $3, $4) RETURNING id", [xi, folderId, visibility, user])).id;
  };
  const readers = async (table: string, id: string) => {
    const seen: string[] = [];
    for (const [name, user] of Object.entries({ admin, chair, member, other, alum })) {
      await db.asUser(user);
      if ((await db.query(`SELECT 1 FROM public.${table} WHERE id = $1`, [id])).rows.length) seen.push(name);
    }
    return seen;
  };

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    [chair, member, other] = [await db.createUser(), await db.createUser(), await db.createUser()];
    alum = await db.createUser({ role: "alumni" });
    await db.asSuperuser();
    xi = (await one<{ r: string }>("SELECT public.default_chapter_id() AS r")).r;
    await db.query("UPDATE public.chapter_memberships SET joined_at = '2026-01-01'");
    com = (await one<{ id: string }>("INSERT INTO public.committees (chapter_id, name) VALUES ($1, 'Service') RETURNING id", [xi])).id;
    await db.query("INSERT INTO public.committee_members VALUES ($1, $2, true), ($1, $3, false)", [com, chair, member]);
  }, 60_000);

  it("opens each folder, and what is in it, to the right people", async () => {
    const cases: [string, string | null, string[]][] = [
      ["everyone", null, ["admin", "chair", "member", "other", "alum"]], ["members", null, ["admin", "chair", "member", "other"]],
      ["leaders", null, ["admin"]], ["committee", com, ["admin", "chair", "member"]],
    ];
    for (const [access, c, expected] of cases) {
      const f = await folder(admin, access, c);
      expect(await readers("document_folders", f), access).toEqual(expected);
      expect(await readers("documents", await doc(admin, f)), access).toEqual(expected);
      expect(await readers("documents", await doc(admin, f, "private")), access).toEqual(["admin"]);
    }
  });

  it("lets chairs run their committee's folder and nobody publish elsewhere", async () => {
    const own = await folder(chair, "committee", com);
    expect(await readers("documents", await doc(chair, own))).toEqual(["admin", "chair", "member"]);
    await expectDenied(doc(member, own), /row-level security/);
    await expectDenied(doc(other, own, "private"), /cannot use that folder/);
    await expectDenied(folder(member, "leaders"), /row-level security/);
    await expectDenied(folder(other, "committee", com), /row-level security/);
    const plain = await folder(member, "everyone");
    await expectDenied(doc(member, plain), /row-level security/);
    await db.asUser(member);
    expect((await db.query("UPDATE public.document_folders SET access = 'leaders' WHERE id = $1 RETURNING id", [plain])).rows).toEqual([]);
  });

  it("keeps a signed file from being swapped", async () => {
    const id = await doc(admin, null);
    await db.asUser(member);
    await db.query("INSERT INTO public.document_signatures (document_id, user_id) VALUES ($1, $2)", [id, member]);
    await db.asUser(admin);
    await expectDenied(db.query("UPDATE public.documents SET file_url = $2 WHERE id = $1", [id, `${admin}/new.pdf`]), /already signed/);
  });

  it("limits an event gallery, and keeps E-Board photos with the E-Board's event", async () => {
    await db.asSuperuser();
    const ev = async (audience: string) => (await one<{ id: string }>("INSERT INTO public.events (chapter_id, title, start_time, audience, media_limit) VALUES ($1, 'E', now(), $2, 2) RETURNING id", [xi, audience])).id;
    const [open, board] = [await ev("all"), await ev("e_board")];
    const submit = async (user: string, event: string, n = 1) => {
      await db.asUser(user);
      const paths = Array.from({ length: n }, () => `${xi}/${user}/${crypto.randomUUID()}.jpg`);
      for (const p of paths) await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('chapter-feed', $1)", [p]);
      return (await one<{ id: string }>("SELECT public.submit_post($1, 'x', $2, $3) AS id", [xi, paths, event])).id;
    };
    const id = await submit(member, open, 2);
    await expectDenied(submit(member, open), /gallery is full/);
    await expectDenied(submit(alum, board), /Event not found/);
    const hidden = await submit(admin, board);
    await db.asUser(admin);
    for (const p of [id, hidden]) await db.query("SELECT public.moderate_post($1, 'approve')", [p]);
    expect(await readers("posts", id)).toEqual(["admin", "chair", "member", "other", "alum"]);
    expect(await readers("posts", hidden)).toEqual(["admin", "chair", "member", "other"]);
  });

  it("reports figures that match the records, to those allowed", async () => {
    await db.asSuperuser();
    await db.exec("DELETE FROM public.events; DELETE FROM public.tasks");
    const e = (await one<{ id: string }>("INSERT INTO public.events (chapter_id, title, start_time, end_time, attendance_required) VALUES ($1, 'M', now() - interval '3 days', now() - interval '2 days', true) RETURNING id", [xi])).id;
    await db.query("INSERT INTO public.attendance (user_id, event_id, status) VALUES ($1, $4, 'present'), ($2, $4, 'present'), ($3, $4, 'excused')", [admin, member, other, e]);
    await db.query("INSERT INTO public.tasks (chapter_id, title, committee_id, due_date, assigned_to) VALUES ($1, 'Late', $2, now() - interval '1 day', $3)", [xi, com, member]);
    const report = "SELECT public.chapter_analytics($1, now() - interval '20 days', now() + interval '1 day') AS r";
    await db.asUser(member);
    await expectDenied(db.query(report, [xi]), /Not authorized/);
    await db.asUser(admin);
    const r = (await one<{ r: Record<string, unknown> }>(report, [xi])).r;
    // Admin and member came, the chair did not, and one was excused.
    expect(r).toMatchObject({ members: 4, alumni: 1, events: 1, average: 2, rate: 66.7, tasks: { done: 0, open: 1, overdue: 1 }, committees: [{ name: "Service", members: 2, open: 1, done: 0 }] });
    expect((r.months as { events: number }[]).reduce((n, m) => n + m.events, 0)).toBe(1);

    expect((await one<{ n: number }>("SELECT public.flag_violations($1) AS n", [xi])).n).toBe(2);
    expect((await one<{ n: number }>("SELECT public.flag_violations($1) AS n", [xi])).n).toBe(0);
    const rows = (await db.query<{ user_id: string; violation_type: string }>("SELECT user_id, violation_type FROM public.violations ORDER BY 2")).rows;
    expect(rows).toEqual([{ user_id: chair, violation_type: "Low attendance" }, { user_id: member, violation_type: "Overdue task" }]);
    await db.asUser(other);
    await expectDenied(db.query("SELECT public.flag_violations($1)", [xi]), /Not authorized/);
  });
});
