const cacheName = "trip-explorer-3";
const files = [
  "./",
  "index.html",
  "planner.html",
  "itinerary.css",
  "itinerary.mjs",
  "app.js",
  "model.mjs",
  "cities.mjs",
  "vietnam.json",
  "styles.css",
  "postcard.svg",
  "stamps.svg",
  "nunito-latin-wght-normal.woff2",
  "nunito-vietnamese-wght-normal.woff2",
  "../../shared/app.css",
  "../../shared/tokens.css",
];
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(files))),
);
self.addEventListener("fetch", (e) => {
  if (!files.some((f) => new URL(f, self.location).href === e.request.url))
    return;
  e.respondWith(
    fetch(e.request)
      .then(async (r) => {
        if (r.ok) {
          const c = await caches.open(cacheName);
          await c.put(e.request, r.clone());
        }
        return r;
      })
      .catch(() => caches.open(cacheName).then((c) => c.match(e.request))),
  );
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("trip-explorer-") && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);
