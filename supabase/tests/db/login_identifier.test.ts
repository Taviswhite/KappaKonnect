import { beforeAll, describe, expect, it } from "vitest";
import { createDb, expectDenied, type Db } from "./harness";

describe("SEC-6 resolve_login_email", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createDb();
    await db.createUser({ fullName: "Jordan Smith", email: "jordan@example.test", phone: "(555) 123-4567" });
    await db.createUser({ fullName: "Jordan Smithers", email: "smithers@example.test" });
    await db.createUser({ fullName: "Alex Twin", email: "twin1@example.test", phone: "+1 555 999 0000" });
    await db.createUser({ fullName: "alex twin", email: "twin2@example.test", phone: "555-999-0000" });
  });

  const resolve = async (identifier: string) => {
    await db.asService();
    const { rows } = await db.query<{ email: string | null }>("SELECT public.resolve_login_email($1) AS email", [identifier]);
    return rows[0].email;
  };

  it("resolves an exact, case-insensitive name", async () => {
    expect(await resolve("  jordan smith ")).toBe("jordan@example.test");
  });

  it("treats % and _ literally (no wildcard matching)", async () => {
    expect(await resolve("Jordan%")).toBeNull();
    expect(await resolve("J_rdan Smith")).toBeNull();
    expect(await resolve("%")).toBeNull();
  });

  it("resolves a phone number in any common format", async () => {
    expect(await resolve("555.123.4567")).toBe("jordan@example.test");
    expect(await resolve("+1 (555) 123-4567")).toBe("jordan@example.test");
  });

  it("returns nothing when a name or phone matches more than one account", async () => {
    expect(await resolve("Alex Twin")).toBeNull();
    expect(await resolve("5559990000")).toBeNull();
  });

  it("returns nothing for unknown, empty or oversized input", async () => {
    expect(await resolve("Nobody Here")).toBeNull();
    expect(await resolve("   ")).toBeNull();
    expect(await resolve("x".repeat(300))).toBeNull();
  });

  it("cannot be called by signed-in or anonymous users", async () => {
    const someone = await db.createUser();
    await db.asUser(someone);
    await expectDenied(db.query("SELECT public.resolve_login_email('Jordan Smith')"), /permission denied/);
    await db.asAnon();
    await expectDenied(db.query("SELECT public.resolve_login_email('Jordan Smith')"), /permission denied/);
  });

  it("keeps login_attempt_audit invisible to API roles", async () => {
    await db.asService();
    await db.query("INSERT INTO public.login_attempt_audit (identifier_hash, ip_hash, success) VALUES ('h', 'i', false)");
    const someone = await db.createUser();
    await db.asUser(someone);
    await expectDenied(db.query("SELECT 1 FROM public.login_attempt_audit"), /permission denied/);
    await db.asAnon();
    await expectDenied(
      db.query("INSERT INTO public.login_attempt_audit (identifier_hash) VALUES ('flood')"),
      /permission denied/,
    );
  });

  it("prunes old attempts for the service role only", async () => {
    await db.asSuperuser();
    await db.query("INSERT INTO public.login_attempt_audit (identifier_hash, created_at) VALUES ('old', now() - interval '60 days')");
    await db.asService();
    const { rows } = await db.query<{ n: number }>("SELECT public.prune_login_attempt_audit() AS n");
    expect(rows[0].n).toBeGreaterThanOrEqual(1);
  });
});
