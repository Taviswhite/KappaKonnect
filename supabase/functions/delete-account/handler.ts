// Self-service account deletion. Pure request handler with injected
// dependencies so it can be unit-tested outside Deno.
//
// The caller's identity is derived only from their access token; the request
// body is ignored. Order: clear personal records the foreign keys would leave,
// remove files, then delete the sign-in. Every step can be repeated, so if one
// fails the person still has an account and can try again.

export interface StoredFile { bucket: string; name: string }

export interface DeleteAccountDeps {
  getUserIdFromToken: (token: string) => Promise<string | null>;
  /** Clears personal records and lists the files to remove. `blocked` means nothing was touched. */
  eraseData: (userId: string) => Promise<{ error: string | null; blocked?: string; files?: StoredFile[] }>;
  removeFiles: (files: StoredFile[]) => Promise<{ error: string | null }>;
  deleteAuthUser: (userId: string) => Promise<{ error: string | null }>;
  corsHeaders: Record<string, string>;
  log?: (message: string) => void;
}

const OWNER = "You run this platform. Make someone else a platform owner and remove yourself first.";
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
    const erased = await deps.eraseData(userId);
    if (erased.blocked) return json({ error: OWNER }, 409, cors);
    const error = erased.error
      ?? (erased.files?.length ? (await deps.removeFiles(erased.files)).error : null)
      ?? (await deps.deleteAuthUser(userId)).error;
    if (error) {
      log(`delete-account: failed: ${error}`);
      return json({ error: GENERIC_FAILURE }, 500, cors);
    }
  } catch (e) {
    log(`delete-account: unexpected error: ${e instanceof Error ? e.message : String(e)}`);
    return json({ error: GENERIC_FAILURE }, 500, cors);
  }

  return json({ ok: true }, 200, cors);
}
