import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash, webcrypto } from "node:crypto";
import { runInNewContext } from "node:vm";

function harness() {
  const paths = ["loader.js", "engine.wasm", "engine.data"].map(
    (name) => `/backgammon/engine/vendor/${name}`,
  );
  const handlers = {},
    saved = new Map(),
    deleted = [];
  const shellRequests = [],
    clients = [];
  let activated = 0, claims = 0;
  let fetches = 0,
    online = true;
  const store = (entries) => ({
    match: async (key) => entries.get(typeof key === "string" ? key : new URL(key.url).pathname)?.clone(),
    put: async (key, response) => entries.set(key, response.clone()),
    keys: async () => [...entries.keys()].map((key) => ({ url: `https://site.example${key}` })),
    addAll: async (requests) => {
      if (!online) throw new Error("Offline");
      shellRequests.push(...requests);
    },
  });
  // The current release's cache, and the one an earlier release left behind.
  const cache = store(saved), earlier = new Map(), earlierCache = store(earlier);
  const self = {
    BG_CACHE_VERSION: "test",
    BG_SHELL: ["/backgammon/play/index.html", "/backgammon/styles.css"],
    BG_ENGINE: paths,
    BG_ENGINE_DIGESTS: Object.fromEntries(
      paths.map((path) => [
        path,
        createHash("sha256").update(path).digest("hex"),
      ]),
    ),
    addEventListener: (name, listener) => (handlers[name] = listener),
    clients: { claim: async () => claims++, matchAll: async () => clients.map(c => ({postMessage() {}, ...c})) },
    registration: { active: {}, waiting: {} },
    skipWaiting: async () => activated++,
  };
  runInNewContext(readFileSync(new URL("../sw.js", import.meta.url), "utf8"), {
    self,
    importScripts() {},
    URL,
    Response,
    Request,
    Headers,
    AbortSignal,
    Uint8Array,
    crypto: webcrypto,
    location: { origin: "https://site.example" },
    caches: {
      open: async (name) => (name === "backgammon-assets-old" ? earlierCache : cache),
      keys: async () => [
        "backgammon-assets-old",
        "backgammon-assets-test",
        "other-family-cache",
      ],
      delete: async (key) => deleted.push(key),
    },
    fetch: async (path) => {
      fetches++;
      if (!online) throw new Error("Offline");
      if (typeof path !== "string") shellRequests.push(path);
      return new Response(
        typeof path === "string" ? path : new URL(path.url).pathname,
      );
    },
  });
  return {
    self,
    paths,
    saved,
    earlier,
    deleted,
    shellRequests,
    clients,
    activated: () => activated,
    claims: () => claims,
    handlers,
    fetches: () => fetches,
    offline: () => (online = false),
    async refresh(url = "https://site.example/backgammon/refresh/") {
      let result, pending;
      handlers.message({
        data: { type: "BACKGAMMON_REFRESH" },
        source: { id: "refresh", url },
        ports: [{ postMessage: (value) => (result = value) }],
        waitUntil: (promise) => (pending = promise),
      });
      await pending;
      return result;
    },
    async update(
      source = {
        id: "hub",
        url: "https://site.example/backgammon/",
      },
      deadline = Date.now() + 5000,
    ) {
      let result, pending;
      handlers.message({
        data: { type: "BACKGAMMON_UPDATE", deadline },
        source,
        ports: [{ postMessage: (value) => (result = value) }],
        waitUntil: (promise) => (pending = promise),
      });
      await pending;
      return result;
    },
    request(path = paths[0]) {
      let result;
      handlers.fetch({
        request: { url: `https://site.example${path}`, method: "GET" },
        respondWith: (response) => (result = response),
      });
      return result;
    },
  };
}

test("an engine file is verified, saved and served without waiting for the others", async () => {
  const h = harness();
  const response = await h.request();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.deepEqual([...h.saved.keys()], [h.paths[0]]);
  assert.equal(h.fetches(), 1);
  for (const path of h.paths) await h.request(path);
  assert.equal(h.fetches(), 3);
  h.offline();
  for (const path of h.paths)
    assert.equal(await (await h.request(path)).text(), path);
  assert.equal(h.fetches(), 3);
});

test("engine cache is rechecked after a previous download when a browser evicts a file", async () => {
  const h = harness();
  assert.equal((await h.request()).status, 200);
  h.saved.delete(h.paths[0]);
  assert.equal((await h.request()).status, 200);
  assert.equal(h.fetches(), 2);
});

