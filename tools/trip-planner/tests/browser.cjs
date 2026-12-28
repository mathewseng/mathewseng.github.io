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
      jpg: "image/jpeg",
      svg: "image/svg+xml",
      json: "application/json",
    }[file.split(".").pop()] || "text/html",
  );
  res.end(fs.readFileSync(file));
});
async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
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
      if (process.env.CAPTURES && [390,1360].includes(width))
        await page.screenshot({path:path.join(process.env.CAPTURES,"vietnam-"+width+".png")});
      await check();
      assert.equal(await page.innerText("h1"),"Vietnam");
      assert.doesNotMatch(await page.innerText("main"),/Tokyo|Japan/);
      assert.match(await page.innerText(".journey"),/12 nights/);
      await click("View itinerary →");
      assert.equal(await page.locator("[data-day]").count(),13);
      assert.match(await page.innerText('[data-day="2027-02-27"]'),/LIBÉ/);
      await check();
      assert.doesNotMatch(await page.innerText("main"),/Tokyo|beach|PQC|Phú Quốc|outdoor/i);
      await page.selectOption("#plan","1");
      assert.match(await page.innerText('[data-day="2027-02-28"]'),/SGN → HAN/);
      await click("Hotels");
      assert.equal(await page.locator('[data-act^="rate:0:"]').count(),2);
      await check();
      await page.locator('[data-act="rate:0:2"]').click();
      assert.equal(await page.inputValue("form [name=start]"),"2027-03-03");
      assert.equal(await page.inputValue("form [name=end]"),"2027-03-08");
      await click("Cancel");
      await click("Flights");
      assert.match(await page.innerText("main"),/arrival unknown/);
      if (width===390 || width===1360) {
        await click("+ Add quote");
        await fill("amount","3000");
        await fill("arrival","2027-02-24");
        await fill("homeArrival","2027-03-09");
        await fill("checked","2026-01-01");
        await click("Save");
        assert.match(await page.innerText("#results"),/Stale/);
        page.once("dialog",d=>d.accept());
        await click("Use quote");
        assert.match(await page.innerText("main"),/5,516/);
        await page.selectOption("#scenario","Value");
        await click("Flights");
        assert.match(await page.innerText("main"),/ATL Mar 9/);
        if(width===390) await page.locator(".providers summary").first().click();
        await click("Set route & dates");
        await fill("bags","1");
        await click("Save");
        await click("Budget");
        assert.match(await page.innerText("main"),/Plan no longer matches|Search changed/);
        assert.equal(await page.inputValue("#scenario"),"Value");
      }
      await check();
      await click("Explore");
      await page.locator("img.snapshot").first().evaluate(img=>img.decode());
      await page.fill("#search","Waterbus");
      const waterbus=page.locator("#results .idea");
      assert.equal(await waterbus.count(),1);
      assert.match(await waterbus.innerText(),/Saigon Waterbus/);
      await waterbus.locator(".shot").click();
      assert.match(await page.innerText("form.sheet"),/30,000 ₫/);
      assert.match(await page.innerText("form.sheet"),/2026-12-28/);
      assert.match(await page.innerText("form.sheet"),/20 min each way/);
      assert.equal(await page.getByRole("link",{name:"Fare source ↗"}).getAttribute("href"),"https://saigonwaterbus.com/cau-hoi-thuong-gap");
      await page.locator(".closeSheet").click();
      await page.fill("#search","Legato");
      await page.locator("#results .idea .shot").click();
      assert.match(await page.innerText("form.sheet"),/150,000 ₫.*\+ VAT/);
      await page.locator(".closeSheet").click();
      await page.fill("#search","");

      await check();
      await page.locator(".finder summary").click();
      await page.selectOption("#tag","Shopping");
      assert.match(await page.innerText("#results"),/DAWN/);
      await click("Compare");
      await click("Edit route");
      await fill("count2","2");
      await click("Save");
      await page.locator("dialog").waitFor({state:"hidden"});
      await page.reload();
      await page.locator("h1").waitFor();
      assert.match(await page.innerText(".journey"),/Mar 7/);
      const {tokyoVietnamTrip}=await import("../cities.mjs");
      const old=tokyoVietnamTrip(require("../vietnam.json"));
      await page.evaluate(trip=>localStorage.setItem("trip-explorer-v1",JSON.stringify({version:1,current:0,trips:[trip]})),old);
      await page.goto(base + "/tools/trip-planner/planner.html#cities");
      await page.locator(".routes").waitFor();
      await page.evaluate(()=>history.replaceState(null,"",location.pathname));
      assert.match(await page.innerText("main"),/Hanoi/);
      await click("My trips");
      assert.doesNotMatch(await page.innerText("body"),/Tokyo|Japan|beach|Phú Quốc/i);
      await click("Open");
      await click("Budget");
      assert.match(await page.innerText("main"), /6,102.50/);
      await page.locator(".planbar button[data-act=plan]").click();
      await fill("end", "2027-02-27");
      await fill("people", "1");
      page.once("dialog", d => d.accept());
      await click("Save");
      assert.doesNotMatch(await page.innerText("main"), /GROUP SUBTOTAL\s+\$6,102/);
      assert.match(await page.innerText("main"), /Previous plan dates or travelers/);
      await page.selectOption("#plan", "0");
      assert.match(await page.innerText("main"), /6,102.50/);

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
      assert.equal(await page.locator(".daystrip button").count(), 13);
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

        }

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
      await page.locator(".idea .shot").first().click();
      assert(await page.locator("form.sheet a").first().isVisible());
      assert.equal(await page.locator(".choices button").count(), 13);
      await page.locator(".closeSheet").click();
      await page.locator("#results .star").first().click();
      await click("Overview");
      await click("♥ 1 saved idea");
      assert.equal(await page.locator("#results article").count(), 1);
      await page.locator(".idea .add").first().click();
      assert.equal(await page.locator(".choices button").count(), 13);
      await page.locator('.choices button[value="2027-02-25"]').click();
      await click("View day");
      await page.locator('[data-act="fill:2027-03-07"]').click();
      await page.locator(".idea .add").first().click();
      assert.match(await page.innerText(".fillbar"), /Mar 7 · \d planned/);
      assert.equal(await page.locator(".idea .add:disabled").count(), 1);
      await click("Done");
      assert.match(await page.innerText('[data-day="2027-03-07"]'), /Palace/);
      await page.locator('[data-day="2027-03-07"] .event').filter({hasText:"Palace"}).locator('[data-act^="unplan"]').click();
      assert.doesNotMatch(await page.innerText('[data-day="2027-03-07"]'), /Palace/);
      await page.locator('[data-day="2027-02-25"] .event').last().locator('[data-act^="moveItem"]').click();
      await page.locator(".choices button:enabled").last().click();
      assert.match(await page.innerText('[data-day="2027-03-08"]'), /Palace/);
      await page.locator(".toast [data-act=undo]").click();
      assert.match(await page.innerText('[data-day="2027-02-25"]'), /Palace/);
      await check();
      await page
        .locator('[data-day="2027-02-25"] .event')
        .last()
        .locator('[data-act^="edit:items"]')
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
