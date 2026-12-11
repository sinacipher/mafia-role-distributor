const CACHE_VERSION = "rb-shell-v2";
const SHELL_CACHE = CACHE_VERSION + "-shell";
const PAGE_CACHE = CACHE_VERSION + "-pages";
const ASSET_CACHE = CACHE_VERSION + "-assets";
const MAX_CACHED_PAGES = 20;
const MAX_CACHED_ASSETS = 120;

async function trimCache(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const entries = await cache.keys();
  const excess = entries.slice(0, Math.max(0, entries.length - limit));
  await Promise.all(excess.map((request) => cache.delete(request)));
}

async function cacheSuccessfulResponse(cacheName, request, response, limit) {
  if (!response || !response.ok) return response;
  const cache = await caches.open(cacheName);
  await cache.put(request, response.clone());
  await trimCache(cacheName, limit);
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(["/offline.html", "/manifest.webmanifest", "/fox-icon.png"]))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("rb-") && ![SHELL_CACHE, PAGE_CACHE, ASSET_CACHE].includes(key))
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/api")) return;
    event.respondWith(
      fetch(request)
        .then((response) => cacheSuccessfulResponse(PAGE_CACHE, request, response, MAX_CACHED_PAGES))
        .catch(async () => (await caches.match(request)) || (await caches.match("/offline.html"))),
    );
    return;
  }

  const isImage = request.destination === "image" || url.pathname.startsWith("/_next/image");
  if (isImage) {
    // Revalidate artwork so newer admin uploads are not hidden behind stale service-worker copies.
    event.respondWith(
      fetch(request)
        .then((response) => cacheSuccessfulResponse(ASSET_CACHE, request, response, MAX_CACHED_ASSETS))
        .catch(async () => (await caches.match(request)) || Response.error()),
    );
    return;
  }

  const isVersionedAsset =
    url.pathname.startsWith("/_next/static/") ||
    request.destination === "font" ||
    request.destination === "style" ||
    request.destination === "script";

  if (!isVersionedAsset) return;
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) =>
        cacheSuccessfulResponse(ASSET_CACHE, request, response, MAX_CACHED_ASSETS),
      );
    }),
  );
});
