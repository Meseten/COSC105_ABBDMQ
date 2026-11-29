/* coci offline shell: caches public pages and assets, falls back to /offline. */
const CACHE = "coci-v3";
const PRECACHE = ["/offline", "/manifest.webmanifest", "/favicon.png"];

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
      .then((cache) => cache.addAll(PRECACHE).catch(() => undefined))
      .then(() => self.skipWaiting()),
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
  if (event.data?.type !== "coci:clear-cache") return;
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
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
