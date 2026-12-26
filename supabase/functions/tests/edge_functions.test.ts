import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { handleDeleteAccount } from "../delete-account/handler";
import {
  GENERIC_ERROR,
  handleLogin,
  MAX_ATTEMPTS_PER_IDENTIFIER,
  MAX_ATTEMPTS_PER_IP,
  MIN_FAILURE_MS,
  RATE_LIMITED_ERROR,
  UNAVAILABLE_ERROR,
  type LoginDeps,
} from "../login-with-identifier/handler";
import { corsHeadersFor } from "../_shared/cors";
import { handlePush, type PushDeps } from "../send-push/handler";

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://fn.test", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("delete-account handler", () => {
  const deps = (overrides: Partial<Parameters<typeof handleDeleteAccount>[1]> = {}) => ({
    corsHeaders: {},
    getUserIdFromToken: vi.fn(async (t: string) => (t === "good-token" ? "user-1" : null)),
    eraseData: vi.fn(async () => ({ error: null, files: [{ bucket: "avatars", name: "p.png" }] })),
    removeFiles: vi.fn(async () => ({ error: null })),
    deleteAuthUser: vi.fn(async () => ({ error: null })),
    ...overrides,
  });

  it("deletes only the account identified by the token, ignoring the body", async () => {
    const d = deps();
    const res = await handleDeleteAccount(post({ user_id: "victim" }, { Authorization: "Bearer good-token" }), d);
    expect(res.status).toBe(200);
    expect(d.eraseData).toHaveBeenCalledExactlyOnceWith("user-1");
    expect(d.removeFiles).toHaveBeenCalledExactlyOnceWith([{ bucket: "avatars", name: "p.png" }]);
    expect(d.deleteAuthUser).toHaveBeenCalledExactlyOnceWith("user-1");
  });

  it("keeps the account when records or files could not be removed, so it can be tried again", async () => {
    for (const failing of [{ eraseData: vi.fn(async () => ({ error: "down" })) }, { removeFiles: vi.fn(async () => ({ error: "down" })) }]) {
      const d = deps(failing);
      expect((await handleDeleteAccount(post({}, { Authorization: "Bearer good-token" }), d)).status).toBe(500);
      expect(d.deleteAuthUser).not.toHaveBeenCalled();
    }
  });

  it("tells a platform owner to hand over first", async () => {
    const d = deps({ eraseData: vi.fn(async () => ({ error: null, blocked: "platform_owner" })) });
    const res = await handleDeleteAccount(post({}, { Authorization: "Bearer good-token" }), d);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/platform owner/);
    expect(d.removeFiles).not.toHaveBeenCalled();
    expect(d.deleteAuthUser).not.toHaveBeenCalled();
  });

  it("rejects missing, malformed and invalid tokens without deleting", async () => {
    for (const headers of [{}, { Authorization: "good-token" }, { Authorization: "Bearer bad" }]) {
      const d = deps();
      const res = await handleDeleteAccount(post({}, headers), d);
      expect(res.status).toBe(401);
      expect(d.deleteAuthUser).not.toHaveBeenCalled();
    }
  });

  it("returns a safe message when deletion fails (e.g. retention migration not applied)", async () => {
    const d = deps({ deleteAuthUser: vi.fn(async () => ({ error: 'null value in column "sender_id" violates not-null' })) });
    const res = await handleDeleteAccount(post({}, { Authorization: "Bearer good-token" }), d);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).not.toMatch(/sender_id|null value/);
  });

  it("treats a repeat attempt with a token for a deleted user as unauthenticated", async () => {
    const d = deps({ getUserIdFromToken: vi.fn(async () => null) });
    const res = await handleDeleteAccount(post({}, { Authorization: "Bearer good-token" }), d);
    expect(res.status).toBe(401);
  });

  it("rejects non-POST methods", async () => {
    const res = await handleDeleteAccount(new Request("https://fn.test", { method: "GET" }), deps());
    expect(res.status).toBe(405);
  });
});

