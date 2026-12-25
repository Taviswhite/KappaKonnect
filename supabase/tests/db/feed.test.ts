import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("activity feed", () => {
  let db: Db;
  let xi: string, admin: string, eboard: string, member: string, other: string, alum: string, outsider: string;
  const upload = async (user: string, ext = "jpg", owner = user) => {
    const path = `${xi}/${owner}/${crypto.randomUUID()}.${ext}`;
    await db.asUser(user);
    await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('chapter-feed', $1)", [path]);
    return path;
  };
  const submit = async (user: string, paths: string[], caption: string | null = "Hello") => {
    await db.asUser(user);
    return (await db.query<{ id: string }>("SELECT public.submit_post($1, $2, $3) AS id", [xi, caption, paths])).rows[0].id;
  };
  const act = async (user: string, id: string, action: string, reason: string | null = null) => {
    await db.asUser(user);
    await db.query("SELECT public.moderate_post($1, $2, $3)", [id, action, reason]);
  };
  const sees = async (user: string, id: string) => {
    await db.asUser(user);
    const post = (await db.query("SELECT 1 FROM public.posts WHERE id = $1", [id])).rows.length;
    const { rows } = await db.query<{ path: string }>("SELECT path FROM public.post_media WHERE post_id = $1", [id]);
    const files = rows.length ? (await db.query("SELECT 1 FROM storage.objects WHERE name = $1", [rows[0].path])).rows.length : 0;
    return [post, rows.length, files];
  };

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    eboard = await db.createUser({ role: "e_board" });
    member = await db.createUser();
    other = await db.createUser();
    alum = await db.createUser({ role: "alumni" });
    outsider = await db.createUser({ noChapter: true });
    await db.asSuperuser();
    xi = (await db.query<{ r: string }>("SELECT public.default_chapter_id() AS r")).rows[0].r;
  }, 60_000);

  it("holds every post for review, including a leader's", async () => {
    const mine = await submit(member, [await upload(member), await upload(member, "mp4")]);
    expect(await sees(member, mine)).toEqual([1, 2, 1]);
    expect(await sees(eboard, mine)).toEqual([1, 2, 1]);
    for (const user of [other, alum, outsider]) expect(await sees(user, mine)).toEqual([0, 0, 0]);
    const leaders = await submit(admin, [await upload(admin)]);
    expect(await sees(other, leaders)).toEqual([0, 0, 0]);

    await act(eboard, mine, "approve");
    for (const user of [other, alum]) expect(await sees(user, mine)).toEqual([1, 2, 1]);
    expect(await sees(outsider, mine)).toEqual([0, 0, 0]);
    await act(eboard, mine, "feature");
    await act(eboard, mine, "archive");
    expect(await sees(other, mine)).toEqual([0, 0, 0]);
    await db.asSuperuser();
    expect((await db.query("SELECT featured, status FROM public.posts WHERE id = $1", [mine])).rows).toEqual([{ featured: false, status: "archived" }]);
    expect((await db.query("SELECT title FROM public.notifications WHERE user_id = $1", [member])).rows).toEqual([{ title: "Your post was approved" }]);
  });

  it("lets alumni post and tells the author why a post was turned down", async () => {
    const id = await submit(alum, [await upload(alum)], null);
    await expectDenied(act(member, id, "approve"), /Not authorized/);
    await expectDenied(act(eboard, id, "feature"), /does not apply/);
    await act(eboard, id, "reject", "Blurry");
    expect(await sees(other, id)).toEqual([0, 0, 0]);
    await db.asUser(alum);
    expect((await db.query("SELECT reject_reason FROM public.posts WHERE id = $1", [id])).rows).toEqual([{ reject_reason: "Blurry" }]);
  });

  it("blocks direct writes, borrowed files and outsiders", async () => {
    await db.asUser(member);
    await expectDenied(db.query("INSERT INTO public.posts (chapter_id, author_id, status) VALUES ($1, $2, 'approved')", [xi, member]), /permission denied/);
    await expectDenied(db.query("UPDATE public.posts SET status = 'approved'"), /permission denied/);
    await expectDenied(upload(member, "jpg", other), /row-level security/);
    await expectDenied(upload(member, "svg"), /row-level security/);
    await expectDenied(upload(outsider), /row-level security/);
    const theirs = await upload(other);
    await expectDenied(submit(member, [theirs]), /Upload the files first/);
    await expectDenied(submit(member, [`${xi}/${member}/${crypto.randomUUID()}.jpg`]), /Upload the files first/);
    await expectDenied(submit(member, []), /between 1 and 10/);
    await expectDenied(submit(outsider, [theirs]), /Not a member/);
  });

  it("limits how much one person can queue", async () => {
    for (let i = 0; i < 10; i++) await submit(other, [await upload(other)]);
    await expectDenied(submit(other, [await upload(other)]), /waiting for review/);
    // 12 files so far today; the 61st is refused.
    for (let i = 12; i < 60; i++) await upload(other);
    await expectDenied(upload(other), /row-level security/);
  });

  it("lets authors and moderators delete, and nobody else", async () => {
    const id = await submit(member, [await upload(member)]);
    await act(admin, id, "approve");
    const remove = async (user: string) => {
      await db.asUser(user);
      return (await db.query("DELETE FROM public.posts WHERE id = $1 RETURNING id", [id])).rows.length;
    };
    expect(await remove(alum)).toBe(0);
    expect(await remove(member)).toBe(1);
  });
});
