import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { isNative } from "@/lib/site";

/**
 * install: an iPhone allows notifications only once the site is on the Home Screen.
 * blocked: turned off in the device's settings, which a page cannot change.
 */
export type PushState = "unsupported" | "install" | "blocked" | "off" | "on";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function toKeyBytes(key: string): Uint8Array<ArrayBuffer> {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

async function save(subscription: PushSubscription) {
  const { keys } = subscription.toJSON();
  const { error } = await supabase.rpc("save_push_subscription", { _endpoint: subscription.endpoint, _p256dh: keys?.p256dh ?? "", _auth: keys?.auth ?? "" });
  if (error) throw new Error("Could not turn on notifications");
}

async function readState(): Promise<PushState> {
  if (!supported()) return isIos() && !isNative() ? "install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const subscription = Notification.permission === "granted" ? await current() : null;
  if (!subscription) return "off";
  // Moves this device to whoever is signed in now.
  await save(subscription);
  return "on";
}

/** Must run straight from a tap, or the browser refuses to ask. */
async function turnOn() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked in this device's settings");
  const [registration, { data: key, error }] = await Promise.all([navigator.serviceWorker.ready, supabase.rpc("get_push_public_key")]);
  if (error || !key) throw new Error("Could not turn on notifications");
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  await save(await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKeyBytes(key) }));
}

/** Also called on sign-out, so the next person on this device gets none of it. */
export async function turnOffPush() {
  if (!supported()) return;
  const subscription = await current();
  if (!subscription) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe();
}

export function usePush() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["push-state", user?.id];
  const { data: state } = useQuery({ queryKey, queryFn: readState, enabled: !!user, staleTime: Infinity });
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  return {
    state,
    turnOn: () => turnOn().finally(refresh),
    turnOff: () => turnOffPush().finally(refresh),
  };
}