test("every page has the whole engine saved in the background, without extra downloads", async () => {
  const h = harness(), wait = [];
  const save = (url) => h.handlers.message({ data: { type: "BACKGAMMON_SAVE_ENGINE" },
    source: { id: "page", url }, waitUntil: (promise) => wait.push(promise) });
  save("https://other.example/backgammon/play/");
  save("https://site.example/poker/");
  assert.equal(wait.length, 0);
  save("https://site.example/backgammon/play/");
  save("https://site.example/backgammon/play/");
  await Promise.all(wait);
  assert.equal(h.saved.size, 3);
  assert.equal(h.fetches(), 3, "concurrent requests share each download");
  assert.equal(h.activated(), 0);
  h.offline();
  for (const path of h.paths) assert.equal((await h.request(path)).status, 200);
});

test("saving reports success or failure, and adopts only a lone first page of the same release", async () => {
  const h = harness(), url = "https://site.example/backgammon/play/";
  const save = async (version = "test") => {
    let reply, pending;
    h.handlers.message({ data: { type: "BACKGAMMON_SAVE_ENGINE", version }, source: { id: "page", url },
      ports: [{ postMessage: (data) => (reply = data) }], waitUntil: (promise) => (pending = promise) });
    await pending;
    return reply.saved;
  };
  h.clients.push({ id: "page", url }, { id: "poker", url: "https://site.example/poker/" });
  assert.equal(await save("older"), true);
  assert.equal(h.claims(), 0);
  await save();
  assert.equal(h.claims(), 1);
  h.clients.push({ id: "other", url });
  await save();
  assert.equal(h.claims(), 1);
  h.saved.delete(h.paths[0]);
  h.offline();
  assert.equal(await save(), false);
});

test("a release that worked offline is replaced only once the next one has its engine", async () => {
  const install = (h) => {
    let pending;
    h.handlers.install({ waitUntil: (promise) => (pending = promise) });
    return pending;
  };
  const partial = harness();
  partial.earlier.set(partial.paths[0], new Response("old engine"));
  await install(partial);
  assert.ok(partial.paths.every((path) => !partial.saved.has(path)), "an incomplete engine never delays an update");
  const complete = harness();
  for (const path of complete.paths) complete.earlier.set(path, new Response("old engine"));
  await install(complete);
  for (const path of complete.paths) assert.equal(await complete.saved.get(path).clone().text(), path);
  const broken = harness();
  for (const path of broken.paths) broken.earlier.set(path, new Response("old engine"));
  broken.self.BG_ENGINE_DIGESTS[broken.paths[0]] = "not published yet";
  await assert.rejects(install(broken));
  assert.deepEqual(broken.deleted, [], "the working release stays");
});

test("app responses prevent a second HTTP cache bypassing the active offline release", async () => {
  const h = harness();
  h.saved.set(
    "/backgammon/styles.css",
    new Response("current-style", {
      headers: { "Cache-Control": "public, max-age=86400" },
    }),
  );
  const cached = await h.request("/backgammon/styles.css");
  assert.equal(cached.headers.get("Cache-Control"), "no-store");
  assert.equal(await cached.text(), "current-style");
  const network = await h.request("/backgammon/uncached.mjs");
  assert.equal(network.headers.get("Cache-Control"), "no-store");
  assert.equal(await network.text(), "/backgammon/uncached.mjs");
});

test("every manifest-listed shared dependency is served offline, including typography and chrome", async () => {
  const h = harness();
  for (const path of ["/shared/tokens.css", "/shared/app.css", "/shared/hub-art.css", "/shared/icons.svg", "/shared/tabs.js"]) {
    h.self.BG_SHELL.push(path);
    h.saved.set(path, new Response(path));
  }
  h.offline();
  for (const path of h.self.BG_SHELL.filter(p => p.startsWith("/shared/")))
    assert.equal(await (await h.request(path + "?bgv=test")).text(), path);
  assert.equal(h.request("/shared/other-app.js"), undefined);
  assert.equal(h.fetches(), 0);
});

test("uncached update checks return an unavailable response offline instead of rejecting the worker event", async () => {
  const h = harness();
  h.offline();
  const response = await h.request("/backgammon/sw.js?update-check=test");
  assert.equal(response.status, 503);
});

