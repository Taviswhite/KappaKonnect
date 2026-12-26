// Edge Function: self-service account deletion (verify_jwt = true).
// Needs erase_account_data from the reports_blocks_deletion migration.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { handleDeleteAccount } from "./handler.ts";
import { corsHeadersFor } from "../_shared/cors.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

Deno.serve((req: Request) =>
  handleDeleteAccount(req, {
    corsHeaders: corsHeadersFor(req, Deno.env.get("ALLOWED_ORIGINS")),
    getUserIdFromToken: async (token) => {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data?.user ? null : data.user.id;
    },
    eraseData: async (userId) => {
      const { data, error } = await admin.rpc("erase_account_data", { _user_id: userId });
      return { error: error?.message ?? null, blocked: data?.blocked, files: data?.files };
    },
    removeFiles: async (files) => {
      for (const bucket of new Set(files.map((f) => f.bucket))) {
        const names = files.filter((f) => f.bucket === bucket).map((f) => f.name);
        for (let i = 0; i < names.length; i += 500) {
          const { error } = await admin.storage.from(bucket).remove(names.slice(i, i + 500));
          if (error) return { error: error.message };
        }
      }
      return { error: null };
    },
    deleteAuthUser: async (userId) => {
      const { error } = await admin.auth.admin.deleteUser(userId);
      return { error: error ? error.message : null };
    },
    log: (m) => console.error(m),
  }),
);
