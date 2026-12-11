/* SPDX-License-Identifier: GPL-3.0-or-later. Scope is /backgammon/ only. */
// Release URL is generated with the manifest; keep the registration URL stable.
importScripts("./offline-manifest.js?v=97bf03cc42836ca1");
const PREFIX = "backgammon-assets-",
  CACHE = PREFIX + self.BG_CACHE_VERSION;
async function sha256(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, "0")).join("");
}
// Releases are frequent and change few files. Copy every file an earlier
// release saved whose bytes still match this manifest, so an update downloads
// only what changed and keeps the engine and opening book ready to use.
async function reuseSaved(cache, onReused) {
  const digests = {...self.BG_SHELL_DIGESTS, ...self.BG_ENGINE_DIGESTS, ...self.BG_BOOK_DIGESTS},
    reused = new Set(), entries = [];
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue;
    const earlier = await caches.open(name);
    for (const request of await earlier.keys()) {
      const path = new URL(request.url, location.origin).pathname;
      if (digests[path]) entries.push({earlier, request, path});
    }
  }
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < entries.length) {
      const {earlier, request, path} = entries[next++];
      if (reused.has(path)) continue;
      const saved = await earlier.match(request);
      const body = saved?.ok && await saved.arrayBuffer();
      if (!body || await sha256(body) !== digests[path] || reused.has(path)) continue;
      reused.add(path);
      await cache.put(path, new Response(body, {
        status: saved.status, statusText: saved.statusText, headers: saved.headers,
      }));
      onReused(path);
    }
  }));
  return reused;
}
async function cacheShell() {
  const cache = await caches.open(CACHE),
    shell = new Set(self.BG_SHELL),
    responses = new Map();
  let next = 0,
    completed = 0;
  async function progress() {
    const data = {type:"BACKGAMMON_DOWNLOAD", completed, total:self.BG_SHELL.length};
    const clients = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
    for (const client of clients)
      if (
        new URL(client.url).origin === location.origin &&
        new URL(client.url).pathname.startsWith("/backgammon/")
      )
        client.postMessage(data);
  }
  // WebKit can defer client enumeration during navigation. Progress delivery
  // must never block the installation it describes.
  progress().catch(() => {});
  const reused = await reuseSaved(cache, (path) => {
    if (!shell.has(path)) return;
    completed++;
    progress().catch(() => {});
  }).catch(() => new Set());
  const missing = self.BG_SHELL.filter((path) => !reused.has(path));
  completed = self.BG_SHELL.length - missing.length;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (next < missing.length) {
        const path = missing[next++];
        const response = await fetch(
          new Request(new URL(path, location.origin), { cache: "reload" }),
          {signal: AbortSignal.timeout(30000)},
        );
        if (!response.ok) throw new Error(`App file unavailable: ${path}`);
        // Buffer the body before counting a file; headers alone are not progress.
        responses.set(
          path,
          new Response(await response.arrayBuffer(), {
            status: response.status,
            headers: response.headers,
          }),
        );
        completed++;
        progress().catch(() => {});
      }
    }),
  );
  // Publish only after every download succeeds. A failed install never replaces
  // the active release; no game storage or other-family caches are touched.
  await Promise.all(
    [...responses].map(([path, response]) => cache.put(path, response)),
  );
}
async function engineWasSaved() {
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue;
    const earlier = await caches.open(name);
    const paths = new Set((await earlier.keys()).map((request) => new URL(request.url, location.origin).pathname));
    if (self.BG_ENGINE.every((path) => paths.has(path))) return true;
  }
  return false;
}
function removeOldCaches() {
  return caches
    .keys()
    .then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith(PREFIX) && k !== CACHE)
          .map((k) => caches.delete(k)),
      ),
    );
}
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const complete = await engineWasSaved();
    await cacheShell();
    // Replacing a release that works offline must not leave one that doesn't.
    // Only a changed engine downloads here; unchanged files were just copied.
    if (complete) await saveEngine();
  })());
});
// A downloaded release waits until the page-load gate asks to apply
// it, or the standalone recovery page explicitly refreshes it. Never claim a
// page running another release: the requesting page reloads after activation.
self.addEventListener("activate", (event) => {
  event.waitUntil(removeOldCaches());
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "BACKGAMMON_PREPARE_OFFLINE" && event.ports?.[0]) {
    const reply = value => event.ports[0].postMessage(value);
    event.waitUntil((async () => {
      const url = event.source?.url && new URL(event.source.url);
      if (!url || url.origin !== location.origin || !url.pathname.startsWith("/backgammon/")) {
        reply({status: "error", message: "Open Backgammon to download offline play."});
        return;
      }
      if (event.data.version !== self.BG_CACHE_VERSION) {
        reply({status: "error", message: "Refresh Backgammon before downloading offline play."});
        return;
      }
      const cache = await caches.open(CACHE);
      const shell = await Promise.all(self.BG_SHELL.map(path => cache.match(path)));
      if (!shell.every(Boolean)) await cacheShell();
      await saveEngine();
      reply({status: "ready", version: self.BG_CACHE_VERSION});
    })().catch(() => reply({status: "error", message: "Download didn’t finish. Stay online, keep Backgammon open and try again."})));
    return;
  }
  // Read-only: is this release's shell and engine already saved? Cache lookups
  // only; it never downloads or writes anything.
  if (event.data?.type === "BACKGAMMON_OFFLINE_STATUS" && event.ports?.[0]) {
    const sourceURL = event.source?.url && new URL(event.source.url);
    const reply = ready => event.ports[0].postMessage({type: "BACKGAMMON_OFFLINE_STATUS", ready});
    if (sourceURL?.origin !== location.origin || !sourceURL.pathname.startsWith("/backgammon/") || event.data.version !== self.BG_CACHE_VERSION)
      reply(false);
    else
      event.waitUntil(Promise.all([...self.BG_SHELL, ...self.BG_ENGINE].map(path => caches.match(path, {cacheName: CACHE})))
        .then(saved => reply(saved.every(Boolean)), () => reply(false)));
    return;
  }
  // Every page asks for the whole engine as soon as it opens, so playing the
  // computer never depends on a connection later.
  if (event.data?.type === "BACKGAMMON_SAVE_ENGINE") {
    const url = event.source?.url && new URL(event.source.url);
    if (url?.origin !== location.origin || !url.pathname.startsWith("/backgammon/")) return;
    event.waitUntil((async () => {
      let saved = false;
      try {
        await adoptFirstPage(event.source, event.data.version);
        await saveEngine();
        saved = true;
      } catch {}
      event.ports?.[0]?.postMessage({type: "BACKGAMMON_SAVE_ENGINE", saved});
    })());
    return;
  }
  if (event.data?.type === "BACKGAMMON_VERSION" && event.ports?.[0]) {
    const sourceURL = event.source?.url && new URL(event.source.url);
    if (sourceURL?.origin === location.origin && sourceURL.pathname.startsWith("/backgammon/"))
      event.ports[0].postMessage({type:"BACKGAMMON_VERSION", version:self.BG_CACHE_VERSION});
    return;
  }
  const automatic = event.data?.type === "BACKGAMMON_UPDATE";
  if (
    (!automatic && event.data?.type !== "BACKGAMMON_REFRESH") ||
    !event.ports?.[0]
  )
    return;
  const reply = (value) => event.ports[0].postMessage(value);
  event.waitUntil(
    (async () => {
      const source = event.source;
      const url = source?.url && new URL(source.url);
      if (
        !source?.id ||
        url.origin !== location.origin ||
        !(
          automatic
            ? /^\/backgammon\/(?:(?:play|trainer|solver|library|reports|controls)\/)?(?:index\.html)?$/
            : /^\/backgammon\/refresh\/(?:index\.html)?$/
        ).test(url.pathname)
      ) {
        reply({
          status: "error",
          message: "Open the Backgammon refresh page to update.",
        });
        return;
      }
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const others = clients.filter(
        (c) =>
          c.id !== source.id &&
          new URL(c.url).origin === location.origin &&
          new URL(c.url).pathname.startsWith("/backgammon/"),
      );
      if (others.length) {
        reply({
          status: "busy",
          message: automatic
            ? "Close your other Backgammon tabs or Home Screen windows, then retry. Their saved progress will be kept."
            : "Close the other Backgammon tabs or Home Screen windows, then try again. Keep this refresh page open.",
        });
        return;
      }
      if (automatic) {
        const client = clients.find((c) => c.id === source.id);
        const deadline = event.data.deadline;
        // The short-lived request is sent with modal input protection. Refuse
        // late delivery, a navigated/hidden caller, and first-time installs.
        if (
          !self.registration.active ||
          !self.registration.waiting ||
          !client ||
          client.url !== source.url ||
          client.visibilityState !== "visible" ||
          !Number.isFinite(deadline) ||
          deadline <= Date.now() ||
          deadline > Date.now() + 10000
        ) {
          reply({
            status: "deferred",
            message: "Update ready. Return to the hub to apply it safely.",
          });
          return;
        }
      } else {
        // addAll is atomic: a failed download leaves the working shell intact.
        // No IndexedDB, localStorage or other-family caches are touched.
        await cacheShell();
        await removeOldCaches();
      }
      await self.skipWaiting();
      reply({ status: "ready", version: self.BG_CACHE_VERSION });
    })().catch(() =>
      reply({
        status: "error",
        message:
          "The update could not be downloaded. Check your connection and try again. Your saved data is unchanged.",
      }),
    ),
  );
});
// Every engine and book file is checked against this release's digest before it
// is saved or served, so files can be used one by one as they arrive: GNUbg
// never waits for an engine it isn't running. `no-cache` revalidates, so bytes
// the browser already holds (a first visit's) are not downloaded again.
const downloads = new Map();
async function verifiedFile(key, digests, problem) {
  const cache = await caches.open(CACHE), saved = await cache.match(key);
  if (saved) return saved;
  if (!downloads.has(key)) downloads.set(key, (async () => {
    try {
      for (const mode of ["no-cache", "reload"]) {
        const response = await fetch(key, { cache: mode, signal: AbortSignal.timeout(180000) });
        if (!response.ok) throw new Error(`File unavailable: ${key}`);
        if (await sha256(await response.clone().arrayBuffer()) !== digests[key]) continue;
        await cache.put(key, response.clone());
        return response;
      }
      throw new Error(problem);
    } finally { downloads.delete(key); }
  })());
  return (await downloads.get(key)).clone();
}
const engineFile = (key) => verifiedFile(key, self.BG_ENGINE_DIGESTS,
  "Engine update detected. Close Backgammon tabs and reopen to update safely.");