test("explicit offline preparation caches the engine and shell without activation or data removal", async () => {
  const h = harness();
  let reply, pending;
  const prepare = (url, version = "test") => {
    h.handlers.message({
      data: {type: "BACKGAMMON_PREPARE_OFFLINE", version},
      source: {id: "hub", url},
      ports: [{postMessage: data => { reply = data; }}],
      waitUntil: promise => { pending = promise; },
    });
    return pending;
  };
  await prepare("https://other.example/backgammon/");
  assert.equal(reply.status, "error");
  assert.equal(h.fetches(), 0);
  await prepare("https://site.example/backgammon/", "older-page");
  assert.equal(reply.status, "error");
  assert.equal(h.fetches(), 0);
  await prepare("https://site.example/backgammon/");
  assert.equal(reply.status, "ready");
  assert.equal(h.saved.size, 5);
  assert.equal(h.activated(), 0);
  assert.deepEqual(h.deleted, []);
  h.offline();
  await prepare("https://site.example/backgammon/");
  assert.equal(reply.status, "ready");
});

test("install bypasses the HTTP cache for every shell file without forcing activation", async () => {
  const h = harness();
  let pending;
  h.handlers.install({ waitUntil: (promise) => (pending = promise) });
  await pending;
  assert.equal(h.shellRequests.length, 2);
  for (const request of h.shellRequests) assert.equal(request.cache, "reload");
  assert.equal(h.activated(), 0);
});

test("explicit refresh updates only Backgammon files and leaves other families alone", async () => {
  const h = harness();
  h.clients.push(
    { id: "refresh", url: "https://site.example/backgammon/refresh/" },
    { id: "poker", url: "https://site.example/poker/play/" },
  );
  assert.equal((await h.refresh()).status, "ready");
  assert.equal(h.activated(), 1);
  assert.deepEqual(h.deleted, ["backgammon-assets-old"]);
  assert.equal(h.shellRequests.length, 2);
  assert.equal(h.request("/backgammon/refresh/"), undefined);
});

test("refresh cannot interrupt another open Backgammon page or accept an unrelated caller", async () => {
  const h = harness();
  h.clients.push({ id: "game", url: "https://site.example/backgammon/play/" });
  assert.equal((await h.refresh()).status, "busy");
  assert.equal(
    (await h.refresh("https://site.example/backgammon/play/")).status,
    "error",
  );
  assert.equal(
    (await h.refresh("https://other.example/backgammon/refresh/")).status,
    "error",
  );
  assert.equal(h.activated(), 0);
  assert.deepEqual(h.deleted, []);
  assert.equal(h.shellRequests.length, 0);
});

test("a failed manual download keeps the working cache and does not activate the update", async () => {
  const h = harness();
  h.offline();
  assert.equal((await h.refresh()).status, "error");
  assert.equal(h.activated(), 0);
  assert.deepEqual(h.deleted, []);
});

test("automatic activation uses the installed shell without downloading again or deleting data", async () => {
  const h = harness();
  h.clients.push({
    id: "hub",
    url: "https://site.example/backgammon/",
    visibilityState: "visible",
  });
  h.offline(); // The full new shell was already installed.
  assert.equal((await h.update()).status, "ready");
  assert.equal(h.activated(), 1);
  assert.deepEqual(h.deleted, []);
  assert.equal(h.shellRequests.length, 0);
});

test("automatic activation refuses other windows, navigated/hidden clients and expired requests", async () => {
  const h = harness();
  const hub = {
    id: "hub",
    url: "https://site.example/backgammon/",
    visibilityState: "visible",
  };
  h.clients.push(hub, {
    id: "game",
    url: "https://site.example/backgammon/play/",
  });
  assert.equal((await h.update()).status, "busy");
  h.clients.pop();
  assert.equal((await h.update(undefined, Date.now() - 1)).status, "deferred");
  assert.equal((await h.update(undefined, Infinity)).status, "deferred");
  assert.equal(
    (await h.update(undefined, Date.now() + 60000)).status,
    "deferred",
  );
  hub.visibilityState = "hidden";
  assert.equal((await h.update()).status, "deferred");
  hub.visibilityState = "visible";
  hub.url += "play/";
  assert.equal((await h.update()).status, "deferred");
  assert.equal(
    (await h.update({ id: "hub", url: "https://other.example/backgammon/" }))
      .status,
    "error",
  );
  assert.equal(
    (await h.update({ id: "hub", url: "https://site.example/poker/" })).status,
    "error",
  );
  assert.equal(h.activated(), 0);
  assert.deepEqual(h.deleted, []);
});

test("first-time installations do not force activation through the update protocol", async () => {
  const h = harness();
  h.clients.push({
    id: "hub",
    url: "https://site.example/backgammon/",
    visibilityState: "visible",
  });
  h.self.registration.active = null;
  assert.equal((await h.update()).status, "deferred");
  assert.equal(h.activated(), 0);
});

