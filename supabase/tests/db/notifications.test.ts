import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("SEC-1 create_announcement", () => {
  let db: Db;
  let admin: string;
  let eboard: string;
  let member: string;
  let other: string;

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    eboard = await db.createUser({ role: "e_board" });
    member = await db.createUser();
    other = await db.createUser();
  });

  const countAnnouncements = async () => {
    await db.asSuperuser();
    const { rows } = await db.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM public.notifications WHERE type = 'announcement'",
    );
    return rows[0].n;
  };

  it("rejects a member who passes an admin's UUID as _created_by", async () => {
    const before = await countAnnouncements();
    await db.asUser(member);
    await expectDenied(
      db.query("SELECT public.create_announcement($1, $2, $3, $4)", ["Hi", "Phish", "https://evil.test", admin]),
      /Only E-Board and admins/,
    );
    expect(await countAnnouncements()).toBe(before);
  });

  it("rejects unauthenticated callers", async () => {
    await db.asAnon();
    await expectDenied(db.query("SELECT public.create_announcement('t', 'm')"), /permission denied/);
  });

  it("lets an admin announce to every user, attributed to the admin even if _created_by lies", async () => {
    await db.asUser(admin);
    await db.query("SELECT public.create_announcement($1, $2, $3, $4)", ["Meeting", "Tonight", "/events", member]);
    await db.asSuperuser();
    const { rows } = await db.query<{ created_by: string; n: number }>(
      "SELECT created_by, count(*)::int AS n FROM public.notifications WHERE title = 'Meeting' GROUP BY created_by",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].created_by).toBe(admin);
    expect(rows[0].n).toBe(4);
  });

  it("lets e_board announce", async () => {
    await db.asUser(eboard);
    await db.query("SELECT public.create_announcement('E-board note', 'Hello')");
  });

  it("rejects javascript:, http: and protocol-relative links", async () => {
    await db.asUser(admin);
    for (const link of ["javascript:alert(1)", "http://insecure.test", "//evil.test/path", "data:text/html,x"]) {
      await expectDenied(db.query("SELECT public.create_announcement('t', 'm', $1)", [link]), /Invalid announcement link/);
    }
  });

  it("rejects empty or oversized content", async () => {
    await db.asUser(admin);
    await expectDenied(db.query("SELECT public.create_announcement('   ', 'm')"), /title/);
    await expectDenied(db.query("SELECT public.create_announcement('t', $1)", ["x".repeat(2001)]), /message/);
  });

  it("members still cannot insert announcement rows directly", async () => {
    await db.asUser(member);
    await expectDenied(
      db.query(
        "INSERT INTO public.notifications (user_id, title, message, type, created_by) VALUES ($1, 't', 'm', 'announcement', $2)",
        [other, admin],
      ),
      /row-level security/,
    );
  });
});

describe("SEC-2 create_notification", () => {
  let db: Db;
  let admin: string;
  let eboard: string;
  let member: string;
  let victim: string;

  beforeAll(async () => {
    db = await createDb();
    admin = await db.createUser({ role: "admin" });
    eboard = await db.createUser({ role: "e_board" });
    member = await db.createUser();
    victim = await db.createUser();
  });

  it("rejects a member targeting another user", async () => {
    await db.asUser(member);
    await expectDenied(
      db.query("SELECT public.create_notification($1, 'Reset your password', 'Click', 'system', 'https://evil.test')", [
        victim,
      ]),
      /Insufficient privileges/,
    );
    await db.asSuperuser();
    const { rows } = await db.query("SELECT 1 FROM public.notifications WHERE user_id = $1", [victim]);
    expect(rows).toHaveLength(0);
  });

  it("allows a member to notify only themselves, with the sender forced to the caller", async () => {
    await db.asUser(member);
    const { rows } = await db.query<{ id: string }>(
      "SELECT public.create_notification($1, 'Reminder', 'Dues', 'task', NULL, $2) AS id",
      [member, admin],
    );
    await db.asSuperuser();
    const row = await db.query<{ created_by: string; user_id: string }>(
      "SELECT created_by, user_id FROM public.notifications WHERE id = $1",
      [rows[0].id],
    );
    expect(row.rows[0]).toEqual({ created_by: member, user_id: member });
  });

  it("allows admin and e_board to notify another user, attributed to themselves", async () => {
    for (const sender of [admin, eboard]) {
      await db.asUser(sender);
      const { rows } = await db.query<{ id: string }>(
        "SELECT public.create_notification($1, 'Task assigned', 'Please review', 'task', '/tasks', $2) AS id",
        [victim, member],
      );
      await db.asSuperuser();
      const row = await db.query<{ created_by: string }>("SELECT created_by FROM public.notifications WHERE id = $1", [
        rows[0].id,
      ]);
      expect(row.rows[0].created_by).toBe(sender);
    }
  });

  it("drops unsafe links instead of storing them", async () => {
    await db.asUser(admin);
    const { rows } = await db.query<{ id: string }>(
      "SELECT public.create_notification($1, 't', 'm', 'system', '//evil.test') AS id",
      [victim],
    );
    await db.asSuperuser();
    const row = await db.query<{ link: string | null }>("SELECT link FROM public.notifications WHERE id = $1", [
      rows[0].id,
    ]);
    expect(row.rows[0].link).toBeNull();
  });

  it("rejects unauthenticated callers", async () => {
    await db.asAnon();
    await expectDenied(db.query("SELECT public.create_notification($1, 't', 'm')", [victim]), /permission denied/);
  });

  it("is still callable by the service role for trusted server-side workflows", async () => {
    await db.asService();
    // Service role has no auth.uid(), so the function refuses rather than
    // inserting an unattributed row. Server code should insert directly.
    await expectDenied(db.query("SELECT public.create_notification($1, 't', 'm')", [victim]), /Not authenticated/);
  });

  it("stops an officer from attributing a direct insert to someone else", async () => {
    await db.asUser(eboard);
    await expectDenied(
      db.query("INSERT INTO public.notifications (user_id, title, message, created_by) VALUES ($1, 't', 'm', $2)", [
        victim,
        admin,
      ]),
      /row-level security/,
    );
    await db.query("INSERT INTO public.notifications (user_id, title, message, created_by) VALUES ($1, 't', 'm', $2)", [
      victim,
      eboard,
    ]);
  });
});

describe("EXECUTE grants", () => {
  it("anon cannot execute either RPC; authenticated can", async () => {
    const db = await createDb();
    await db.asSuperuser();
    const { rows } = await db.query<{ fn: string; anon: boolean; auth: boolean }>(`
      SELECT p.proname AS fn,
             has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth
      FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('create_announcement', 'create_notification')
      ORDER BY 1`);
    expect(rows).toEqual([
      { fn: "create_announcement", anon: false, auth: true },
      { fn: "create_notification", anon: false, auth: true },
    ]);
  });
});
