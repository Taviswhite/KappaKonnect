import { expect, it } from "vitest";
import { createDb, expectDenied } from "./harness";

it("lets people keep a photo in their own folder and on their own profile only", async () => {
  const db = await createDb();
  const me = await db.createUser({});
  const other = await db.createUser({});
  const put = (name: string) => db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', $1)", [name]);
  const count = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows.length;
  await db.asUser(other);
  await put(`${other}/a.jpg`);
  await db.asUser(me);
  await put(`${me}/a.jpg`);
  await expectDenied(put(`${other}/b.jpg`), /row-level security/);
  expect(await count("UPDATE public.profiles SET avatar_url = $2 WHERE user_id = $1 RETURNING id", [me, `/avatars/${me}/a.jpg`])).toBe(1);
  expect(await count("UPDATE public.profiles SET avatar_url = $2 WHERE user_id = $1 RETURNING id", [other, `/avatars/${me}/a.jpg`])).toBe(0);
  expect(await count("DELETE FROM storage.objects WHERE name = $1 RETURNING name", [`${other}/a.jpg`])).toBe(0);
  expect(await count("DELETE FROM storage.objects WHERE name = $1 RETURNING name", [`${me}/a.jpg`])).toBe(1);
}, 60_000);
