/* coci offline app shell: caches the kitchen pages and build assets, then
   falls back to /offline when a route was never visited. */
const CACHE = "coci-__BUILD_VERSION__";
const BUILD_ASSETS = __BUILD_ASSETS__;
const PAGES = [
  "/offline",
  "/",
  "/saved",
  "/pantry",
  "/groceries",
  "/recipes",
  "/community",
  "/help",
  "/login",
];
const PRECACHE = [
  ...PAGES,
  "/manifest.webmanifest",
  "/favicon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  ...BUILD_ASSETS,
];

/* These are client-rendered shells. The cached HTML contains no account
   data; plans and pantry rows still come from localStorage/Supabase. Pages
   outside this list stay network-only and fall back to /offline. */
const APP_PAGES = new Set(PAGES);
/* Shells that may contain a signed-in cook's UI state are dropped on sign-out,
   while the public shell and immutable assets stay available offline. */
const SIGNED_IN_SHELLS = new Set(["/saved", "/pantry", "/groceries", "/recipes"]);

function isAppPage(url) {
  const path = new URL(url).pathname.replace(/\/$/, "") || "/";
  return APP_PAGES.has(path);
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

/** Asset responses marked private or no-store are not safe to reuse. */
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
    caches.keys().then(async (keys) => {
      for (const key of keys) {
        const cache = await caches.open(key);
        const requests = await cache.keys();
        await Promise.all(
          requests
            .filter((request) => SIGNED_IN_SHELLS.has(new URL(request.url).pathname))
            .map((request) => cache.delete(request)),
        );
      }
    }),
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
      tag: data.tag || "coci-bell",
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
            .catch(() => hit || Response.error()),
      ),
    );
    return;
  }

  if (!request.url.startsWith(self.location.origin)) return;

  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (isAppPage(request.url) && response.ok) {
            const copy = response.clone();
            await caches
              .open(CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const path = new URL(request.url).pathname;
          return (
            (await caches.match(request)) ||
            (await caches.match(path)) ||
            (await caches.match("/offline")) ||
            Response.error()
          );
        }),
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
