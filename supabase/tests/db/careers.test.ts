import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("jobs and mentors", () => {
  let db: Db;
  let xi: string, admin: string, member: string, alum: string, outsider: string, job: string;
  const post = (extra = "") => db.query<{ id: string }>(`INSERT INTO public.job_posts (chapter_id, title, company, link${extra && ", closes_on"}) VALUES ($1, 'Analyst', 'Sample Co', 'https://example.test/job'${extra && `, ${extra}`}) RETURNING id`, [xi]);
  const ask = (who: string, text = "Could you look at my resume?") => db.query("SELECT public.ask_mentor($1, $2, $3)", [xi, who, text]);

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    member = await db.createUser({ fullName: "Asker", email: "asker@example.test" });
    alum = await db.createUser({ role: "alumni", fullName: "Alum" });
    outsider = await db.createUser({ noChapter: true });
    await db.asSuperuser();
    xi = (await db.query<{ r: string }>("SELECT public.default_chapter_id() AS r")).rows[0].r;
  }, 60_000);

  it("lets alumni and members share jobs, seen only inside the chapter", async () => {
    await db.asUser(alum);
    job = (await post()).rows[0].id;
    await expectDenied(post("(now() + interval '1 year')::date"), /six_months/);
    await expectDenied(db.query("INSERT INTO public.job_posts (chapter_id, title, company, link) VALUES ($1, 'A', 'B', 'javascript:alert(1)')", [xi]), /link/);
    await db.asUser(member);
    expect((await db.query("SELECT 1 FROM public.job_posts")).rows).toHaveLength(1);
    await db.asUser(outsider);
    expect((await db.query("SELECT 1 FROM public.job_posts")).rows).toHaveLength(0);
    await expectDenied(post(), /row-level security/);
    await db.asAnon();
    await expectDenied(db.query("SELECT 1 FROM public.job_posts"), /permission denied/);
  });

  it("lets only the author edit, and the author or leaders remove", async () => {
    await db.asUser(member);
    expect((await db.query("UPDATE public.job_posts SET title = 'X' WHERE id = $1 RETURNING id", [job])).rows).toHaveLength(0);
    expect((await db.query("DELETE FROM public.job_posts WHERE id = $1 RETURNING id", [job])).rows).toHaveLength(0);
    await expectDenied(db.query("UPDATE public.job_posts SET created_by = $1", [member]), /permission denied/);
    await db.asUser(alum);
    expect((await db.query("UPDATE public.job_posts SET title = 'Senior analyst' WHERE id = $1 RETURNING id", [job])).rows).toHaveLength(1);
    await db.asUser(admin);
    expect((await db.query("DELETE FROM public.job_posts WHERE id = $1 RETURNING id", [job])).rows).toHaveLength(1);
  });

  it("passes a request only to someone offering, once a week, with the asker's email", async () => {
    await db.asUser(member);
    await expectDenied(ask(alum), /not offering/);
    await db.asUser(alum);
    await db.query("UPDATE public.profiles SET mentoring = true, mentoring_note = 'Finance careers' WHERE user_id = $1", [alum]);
    await db.asUser(member);
    expect((await db.query<{ mentoring_note: string }>("SELECT mentoring_note FROM public.get_directory($1) WHERE user_id = $2", [xi, alum])).rows[0].mentoring_note).toBe("Finance careers");
    await expectDenied(ask(alum, "hi"), /between 10 and 300/);
    await ask(alum);
    await expectDenied(ask(alum), /this week already/);
    await expectDenied(db.query("SELECT 1 FROM public.mentor_requests"), /permission denied/);
    await db.asUser(outsider);
    await expectDenied(ask(alum), /Not a member/);
    await db.asSuperuser();
    const { rows } = await db.query<{ title: string; message: string }>("SELECT title, message FROM public.notifications WHERE user_id = $1 AND title LIKE '%asked%'", [alum]);
    expect(rows).toEqual([{ title: "Asker asked for your help", message: "Could you look at my resume?\nReply to asker@example.test" }]);
  });
});
