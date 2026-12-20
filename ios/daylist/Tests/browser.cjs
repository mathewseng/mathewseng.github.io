const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { launchQuietBrowser } = require("../../../scripts/quiet-browser.cjs");
const playwright = require("playwright");

async function check(type) {
  const browser = await launchQuietBrowser(type);
  try {
    const context = await browser.newContext({
      viewport: {width: 390, height: 780}, isMobile: true, hasTouch: true
    });
    const page = await context.newPage();
    page.setDefaultTimeout(3500);
    const errors = [];
    page.on("pageerror", error => errors.push(error));
    await page.goto(pathToFileURL(path.resolve(__dirname, "../Web/index.html")).href);
    const click = selector => page.locator(selector).first().click();
    const names = () => page.locator("#open .title").allTextContents();
    const add = async title => {
      await click("#add");
      assert.ok(await page.isDisabled("#save"));
      await page.fill("#title", title);
      await click("#save");
    };
    await add("One");
    await add("Two");
    await add("Three");
    await click(".edit");
    await page.fill("#notes", "<b>details</b>");
    await click("#check");
    await click("#due");
    await page.fill("#checkAt", "2035-03-01T10:15");
    await page.fill("#dueAt", "2035-03-07T18:30");
    await click("#save");
    await page.reload();
    assert.deepEqual(await names(), ["One", "Two", "Three"]);
    await click("[data-filter=upcoming]");
    assert.deepEqual(await names(), ["One"]);
    await click(".edit");
    assert.equal(await page.inputValue("#notes"), "<b>details</b>");
    assert.equal(await page.inputValue("#checkAt"), "2035-03-01T10:15");
    assert.equal(await page.inputValue("#dueAt"), "2035-03-07T18:30");
    await click("#due");
    await click("#save");
    await click("[data-filter=all]");
    const first = await page.locator(".handle").first().boundingBox();
    const last = await page.locator(".handle").last().boundingBox();
    await page.mouse.move(first.x+10, first.y+20);
    await page.mouse.down();
    await page.mouse.move(last.x+10, last.y+last.height-10, {steps:12});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.mouse.up();
    assert.deepEqual(await names(), ["Two", "Three", "One"]);
    await click(".handle");
    await click("#actions div button");
    await page.reload();
    assert.deepEqual(await names(), ["Three", "Two", "One"]);
    await click(".check");
    assert.deepEqual(await names(), ["Two", "One"]);
    await click("#completed");
    await click("#done .check");
    assert.deepEqual(await names(), ["Three", "Two", "One"]);
    await click(".edit");
    await click("#delete");
    await click(".danger");
    assert.deepEqual(await names(), ["Two", "One"]);
    await click("#live");
    assert.match(await page.textContent("#actions p"), /iPhone/);
    await click("#actions .cancel");
    await page.setViewportSize({width:320,height:600});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // Exercise the same protocol the native host uses to hydrate and update the page.
    await page.addInitScript(() => {
      window.messages = [];
      window.webkit = {messageHandlers:{daylist:{postMessage: value => window.messages.push(value)}}};
    });
    await page.reload();
    assert.deepEqual(await page.evaluate(() => window.messages), [{action:"load"}]);
    await page.evaluate(() => window.daylist.load([]));
    await add("Native save");
    const saved = await page.evaluate(() => window.messages.at(-1).tasks[0]);
    assert.equal(saved.title, "Native save");
    await click("#live");
    await click("#actions .primary");
    assert.equal(await page.evaluate(() => window.messages.at(-1).action), "start");
    await page.evaluate(id => { window.daylist.status(true, ""); window.daylist.open(id); }, saved.id);
    assert.equal(await page.inputValue("#title"), "Native save");
    assert.equal(await page.getAttribute("#live", "aria-pressed"), "true");
    assert.deepEqual(errors, []);
    console.log(type.name(), "Daylist browser checks passed");
  } finally {
    await browser.close();
  }
}

(async () => {
  for (const type of [playwright.webkit, playwright.chromium]) await check(type);
})();