const bookFile = (key) => verifiedFile(key, self.BG_BOOK_DIGESTS, "Opening book update pending.");
// GNUbg first: it is the computer player. The alternate evaluator follows.
async function saveEngine() {
  const later = (key) => key.includes("/puretd/");
  await Promise.all(self.BG_ENGINE.filter((key) => !later(key)).map(engineFile));
  await Promise.all(self.BG_ENGINE.filter(later).map(engineFile));
}
// A page that loaded before anything was installed isn't controlled, so its
// engine and late imports would still need the network. Adopt it only when it
// is the sole Backgammon page and runs exactly this release.
async function adoptFirstPage(source, version) {
  if (version !== self.BG_CACHE_VERSION || !source?.id) return;
  const open = (await self.clients.matchAll({type: "window", includeUncontrolled: true}))
    .filter((client) => new URL(client.url).pathname.startsWith("/backgammon/"));
  if (open.length === 1 && open[0].id === source.id) await self.clients.claim();
}
function fromRelease(response) {
  // CacheStorage owns offline reuse. A second, browser-managed response cache
  // can otherwise bypass this worker and mix old module imports with a new
  // entry script (notably WebKit when moving between tools after an update).
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
self.addEventListener("fetch", (event) => {
  const u = new URL(event.request.url);
  if (event.request.method !== "GET" || u.origin !== location.origin) return;
  // A standalone escape hatch must always be reachable through the network.
  if (u.pathname.startsWith("/backgammon/refresh/")) return;
  // Let the browser stream and seek replays directly using HTTP byte ranges.
  if (u.pathname.startsWith("/backgammon/vision/media/")) return;
  if (
    !u.pathname.startsWith("/backgammon/") &&
    !self.BG_SHELL.includes(u.pathname)
  )
    return;
  const key = u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname;
  if (self.BG_BOOK_DIGESTS?.[key]) {
    // Cache only the requested shard; never pull the whole book onto the hub.
    // A deployed update cannot mix new book values with an old active release.
    event.respondWith(bookFile(key).then(fromRelease).catch(error => new Response(error.message, { status: 503 })));
    return;
  }
  if (self.BG_ENGINE.includes(key)) {
    event.respondWith(
      engineFile(key)
        .then(fromRelease)
        .catch((error) => new Response(error.message, { status: 503 })),
    );
    return;
  }
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(key);
      return fromRelease(saved || (await fetch(event.request)));
    }).catch(() => new Response("This file isn’t saved offline. Reconnect and download offline play.", {
      status: 503, headers: {"Content-Type": "text/plain; charset=utf-8"},
    })),
  );
});
