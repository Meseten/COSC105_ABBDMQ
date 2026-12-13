/* coci offline app shell: caches the kitchen pages and build assets, then
   falls back to /offline when a route was never visited. */
const CACHE = "coci-5d201f4092";
const BUILD_ASSETS = ["/_next/static/B3-eSl4ke8qfvjYlEHVUd/_buildManifest.js","/_next/static/B3-eSl4ke8qfvjYlEHVUd/_ssgManifest.js","/_next/static/chunks/1255-b84741b894bb9354.js","/_next/static/chunks/1745-57040bb467da63ad.js","/_next/static/chunks/2013-58cb80e2f51b12df.js","/_next/static/chunks/2275.8f9fdcb26e77db47.js","/_next/static/chunks/2619-3c9e02e22d10480a.js","/_next/static/chunks/2663-a36f9a9ffa75ee28.js","/_next/static/chunks/3126-ffd18b2dde7b969f.js","/_next/static/chunks/3698-4d5b6cec99595221.js","/_next/static/chunks/44530001-52f98cf123bdd5d5.js","/_next/static/chunks/4876-40fb12601ecfb094.js","/_next/static/chunks/4bd1b696-f785427dddbba9fb.js","/_next/static/chunks/661-3248ead3a4bb7dae.js","/_next/static/chunks/8280-c3f2f1ed59f71079.js","/_next/static/chunks/8781-b4b31d36f2005bc8.js","/_next/static/chunks/9554-c627086bfc2e6d12.js","/_next/static/chunks/9609-dcbc05752ba7c63c.js","/_next/static/chunks/app/_not-found/page-af16699f3e567c81.js","/_next/static/chunks/app/api/assistant/route-af16699f3e567c81.js","/_next/static/chunks/app/api/client-error/route-af16699f3e567c81.js","/_next/static/chunks/app/api/csp-report/route-af16699f3e567c81.js","/_next/static/chunks/app/api/health/route-af16699f3e567c81.js","/_next/static/chunks/app/api/plan/route-af16699f3e567c81.js","/_next/static/chunks/app/api/push/notify/route-af16699f3e567c81.js","/_next/static/chunks/app/api/push/subscribe/route-af16699f3e567c81.js","/_next/static/chunks/app/api/recipes/import/route-af16699f3e567c81.js","/_next/static/chunks/app/assistant/loading-caaddaaae6b78916.js","/_next/static/chunks/app/assistant/page-6fc94e28249072a6.js","/_next/static/chunks/app/auth/callback/page-10f273546b146a5d.js","/_next/static/chunks/app/community/[id]/loading-caaddaaae6b78916.js","/_next/static/chunks/app/community/[id]/opengraph-image/route-af16699f3e567c81.js","/_next/static/chunks/app/community/[id]/page-624baaa2165309bc.js","/_next/static/chunks/app/community/chat/loading-caaddaaae6b78916.js","/_next/static/chunks/app/community/chat/page-ad4fb4895ddcc552.js","/_next/static/chunks/app/community/error-684ba52217eed084.js","/_next/static/chunks/app/community/loading-caaddaaae6b78916.js","/_next/static/chunks/app/community/page-d3cb7fe3189ae3f8.js","/_next/static/chunks/app/cooks/[id]/loading-caaddaaae6b78916.js","/_next/static/chunks/app/cooks/[id]/page-77867544c9d735eb.js","/_next/static/chunks/app/friends/loading-caaddaaae6b78916.js","/_next/static/chunks/app/friends/page-6b37668610175ecc.js","/_next/static/chunks/app/global-error-b4ac2a09f4c661ce.js","/_next/static/chunks/app/groceries/loading-caaddaaae6b78916.js","/_next/static/chunks/app/groceries/page-c64f0d50ce790ca6.js","/_next/static/chunks/app/guide/page-1fc36da3bb792acc.js","/_next/static/chunks/app/help/page-456b350a5761882d.js","/_next/static/chunks/app/layout-46cc988a3340922a.js","/_next/static/chunks/app/login/page-703c08439f36cd66.js","/_next/static/chunks/app/manifest.webmanifest/route-af16699f3e567c81.js","/_next/static/chunks/app/moderation/loading-caaddaaae6b78916.js","/_next/static/chunks/app/moderation/page-b633cb89444b07fa.js","/_next/static/chunks/app/not-found-1a564685cc47f966.js","/_next/static/chunks/app/notifications/loading-caaddaaae6b78916.js","/_next/static/chunks/app/notifications/page-3394191862a90f66.js","/_next/static/chunks/app/offline/page-2d6259c0ed50a223.js","/_next/static/chunks/app/page-60b57adb4bca0f23.js","/_next/static/chunks/app/pantry/error-1f5d705538162b81.js","/_next/static/chunks/app/pantry/loading-caaddaaae6b78916.js","/_next/static/chunks/app/pantry/page-603d5cd047b93b70.js","/_next/static/chunks/app/privacy/page-7c0225f1c83f4b5e.js","/_next/static/chunks/app/profile/error-4763e336688958d1.js","/_next/static/chunks/app/profile/loading-caaddaaae6b78916.js","/_next/static/chunks/app/profile/page-0316fa3bc1bc8761.js","/_next/static/chunks/app/recipes/[id]/loading-caaddaaae6b78916.js","/_next/static/chunks/app/recipes/[id]/page-f954214357d398cc.js","/_next/static/chunks/app/recipes/error-eae531e3c7c15cf7.js","/_next/static/chunks/app/recipes/loading-caaddaaae6b78916.js","/_next/static/chunks/app/recipes/page-240e165a3fdeb6e9.js","/_next/static/chunks/app/reset-password/page-3f4ab52bcf59fad3.js","/_next/static/chunks/app/robots.txt/route-af16699f3e567c81.js","/_next/static/chunks/app/saved/error-3d8dd6daec3edbff.js","/_next/static/chunks/app/saved/loading-caaddaaae6b78916.js","/_next/static/chunks/app/saved/page-447cf22097720b9b.js","/_next/static/chunks/app/search/loading-caaddaaae6b78916.js","/_next/static/chunks/app/search/page-5beb9c3b6876a14f.js","/_next/static/chunks/app/settings/loading-caaddaaae6b78916.js","/_next/static/chunks/app/settings/page-667fac03647cfeac.js","/_next/static/chunks/app/sitemap.xml/route-af16699f3e567c81.js","/_next/static/chunks/app/terms/page-9db72f67cce8bd82.js","/_next/static/chunks/framework-c58965a13b4aab6d.js","/_next/static/chunks/main-0d27d893eab1a4c6.js","/_next/static/chunks/main-app-3078b1c3e80edc9f.js","/_next/static/chunks/pages/_app-6c8c2371b16a04b8.js","/_next/static/chunks/pages/_error-94812ad32cad7365.js","/_next/static/chunks/polyfills-42372ed130431b0a.js","/_next/static/chunks/webpack-533029ee0dd1f028.js","/_next/static/css/7c5744cfb0fe43bb.css","/_next/static/media/287637279c44650d-s.woff2","/_next/static/media/7c309a1f4c99f6b1-s.woff2","/_next/static/media/9816a0e0ed309b6c-s.p.woff2","/_next/static/media/b387097da7407747-s.woff2","/_next/static/media/bc08e10e1c60a660-s.p.woff2","/_next/static/media/cb9f64d62d112b41-s.p.woff2","/_next/static/media/d57a24ec54448a8e-s.woff2"];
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
