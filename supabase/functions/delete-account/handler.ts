// Self-service account deletion. Pure request handler with injected
// dependencies so it can be unit-tested outside Deno.
//
// The caller's identity is derived only from their access token; the request
// body is ignored. Deleting the auth user is a single atomic operation: with
// migration 20261025100400 applied, foreign keys anonymise rows owned by others
// (DMs, audit log, events, tasks) instead of the function deleting them. If
// that migration is missing, deletion fails as a whole and nothing changes.

export interface DeleteAccountDeps {
  getUserIdFromToken: (token: string) => Promise<string | null>;
  deleteAuthUser: (userId: string) => Promise<{ error: string | null }>;
  corsHeaders: Record<string, string>;
  log?: (message: string) => void;
}

const GENERIC_FAILURE = "Failed to delete account. Please contact an admin.";

function json(body: unknown, status: number, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

export async function handleDeleteAccount(req: Request, deps: DeleteAccountDeps): Promise<Response> {
  const { corsHeaders: cors, log = () => {} } = deps;

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);

  const authHeader = req.headers.get("Authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  if (!match) return json({ error: "Not authenticated" }, 401, cors);

  let userId: string | null;
  try {
    userId = await deps.getUserIdFromToken(match[1]);
  } catch {
    userId = null;
  }
  if (!userId) return json({ error: "Not authenticated" }, 401, cors);

  try {
    const { error } = await deps.deleteAuthUser(userId);
    if (error) {
      log(`delete-account: deleteUser failed: ${error}`);
      return json({ error: GENERIC_FAILURE }, 500, cors);
    }
  } catch (e) {
    log(`delete-account: unexpected error: ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: GENERIC_FAILURE }, 500, cors);
  }

  return json({ ok: true }, 200, cors);
}
