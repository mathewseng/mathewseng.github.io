const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { launchQuietBrowser } = require("../../../scripts/quiet-browser.cjs");
const playwright = require("playwright");

async function checkReminderRouting(page, click) {
  const task = (id, title, done = false) => ({id, title, done, notes:"", due:null, check:null});
  const items = [task("a", "Alpha"), task("b", "Bravo"), task("c", "Charlie"), task("d", "Done", true)];
  const open = id => page.evaluate(id => window.daylist.open(id), id);
  const load = items => page.evaluate(items => window.daylist.load(items), items);
  const editorClosed = async () => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.locator("#editor").evaluate(node => node.open), false);
  };
  const title = async text => {
    await page.waitForFunction(text => document.querySelector("#editor").open && document.querySelector("#title").value === text, text);
  };
  // A warm tap must not overwrite a draft, and cancelling should open the queued task once.
  await click("#editor .cancel");
  await load(items);
  await open("a");
  await page.fill("#notes", "Unfinished notes");
  await open("b");
  await open("b");
  await title("Alpha");
  assert.equal(await page.inputValue("#notes"), "Unfinished notes");
  await click("#editor .cancel");
  await title("Bravo");
  await click("#editor .cancel");
  await editorClosed();
  await open("a");
  await title("Alpha");
  assert.equal(await page.inputValue("#notes"), "");

  // A save keeps its own task and posts before the deferred task is shown; latest tap wins.
  await page.fill("#title", "Alpha saved");
  await open("b");
  await open("c");
  await open("");
  await click("#save");
  await title("Charlie");
  const saved = await page.evaluate(() => window.messages.filter(m => m.action === "save").at(-1).tasks);
  assert.equal(saved.find(t => t.id === "a").title, "Alpha saved");
  assert.equal(saved.find(t => t.id === "c").title, "Charlie");
  await click("#editor .cancel");

  // Closing a confirmation alone must not jump away from the draft.
  await open("a");
  await click("#delete");
  await open("b");
  await click("#actions .cancel");
  await title("Alpha saved");
  await click("#editor .cancel");
  await title("Bravo");

  // A target deleted by a nested confirmation must not reopen, nor should a completed task.
  await click("#delete");
  await open("b");
  await click("#actions .danger");
  await open("d");
  await open("b");
  await editorClosed();
  // Queued targets are resolved against current state when the dialog closes.
  for (const changed of [[], [task("c", "Charlie", true)]]) {
    await load(items);
    await open("a");
    await open("c");
    await load([task("a", "Alpha"), ...changed]);
    await click("#editor .cancel");
    await editorClosed();
  }

  // A stand-alone action sheet also defers navigation until it closes.
  await load(items);
  await click(".handle");
  await open("c");
  assert.equal(await page.locator("#editor").evaluate(node => node.open), false);
  await click("#actions .cancel");
  await title("Charlie");

  // Cold startup: notification bridge call arrives before initial data hydration.
  await page.reload();
  await open("c");
  await load(items);
  await title("Charlie");
}

async function check(type) {
  const executablePath = type.name() === "chromium" ? process.env.DAYLIST_CHROMIUM_PATH : undefined;
  const browser = await launchQuietBrowser(type, {executablePath});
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
    await page.evaluate(() => window.daylist.status(true, "", true));
    await click("#live");
    assert.match(await page.textContent("#actions p"), /restarts/);
    await click("#actions .primary");
    assert.equal(await page.evaluate(() => window.messages.at(-1).action), "stop");
    // A failed restart or an empty list must still let the user disable Live.
    await page.evaluate(() => window.daylist.status(false, "", true));
    await click("#live");
    await page.getByText("Turn off Live", {exact:true}).click();
    assert.equal(await page.evaluate(() => window.messages.at(-1).action), "stop");
    await page.evaluate(() => window.daylist.load([]));
    await click("#live");
    assert.match(await page.textContent("#actions p"), /resume/);
    await page.getByText("Turn off Live", {exact:true}).click();
    assert.equal(await page.evaluate(() => window.messages.at(-1).action), "stop");
    await page.evaluate(item => window.daylist.load([item]), saved);
    await page.evaluate(id => { window.daylist.status(true, ""); window.daylist.open(id); }, saved.id);
    assert.equal(await page.inputValue("#title"), "Native save");
    assert.equal(await page.getAttribute("#live", "aria-pressed"), "true");
    await checkReminderRouting(page, click);
    assert.deepEqual(errors, []);
    console.log(type.name(), "Daylist browser checks passed");
  } finally {
    await browser.close();
  }
}

(async () => {
  const names = (process.env.DAYLIST_BROWSERS || "webkit,chromium").split(",");
  for (const name of names) await check(playwright[name]);
})();
