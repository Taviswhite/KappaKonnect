// Edge Function: self-service account deletion (verify_jwt = true).
// Deploy only AFTER migration 20261025100400_account_deletion_retention.sql is
// applied; see handler.ts for the retention model.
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
    deleteAuthUser: async (userId) => {
      const { error } = await admin.auth.admin.deleteUser(userId);
      return { error: error ? error.message : null };
    },
    log: (m) => console.error(m),
  }),
);
