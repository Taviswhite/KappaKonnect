import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("chapter titles", () => {
  let db: Db;
  let xi: string, second: string, admin: string, member: string, outsider: string;
  const list = async () => (await db.query<{ id: string; name: string }>("SELECT id, name FROM public.chapter_titles WHERE chapter_id = $1 ORDER BY position, name", [xi])).rows;
  const add = (chapter: string, name: string) => db.query("INSERT INTO public.chapter_titles (chapter_id, name) VALUES ($1, $2)", [chapter, name]);
  const titleOf = async (who: string) => { await db.asSuperuser(); return (await db.query<{ title: string }>("SELECT title FROM public.chapter_memberships WHERE user_id = $1", [who])).rows[0].title; };

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    member = await db.createUser({});
    outsider = await db.createUser({ noChapter: true });
    await db.asSuperuser();
    xi = (await db.query<{ r: string }>("SELECT public.default_chapter_id() AS r")).rows[0].r;
    second = (await db.query<{ id: string }>("INSERT INTO public.chapters (name) VALUES ('Second') RETURNING id")).rows[0].id;
  }, 60_000);

  it("lets people who manage members keep the list, in their own chapter only", async () => {
    await db.asUser(admin);
    await add(xi, "President");
    await add(xi, "Scribe");
    await expectDenied(add(xi, " president "), /duplicate key/);
    await expectDenied(add(second, "President"), /row-level security/);
    await db.asUser(member);
    expect((await list()).map((t) => t.name)).toEqual(["President", "Scribe"]);
    await expectDenied(add(xi, "Self made"), /row-level security/);
    expect((await db.query("DELETE FROM public.chapter_titles RETURNING id")).rows).toHaveLength(0);
    await db.asUser(outsider);
    expect(await list()).toHaveLength(0);
  });

  it("keeps the order that was chosen, and ignores an order from someone who may not", async () => {
    await db.asUser(admin);
    const ids = (await list()).map((t) => t.id);
    await db.query("SELECT public.order_titles($1, $2)", [xi, [...ids].reverse()]);
    expect((await list()).map((t) => t.name)).toEqual(["Scribe", "President"]);
    await db.asUser(member);
    await db.query("SELECT public.order_titles($1, $2)", [xi, ids]);
    expect((await list()).map((t) => t.name)).toEqual(["Scribe", "President"]);
  });

  it("renames the title for whoever holds it, and leaves it with them when it is taken off the list", async () => {
    await db.asUser(admin);
    await db.query("SELECT public.set_member_title($1, $2, 'Scribe')", [xi, member]);
    await db.query("UPDATE public.chapter_titles SET name = 'Secretary ' WHERE name = 'Scribe'");
    expect(await titleOf(member)).toBe("Secretary");
    await db.asUser(admin);
    await db.query("DELETE FROM public.chapter_titles WHERE name = 'Secretary'");
    expect(await titleOf(member)).toBe("Secretary");
  });
});
