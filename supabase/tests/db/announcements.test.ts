import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("announcements", () => {
  let db: Db;
  let xi: string, admin: string, eboard: string, member: string, outsider: string, id: string;
  const visible = async (user: string) => {
    await db.asUser(user);
    return (await db.query("SELECT 1 FROM public.announcements WHERE id = $1", [id])).rows.length === 1;
  };
  const post = (user: string, link: string | null = null) =>
    db.query<{ id: string }>("INSERT INTO public.announcements (chapter_id, title, message, link, created_by) VALUES ($1, 'Hello', 'All', $2, $3) RETURNING id", [xi, link, user]);

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    eboard = await db.createUser({ role: "e_board" });
    member = await db.createUser();
    outsider = await db.createUser({ noChapter: true });
    await db.asSuperuser();
    xi = (await db.query<{ r: string }>("SELECT public.default_chapter_id() AS r")).rows[0].r;
  }, 60_000);

  it("lets only permitted people post, and notifies each member once", async () => {
    await db.asUser(member);
    await expectDenied(post(member), /row-level security/);
    await db.asUser(eboard);
    await expectDenied(post(admin), /row-level security/);
    await expectDenied(post(eboard, "javascript:alert(1)"), /announcement_link/);
    await expectDenied(post(eboard, "//evil.test"), /announcement_link/);
    id = (await post(eboard)).rows[0].id;
    await db.query("UPDATE public.announcements SET title = 'Hello again', pinned = true WHERE id = $1", [id]);
    await db.asSuperuser();
    const { rows } = await db.query<{ link: string }>("SELECT link FROM public.notifications WHERE type = 'announcement'");
    expect(rows).toHaveLength(3);
    expect(rows[0].link).toBe("/");
  });

  it("remembers who opened it, privately, and only for people who can see it", async () => {
    const read = (user = "") => db.query(`INSERT INTO public.announcement_reads (announcement_id${user && ", user_id"}) VALUES ($1${user && ", $2"}) ON CONFLICT (announcement_id, user_id) DO NOTHING`, user ? [id, user] : [id]);
    const count = async () => (await db.query("SELECT 1 FROM public.announcement_reads")).rows.length;
    await db.asUser(member);
    await read();
    await read();
    expect(await count()).toBe(1);
    await expectDenied(read(admin), /permission denied/);
    await expectDenied(db.query("DELETE FROM public.announcement_reads"), /permission denied/);
    await db.asUser(admin);
    expect(await count()).toBe(0);
    await db.asUser(outsider);
    await expectDenied(read(), /row-level security/);
    await db.asUser(eboard);
    await db.query("UPDATE public.announcements SET show_until = now() + interval '1 day' WHERE id = $1", [id]);
  });

  it("hides archived ones from members and everything from outsiders", async () => {
    expect([await visible(member), await visible(outsider)]).toEqual([true, false]);
    await db.asUser(member);
    expect((await db.query("UPDATE public.announcements SET archived_at = now() WHERE id = $1 RETURNING id", [id])).rows).toEqual([]);
    expect((await db.query("DELETE FROM public.announcements WHERE id = $1 RETURNING id", [id])).rows).toEqual([]);
    await db.asUser(eboard);
    await db.query("UPDATE public.announcements SET archived_at = now() WHERE id = $1", [id]);
    expect([await visible(member), await visible(admin)]).toEqual([false, true]);
    await expectDenied(db.query("UPDATE public.announcements SET created_by = $1 WHERE id = $2", [eboard, id]), /permission denied/);
    await db.asSuperuser();
    const { rows } = await db.query<{ action_type: string }>("SELECT action_type FROM public.audit_log WHERE target_id = $1 ORDER BY created_at", [id]);
    expect(rows.map((r) => r.action_type)).toEqual(["announcement_posted", "announcement_edited", "announcement_edited", "announcement_archived"]);
  });

  it("shows a member's permissions to admins only", async () => {
    await db.asUser(eboard);
    await expectDenied(db.query("SELECT * FROM public.get_member_permissions($1, $2)", [xi, member]), /Only chapter admins/);
    await db.asUser(admin);
    await db.query("SELECT public.set_member_permission($1, $2, 'manage_events', true)", [xi, member]);
    const { rows } = await db.query<{ permission: string }>("SELECT * FROM public.get_member_permissions($1, $2) WHERE allowed ORDER BY 1", [xi, member]);
    expect(rows).toEqual([{ permission: "manage_events", allowed: true, overridden: true }, { permission: "use_tasks", allowed: true, overridden: false }]);
  });
});
