export interface Config { hook_secret: string; vapid_public: string | null; vapid_private: string | null }
export interface Delivery {
  subscription: { id: string; endpoint: string; p256dh: string; auth: string };
  payload: { id: string; title: string; body: string; link: string | null };
}
export interface PushDeps {
  getConfig: () => Promise<Config>;
  createKeys: () => { publicKey: string; privateKey: string };
  saveKeys: (keys: { publicKey: string; privateKey: string }) => Promise<void>;
  /** What to send for these notifications, after each person's choices. */
  load: (ids: string[]) => Promise<Delivery[]>;
  /** Returns the push service's HTTP status. */
  send: (delivery: Delivery, config: Config) => Promise<number>;
  forget: (subscriptionIds: string[]) => Promise<void>;
  log: (message: string) => void;
}

const UUID = /^[0-9a-f-]{36}$/;

function sameSecret(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % Math.max(1, b.length));
  return diff === 0;
}

// Called by the database only. Nothing here is reachable without its secret.
export async function handlePush(req: Request, deps: PushDeps): Promise<Response> {
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  const config = await deps.getConfig();
  const secret = req.headers.get("x-push-secret") ?? "";
  if (!config.hook_secret || !sameSecret(secret, config.hook_secret)) return reply(401, { error: "Unauthorized" });

  const body = await req.json().catch(() => null) as { ids?: unknown; setup?: unknown } | null;
  if (body?.setup === true) {
    // Changing the keys would silently disconnect every device.
    if (!config.vapid_public) await deps.saveKeys(deps.createKeys());
    return reply(200, { ready: true });
  }
  const ids = Array.isArray(body?.ids) ? body.ids.filter((id): id is string => typeof id === "string" && UUID.test(id)).slice(0, 2000) : [];
  if (!ids.length) return reply(400, { error: "No notifications" });
  if (!config.vapid_public || !config.vapid_private) return reply(503, { error: "Not set up" });

  const deliveries = await deps.load(ids);
  const gone: string[] = [];
  let sent = 0;
  for (let i = 0; i < deliveries.length; i += 25) {
    await Promise.all(deliveries.slice(i, i + 25).map(async (d) => {
      try {
        const status = await deps.send(d, config);
        if (status === 404 || status === 410) gone.push(d.subscription.id);
        else if (status >= 200 && status < 300) sent++;
        else deps.log(`push service answered ${status}`);
      } catch {
        deps.log("push service unreachable");
      }
    }));
  }
  if (gone.length) await deps.forget(gone);
  return reply(200, { sent, removed: gone.length });
}
