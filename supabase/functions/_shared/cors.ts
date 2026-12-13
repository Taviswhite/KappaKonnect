// CORS for browser and Capacitor clients.
//
// ALLOWED_ORIGINS is a comma-separated allowlist set as an Edge Function
// secret, e.g. "https://kappakonnect.vercel.app,capacitor://localhost,https://localhost".
// When unset, the function falls back to "*" so existing deployments keep
// working; set it in production. CORS only constrains browsers: it is not an
// authentication boundary, and every function still authenticates on its own.

const BASE_HEADERS = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function parseAllowedOrigins(raw: string | undefined | null): string[] | null {
  if (!raw || !raw.trim()) return null;
  return raw
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function corsHeadersFor(req: Request, allowedOriginsEnv: string | undefined | null): Record<string, string> {
  const allowed = parseAllowedOrigins(allowedOriginsEnv);
  if (!allowed) return { ...BASE_HEADERS, "Access-Control-Allow-Origin": "*" };

  const origin = req.headers.get("Origin");
  if (origin && allowed.includes(origin)) {
    return { ...BASE_HEADERS, "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  }
  return { ...BASE_HEADERS, Vary: "Origin" };
}
