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
  const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
  try {
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const url="http://127.0.0.1:"+server.address().port+"/tools/trip-planner/planner.html";
    for (const width of [390,320,1360]) {
      const touch=width!==1360, page=await browser.newPage({viewport:{width,height:844},hasTouch:touch,isMobile:touch});
      page.setDefaultTimeout(5000);
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("trip-explorer-v1")));
      const model=await import("../model.mjs");
      const trip=()=>read().then(s=>s.trips[s.current]);
      const itinerary=()=>page.getByRole("button",{name:"Itinerary",exact:true}).first().click();
      await page.goto(url);
      await page.getByRole("button",{name:"Explore",exact:true}).first().click();
      await page.fill("#search","Áo dài rental");
      const card=page.locator("#results .idea");
      assert.equal(await card.count(),1);
      await card.locator(".shot").click();
      assert.match(await page.innerText("form.sheet"),/750,000 ₫ total/);
      assert.match(await page.innerText("form.sheet"),/2026-12-29/);
      await page.locator(".closeSheet").click();
      await card.locator(".star").click();
      await page.fill("#search","Waterbus"); await page.locator("#results .idea .star").click();
      await itinerary(); await page.selectOption("#plan","1");
      const shelf=page.locator(".shelfIdea").filter({hasText:"Áo dài rental"});
      assert.equal(await shelf.count(),1);
      const grip=shelf.locator("[data-idea-grip]");
      const section=page.locator(".unplanned");
      await section.scrollIntoViewIfNeeded();
      const session=touch?await page.context().newCDPSession(page):null;
      const point=async el=>{const b=await el.boundingBox(); assert(b); return {x:b.x+b.width/2,y:b.y+b.height/2};};
      const drag=async(a,b,cancel=false)=>{
        if(touch) {
          await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[a]});
          for(let k=1;k<=8;k++)await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:a.x+(b.x-a.x)*k/8,y:a.y+(b.y-a.y)*k/8}]});
          await session.send("Input.dispatchTouchEvent",{type:cancel?"touchCancel":"touchEnd",touchPoints:[]});
        }else{await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:8});if(cancel)await page.keyboard.press("Escape");await page.mouse.up();}
      };
      const targetDate=async d=>{
        await page.locator(".daystrip").evaluate((el,date)=>{const btn=el.querySelector('[data-drop-day="'+date+'"]');el.scrollLeft=btn.offsetLeft-el.offsetLeft-40;},d);
        await grip.scrollIntoViewIfNeeded();
        const a=await point(grip), b=await point(page.locator('[data-drop-day="'+d+'"]'));
        assert(a.x>=0 && a.x<=width && b.x>=0 && b.x<=width,JSON.stringify({a,b,width}));
        return [a,b];
      };
      const before=await read();
      const beforeTrip=before.trips[before.current], p=beforeTrip.plans[1], base=model.summary(p).low;
      // The card body is a native scroll surface, not a drag handle.
      assert.equal(await shelf.locator(".shelfText").evaluate(el=>getComputedStyle(el).touchAction),"auto");
      if(process.env.CAPTURES) await page.screenshot({path:path.join(process.env.CAPTURES,"shelf-before-"+width+".png")});
      const outside=await point(page.locator(".heading h2").first());
      await drag(await point(grip),outside);
      assert.deepEqual(await read(),before);
      // Drop directly on the first day card rather than the date ribbon.
      await section.scrollIntoViewIfNeeded();
      const firstHead=page.locator('[data-day="2027-02-24"] .dayHead');
      const head=await point(firstHead);
      assert(head.y<844-55 && head.y>0,JSON.stringify({width,head}));
      await drag(await point(grip),head);
      assert.equal((await trip()).plans[1].items.filter(x=>x.place===72 && x.start==="2027-02-24").length,1);
      await page.locator(".toast [data-act=undo]").click();
      assert.deepEqual(await read(),before);
      await drag(...await targetDate("2027-03-01"),true);
      assert.deepEqual(await read(),before);
      await drag(...await targetDate("2027-03-01"));
      assert.deepEqual(await read(),before);
      assert.match(await page.locator(".toast").innerText(),/Hanoi/);
      // Date drop on compatible day. Item remains saved, cost is included once.
      await drag(...await targetDate("2027-03-04"));
      let actual=await trip(), plan=actual.plans[1];
      assert.equal(plan.items.filter(x=>x.place===72 && x.start==="2027-03-04").length,1);
      assert.equal(actual.places.find(x=>x.id===72).star,true);
      assert.equal(Math.round((model.summary(plan).low-base)*100),2918);
      assert.deepEqual(actual.plans[0],beforeTrip.plans[0]);
      assert.deepEqual(plan.costs,p.costs);assert.deepEqual(plan.flightsQuery,p.flightsQuery);
      assert.equal(await page.locator("dialog").evaluate(el=>el.open),false);
      // Undo and use the keyboard/tap path as an accessible alternative.
      await page.locator(".toast [data-act=undo]").click();
      assert.deepEqual(await read(),before);
      await grip.scrollIntoViewIfNeeded();
      if(touch) {
        const pt=await point(grip);
        await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[pt]});
        await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      } else {await grip.focus();await page.keyboard.press("Enter");}
      await page.locator("dialog[open]").waitFor();
      await page.locator('form [data-act$=":2027-03-04"]').click();
      actual=await trip(); plan=actual.plans[1];
      assert.equal(plan.items.filter(x=>x.place===72 && x.start==="2027-03-04").length,1);
      await page.reload(); await itinerary();
      assert.match(await page.locator('[data-day="2027-03-04"]').innerText(),/Áo dài rental/);
      assert.equal((await trip()).places.find(x=>x.id===72).star,true);
      assert.equal(await shelf.count(),0);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      if(process.env.CAPTURES) {
        await page.locator(".unplanned").scrollIntoViewIfNeeded();
        await page.screenshot({path:path.join(process.env.CAPTURES,"shelf-"+width+".png")});
      }
      await page.close();console.log("Passed saved-idea shelf browser",width,touch?"touch":"mouse");
    }
  }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
