/* Spenles service worker — static asset caching only.
 * Navigations (HTML) and API requests are intentionally not intercepted so
 * server-rendered, authenticated pages always fetch fresh data. Requests from
 * browser extensions (e.g. chrome-extension://) are never touched. */

const RUNTIME_CACHE = "spenles-runtime-v4";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (!["style", "script", "image", "font"].includes(request.destination)) {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(RUNTIME_CACHE);
      const cached = await cache.match(request).catch(() => undefined);

      const networkPromise = fetch(request)
        .then(async (response) => {
          if (response.ok) {
            await cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(() => undefined);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      return (await networkPromise) || Response.error();
    })(),
  );
});
