import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

const DENIED = /permission denied|row-level security|Not authorized/;

describe("chapter foundation", () => {
  let db: Db;
  let admin: string;
  let member: string;
  let xi: string;
  let alpha: string;

  const roleIn = async (userId: string, chapterId: string) => {
    await db.asSuperuser();
    const { rows } = await db.query<{ role: string }>(
      "SELECT role::text FROM public.chapter_memberships WHERE user_id = $1 AND chapter_id = $2",
      [userId, chapterId],
    );
    return rows[0]?.role;
  };

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    member = await db.createUser();
    await db.asSuperuser();
    xi = (await db.query<{ id: string }>("SELECT id FROM public.chapters WHERE settings->>'is_default' = 'true'")).rows[0].id;
    alpha = (await db.query<{ id: string }>("INSERT INTO public.chapters (name) VALUES ('Alpha') RETURNING id")).rows[0].id;
  }, 60_000);

  it("mirrors legacy roles into the default chapter", async () => {
    expect(await roleIn(member, xi)).toBe("member");
    expect(await roleIn(admin, xi)).toBe("admin");
  });

  it("does not let a user create a chapter, including a fake default", async () => {
    await db.asUser(member);
    await expectDenied(
      db.query(`INSERT INTO public.chapters (name, created_by, settings) VALUES ('x', $1, '{"is_default":"true"}')`, [member]),
      DENIED,
    );
  });

  it("allows only one default chapter", async () => {
    await db.asSuperuser();
    await expectDenied(
      db.query(`INSERT INTO public.chapters (name, settings) VALUES ('x', '{"is_default":true}')`),
      /chapters_single_default/,
    );
  });

  it("does not let a chapter admin edit protected columns", async () => {
    await db.asUser(admin);
    await db.query("UPDATE public.chapters SET description = 'ok' WHERE id = $1", [xi]);
    await expectDenied(db.query("UPDATE public.chapters SET settings = '{}' WHERE id = $1", [xi]), DENIED);
    await expectDenied(db.query("UPDATE public.chapters SET join_code = 'AAAA' WHERE id = $1", [xi]), DENIED);
    await expectDenied(
      db.query("UPDATE public.chapter_memberships SET chapter_id = $1 WHERE user_id = $2", [alpha, member]),
      DENIED,
    );
  });

  it("shows the join code only to chapter admins", async () => {
    await db.asUser(member);
    await expectDenied(db.query("SELECT join_code FROM public.chapters"), DENIED);
    await expectDenied(db.query("SELECT public.get_chapter_join_code($1)", [xi]), DENIED);
    await expectDenied(db.query("SELECT public.rotate_chapter_join_code($1)", [xi]), DENIED);
    await db.asUser(admin);
    const { rows } = await db.query<{ code: string }>("SELECT public.get_chapter_join_code($1) AS code", [xi]);
    expect(rows[0].code).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);
    await expectDenied(db.query("SELECT public.get_chapter_join_code($1)", [alpha]), DENIED);
  });

  it("blocks members from promoting themselves", async () => {
    await db.asUser(member);
    await expectDenied(db.query("UPDATE public.chapter_memberships SET role = 'admin' WHERE user_id = $1", [member]), DENIED);
    await expectDenied(db.query("SELECT public.set_chapter_member_role($1, $2, 'admin')", [xi, member]), DENIED);
    expect(await roleIn(member, xi)).toBe("member");
    await db.asUser(member);
    await expectDenied(
      db.query("INSERT INTO public.chapter_memberships (chapter_id, user_id, role) VALUES ($1, $2, 'admin')", [alpha, member]),
      DENIED,
    );
  });

  it("hides another chapter's events and tasks until the user joins", async () => {
    await db.asSuperuser();
    await db.query("INSERT INTO public.events (title, start_time, chapter_id) VALUES ('alpha only', now(), $1)", [alpha]);
    await db.query("INSERT INTO public.tasks (title, chapter_id) VALUES ('alpha only', $1)", [alpha]);
    const code = (await db.query<{ c: string }>("SELECT join_code AS c FROM public.chapters WHERE id = $1", [alpha])).rows[0].c;
    const visible = async () => {
      const e = await db.query("SELECT 1 FROM public.events WHERE title = 'alpha only'");
      const t = await db.query("SELECT 1 FROM public.tasks WHERE title = 'alpha only'");
      return [e.rows.length, t.rows.length];
    };
    await db.asUser(member);
    expect(await visible()).toEqual([0, 0]);
    const join = async (c: string) =>
      (await db.query<{ r: { status: string } }>("SELECT public.join_chapter_with_code($1) AS r", [c])).rows[0].r.status;
    expect(await join("WRONGCODE9")).toBe("invalid");
    expect(await join(code.toLowerCase())).toBe("joined");
    expect(await visible()).toEqual([1, 1]);
    expect(await join(code)).toBe("already_member");
  });

  it("drops chapter privileges when the legacy role is removed", async () => {
    const officer = await db.createUser({ role: "e_board" });
    expect(await roleIn(officer, xi)).toBe("e_board");
    await db.query("DELETE FROM public.user_roles WHERE user_id = $1", [officer]);
    expect(await roleIn(officer, xi)).toBe("member");
  });

  it("exposes none of the chapter functions to anonymous callers", async () => {
    await db.asSuperuser();
    const { rows } = await db.query<{ f: string }>(
      `SELECT p.proname AS f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname LIKE '%chapter%' AND has_function_privilege('anon', p.oid, 'execute')`,
    );
    expect(rows).toEqual([]);
  });
});