test("an incompatible engine update is rejected without caching partial assets and can retry", async () => {
  const h = harness(),
    path = h.paths[2],
    expected = h.self.BG_ENGINE_DIGESTS[path];
  h.self.BG_ENGINE_DIGESTS[path] = "wrong-version";
  const response = await h.request(path);
  assert.equal(response.status, 503);
  assert.match(await response.text(), /update detected/);
  assert.equal(h.saved.size, 0);
  h.self.BG_ENGINE_DIGESTS[path] = expected;
  assert.equal((await h.request(path)).status, 200);
  assert.equal(h.saved.size, 1);
});

test("service-worker activation leaves other families and the current cache intact", async () => {
  const h = harness();
  let completed;
  h.handlers.activate({ waitUntil: (promise) => (completed = promise) });
  await completed;
  assert.deepEqual(h.deleted, ["backgammon-assets-old"]);
});

test("opening book caches only the requested verified shard, works offline, and refuses mixed releases", async () => {
  const h = harness(), path = "/backgammon/engine/opening-book-data/index.json";
  h.self.BG_BOOK_DIGESTS = { [path]: createHash("sha256").update(path).digest("hex") };
  const result = await h.request(path);
  assert.equal(result.status, 200);
  assert.equal(h.fetches(), 1, "no engine or other reply shards downloaded");
  assert.equal(h.saved.size, 1);
  h.offline();
  assert.equal(await (await h.request(path)).text(), path);
  const stale = harness();
  stale.self.BG_BOOK_DIGESTS = { [path]: "wrong-release" };
  assert.equal((await stale.request(path)).status, 503);
  assert.equal(stale.saved.size, 0);
});

test('install progress reports completed files and never waits for a window to enumerate', async () => {
  const h=harness(), messages=[];
  h.clients.push({id:'page',url:'https://site.example/backgammon/',postMessage:m=>messages.push(m)});
  let pending;
  h.handlers.install({waitUntil:p=>pending=p});await pending;
  assert.deepEqual(messages.map(m=>m.completed),[0,1,2]);
  assert.ok(messages.every(m=>m.total===2 && m.type==='BACKGAMMON_DOWNLOAD'));
  const stalled=harness();
  stalled.self.clients.matchAll=()=>new Promise(()=>{});
  stalled.handlers.install({waitUntil:p=>pending=p});
  await pending;
  assert.equal(stalled.saved.size,2,'WebKit client-enumeration delay cannot stall shell installation');
});

test('worker release probe is read-only, scoped and available after activation', () => {
  const h=harness();let reply;
  const probe=url=>h.handlers.message({data:{type:'BACKGAMMON_VERSION'},source:{id:'page',url},ports:[{postMessage:m=>reply=m}]});
  probe('https://other.example/backgammon/');assert.equal(reply,undefined);
  probe('https://site.example/poker/');assert.equal(reply,undefined);
  h.self.registration.waiting=null;
  probe('https://site.example/backgammon/play/');
  assert.equal(reply.version,'test');assert.equal(reply.type,'BACKGAMMON_VERSION');
  assert.equal(h.activated(),0);assert.equal(h.fetches(),0);assert.deepEqual(h.deleted,[]);
});

test("an update reuses unchanged files from the earlier release and downloads only changed ones", async () => {
  const h = harness(), book = "/backgammon/engine/opening-book-data/index.json";
  const sha = (text) => createHash("sha256").update(text).digest("hex");
  h.self.BG_SHELL_DIGESTS = {
    "/backgammon/play/index.html": sha("new page"),
    "/backgammon/styles.css": sha("same style"),
  };
  h.self.BG_BOOK_DIGESTS = { [book]: sha(book) };
  h.earlier.set("/backgammon/play/index.html", new Response("old page"));
  h.earlier.set("/backgammon/styles.css", new Response("same style"));
  h.earlier.set(book, new Response(book));
  for (const path of h.paths) h.earlier.set(path, new Response(path));
  let pending;
  h.handlers.install({ waitUntil: (promise) => (pending = promise) });
  await pending;
  assert.deepEqual(h.shellRequests.map((r) => new URL(r.url).pathname), ["/backgammon/play/index.html"]);
  assert.equal(await (await h.saved.get("/backgammon/styles.css")).text(), "same style");
  h.offline();
  assert.equal(await (await h.request(h.paths[1])).text(), h.paths[1], "engine kept without a download");
  assert.equal(await (await h.request(book)).text(), book, "book shard kept without a download");
  assert.equal(h.fetches(), 1);
});
