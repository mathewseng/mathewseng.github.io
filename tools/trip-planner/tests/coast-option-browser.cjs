const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const http=require("node:http");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"../../..");
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,"http://localhost").pathname;
  const file=path.resolve(root,"."+pathname+(pathname.endsWith("/")?"index.html":""));
  if(!file.startsWith(root+"/")||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader("Content-Type", {js:"text/javascript",mjs:"text/javascript",json:"application/json",css:"text/css",svg:"image/svg+xml",woff2:"font/woff2",jpg:"image/jpeg"}[file.split(".").pop()]||"text/html");
  res.end(fs.readFileSync(file));
});
async function run(){
  const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
  try{
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const url="http://127.0.0.1:"+server.address().port+"/tools/trip-planner/planner.html";
    for(const width of [320,390,1360]){
      const touch=width!==1360;
      const page=await browser.newPage({viewport:{width,height:844},hasTouch:touch,isMobile:touch});
      page.setDefaultTimeout(8000);
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("trip-explorer-v1")));
      const open=label=>page.getByRole("button",{name:label,exact:true}).first().click();
      const layout=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.goto(url); await page.locator("h1").waitFor();
      await open("Compare");await page.selectOption("#plan","1");await page.selectOption("#plan","0");
      // Public lunar-calendar fixture; persist a different trip window,
      // then exercise the real planner route selection and catalog UI.
      await page.evaluate(()=>{
        const state=JSON.parse(localStorage.getItem("trip-explorer-v1"));
        const t=state.trips[state.current], p=t.plans[0];
        p.start="2027-05-10";p.end="2027-05-22";p.items=[];
        p.segments=[{city:"Saigon",count:12}];
        p.flightsQuery={name:"ATL ↔ SGN",start:"2027-05-09",end:p.end,people:p.people,cabin:"Economy",autoRoute:true};
        localStorage.setItem("trip-explorer-v1",JSON.stringify(state));
      });
      await page.reload();await page.locator("h1").waitFor();
      await open("Compare");
      await page.selectOption("#plan","1");
      await page.selectOption("#plan","0");
      const before=await state();
      assert.match(await page.locator(".coastOption").innerText(),/May 16 – May 20/);
      assert.match(await page.locator(".coastOption").innerText(),/Provisional lantern night: May 19/);
      assert.match(await page.locator(".coastOption").innerText(),/2 mainland nights/);
      await layout();
      const add=page.getByRole("button",{name:"Add coast option"});
      await add.scrollIntoViewIfNeeded();
      if(process.env.CAPTURES) await page.screenshot({path:path.join(process.env.CAPTURES,"coast-option-"+width+".png")});
      if(touch)await add.tap();else{await add.focus();await page.keyboard.press("Enter");}
      const added=await state(),t=added.trips[added.current],original=before.trips[before.current];
      assert.equal(t.active,original.active);
      assert.deepEqual(t.plans.slice(0,2),original.plans);
      assert.equal(t.plans.length,3);
      assert.equal(await add.count(),0);
      await open("Undo");
      assert.deepEqual(await state(),before);
      await open("Compare");await page.getByRole("button",{name:"Add coast option"}).click();
      await page.selectOption("#plan","2");
      await open("Itinerary");
      assert.match(await page.innerText('[data-day="2027-05-16"]'),/SGN → DAD/);
      assert.match(await page.innerText('[data-day="2027-05-20"]'),/DAD → SGN/);
      assert.equal(await page.locator("[data-day]").count(),13);
      await layout();
      await open("Explore");await page.fill("#search","Workshop With Lynn");
      const card=page.locator("#results .idea");
      assert.equal(await card.count(),1);
      await card.locator(".shot").click();
      assert.match(await page.innerText("form.sheet"),/250,000 ₫ each/);
      assert.equal(await page.getByRole("link",{name:"Website ↗"}).getAttribute("href"),"https://lanternmakingclasswithlynn.com/");
      await page.locator(".closeSheet").click();
      await card.locator(".star").click();
      await open("Itinerary");
      const shelf=page.locator(".shelfIdea").filter({hasText:"Workshop With Lynn"});
      assert.equal(await shelf.count(),1);
      await shelf.locator(".shelfText").click();
      await page.locator('form [data-act$=":2027-05-19"]').click();
      const planned=await state();
      assert.equal(planned.trips[added.current].plans[2].items.filter(x=>x.name==="Workshop With Lynn · silk lanterns").length,1);
      await page.reload();await page.locator("h1").waitFor();
      assert.match(await page.innerText(".journey"),/Hội An/);
      assert.equal((await state()).trips[added.current].plans.length,3);
      assert.equal(errors.length,0,errors.join("\n"));
      await page.close();
      console.log("Coast option passed at",width);
    }
  }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
