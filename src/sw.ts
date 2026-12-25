/// <reference lib="webworker" />
import { ExpirationPlugin } from "workbox-expiration";
import { precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { NetworkFirst } from "workbox-strategies";

declare const self: ServiceWorkerGlobalScope;

// Take over at once: waiting for every window to close left phones on old
// versions for days.
self.addEventListener("install", () => void self.skipWaiting());
self.addEventListener("activate", (event) => {
  // Older versions kept copies of members' data here, whoever was signed in.
  event.waitUntil(Promise.all([caches.delete("supabase-cache"), self.clients.claim()]));
});

// Pages come from the network first, so a new release shows on the next open.
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(
  ({ request }) => request.mode === "navigate",
  new NetworkFirst({ cacheName: "pages-cache", networkTimeoutSeconds: 5, plugins: [new ExpirationPlugin({ maxEntries: 20 })] }),
);

self.addEventListener("push", (event) => {
  const n = (event.data?.json() ?? {}) as { id?: string; title?: string; body?: string; link?: string | null };
  event.waitUntil(self.registration.showNotification(n.title ?? "KappaKonnect", {
    body: n.body,
    tag: n.id,
    icon: "/web-app-manifest-192x192.png",
    badge: "/favicon-96x96.png",
    data: { link: n.link },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = String(event.notification.data?.link ?? "");
  const target = /^\/[^/]/.test(link) || /^https:\/\//i.test(link) ? new URL(link, self.location.origin) : new URL("/notifications", self.location.origin);
  event.waitUntil((async () => {
    if (target.origin === self.location.origin) {
      const [open] = await self.clients.matchAll({ type: "window" });
      if (open) {
        await open.focus();
        await open.navigate(target.href);
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
