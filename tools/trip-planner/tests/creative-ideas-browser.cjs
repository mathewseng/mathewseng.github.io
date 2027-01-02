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
    for(const width of [390,1360]){
      const touch=width===390;
      const page=await browser.newPage({viewport:{width,height:844},hasTouch:touch,isMobile:touch});
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("trip-explorer-v1")));
      const open=label=>page.getByRole("button",{name:label,exact:true}).first().click();
      const layout=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.goto(url);await page.locator("h1").waitFor();
      await open("Compare");await page.selectOption("#plan","1");await page.selectOption("#plan","0");
      const original=await read();
      const getTrip=s=>s.trips[s.current];
      const names=["9base / NOTE · make your own perfume","Ceramic4You · paint ceramics"];
      const base=getTrip(original);
      assert.equal(base.places.filter(y=>names.includes(y.name)).length,2);
      await page.evaluate(names=>{
        const key="trip-explorer-v1",s=JSON.parse(localStorage.getItem(key)),t=s.trips[s.current];
        delete t.saigonCreativeIdeas; t.places=t.places.filter(x=>!names.includes(x.name));
        t.places.push({id:79,name:"My custom workshop",city:"Saigon",custom:true,star:true});
        localStorage.setItem(key,JSON.stringify(s));
      },names);
      const legacy=await read();
      await page.reload();await page.locator("h1").waitFor();
      await open("Compare");await page.selectOption("#plan","1");await page.selectOption("#plan","0");
      const migrated=getTrip(await read());
      assert.deepEqual(migrated.plans,getTrip(legacy).plans);
      assert.deepEqual(migrated.places.slice(0,getTrip(legacy).places.length),getTrip(legacy).places);
      assert.equal(new Set(migrated.places.map(x=>String(x.id))).size,migrated.places.length);
      await open("Explore");
      for(const [name,search,cost,source] of [
        [names[0],"9base",/\$51\.84/, "https://workshop.thescentnote.com/perfume-workshop-at-saigon-scent-lab/"],
        [names[1],"Ceramic4You",/432,000 ₫ each/, "https://www.ceramic4you.art/en"],
      ]){
        await page.fill("#search",search);const card=page.locator("#results .idea");
        assert.equal(await card.count(),1);
        await layout();
        if(touch)await card.locator(".shot").tap();else await card.locator(".shot").click();
        assert.match(await page.innerText("form.sheet"),cost);
        assert.equal(await page.getByRole("link",{name:"Website ↗"}).getAttribute("href"),source);
        assert.match(await page.innerText("form.sheet"),/Checked 2027-01-02/);
        await page.locator(".closeSheet").click();
        await card.locator(".star").click();
      }
      await open("Itinerary");
      for(const name of names){
        const shelf=page.locator(".shelfIdea").filter({hasText:name});assert.equal(await shelf.count(),1);
        const action=shelf.locator(".shelfText");
        if(touch)await action.tap();else await action.click();
        await page.locator('form [data-act$=":2027-02-25"]').click();
      }
      const added=getTrip(await read());
      assert.equal(added.plans[0].items.filter(x=>names.includes(x.name)).length,2);
      assert.deepEqual(added.plans[1],base.plans[1]);
      assert.deepEqual(added.plans[0].costs,base.plans[0].costs);
      await page.reload();await page.locator("h1").waitFor();
      const restored=getTrip(await read());assert.deepEqual(restored,added);
      await open("Itinerary");assert.match(await page.locator('[data-day="2027-02-25"]').innerText(),/9base/);
      assert.match(await page.locator('[data-day="2027-02-25"]').innerText(),/Ceramic4You/);
      await layout();assert.equal(errors.length,0,errors.join("\n"));
      await page.close();console.log("Creative ideas passed at",width);
    }
  }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
