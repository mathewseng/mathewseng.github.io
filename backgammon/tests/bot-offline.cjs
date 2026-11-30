const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

// One ordinary visit to Play must be enough to play the computer offline: no
// download button, reload or earlier engine use. The origin is switched off
// because WebKit's setOffline fails before service-worker interception.
module.exports = async function botOffline(browser, _base, out, browserName) {
  const root = path.resolve("_site"), errors = [], cases = [];
  let online = true, interrupt = true, refused = 0;
  const mime = {".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".wasm": "application/wasm"};
  const server = http.createServer((req, res) => {
    if (!online) { refused++; return req.socket.destroy(); }
    let pathname = new URL(req.url, "http://localhost").pathname;
    if (pathname.endsWith("/")) pathname += "index.html";
    if (interrupt && pathname.endsWith("gnubg-core-module.data")) { interrupt = false; return req.socket.destroy(); }
    fs.readFile(path.join(root, pathname), (error, data) => {
      res.setHeader("Cache-Control", "no-store");
      if (error) { res.writeHead(404); return res.end(); }
      res.setHeader("Content-Type", mime[path.extname(pathname)] || "application/octet-stream");
      res.end(data);
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const context = await browser.newContext({viewport: {width: 430, height: 932}, hasTouch: true, reducedMotion: "reduce"});
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  const ready = () => page.waitForFunction(() => document.documentElement.dataset.appReady === "true");
  const usable = name => page.locator(`#${name}:visible:not(:disabled)`).first();
  // Play the computer's suggestion each turn, through rolls and cube offers.
  async function play(turns) {
    const deadline = Date.now() + 180000;
    let last = "";
    for (let played = 0; played < turns;) {
      assert.ok(Date.now() < deadline, `stuck after ${played} turns: ${last}`);
      last = await page.locator("#message").textContent().catch(() => "");
      const best = page.getByRole("button", {name: "Play best", exact: true});
      if (await best.count() && await best.first().isVisible()) {
        await best.first().click().catch(() => {});
        await page.locator(".decision-dialog[open]").waitFor({state: "detached", timeout: 5000}).catch(() => {});
        played++;
      } else if (await usable("take-cube").count()) await usable("take-cube").click({timeout: 2000}).catch(() => {});
      else if (await usable("roll").count()) await usable("roll").click({timeout: 2000}).catch(() => {});
      else if (last.startsWith("You · Tap board to roll")) await page.locator("#board").click({timeout: 2000}).catch(() => {});
      else if (await usable("hint").count() && !await page.locator(".decision-dialog[open]").count())
        await usable("hint").click({timeout: 2000}).catch(() => {});
      await page.waitForTimeout(150);
    }
  }
  async function resume(matchLength, jacoby) {
    // From the hub, so a game in progress cannot save over this one.
    await page.goto(base + "/backgammon/");
    await ready();
    await page.evaluate(async ({matchLength, jacoby}) => {
      const {initialState, positionKey} = await import("/backgammon/core/rules.mjs");
      const {put} = await import("/backgammon/core/storage.mjs");
      const {localConfig} = await import("/backgammon/core/play-session.mjs");
      const s = initialState({phase: "move", turn: 1, dice: [6, 4], matchLength});
      s.rules.jacoby = jacoby;
      await put("work", {id: "play", positionKey: positionKey(s), draft: [], game: {id: `offline-${matchLength}-${jacoby}`, started: true, state: s, initial: s, events: [], names: ["You", "Black"], config: localConfig({mode: "computer", humanSide: 0, warning: false, tutor: false})}});
    }, {matchLength, jacoby});
    await page.goto(base + "/backgammon/play/");
    await ready();
    await page.locator("#resume-match").click();
  }
  try {
    await page.goto(base + "/backgammon/play/");
    await ready();
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout: 60000});
    const deadline = Date.now() + 120000;
    for (;;) {
      const missing = await page.evaluate(async () => {
        const source = await (await fetch("/backgammon/offline-manifest.js")).text(), self = {};
        new Function("self", source)(self);
        const cache = await caches.open("backgammon-assets-" + self.BG_CACHE_VERSION);
        const saved = new Set((await cache.keys()).map(r => new URL(r.url).pathname));
        return [...self.BG_SHELL, ...self.BG_ENGINE].filter(p => !saved.has(p));
      });
      if (!missing.length) break;
      assert.ok(Date.now() < deadline, "never saved: " + missing.join(", "));
      await page.waitForTimeout(250);
    }
    assert.equal(interrupt, false);
    cases.push("one Play visit saves the app and engine, resuming an interrupted download, without pressing anything");
    online = false;
    server.closeAllConnections();
    await page.locator("#start-match").click();
    await play(4);
    cases.push("the first page plays a bot game, with hints, after the connection drops and before any reload");
    for (const [matchLength, jacoby, label] of [[5, false, "a 5-point match"], [0, false, "money play without Jacoby"]]) {
      await resume(matchLength, jacoby);
      await play(3);
      cases.push(`${label} opens and plays offline from a fresh page`);
    }
    assert.deepEqual(errors, []);
    return {cases, refusedWhileOffline: refused};
  } catch (error) {
    await page.screenshot({path: path.join(out, `${browserName}-bot-offline-failure.png`)}).catch(() => {});
    const state = await page.evaluate(() => [...document.querySelectorAll("#message, #engine-status, #equity-bar, [role=status], [role=alert]")].map(n => n.id + ": " + n.textContent.trim() + " " + (n.title || ""))).catch(() => []);
    fs.writeFileSync(path.join(out, `${browserName}-bot-offline-failure.txt`), JSON.stringify({errors, refused, state}, null, 2));
    throw error;
  } finally {
    await context.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
};
