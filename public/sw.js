/* The Next Home Edit — minimal offline shell.
 *
 * No stale-data traps:
 * - Navigations are network-first; the cached shell is only an offline
 *   fallback (the app then shows its device mirror + offline banner).
 * - API calls and cross-origin requests (Supabase) are never cached.
 * - Only immutable hashed build assets are cache-first; other static
 *   files are stale-while-revalidate.
 * Bump VERSION to drop every cache on the next activate.
 */
const VERSION = "v1";
const STATIC_CACHE = `home-edit-static-${VERSION}`;
const SHELL_CACHE = `home-edit-shell-${VERSION}`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/icons/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== SHELL_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Cross-origin (Supabase, photos, maps) and API: network only.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Cache only the app shell entry, only when it succeeded.
          if (response.ok && url.pathname === "/") {
            const copy = response.clone();
            void caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(async () => {
          if (url.pathname === "/") {
            const shell = await caches.match("/");
            if (shell) return shell;
          }
          const offline = await caches.match(OFFLINE_URL);
          if (offline) return offline;
          return new Response("Offline", {
            status: 503,
            headers: { "Content-Type": "text/plain" },
          });
        }),
    );
    return;
  }

  const isHashedAsset = url.pathname.startsWith("/_next/static/");
  const isStaticFile =
    isHashedAsset ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:css|js|woff2?|png|jpe?g|svg|webp|ico)$/.test(url.pathname);
  if (!isStaticFile) return; // everything else: network only

  if (isHashedAsset) {
    // Immutable, content-hashed: cache-first is safe.
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              void caches
                .open(STATIC_CACHE)
                .then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  // Other static files: serve cache, refresh in the background.
  event.respondWith(
    caches.open(STATIC_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response.ok) void cache.put(request, response.clone());
          return response;
        })
        .catch(() => cached);
      return cached ?? network;
    }),
  );
});
