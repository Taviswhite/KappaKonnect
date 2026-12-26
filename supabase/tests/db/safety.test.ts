import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("reports, blocks and account deletion", () => {
  let db: Db;
  let xi: string, admin: string, eboard: string, a: string, b: string, outsider: string, post: string, job: string, comment: string;
  const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0];
  const count = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows.length;
  const report = (kind: string, target: string, reason = "spam") => db.query("SELECT public.report_content($1, $2, $3, $4)", [xi, kind, target, reason]);

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    eboard = await db.createUser({ role: "e_board" });
    a = await db.createUser({ fullName: "Member A" });
    b = await db.createUser({ fullName: "Member B" });
    outsider = await db.createUser({ noChapter: true });
    await db.asSuperuser();
    xi = (await one<{ r: string }>("SELECT public.default_chapter_id() AS r")).r;
    post = (await one<{ id: string }>("INSERT INTO public.posts (chapter_id, author_id, caption, status) VALUES ($1, $2, 'Bad caption', 'approved') RETURNING id", [xi, b])).id;
    const task = (await one<{ id: string }>("INSERT INTO public.tasks (chapter_id, title, created_by) VALUES ($1, 'Task', $2) RETURNING id", [xi, admin])).id;
    await db.asUser(b);
    job = (await one<{ id: string }>("INSERT INTO public.job_posts (chapter_id, title, company) VALUES ($1, 'Job', 'Co') RETURNING id", [xi])).id;
    comment = String((await one<{ id: number }>("INSERT INTO public.task_activity (task_id, actor, kind, detail) VALUES ($1, $2, 'comment', 'Rude') RETURNING id", [task, b])).id);
  }, 60_000);

  it("sends a report to leaders, naming the author from the record", async () => {
    await db.asUser(a);
    for (const [kind, target] of [["post", post], ["job", job], ["comment", comment], ["profile", `m:${b}`]]) await report(kind, target);
    await report("post", post);
    await expectDenied(report("post", "nothing"), /no longer here/);
    await expectDenied(report("profile", `m:${a}`), /yourself/);
    await expectDenied(report("post", post.replace(/^./, "z"), "rude"), /no longer here/);
    expect(await count("SELECT 1 FROM public.content_reports")).toBe(0);
    await expectDenied(db.query("INSERT INTO public.content_reports (chapter_id, kind, target_id, reason) VALUES ($1, 'post', 'x', 'spam')", [xi]), /permission denied/);
    await db.asUser(outsider);
    await expectDenied(report("post", post), /Not a member/);
    await db.asUser(eboard);
    const { rows } = await db.query<{ kind: string; reported_user: string; excerpt: string }>("SELECT kind, reported_user, excerpt FROM public.content_reports ORDER BY kind");
    expect(rows.map((r) => [r.kind, r.reported_user === b])).toEqual([["comment", true], ["job", true], ["post", true], ["profile", true]]);
    expect(rows[2].excerpt).toBe("Bad caption");
    await db.query("UPDATE public.content_reports SET resolved_at = now() WHERE kind = 'job'");
    await expectDenied(db.query("UPDATE public.content_reports SET reported_user = $1", [a]), /permission denied/);
    await db.asSuperuser();
    expect(await one("SELECT resolved_by FROM public.content_reports WHERE kind = 'job'")).toEqual({ resolved_by: eboard });
    expect(await count("SELECT 1 FROM public.notifications WHERE title = 'New report' AND user_id = $1", [admin])).toBe(4);
  });

  it("does not show a leader the report about them", async () => {
    await db.asUser(a);
    await report("profile", `m:${eboard}`, "harassment");
    await db.asUser(eboard);
    expect(await count("SELECT 1 FROM public.content_reports WHERE reported_user = $1", [eboard])).toBe(0);
    await db.asUser(admin);
    expect(await count("SELECT 1 FROM public.content_reports WHERE reported_user = $1", [eboard])).toBe(1);
    await db.asSuperuser();
    expect(await count("SELECT 1 FROM public.notifications WHERE title = 'New report' AND user_id = $1", [eboard])).toBe(4);
  });

  it("lets people delete their own comments and announcements, not others' or the history", async () => {
    await db.asUser(a);
    expect(await count("DELETE FROM public.task_activity WHERE id::text = $1 RETURNING id", [comment])).toBe(0);
    await db.asUser(b);
    expect(await count("DELETE FROM public.task_activity WHERE kind <> 'comment' RETURNING id")).toBe(0);
    const mine = String((await one<{ id: number }>("INSERT INTO public.task_activity (task_id, actor, kind, detail) SELECT task_id, $2, 'comment', 'Oops' FROM public.task_activity WHERE id::text = $1 RETURNING id", [comment, b])).id);
    expect(await count("DELETE FROM public.task_activity WHERE id::text = $1 RETURNING id", [mine])).toBe(1);
    await db.asSuperuser();
    const [own, other] = [b, admin].map(async (who) => (await one<{ id: string }>("INSERT INTO public.announcements (chapter_id, title, message, created_by) VALUES ($1, 'T', 'M', $2) RETURNING id", [xi, who])).id);
    const ids = [await own, await other];
    await db.asUser(b);
    expect((await db.query<{ id: string }>("DELETE FROM public.announcements WHERE id = ANY ($1) RETURNING id", [ids])).rows.map((r) => r.id)).toEqual([ids[0]]);
  });

  it("hides a blocked person's posts, jobs and comments, for the blocker only", async () => {
    const seen = async (who: string) => {
      await db.asUser(who);
      return [await count("SELECT 1 FROM public.posts"), await count("SELECT 1 FROM public.job_posts"), await count("SELECT 1 FROM public.task_activity WHERE kind = 'comment'")];
    };
    expect(await seen(a)).toEqual([1, 1, 1]);
    await db.query("INSERT INTO public.member_blocks (blocked) VALUES ($1)", [b]);
    await expectDenied(db.query("INSERT INTO public.member_blocks (blocker, blocked) VALUES ($1, $2)", [admin, b]), /permission denied/);
    expect(await seen(a)).toEqual([0, 0, 0]);
    expect(await seen(eboard)).toEqual([1, 1, 1]);
    expect(await seen(b)).toEqual([1, 1, 1]);
    expect(await count("SELECT 1 FROM public.member_blocks")).toBe(0);
  });

  it("stops mentor requests between them", async () => {
    await db.asUser(a);
    await db.query("UPDATE public.profiles SET mentoring = true WHERE user_id = $1", [a]);
    await db.asUser(b);
    await expectDenied(db.query("SELECT public.ask_mentor($1, $2, 'Please help me out')", [xi, a]), /not offering/);
  });

  it("leaves nothing personal after an account is deleted, and keeps what is the chapter's", async () => {
    await db.asSuperuser();
    // Pointing at someone else's photo must not get it erased.
    await db.query("UPDATE public.profiles SET avatar_url = '/avatars/someone-else.png' WHERE user_id = $1", [b]);
    await db.query("UPDATE auth.users SET email = 'Member.B@example.test' WHERE id = $1", [b]);
    for (const [bucket, name] of [["avatars", "member.b@example.test.png"], ["avatars", `${b}/new.png`], ["avatar-originals", `${b}/whole.jpg`], ["avatar-originals", `${a}/whole.jpg`], ["avatars", "someone-else.png"], ["chapter-feed", `${xi}/${b}/p.jpg`], ["chapter-feed", `${xi}/${a}/q.jpg`], ["documents", `${b}/private.pdf`], ["documents", `${b}/shared.pdf`]]) {
      await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ($1, $2)", [bucket, name]);
    }
    await db.query("INSERT INTO public.documents (chapter_id, name, file_url, created_by, visibility) VALUES ($1, 'P', $3, $2, 'private'), ($1, 'S', $4, $2, 'public')", [xi, b, `${b}/private.pdf`, `${b}/shared.pdf`]);
    await db.query("INSERT INTO public.alumni (chapter_id, full_name, email, graduation_year, user_id) VALUES ($1, 'Member B', 'b@example.test', 2020, $2)", [xi, b]);
    await db.query("INSERT INTO public.violations (chapter_id, user_id, violation_type) VALUES ($1, $2, 'Late'), ($1, $3, 'Late')", [xi, a, b]);
    await db.asUser(b);
    await expectDenied(db.query("SELECT public.erase_account_data($1)", [a]), /permission denied/);
    await db.asSuperuser();
    const { r } = await one<{ r: { files: { bucket: string; name: string }[] } }>("SELECT public.erase_account_data($1) AS r", [b]);
    expect(r.files.map((f) => f.name).sort()).toEqual([`${b}/private.pdf`, `${xi}/${b}/p.jpg`, "member.b@example.test.png", `${b}/new.png`, `${b}/whole.jpg`].sort());
    await db.query("DELETE FROM auth.users WHERE id = $1", [b]);
    for (const table of ["profiles WHERE user_id = $1", "posts WHERE author_id = $1", "content_reports WHERE reported_user = $1", "member_blocks WHERE blocked = $1"]) expect(await count(`SELECT 1 FROM public.${table}`, [b])).toBe(0);
    expect(await count("SELECT 1 FROM public.alumni WHERE email = 'b@example.test'")).toBe(0);
    expect((await db.query("SELECT user_id FROM public.violations")).rows).toEqual([{ user_id: a }]);
    expect(await count("SELECT 1 FROM public.job_posts")).toBe(0);
    expect(await count("SELECT 1 FROM public.task_activity WHERE kind = 'comment'")).toBe(0);
    expect((await db.query<{ name: string; created_by: string | null }>("SELECT name, created_by FROM public.documents")).rows).toEqual([{ name: "S", created_by: null }]);
  });

  it("says so instead of erasing when the person runs the platform", async () => {
    await db.asSuperuser();
    await db.query("INSERT INTO public.platform_owners (user_id) VALUES ($1) ON CONFLICT DO NOTHING", [admin]);
    expect((await one<{ r: object }>("SELECT public.erase_account_data($1) AS r", [admin])).r).toEqual({ blocked: "platform_owner" });
  });
});
