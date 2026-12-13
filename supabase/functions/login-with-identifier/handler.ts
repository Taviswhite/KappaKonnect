// Login with email, username (full name) or phone number. Pure request handler
// with injected dependencies so it can be unit-tested outside Deno.
//
// Pre-authentication endpoint (deployed with verify_jwt = false). Security
// properties:
// * Identifier resolution happens in the database (resolve_login_email) using
//   exact matching; ambiguous matches resolve to nothing.
// * Attempts are rate-limited per identifier and per client IP, both stored
//   only as SHA-256 hashes. If the limiter cannot be consulted, the request is
//   refused (fail closed).
// * Every failure returns the same message and takes at least MIN_FAILURE_MS,
//   so responses do not reveal whether an identifier exists.
// * Passwords are only ever forwarded to GoTrue; nothing sensitive is logged.

export const GENERIC_ERROR = "Invalid login credentials. Please check your email, username, or phone number.";
export const RATE_LIMITED_ERROR = "Too many login attempts. Please try again later.";
export const UNAVAILABLE_ERROR = "Sign-in is temporarily unavailable. Please try again shortly.";

export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const MAX_ATTEMPTS_PER_IDENTIFIER = 10;
export const MAX_ATTEMPTS_PER_IP = 50;
export const MIN_FAILURE_MS = 700;
export const MAX_IDENTIFIER_LENGTH = 254;
export const MAX_PASSWORD_LENGTH = 256;

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  token_type?: string;
  user?: unknown;
}

export interface LoginDeps {
  corsHeaders: Record<string, string>;
  sha256Hex: (input: string) => Promise<string>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  countRecentAttempts: (q: { identifierHash: string; ipHash: string | null; sinceIso: string }) => Promise<{
    byIdentifier: number;
    byIp: number;
  }>;
  recordAttempt: (a: { identifierHash: string; ipHash: string | null; success: boolean }) => Promise<void>;
  resolveEmail: (identifier: string) => Promise<string | null>;
  passwordGrant: (email: string, password: string) => Promise<Session | null>;
  log?: (message: string) => void;
}

export function normalizeIdentifier(raw: string): string {
  return raw.normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function clientIp(req: Request): string | null {
  const forwarded = req.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || req.headers.get("x-real-ip") || null;
}

function json(body: unknown, status: number, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function handleLogin(req: Request, deps: LoginDeps): Promise<Response> {
  const cors = deps.corsHeaders;
  const log = deps.log ?? (() => {});

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);

  const started = deps.now();
  const fail = async (status = 401, message = GENERIC_ERROR) => {
    const elapsed = deps.now() - started;
    if (elapsed < MIN_FAILURE_MS) await deps.sleep(MIN_FAILURE_MS - elapsed);
    return json({ error: message }, status, cors);
  };

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail(400);
  }
  const { identifier, password } = (body ?? {}) as { identifier?: unknown; password?: unknown };
  if (typeof identifier !== "string" || typeof password !== "string") return fail(400);

  const normalized = normalizeIdentifier(identifier);
  if (!normalized || normalized.length > MAX_IDENTIFIER_LENGTH || !password || password.length > MAX_PASSWORD_LENGTH) {
    return fail(400);
  }

  const identifierHash = await deps.sha256Hex(`id:${normalized.toLowerCase()}`);
  const ip = clientIp(req);
  const ipHash = ip ? await deps.sha256Hex(`ip:${ip}`) : null;

  let counts: { byIdentifier: number; byIp: number };
  try {
    counts = await deps.countRecentAttempts({
      identifierHash,
      ipHash,
      sinceIso: new Date(deps.now() - RATE_LIMIT_WINDOW_MS).toISOString(),
    });
  } catch (e) {
    log(`login-with-identifier: rate limiter unavailable: ${e instanceof Error ? e.message : String(e)}`);
    return fail(503, UNAVAILABLE_ERROR);
  }
  if (counts.byIdentifier >= MAX_ATTEMPTS_PER_IDENTIFIER || counts.byIp >= MAX_ATTEMPTS_PER_IP) {
    return fail(429, RATE_LIMITED_ERROR);
  }

  const record = async (success: boolean) => {
    try {
      await deps.recordAttempt({ identifierHash, ipHash, success });
    } catch (e) {
      log(`login-with-identifier: could not record attempt: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  let email: string | null;
  try {
    email = normalized.includes("@") ? normalized.toLowerCase() : await deps.resolveEmail(normalized);
  } catch (e) {
    log(`login-with-identifier: resolve failed: ${e instanceof Error ? e.message : String(e)}`);
    return fail(503, UNAVAILABLE_ERROR);
  }

  if (!email) {
    await record(false);
    return fail();
  }

  let session: Session | null;
  try {
    session = await deps.passwordGrant(email, password);
  } catch (e) {
    log(`login-with-identifier: auth request failed: ${e instanceof Error ? e.message : String(e)}`);
    return fail(503, UNAVAILABLE_ERROR);
  }

  await record(!!session);
  if (!session) return fail();

  return json(
    {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
      expires_at: session.expires_at,
      token_type: session.token_type,
      user: session.user,
    },
    200,
    cors,
  );
}
