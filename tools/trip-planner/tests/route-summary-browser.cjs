const {chromium} = require("playwright");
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
  res.setHeader("Content-Type", {js:"text/javascript",mjs:"text/javascript",json:"application/json",css:"text/css",svg:"image/svg+xml",jpg:"image/jpeg",woff2:"font/woff2"}[file.split(".").pop()] || "text/html");
  res.end(fs.readFileSync(file));
});
async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const url = "http://127.0.0.1:" + server.address().port + "/tools/trip-planner/planner.html";
    const {vietnamTrip} = await import("../vietnam.mjs");
    const {summary} = await import("../model.mjs");
    const trip = vietnamTrip(require("../vietnam.json"));
    const base = structuredClone(trip.plans[0]);
    const quote = {name:"ATL ↔ SGN",route:"ATL ↔ SGN",type:"Flight",start:"2027-02-23",end:"2027-03-08",people:2,currency:"USD",cabin:"Economy",amount:2342,basis:"Group",status:"Historical",arrival:"2027-02-24",arrivalTime:"23:10",homeArrival:"2027-03-08",homeTime:"16:20",details:"Matched quote for regression testing."};
    base.costs.push(quote);
    trip.flights.push({...quote});
    const variant = (name,query) => ({...structuredClone(base),name,flightsQuery:{...base.flightsQuery,autoRoute:false,...query},
      costs:base.costs.map(x=>x.type==="Flight"?{...x,review:"Previous quote: route or dates"}:structuredClone(x))});
    const oneWay = variant("One-way saved search",{name:"BOS → SGN",end:"",originMode:"custom"});
    const different = variant("Different return date",{end:"2027-03-07"});
    const complex = variant("Multi-city search",{name:"BOS → SGN / HAN → BOS",legs:"BOS → SGN 2027-02-23; HAN → BOS 2027-03-07",end:"2027-03-07",originMode:"custom"});
    const review = variant("Flagged route",{name:"BOS ↔ SGN",originMode:"review"});
    trip.plans = [base,oneWay,different,complex,review];
    const fixture = {cityDates:true,version:1,current:0,trips:[trip]};
    for(const width of [390,1360]) {
      const page = await browser.newPage({viewport:{width,height:844}});
      page.setDefaultTimeout(5000);
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await page.addInitScript(fixture=>{if(!localStorage.getItem("trip-explorer-v1"))localStorage.setItem("trip-explorer-v1",JSON.stringify(fixture));},fixture);
      await page.goto(url);
      const click = async name => {
        if(width<=980 && ["Budget","Flights"].includes(name)) await page.locator("nav summary").click();
        await page.getByRole("button",{name,exact:true}).first().click();
      };
      const card=()=>page.locator("main > article").first();
      const prose=()=>card().locator("p").first().innerText();
      const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("trip-explorer-v1")));
      await click("Flights");
      await page.selectOption("#plan","1");
      assert.match(await prose(),/BOS Feb 23/);
      assert.match(await prose(),/SGN/);
      assert.doesNotMatch(await prose(),/ATL|Return|Mar 8|Feb 24|23:10/);
      assert.doesNotMatch(await card().innerText(),/Matched quote for regression testing|Unconfirmed|Compare Mar 7/);
      await page.selectOption("#plan","2");
      assert.match(await prose(),/Return.*Mar 7/);
      assert.doesNotMatch(await prose(),/Mar 8|23:10|16:20/);
      assert.doesNotMatch(await card().innerText(),/Matched quote for regression testing|Compare Mar 7/);
      await page.selectOption("#plan","3");
      assert.match(await card().innerText(),/BOS → SGN \/ HAN → BOS/);
      assert.doesNotMatch(await prose(),/Leave ATL|Return Mar 8|ICT|23:10|16:20/);
      assert.match(await page.locator(".providers").first().textContent(),/HAN → BOS 2027-03-07/);
      await page.selectOption("#plan","4");
      assert.match(await card().innerText(),/review/i);
      assert.doesNotMatch(await prose(),/Leave ATL|Return Mar 8/);
      await page.selectOption("#plan","0");
      assert.match(await prose(),/ATL Feb 23/);
      assert.match(await prose(),/SGN Feb 24 23:10/);
      assert.match(await prose(),/ATL Mar 8 16:20/);
      assert.match(await card().innerText(),/Matched quote for regression testing/);
      const budgetBefore=summary(base);
      await click("Budget");
      assert.match(await page.locator("main h2").nth(1).innerText(),new RegExp(budgetBefore.low.toLocaleString("en-US").replace(".", "\\.")));
      assert.equal((await data()).trips[0].plans[0].costs.length,base.costs.length);
      assert.deepEqual((await data()).trips[0].flights,trip.flights);
      assert.deepEqual((await data()).trips[0].plans.map(p=>p.flightsQuery),trip.plans.map(p=>p.flightsQuery));
      assert.deepEqual((await data()).trips[0].plans.map(p=>p.costs),trip.plans.map(p=>p.costs));
      await page.reload();await click("Flights");
      assert.match(await prose(),/ATL Mar 8 16:20/);
      if (!(await page.locator(".providers").first().evaluate(el=>el.open)))
        await page.locator(".providers summary").first().click();
      await click("Set route & dates");
      await page.locator("form [name=name]").fill("BOS ↔ SGN");
      await click("Save");
      assert.match(await prose(),/BOS Feb 23/);
      assert.match(await prose(),/Return SGN Mar 8 local → BOS/);
      assert.doesNotMatch(await prose(),/ATL|23:10|16:20/);
      assert.match(await page.locator(".providers").first().textContent(),/Custom flight origin/);
      assert.equal((await data()).trips[0].plans[0].flightsQuery.originMode,"custom");
      assert.deepEqual((await data()).trips[0].flights,trip.flights);
      assert.deepEqual(errors,[]);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.close();console.log("Passed flight summary browser",width);
    }
  } finally {await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