describe("login-with-identifier handler", () => {
  const sha = async (s: string) => createHash("sha256").update(s).digest("hex");
  const session = { access_token: "at", refresh_token: "rt", expires_in: 3600, token_type: "bearer", user: { id: "u" } };

  const makeDeps = (overrides: Partial<LoginDeps> = {}) => {
    let clock = 0;
    const deps: LoginDeps & { slept: number[]; recorded: Array<{ success: boolean; ipHash: string | null }> } = {
      corsHeaders: {},
      sha256Hex: sha,
      now: () => clock,
      sleep: async (ms) => {
        deps.slept.push(ms);
        clock += ms;
      },
      countRecentAttempts: vi.fn(async () => ({ byIdentifier: 0, byIp: 0 })),
      recordAttempt: vi.fn(async (a) => {
        deps.recorded.push({ success: a.success, ipHash: a.ipHash });
      }),
      resolveEmail: vi.fn(async (id: string) => (id.toLowerCase() === "jordan smith" ? "jordan@example.test" : null)),
      passwordGrant: vi.fn(async (_email: string, password: string) => (password === "correct horse" ? session : null)),
      slept: [],
      recorded: [],
      ...overrides,
    };
    return deps;
  };

  it("logs in with a username and returns only session fields", async () => {
    const deps = makeDeps();
    const res = await handleLogin(post({ identifier: "  Jordan   Smith ", password: "correct horse" }), deps);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.access_token).toBe("at");
    expect(deps.passwordGrant).toHaveBeenCalledWith("jordan@example.test", "correct horse");
    expect(deps.recorded).toEqual([{ success: true, ipHash: null }]);
  });

  it("passes emails through lower-cased without a database lookup", async () => {
    const deps = makeDeps();
    await handleLogin(post({ identifier: "Jordan@Example.TEST", password: "correct horse" }), deps);
    expect(deps.resolveEmail).not.toHaveBeenCalled();
    expect(deps.passwordGrant).toHaveBeenCalledWith("jordan@example.test", "correct horse");
  });

  it("gives unknown identifiers and wrong passwords the same response and minimum duration", async () => {
    const unknown = makeDeps();
    const wrong = makeDeps();
    const a = await handleLogin(post({ identifier: "Nobody", password: "x" }), unknown);
    const b = await handleLogin(post({ identifier: "Jordan Smith", password: "wrong" }), wrong);
    expect([a.status, b.status]).toEqual([401, 401]);
    expect((await a.json()).error).toBe(GENERIC_ERROR);
    expect((await b.json()).error).toBe(GENERIC_ERROR);
    expect(unknown.now()).toBeGreaterThanOrEqual(MIN_FAILURE_MS);
    expect(wrong.now()).toBeGreaterThanOrEqual(MIN_FAILURE_MS);
    expect(unknown.passwordGrant).not.toHaveBeenCalled();
  });

  it("passes wildcard characters to the exact-match resolver untouched (no pattern search)", async () => {
    const deps = makeDeps();
    const res = await handleLogin(post({ identifier: "J%", password: "x" }), deps);
    expect(res.status).toBe(401);
    expect(deps.resolveEmail).toHaveBeenCalledWith("J%");
  });

  it("rejects malformed input", async () => {
    for (const body of ["not json", { identifier: 1, password: "x" }, { identifier: "a" }, { identifier: "", password: "x" },
      { identifier: "x".repeat(255), password: "x" }, { identifier: "a", password: "p".repeat(257) }]) {
      const deps = makeDeps();
      const res = await handleLogin(post(body), deps);
      expect(res.status).toBe(400);
      expect(deps.passwordGrant).not.toHaveBeenCalled();
    }
  });

  it("rate-limits by identifier and by IP, hashing the IP", async () => {
    const byId = makeDeps({ countRecentAttempts: vi.fn(async () => ({ byIdentifier: MAX_ATTEMPTS_PER_IDENTIFIER, byIp: 0 })) });
    const r1 = await handleLogin(post({ identifier: "Jordan Smith", password: "correct horse" }), byId);
    expect(r1.status).toBe(429);
    expect((await r1.json()).error).toBe(RATE_LIMITED_ERROR);
    expect(byId.passwordGrant).not.toHaveBeenCalled();

    const byIp = makeDeps({ countRecentAttempts: vi.fn(async () => ({ byIdentifier: 0, byIp: MAX_ATTEMPTS_PER_IP })) });
    const r2 = await handleLogin(post({ identifier: "Jordan Smith", password: "x" }, { "x-forwarded-for": "203.0.113.9, 10.0.0.1" }), byIp);
    expect(r2.status).toBe(429);
    const query = (byIp.countRecentAttempts as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(query.ipHash).toBe(await sha("ip:203.0.113.9"));
    expect(JSON.stringify(query)).not.toContain("203.0.113.9");
  });

  it("fails closed when the rate limiter cannot be read", async () => {
    const deps = makeDeps({ countRecentAttempts: vi.fn(async () => { throw new Error("relation does not exist"); }) });
    const res = await handleLogin(post({ identifier: "Jordan Smith", password: "correct horse" }), deps);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe(UNAVAILABLE_ERROR);
    expect(deps.passwordGrant).not.toHaveBeenCalled();
  });

  it("does not leak internal error details", async () => {
    const deps = makeDeps({ resolveEmail: vi.fn(async () => { throw new Error("permission denied for function"); }) });
    const res = await handleLogin(post({ identifier: "Jordan Smith", password: "x" }), deps);
    const text = await res.text();
    expect(text).not.toMatch(/permission|function/);
  });

  it("still returns the login result if recording the attempt fails", async () => {
    const deps = makeDeps({ recordAttempt: vi.fn(async () => { throw new Error("insert failed"); }) });
    const res = await handleLogin(post({ identifier: "Jordan Smith", password: "correct horse" }), deps);
    expect(res.status).toBe(200);
  });
});

