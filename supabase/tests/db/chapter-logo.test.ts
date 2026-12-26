import { expect, it } from "vitest";
import { createDb } from "./harness";

it("shows a chapter's logo to its own members and nobody else", async () => {
  const db = await createDb();
  const admin = await db.createUser({ role: "admin" });
  const member = await db.createUser({});
  const alum = await db.createUser({ role: "alumni" });
  const outsider = await db.createUser({ noChapter: true });
  const other = await db.createUser({ noChapter: true });
  await db.asSuperuser();
  const xi = (await db.query<{ r: string }>("SELECT public.default_chapter_id() AS r")).rows[0].r;
  const second = (await db.query<{ id: string }>("INSERT INTO public.chapters (name) VALUES ('Second') RETURNING id")).rows[0].id;
  await db.query("INSERT INTO public.chapter_memberships (chapter_id, user_id, role, status) VALUES ($1, $2, 'member', 'active')", [second, other]);
  const [logo, stray] = [`${xi}/${admin}/logo.png`, `${xi}/${admin}/not-used.png`];
  await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('chapter-media', $1), ('chapter-media', $2)", [logo, stray]);
  await db.query("UPDATE public.chapters SET logo_url = $1 WHERE id = $2", [logo, xi]);
  const sees = async (who: string) => { await db.asUser(who); return (await db.query<{ name: string }>("SELECT name FROM storage.objects ORDER BY name")).rows.map((r) => r.name); };
  expect(await sees(member)).toEqual([logo]);
  expect(await sees(alum)).toEqual([logo]);
  expect(await sees(admin)).toEqual([logo, stray]);
  expect(await sees(outsider)).toEqual([]);
  expect(await sees(other)).toEqual([]);
}, 60_000);
