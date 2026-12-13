// CORS for browser and Capacitor clients.
//
// ALLOWED_ORIGINS is an optional comma-separated allowlist set as an Edge
// Function secret, e.g.
// "https://kappakonnect.vercel.app,capacitor://localhost,https://localhost".
// When set, it is used INSTEAD OF the default list below (not merged with
// it) — set it to override, not just add to, the defaults.
//
// When unset, the function falls back to DEFAULT_ALLOWED_ORIGINS, a fixed
// allowlist covering the known production deployments, Capacitor's two
// WebView origin conventions (iOS uses capacitor://localhost, Android uses
// https://localhost), and the local Vite dev server — never "*". CORS only
// constrains browsers: it is not an authentication boundary, and every
// function still authenticates on its own regardless of Origin.
export const DEFAULT_ALLOWED_ORIGINS = [
  "https://kappakonnect.vercel.app",
  "https://kappakonnectdemo.vercel.app",
  "capacitor://localhost",
  "https://localhost",
  "http://localhost:8080",
];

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
  const allowed = parseAllowedOrigins(allowedOriginsEnv) ?? DEFAULT_ALLOWED_ORIGINS;

  const origin = req.headers.get("Origin");
  if (origin && allowed.includes(origin)) {
    return { ...BASE_HEADERS, "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  }
  return { ...BASE_HEADERS, Vary: "Origin" };
}
