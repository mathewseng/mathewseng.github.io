const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "../../..");
const server = http.createServer((req, res) => {
  let file = path.resolve(
    root,
    "." + req.url + (req.url.endsWith("/") ? "index.html" : ""),
  );
  if (!file.startsWith(root + "/") || !fs.existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader(
    "Content-Type",
    {
      js: "text/javascript",
      mjs: "text/javascript",
      css: "text/css",
      svg: "image/svg+xml",
      json: "application/json",
    }[file.split(".").pop()] || "text/html",
  );
  res.end(fs.readFileSync(file));
});
async function run() {
  const browser = await chromium.launch();
  try {
    const live = process.env.LIVE;
    if (!live)
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = live || "http://127.0.0.1:" + server.address().port;
    for (let width of [390, 1360, 320, 844]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 844 ? 390 : 844 },
      });
      page.setDefaultTimeout(3500);
      const errors = [];
      page.on("pageerror", (e) => {
        errors.push(e);
        console.error(e);
      });
      const click = async (name) => {
        if (
          width <= 980 &&
          ["Budget", "Checklist", "My trips", "Hotels", "Flights"].includes(
            name,
          )
        )
          await page.locator("nav summary").click();
        await page.getByRole("button", { name, exact: true }).first().click();
      };
      const fill = (key, v) => page.locator("form [name=" + key + "]").fill(v);
      const check = async () =>
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      await page.goto(base + "/tools/trip-planner/");
      await page.locator("h1").waitFor();
      await page.waitForLoadState("networkidle");
      await page.screenshot({
        path: "/tmp/trip-" + width + ".png",
        fullPage: width > 400,
      });
      await check();
      assert.equal(await page.locator(".day").count(),14);
      assert.match(await page.innerText("#costs"),/6,102.50.*7,326.50/);
      assert.doesNotMatch(await page.innerText("main"),/Phú Quốc|beach/i);
      await page.locator("#japan summary").nth(2).click();
      assert.match(await page.innerText("#tokyo"),/Another option/);
      await page.getByRole("link",{name:"Ho Chi Minh City",exact:true}).click();
      await page.locator("#vietnam summary").nth(1).click();
      await check();
      if(width===390)await page.screenshot({path:"/tmp/trip-saigon.png"});
      await page.getByRole("link",{name:"Costs",exact:true}).click();
      await page.getByText("Hotel options",{exact:true}).click();
      assert.match(await page.innerText("#costs"),/Sanouva Saigon/);
      await page.getByText("Planner & saved trips →").click();
      await page.locator(".cityTitle").first().waitFor();
      assert.equal(await page.locator(".cityTitle").count(), 3);
      assert.doesNotMatch(await page.innerText("main"), /Phú Quốc/);
      await click("Tokyo + Vietnam");
      assert.doesNotMatch(await page.innerText("main"),/Phú Quốc|beach/i);
      await click("View itinerary →");
      assert.match(await page.innerText("main"),/Indoor days/);
      if(width===390) {
        await page.locator('[data-day="2027-03-02"]').scrollIntoViewIfNeeded();
        await page.locator('[data-day="2027-03-02"]').evaluate(el=>el.scrollIntoView());
        await page.screenshot({path:"/tmp/indoor.png"});
      }
      await click("Undo");
      await click("Compare");
      await click("Compare cities");
      await click("12 nights");
      assert.equal(await page.locator(".cityList em").count(), 2);
      await click("Listed dates");
      await page.locator(".cityList summary").nth(1).click();
      assert.match(await page.innerText(".cityList"), /International flights/);
      await page.locator(".cityList>article>button").nth(1).click();
      await click("Budget");
      assert.match(await page.innerText("main"), /4,564/);
      await page.locator(".planbar button[data-act=plan]").click();
      await fill("end", "2027-02-27");
      await fill("people", "1");
      page.once("dialog", d => d.accept());
      await click("Save");
      assert.match(await page.innerText("main"), /1,282/);
      assert.match(await page.innerText("main"), /Previous plan dates or travelers/);
      await page.selectOption("#plan", "0");
      assert.match(await page.innerText("main"), /4,564/);

      await click("My trips");
      // Check that older island itineraries can still be imported and edited.
      const {preset}=await import("../model.mjs");
      const legacy=preset(require("../vietnam.json"));
      page.once("dialog", d=>d.accept());
      await page.setInputFiles("#file",{name:"backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({version:1,trip:legacy}))});
      await page.waitForFunction(()=>document.querySelector("#trip").length===3);

      await click("Overview");
      assert.equal(await page.locator(".home .primary").count(), 1);
      assert.equal(await page.locator(".home .routes").count(), 0);
      await page.locator(".journey button").nth(1).click();
      assert(
        await page
          .locator('[data-day="2027-03-01"]')
          .evaluate((el) => Math.abs(el.getBoundingClientRect().top) < 140),
      );
      await page.locator(".guides summary").first().click();
      assert(await page.locator(".calendar").isVisible());
      await click("Overview");
      await click("Compare routes");
      assert.equal(await page.locator(".routes button").count(), 3);
      for (const tab of [
        "Compare",
        "Budget",
        "Checklist",
        "My trips",
        "Hotels",
        "Flights",
        "Explore",
      ]) {
        await click(tab);
        if (["Compare", "Budget", "Flights"].includes(tab)) {
          assert((await page.locator(".series").count()) > 0);
          if (width === 390)
            await page.screenshot({ path: "/tmp/trip-" + tab + ".png" });
        }
        if (tab === "Explore" && width === 390)
          await page.screenshot({ path: "/tmp/trip-Explore.png" });
        if (tab === "Hotels")
          assert.equal(await page.locator(".calendar span").count(), 12);
        await check();
        if (tab === "Flights")
          assert.match(await page.innerText("main"), /1,325.50/);
      }
      await page.locator(".finder summary").click();
      assert(await page.locator("#city").isVisible());
      await page.locator(".finder summary").click();
      await page.fill("#search", "palace");
      await page.locator(".idea summary").first().click();
      assert(await page.locator(".idea a").first().isVisible());
      await page.locator("#results .star").first().click();
      await click("Overview");
      await click("♥ 1 saved idea");
      assert.equal(await page.locator("#results article").count(), 1);
      await click("+ Add to day");
      assert.equal(await page.locator(".choices button").count(), 13);
      await page.locator('.choices button[value="2027-02-25"]').click();
      if (width === 390)
        await page.screenshot({ path: "/tmp/trip-picker.png" });
      await click("Save");
      await click("View day");
      await check();
      await page
        .locator('[data-day="2027-02-25"] .event')
        .last()
        .getByText("Edit")
        .click();
      await fill("start", "2027-02-28");
      await click("Save");
      await page.reload();
      await click("Itinerary");
      assert.match(await page.innerText('[data-day="2027-02-28"]'), /Palace/);
      await click("+ New trip");
      await fill("name", "Kyoto");
      await click("Save");
      await click("Explore");
      await click("+ City");
      await fill("name", "Kyoto");
      await click("Save");
      await click("+ Activity");
      await fill("name", "Tea");
      await click("Save");
      assert.match(await page.innerText("#results"), /Tea/);
      await page.selectOption("#trip", "2");
      await click("Explore");
      assert.doesNotMatch(await page.innerText("#results"), /\bTea\b/);
      page.on("dialog", (d) => d.accept());
      await click("Flights");
      assert.match(await page.locator(".providers").first().textContent(), /PQC → ATL/);
      const mismatch = page.locator("#results article:not(.plot)").filter({hasText:"Jan 1 – Jan 9"}).first();
      assert.match(await mismatch.innerText(), /Does not match/);
      const alert = page.waitForEvent("dialog");
      await mismatch.getByRole("button", {name:"Review quote"}).click();
      assert.match((await alert).message(), /does not fit/);
      await click("Hotels");
      await click("Add rate");
      assert.equal(await page.inputValue("form [name=end]"), "2027-03-01");
      await fill("amount", "450");
      await click("Save");
      await click("Use quote");
      assert.match(await page.innerText("main"), /Sanouva Saigon/);
      await click("Hotels");
      assert.match(await page.innerText("main"), /7 uncovered nights/);
      await click("Flights");
      await click("+ Add quote");
      await fill("amount", "2200");
      await click("Save");
      assert.match(await page.innerText("#results"), /1,100 each/);
      await click("My trips");
      const download = page.waitForEvent("download");
      await click("Export JSON");
      await page.setInputFiles("#file", await (await download).path());
      await page.waitForFunction(
        () => document.querySelector("#trip").length === 5,
      );
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await page.context().setOffline(true);
      await page.reload();
      await page.locator("h1").waitFor();
      assert.deepEqual(errors, []);
      await page.close();
      console.log("Passed", width);
    }
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