describe("CORS allowlist", () => {
  const req = (origin?: string) => new Request("https://fn.test", { headers: origin ? { Origin: origin } : {} });

  it("never falls back to a wildcard when no allowlist is configured", () => {
    expect(corsHeadersFor(req("https://evil.test"), undefined)["Access-Control-Allow-Origin"]).toBeUndefined();
  });

  it("falls back to the baked-in default allowlist (prod + Capacitor + local dev) when unconfigured", () => {
    expect(corsHeadersFor(req("https://kappakonnect.vercel.app"), undefined)["Access-Control-Allow-Origin"]).toBe(
      "https://kappakonnect.vercel.app",
    );
    expect(corsHeadersFor(req("capacitor://localhost"), undefined)["Access-Control-Allow-Origin"]).toBe(
      "capacitor://localhost",
    );
    expect(corsHeadersFor(req("https://localhost"), undefined)["Access-Control-Allow-Origin"]).toBe(
      "https://localhost",
    );
  });

  it("echoes only allowlisted origins", () => {
    const env = "https://kappakonnect.example, capacitor://localhost/";
    expect(corsHeadersFor(req("capacitor://localhost"), env)["Access-Control-Allow-Origin"]).toBe("capacitor://localhost");
    expect(corsHeadersFor(req("https://evil.test"), env)["Access-Control-Allow-Origin"]).toBeUndefined();
  });
});

describe("send-push handler", () => {
  const id = "11111111-1111-1111-1111-111111111111";
  const delivery = (n: string) => ({ subscription: { id: n, endpoint: "e", p256dh: "p", auth: "a" }, payload: { id, title: "t", body: "b", link: null } });
  const deps = (over: Partial<PushDeps> = {}): PushDeps => ({
    getConfig: vi.fn(async () => ({ hook_secret: "s3cret", vapid_public: "pub", vapid_private: "priv" })),
    createKeys: vi.fn(() => ({ publicKey: "new", privateKey: "new" })),
    saveKeys: vi.fn(async () => undefined),
    load: vi.fn(async () => [delivery("ok"), delivery("gone"), delivery("down")]),
    send: vi.fn(async (d) => { if (d.subscription.id === "down") throw new Error("x"); return d.subscription.id === "gone" ? 410 : 201; }),
    forget: vi.fn(async () => undefined),
    log: vi.fn(),
    ...over,
  });
  const key = { "x-push-secret": "s3cret" };

  it("does nothing without the database's secret", async () => {
    for (const headers of [{}, { "x-push-secret": "" }, { "x-push-secret": "s3creT" }, { "x-push-secret": "s3cret1" }]) {
      const d = deps();
      expect((await handlePush(post({ ids: [id] }, headers), d)).status).toBe(401);
      expect(d.load).not.toHaveBeenCalled();
    }
    expect((await handlePush(post({ ids: [id] }, { "x-push-secret": "" }), deps({ getConfig: async () => ({ hook_secret: "", vapid_public: "p", vapid_private: "p" }) }))).status).toBe(401);
  });

  it("delivers, forgets dead devices and survives one failing", async () => {
    const d = deps();
    const res = await handlePush(post({ ids: [id, "junk"] }, key), d);
    expect(await res.json()).toEqual({ sent: 1, removed: 1 });
    expect(d.load).toHaveBeenCalledWith([id]);
    expect(d.forget).toHaveBeenCalledWith(["gone"]);
  });

  it("creates keys once and never replaces them", async () => {
    const d = deps();
    await handlePush(post({ setup: true }, key), d);
    expect(d.saveKeys).not.toHaveBeenCalled();
    const fresh = deps({ getConfig: async () => ({ hook_secret: "s3cret", vapid_public: null, vapid_private: null }) });
    expect(await (await handlePush(post({ setup: true }, key), fresh)).json()).toEqual({ ready: true });
    expect(fresh.saveKeys).toHaveBeenCalledOnce();
  });
});
