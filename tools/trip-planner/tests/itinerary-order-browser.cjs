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
    const clickItinerary = page => page.getByRole("button",{name:"Itinerary",exact:true}).first().click();
    const firstDay = '[data-day="2027-02-25"]';
    const otherDay = '[data-day="2027-02-26"]';
    const items = (page,day) => page.locator(day+" .event h4").allTextContents();
    const read = page => page.evaluate(()=>JSON.parse(localStorage.getItem("trip-explorer-v1")));
    for (const width of [390, 1360, 320]) {
      const touch=width!==1360;
      const page = await browser.newPage({viewport:{width,height:844},hasTouch:touch,isMobile:touch});
      const errors = []; page.on("pageerror",e=>errors.push(e.message));
      await page.goto(url);
      await clickItinerary(page);
      const initial = await items(page,firstDay);
      assert.deepEqual(initial, ["DAWN / 1998beforethedawn","Café Apartment"]);
      const event = (name, day=firstDay) => page.locator(day+" .event").filter({hasText:name});
      // Old arrow controls failed on different time slots in the segmented plan.
      await event("Café Apartment").locator("details summary").click();
      await event("Café Apartment").getByRole("button",{name:"↑",exact:true}).click();
      assert.deepEqual(await items(page,firstDay), initial.slice().reverse(),"Reordering must change visible order despite different time slots.");
      const saved=(await read(page)).trips[0].plans[0];
      assert.equal(saved.items.find(x=>x.name==="Café Apartment").slot,"Evening");
      assert.equal(saved.items.find(x=>x.name.startsWith("DAWN")).slot,"Afternoon");
      const budget=saved.costs, flight=saved.flightsQuery, otherPlan=(await read(page)).trips[0].plans[1];
      await page.reload();await clickItinerary(page);
      assert.deepEqual(await items(page,firstDay),initial.slice().reverse());
      // Tap grip opens accessible fallback; keyboard action works.
      const grip=event("Café Apartment").locator("[data-grip]");
      if(touch) await grip.tap(); else await grip.focus(), await page.keyboard.press("Enter");
      await page.getByRole("button",{name:"↓ Later on this day"}).click();
      assert.deepEqual(await items(page,firstDay),initial);
      await page.locator(".toast [data-act=undo]").click();
      assert.deepEqual(await items(page,firstDay),initial.slice().reverse());
      await page.locator(firstDay).scrollIntoViewIfNeeded();
      // Center that day in the viewport so both cards can be touched.
      await page.locator(firstDay).evaluate(el=>el.scrollIntoView({block:"center"}));
      const source=event("Café Apartment").locator("[data-grip]");
      const dest=event("DAWN");
      const from=await source.boundingBox(), to=await dest.boundingBox();
      assert(from && to);
      const a={x:from.x+from.width/2,y:from.y+from.height/2}, b={x:to.x+to.width/2,y:to.y+to.height*.78};
      const session=touch?await page.context().newCDPSession(page):null;
      const drag=async(a,b,cancel=false)=>{
        if(touch) {
          const pt=({x,y})=>({x,y});
          await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[pt(a)]});
          for(let k=1;k<=8;k++) await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[pt({x:a.x+(b.x-a.x)*k/8,y:a.y+(b.y-a.y)*k/8})]});
          await session.send("Input.dispatchTouchEvent",{type:cancel?"touchCancel":"touchEnd",touchPoints:[]});
        } else {
          await page.mouse.move(a.x,a.y);await page.mouse.down();
          await page.mouse.move(b.x,b.y,{steps:8});
          if(cancel)await page.keyboard.press("Escape");
          await page.mouse.up();
        }
      };
      await drag(a,b);
      assert.deepEqual(await items(page,firstDay),initial,"Pointer drag must move after target.");
      assert.equal(await page.locator("dialog").evaluate(el=>el.open),false);
      // A canceled gesture should never move or persist an event.
      await page.locator(firstDay).evaluate(el=>el.scrollIntoView({block:"center"}));
      const s2=await event("Café Apartment").locator("[data-grip]").boundingBox();
      const d2=await event("DAWN").boundingBox();
      const snapshot=await read(page);
      await drag({x:s2.x+s2.width/2,y:s2.y+s2.height/2},{x:d2.x+d2.width/2,y:d2.y+d2.height*.15},true);
      assert.deepEqual(await read(page),snapshot);
      assert.deepEqual(await items(page,firstDay),initial);
      // Drop onto sticky date to move to that day, not another trip.
      await page.locator(firstDay).evaluate(el=>el.scrollIntoView({block:"center"}));
      const date=page.locator('[data-drop-day="2027-02-26"]');
      await date.scrollIntoViewIfNeeded();
      const d3=await date.boundingBox();
      // Date strip scroll may alter viewport; recompute handle bounds.
      const s4=await event("Café Apartment").locator("[data-grip]").boundingBox();
      await drag({x:s4.x+s4.width/2,y:s4.y+s4.height/2},{x:d3.x+d3.width/2,y:d3.y+d3.height/2});
      assert.deepEqual(await items(page,firstDay),[initial[0]]);
      assert.match((await items(page,otherDay)).join(" "),/Café Apartment/);
      assert.equal(await page.locator("dialog").evaluate(el=>el.open),false);
      const updated=(await read(page)).trips[0];
      assert.deepEqual(updated.plans[0].costs,budget);
      assert.deepEqual(updated.plans[0].flightsQuery,flight);
      assert.deepEqual(updated.plans[1],otherPlan);
      await page.locator(".toast [data-act=undo]").click();
      assert.deepEqual(await items(page,firstDay),initial);
      await page.reload();await clickItinerary(page);
      assert.deepEqual(await items(page,firstDay),initial);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log("Passed itinerary-order browser",width,touch?"touch":"mouse");
    }
  } finally {await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
