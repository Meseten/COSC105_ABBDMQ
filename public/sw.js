/* coci offline app shell: caches the kitchen pages and build assets, then
   falls back to /offline when a route was never visited. */
const CACHE = "coci-ffaedf373e";
const BUILD_ASSETS = ["/_next/static/1kwzs_Fhw6S1c5pTVQdq_/_buildManifest.js","/_next/static/1kwzs_Fhw6S1c5pTVQdq_/_ssgManifest.js","/_next/static/chunks/1255-b84741b894bb9354.js","/_next/static/chunks/2013-58cb80e2f51b12df.js","/_next/static/chunks/2275.8f9fdcb26e77db47.js","/_next/static/chunks/2619-3c9e02e22d10480a.js","/_next/static/chunks/2663-a36f9a9ffa75ee28.js","/_next/static/chunks/3126-ffd18b2dde7b969f.js","/_next/static/chunks/3698-a58ae0a84ed356f3.js","/_next/static/chunks/44530001-52f98cf123bdd5d5.js","/_next/static/chunks/4876-40fb12601ecfb094.js","/_next/static/chunks/4bd1b696-f785427dddbba9fb.js","/_next/static/chunks/5909-7bdc613db3a63d96.js","/_next/static/chunks/8280-c3f2f1ed59f71079.js","/_next/static/chunks/8781-b4b31d36f2005bc8.js","/_next/static/chunks/9554-ce2d24c710d279d7.js","/_next/static/chunks/app/_not-found/page-505b89bf1506f943.js","/_next/static/chunks/app/api/assistant/route-505b89bf1506f943.js","/_next/static/chunks/app/api/client-error/route-505b89bf1506f943.js","/_next/static/chunks/app/api/csp-report/route-505b89bf1506f943.js","/_next/static/chunks/app/api/health/route-505b89bf1506f943.js","/_next/static/chunks/app/api/plan/route-505b89bf1506f943.js","/_next/static/chunks/app/api/push/notify/route-505b89bf1506f943.js","/_next/static/chunks/app/api/push/subscribe/route-505b89bf1506f943.js","/_next/static/chunks/app/api/recipes/import/route-505b89bf1506f943.js","/_next/static/chunks/app/assistant/page-0eefa4068c15b477.js","/_next/static/chunks/app/auth/callback/page-10f273546b146a5d.js","/_next/static/chunks/app/community/[id]/opengraph-image/route-505b89bf1506f943.js","/_next/static/chunks/app/community/[id]/page-8620d31825e0c71c.js","/_next/static/chunks/app/community/chat/page-535f35954277d161.js","/_next/static/chunks/app/community/error-cf42c85416ffaf7e.js","/_next/static/chunks/app/community/loading-505b89bf1506f943.js","/_next/static/chunks/app/community/page-0e454cac9a0dd5e0.js","/_next/static/chunks/app/cooks/[id]/page-45769451bdec7a62.js","/_next/static/chunks/app/friends/page-01fff6ca410b4eaa.js","/_next/static/chunks/app/global-error-b4ac2a09f4c661ce.js","/_next/static/chunks/app/groceries/page-b897aea0fed54996.js","/_next/static/chunks/app/guide/page-1fc36da3bb792acc.js","/_next/static/chunks/app/help/page-456b350a5761882d.js","/_next/static/chunks/app/layout-713bea8695ffb137.js","/_next/static/chunks/app/login/page-6641bff20dab50eb.js","/_next/static/chunks/app/manifest.webmanifest/route-505b89bf1506f943.js","/_next/static/chunks/app/moderation/page-960c9b8631ec72bd.js","/_next/static/chunks/app/not-found-1a564685cc47f966.js","/_next/static/chunks/app/notifications/page-ca0789e9f71e80cf.js","/_next/static/chunks/app/offline/page-2d6259c0ed50a223.js","/_next/static/chunks/app/page-294a2f8fff76da62.js","/_next/static/chunks/app/pantry/error-ee4f6abfbb63731f.js","/_next/static/chunks/app/pantry/loading-505b89bf1506f943.js","/_next/static/chunks/app/pantry/page-6e15f517197ca03b.js","/_next/static/chunks/app/privacy/page-7c0225f1c83f4b5e.js","/_next/static/chunks/app/profile/error-5dadef16c9da7750.js","/_next/static/chunks/app/profile/loading-505b89bf1506f943.js","/_next/static/chunks/app/profile/page-7f79070c9d3f93a8.js","/_next/static/chunks/app/recipes/[id]/page-91e4d6aece18675e.js","/_next/static/chunks/app/recipes/error-a0b79b8daa771953.js","/_next/static/chunks/app/recipes/loading-505b89bf1506f943.js","/_next/static/chunks/app/recipes/page-85fe80bfd26f284d.js","/_next/static/chunks/app/reset-password/page-7aa9fac05fdeb103.js","/_next/static/chunks/app/robots.txt/route-505b89bf1506f943.js","/_next/static/chunks/app/saved/error-2829fca70487705c.js","/_next/static/chunks/app/saved/loading-505b89bf1506f943.js","/_next/static/chunks/app/saved/page-5c8552eda61e43bc.js","/_next/static/chunks/app/search/page-5beb9c3b6876a14f.js","/_next/static/chunks/app/settings/page-c17b50f83704fcf5.js","/_next/static/chunks/app/sitemap.xml/route-505b89bf1506f943.js","/_next/static/chunks/app/terms/page-9db72f67cce8bd82.js","/_next/static/chunks/framework-c58965a13b4aab6d.js","/_next/static/chunks/main-0d27d893eab1a4c6.js","/_next/static/chunks/main-app-3078b1c3e80edc9f.js","/_next/static/chunks/pages/_app-6c8c2371b16a04b8.js","/_next/static/chunks/pages/_error-94812ad32cad7365.js","/_next/static/chunks/polyfills-42372ed130431b0a.js","/_next/static/chunks/webpack-533029ee0dd1f028.js","/_next/static/css/360358862d8c48e7.css","/_next/static/media/287637279c44650d-s.woff2","/_next/static/media/7c309a1f4c99f6b1-s.woff2","/_next/static/media/9816a0e0ed309b6c-s.p.woff2","/_next/static/media/b387097da7407747-s.woff2","/_next/static/media/bc08e10e1c60a660-s.p.woff2","/_next/static/media/cb9f64d62d112b41-s.p.woff2","/_next/static/media/d57a24ec54448a8e-s.woff2"];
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
