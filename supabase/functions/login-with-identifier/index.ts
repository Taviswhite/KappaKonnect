// Edge Function: login with email, username, or phone.
// Deploy (pre-auth endpoint, so no JWT):
//   supabase functions deploy login-with-identifier --no-verify-jwt --project-ref <ref>
// Requires migration 20261025100600_login_identifier_hardening.sql.
// Optional secret: ALLOWED_ORIGINS (see ../_shared/cors.ts).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handleLogin, type Session } from "./handler.ts";
import { corsHeadersFor } from "../_shared/cors.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function countSince(column: "identifier_hash" | "ip_hash", value: string, sinceIso: string): Promise<number> {
  const { count, error } = await admin
    .from("login_attempt_audit")
    .select("id", { count: "exact", head: true })
    .eq(column, value)
    .gte("created_at", sinceIso);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

Deno.serve((req: Request) =>
  handleLogin(req, {
    corsHeaders: corsHeadersFor(req, Deno.env.get("ALLOWED_ORIGINS")),
    sha256Hex,
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    countRecentAttempts: async ({ identifierHash, ipHash, sinceIso }) => {
      const [byIdentifier, byIp] = await Promise.all([
        countSince("identifier_hash", identifierHash, sinceIso),
        ipHash ? countSince("ip_hash", ipHash, sinceIso) : Promise.resolve(0),
      ]);
      return { byIdentifier, byIp };
    },
    recordAttempt: async ({ identifierHash, ipHash, success }) => {
      const { error } = await admin
        .from("login_attempt_audit")
        .insert({ identifier_hash: identifierHash, ip_hash: ipHash, success });
      if (error) throw new Error(error.message);
      if (Math.random() < 0.01) await admin.rpc("prune_login_attempt_audit");
    },
    resolveEmail: async (identifier) => {
      const { data, error } = await admin.rpc("resolve_login_email", { _identifier: identifier });
      if (error) throw new Error(error.message);
      return typeof data === "string" && data ? data : null;
    },
    passwordGrant: async (email, password) => {
      const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (res.status >= 500) throw new Error(`auth service returned ${res.status}`);
      if (!res.ok) return null;
      const body = await res.json();
      return body?.access_token ? (body as Session) : null;
    },
    log: (m) => console.error(m),
  }),
);
