/* coci offline shell: caches public pages and assets, falls back to /offline. */
const CACHE = "coci-__BUILD_VERSION__";
const PRECACHE = [
  "/offline",
  "/manifest.webmanifest",
  "/favicon.png",
  "/",
  "/community",
  "/help",
  "/login",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

/* Only these pages may ever sit in the cache. Every signed-in screen
   (profile, kitchen, recipes, pantry, friends, settings, notifications)
   stays network-only, so a shared phone cannot serve the last cook's page. */
const PUBLIC_PAGES = ["/", "/community", "/help", "/login", "/offline"];

function isPublicPage(url) {
  const path = new URL(url).pathname.replace(/\/$/, "") || "/";
  return PUBLIC_PAGES.includes(path);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // One missing asset must not reject the whole install. Each URL lands
      // independently, so /offline and the shell still survive a bad export.
      .then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url))))
      // A first install takes over immediately; an update waits for the
      // "new version" prompt so a live page never swaps chunks underneath.
      .then(() => (self.registration.active ? undefined : self.skipWaiting())),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

/** Responses marked private or no-store belong to one session, never the shelf. */
function cacheable(response) {
  if (!response || !response.ok) return false;
  const control = (response.headers.get("cache-control") || "").toLowerCase();
  return !control.includes("no-store") && !control.includes("private");
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "coci:skip-waiting") {
    event.waitUntil(self.skipWaiting());
    return;
  }
  if (event.data?.type !== "coci:clear-cache") return;
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))),
  );
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "coci", {
      body: data.body || "Someone stirred the pot. Open your bell.",
      icon: "/icons/icon-192.png",
      badge: "/favicon.png",
      data: { url: data.url || "/notifications" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/notifications";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.includes(url)) return client.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});

function isSupabasePublicImage(url) {
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname.endsWith(".supabase.co") &&
      parsed.pathname.startsWith("/storage/v1/object/public/")
    );
  } catch {
    return false;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  // Public board photos and avatars are immutable and can be fetched from any
  // origin, so they get their own cache-first lane before the same-origin test.
  if (isSupabasePublicImage(request.url)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request)
            .then((response) => {
              if (cacheable(response)) {
                const copy = response.clone();
                void caches.open(CACHE).then((cache) => cache.put(request, copy));
              }
              return response;
            })
            .catch(() => hit),
      ),
    );
    return;
  }

  if (!request.url.startsWith(self.location.origin)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isPublicPage(request.url) && cacheable(response)) {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || caches.match("/offline")),
    );
    return;
  }

  if (["image", "style", "script", "font"].includes(request.destination)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (cacheable(response)) {
              const copy = response.clone();
              void caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
