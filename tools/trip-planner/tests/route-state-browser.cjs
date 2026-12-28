const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../../..");
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  const file = path.resolve(root, "." + pathname + (pathname.endsWith("/") ? "index.html" : ""));
  if (!file.startsWith(root + "/") || !fs.existsSync(file)) {
    res.writeHead(404); return res.end();
  }
  res.setHeader("Content-Type", { js: "text/javascript", mjs: "text/javascript", json: "application/json", css: "text/css", svg: "image/svg+xml", woff2: "font/woff2" }[file.split(".").pop()] || "text/html");
  res.end(fs.readFileSync(file));
});
async function run() {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {});
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + server.address().port + "/tools/trip-planner/planner.html";
    const {blank} = await import("../model.mjs");
    const {tokyoVietnamTrip} = await import("../cities.mjs");
    const seed = require("../vietnam.json");
    const generic = blank("One-way", "2027-02-23", "2027-02-28", 2, "USD", "ATL", "");
    generic.dest = [{name:"Tokyo",airport:"HND"}];
    generic.plans[0].flightsQuery = {name:"ATL → HND",start:"2027-02-23",end:"",people:2,cabin:"Economy"};
    generic.flights = [{...generic.plans[0].flightsQuery,amount:650,basis:"Group",status:"Historical",checked:"2026-12-25"},
      {...generic.plans[0].flightsQuery,name:"SFO → HND",amount:500,basis:"Group",status:"Historical",checked:"2026-12-25"}];
    const fixture = {cityDates:true,version:1,current:0,trips:[tokyoVietnamTrip(seed),generic]};
    for (const width of [390, 1360]) {
      const page = await browser.newPage({viewport:{width,height:844}});
      page.on("dialog",d=>d.accept());
      const errors = [];page.on("pageerror",e=>errors.push(e.message));
      await page.addInitScript(({key,fixture})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));},{key:"trip-explorer-v1",fixture});
      await page.goto(url);
      const click = async name => {
        if(width<=980 && ["Budget","My trips","Flights"].includes(name)) await page.locator("nav summary").click();
        await page.getByRole("button",{name,exact:true}).first().click();
      };
      const fill = (key,v)=>page.locator("form [name="+key+"]").fill(v);
      const data = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem("trip-explorer-v1")));
      await click("Budget");
      assert.match(await page.locator("main h2").nth(1).innerText(),/6,102.50/);
      await click("My trips");await click("Settings");await fill("origin","JFK");await click("Save");
      await click("Flights");
      assert.match(await page.locator(".providers").first().textContent(),/JFK → TYO \/ SGN → JFK/);
      assert.match(await page.locator("#results article:not(.plot)").filter({hasText:"ATL → TYO / SGN → ATL"}).first().innerText(),/Does not match: route/);
      await click("Budget");
      assert.match(await page.locator("main h2").nth(1).innerText(),/4,162.50/);
      assert.match(await page.locator("main").innerText(),/previous amount \$1,940 \(excluded\)/);
      await page.reload();await click("Budget");
      assert.match(await page.locator("main h2").nth(1).innerText(),/4,162.50/);
      await click("My trips");await click("Settings");await fill("origin","ATL");await click("Save");
      await click("Flights");
      const basic = page.locator("#results article:not(.plot)").filter({hasText:"ATL → TYO / SGN → ATL"}).filter({hasText:"1,940"}).first();
      assert.match(await basic.innerText(),/Matches plan/);
      await basic.getByRole("button",{name:"Use quote"}).click();
      assert.match(await page.locator("main h2").nth(1).innerText(),/6,102.50/);
      assert.equal((await data()).trips[0].plans[0].costs.filter(x=>x.snapshotId==="united-basic-20261225").length,1);
      await click("Flights");
      if (!(await page.locator(".providers").first().evaluate(el=>el.open)))
        await page.locator(".providers summary").first().click();
      await click("Set route & dates");
      await fill("name","SFO → TYO / SGN → SFO");
      await fill("legs","SFO → TYO 2027-02-23; SGN → SFO 2027-03-08");
      await click("Save");
      await page.locator(".planbar button[data-act=plan]").click();
      await fill("start","2027-02-25");await fill("end","2027-03-09");await click("Save");
      assert.match(await page.locator(".providers").first().textContent(),/SFO → TYO 2027-02-24; SGN → SFO 2027-03-09/);
      const custom=(await data()).trips[0].plans;
      assert.equal(custom[0].flightsQuery.legs,"SFO → TYO 2027-02-23; SGN → SFO 2027-03-08");
      assert.equal(custom[1].flightsQuery.originMode,"custom");
      await page.selectOption("#trip","1");
      await click("Flights");await page.locator(".planbar button[data-act=plan]").click();
      await fill("end","2027-03-01");await click("Save");
      assert.equal((await data()).trips[1].plans[1].flightsQuery.end,"");
      assert.equal((await data()).trips[1].plans[0].end,"2027-02-28");
      assert.match(await page.locator("#results article:not(.plot)").filter({hasText:"ATL → HND"}).first().innerText(),/Matches plan/);
      await page.locator("#results article:not(.plot)").filter({hasText:"ATL → HND"}).first().getByRole("button",{name:"Use quote"}).click();
      assert.match(await page.locator("main h2").nth(1).innerText(),/\$650/);
      await click("Flights");
      if (!(await page.locator(".providers").first().evaluate(el=>el.open)))
        await page.locator(".providers summary").first().click();
      await click("Set route & dates");await fill("name","SFO → HND");await click("Save");
      assert.match(await page.locator(".providers").first().textContent(),/Custom flight origin/);
      await page.locator("#results article:not(.plot)").filter({hasText:"SFO → HND"}).first().getByRole("button",{name:"Use quote"}).click();
      assert.match(await page.locator("main h2").nth(1).innerText(),/\$500/);
      await click("My trips");await click("Settings");await fill("origin","JFK");await click("Save");
      await click("Flights");
      assert.match(await page.locator(".providers").first().textContent(),/SFO → HND/);
      assert.match(await page.locator(".providers").first().textContent(),/Custom flight origin · independent of home airport JFK/);
      await click("Budget");
      assert.match(await page.locator("main h2").nth(1).innerText(),/\$500/);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log("Passed route-state browser",width);
    }
  } finally {await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
