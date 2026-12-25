// Edge Function: sends phone notifications. verify_jwt is off because the
// caller is the database, which proves itself with the secret in push_config.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import webpush from "npm:web-push@3.6.7";
import { handlePush, type Config, type Delivery } from "./handler.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const PREFERENCE: Record<string, string> = { announcement: "announcements_enabled", event: "events_enabled", task: "tasks_enabled", member: "members_enabled" };

async function load(ids: string[]): Promise<Delivery[]> {
  const { data: rows, error } = await admin.from("notifications").select("id, user_id, title, message, type, link").in("id", ids);
  if (error) throw new Error("notifications");
  const users = [...new Set(rows.map((r) => r.user_id))];
  const [subs, prefs] = await Promise.all([
    admin.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", users),
    admin.from("notification_preferences").select("*").in("user_id", users),
  ]);
  if (subs.error || prefs.error) throw new Error("subscriptions");
  return rows.flatMap((n) => {
    const choice = prefs.data.find((p) => p.user_id === n.user_id);
    if (choice && choice[PREFERENCE[n.type]] === false) return [];
    return subs.data.filter((s) => s.user_id === n.user_id)
      .map((s) => ({ subscription: s, payload: { id: n.id, title: n.title, body: n.message.slice(0, 500), link: n.link } }));
  });
}

Deno.serve((req: Request) =>
  handlePush(req, {
    getConfig: async () => {
      const { data, error } = await admin.from("push_config").select("hook_secret, vapid_public, vapid_private").single();
      if (error) throw new Error("push_config");
      return data as Config;
    },
    createKeys: () => webpush.generateVAPIDKeys(),
    saveKeys: async (k) => {
      const { error } = await admin.from("push_config").update({ vapid_public: k.publicKey, vapid_private: k.privateKey }).is("vapid_public", null).eq("id", true);
      if (error) throw new Error("push_config");
    },
    load,
    send: async (d, c) => {
      try {
        const res = await webpush.sendNotification(
          { endpoint: d.subscription.endpoint, keys: { p256dh: d.subscription.p256dh, auth: d.subscription.auth } },
          JSON.stringify(d.payload),
          { TTL: 86400, timeout: 10000, vapidDetails: { subject: "https://kappakonnect.vercel.app", publicKey: c.vapid_public!, privateKey: c.vapid_private! } },
        );
        return res.statusCode;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status) return status;
        throw e;
      }
    },
    forget: async (ids) => { await admin.from("push_subscriptions").delete().in("id", ids); },
    log: (m) => console.error(m),
  }).catch(() => new Response(JSON.stringify({ error: "Failed" }), { status: 500 })),
);
