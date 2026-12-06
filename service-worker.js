const CACHE_NAME = "tamilan-careers-shell-v2";
const OFFLINE_URL = "/offline.html";
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(["/", OFFLINE_URL, "/manifest.json", "/assets/app-icon.svg"]);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(request)) || (await caches.match(OFFLINE_URL));
      }
    })());
    return;
  }
  if (url.pathname === "/manifest.json" || url.pathname === "/assets/app-icon.svg") {
    event.respondWith((async () => (await caches.match(request)) || fetch(request))());
  }
});

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data?.text?.() || "" }; }
  const title = String(payload.title || "TAMILAN CAREERS").slice(0, 80);
  const body = String(payload.body || "You have a new community notification.").slice(0, 180);
  const target = (() => {
    try {
      const candidate = new URL(payload.url || "/messages.html", self.location.origin);
      return candidate.origin === self.location.origin ? candidate.href : self.location.origin + "/messages.html";
    } catch { return self.location.origin + "/messages.html"; }
  })();
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/assets/app-icon.svg",
    badge: "/assets/app-icon.svg",
    tag: String(payload.tag || "tc-community-notification").slice(0, 80),
    data: { url: target },
    renotify: false
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = (() => {
    try {
      const candidate = new URL(event.notification.data?.url || "/messages.html", self.location.origin);
      return candidate.origin === self.location.origin ? candidate.href : self.location.origin + "/messages.html";
    } catch { return self.location.origin + "/messages.html"; }
  })();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(target);
        return client.focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});
