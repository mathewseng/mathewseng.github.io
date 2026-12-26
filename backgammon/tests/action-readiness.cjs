// Actual Play + GNUbg, desktop and touch. No canned solver answers. A held
// IndexedDB transaction tests rendering independence from slow storage.
const assert=require('node:assert/strict');
const path=require('node:path');
const {waitForAsync}=require('./play-helpers.cjs');
module.exports=async function actionReadiness(browser,base,out,name){
 const reports=[];
 for(const touch of [false,true]){
  const ctx=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1366,height:768},hasTouch:touch,serviceWorkers:'block'});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(base+'/backgammon/');
   await page.evaluate(async()=>{
    const r=await import('/backgammon/core/rules.mjs'), st=await import('/backgammon/core/storage.mjs');
    const {localConfig,defaultPlayRules}=await import('/backgammon/core/play-session.mjs');
    const s=r.initialState({phase:'move',turn:1,dice:[3,1],matchLength:0,rules:defaultPlayRules(0)});
    st.saveSettings({equityBar:true,analysisAhead:true,motion:'full'});
    await st.put('work',{id:'play',game:{id:'action-readiness',started:true,state:s,initial:s,events:[],names:['You','GNUbg'],config:localConfig(),localRolls:{version:1,seed:'1b'.padStart(64,'0'),cursor:0}},draft:[]});
   });
   await page.goto(base+'/backgammon/play/');
   await page.waitForFunction(()=>document.documentElement.dataset.appReady==='true');
   const coarse=await page.evaluate(()=>matchMedia('(pointer: coarse)').matches);
   assert.equal(coarse,touch,'fixture must exercise the intended pointer policy');
   console.log('action-readiness', {touch, coarse});
   await page.evaluate(async()=>{
    const {EngineClient}=await import('/backgammon/engine/client.mjs');
    window.readiness={calls:[],starts:0};
    const analyze=EngineClient.prototype.analyze,start=EngineClient.prototype.start;
    EngineClient.prototype.start=function(...args){if(!this.worker)readiness.starts++;return start.apply(this,args)};
    EngineClient.prototype.analyze=function(state,options={}){
     const row={state,options,at:performance.now()};readiness.calls.push(row);
     return analyze.call(this,state,options).then(result=>{row.result=result;row.ms=performance.now()-row.at;return result},error=>{row.error=error.name;throw error});
    };
   });
   // The opponent's checker animation is brief; record it rather than poll for it.
   await page.evaluate(()=>{
    const seen=()=>document.querySelector('#board .moving-checker')&&(readiness.sawMovingChecker=true);
    new MutationObserver(seen).observe(document.querySelector('#board'),{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
   });
   await page.locator('#resume-match')[touch?'tap':'click']();
   await page.waitForFunction(()=>readiness.sawMovingChecker,null,{timeout:90000});
   await page.locator('#board .last-move-ghost').first().waitFor({state:'attached',timeout:90000});
   // Both modes prepare the real next cube decision. Coarse-pointer Play
   // intentionally skips speculative future checker rolls to reduce work.
   await page.waitForFunction(()=>readiness.calls.some(c=>c.state.phase==='roll'&&c.state.turn===0&&c.options.priority===3&&c.result),null,{timeout:90000});
   if(!coarse) await page.waitForFunction(()=>readiness.calls.some(c=>c.state.phase==='move'&&c.state.turn===0&&c.options.priority===-20&&c.result),null,{timeout:90000});
   await page.waitForFunction(()=>document.querySelector('#roll')&&!document.querySelector('#roll').disabled);
   const preRollSpeculative=await page.evaluate(()=>readiness.calls.filter(c=>c.state.phase==='move'&&c.state.turn===0&&c.options.priority===-20).length);
   if(coarse) assert.equal(preRollSpeculative,0,'touch must not speculate about future checker rolls before Roll');
   assert.equal(page.workers().filter(w=>new URL(w.url()).pathname.endsWith('/engine/worker.mjs')).length,1,
    'equity and preparation share the one live engine');
   assert.equal(page.workers().filter(w=>new URL(w.url()).pathname.endsWith('/core/progress-worker.mjs')).length,1,
    'progress saves use their own worker, separate from evaluation and input');
   await page.evaluate(async()=>{
    const {database}=await import('/backgammon/core/storage.mjs');
    const db=await database(),tx=db.transaction('work','readwrite'),store=tx.objectStore('work');
    readiness.storageUntil=performance.now()+1000;
    const hold=()=>{const req=store.get('play');req.onsuccess=()=>{if(performance.now()<readiness.storageUntil)hold()}};hold();
    readiness.storageFinished=false;tx.oncomplete=()=>{readiness.storageFinished=true};
    readiness.tapAt=performance.now();
    const observer=new MutationObserver(()=>{
     if(!document.querySelector('#board .board-dice:not(.last-roll)'))return;
     readiness.visualMs=performance.now()-readiness.tapAt;
     readiness.renderedBeforeStorage=!readiness.storageFinished;
     readiness.equityAtRender=document.querySelector('#equity-bar').dataset.state;
     observer.disconnect();
    });observer.observe(document.querySelector('#board'),{subtree:true,childList:true});
   });
   if(touch){
    const b=await page.locator('#board .bg-board').boundingBox();await page.touchscreen.tap(b.x+b.width*.3,b.y+b.height*.5);
   }else await page.keyboard.press('c');
   await page.waitForFunction(()=>readiness.visualMs!==undefined);
   const result=await page.evaluate(()=>({visualMs:readiness.visualMs,renderedBeforeStorage:readiness.renderedBeforeStorage,equityAtRender:readiness.equityAtRender,
    preRollSpeculative:readiness.calls.filter(c=>c.at<readiness.tapAt&&c.state.phase==='move'&&c.state.turn===0&&c.options.priority===-20).length,
    preparations:readiness.calls.filter(c=>c.state.phase==='move'&&c.state.turn===0&&c.options.priority===-20&&c.result).map(c=>({ms:c.ms,plies:c.result.settings.plies})),
    roll:readiness.calls.find(c=>c.state.phase==='roll'&&c.state.turn===0&&c.options.priority===20)?.result?.cached,
    equity:[...document.querySelectorAll('.equity-number')].map(n=>n.textContent).filter(Boolean)}));
   assert.equal(result.renderedBeforeStorage,true,'dice render without waiting for storage');
   assert.ok(result.visualMs<500,JSON.stringify(result));
   assert.equal(result.roll,true,'rolling reuses the prepared cube decision');
   if(coarse) assert.equal(result.preRollSpeculative,0,'no speculative checker analysis started before the touch roll');
   if(!coarse){
    assert.equal(result.equityAtRender,'ready','desktop prepared checker equity appears with the dice');
    assert.match(result.equity[0],/^\d+\.\d{3}$/);
   }
   // Touch can compute the committed checker equity after rendering; it must
   // still show a numeric, ready reading without any extra user interaction.
   await page.waitForFunction(()=>document.querySelector('#equity-bar')?.dataset.state==='ready'&&[...document.querySelectorAll('.equity-number')].some(n=>/^\d+\.\d{3}$/.test(n.textContent)),null,{timeout:90000});
   result.equityEventually=await page.locator('.equity-number').allTextContents();
   result.equityEventuallyMs=await page.evaluate(()=>performance.now()-readiness.tapAt);
   await waitForAsync(page,async()=>{
    const {get}=await import('/backgammon/core/storage.mjs');const w=await get('work','play');return w.game.localRolls.cursor===1&&w.game.state.turn===0&&w.game.state.phase==='move';
   });
   const saved=await page.evaluate(async()=>{const {get}=await import('/backgammon/core/storage.mjs');return (await get('work','play')).game});
   assert.equal(saved.events.filter(e=>e.action.type==='roll').length,1,'exactly one roll was persisted');
   assert.equal(saved.localRolls.cursor,1,'the seeded roll was consumed exactly once');
   if(coarse) assert.ok(await page.evaluate(dice=>readiness.calls.some(c=>c.at>=readiness.tapAt&&c.state.phase==='move'&&c.state.turn===0&&[...c.state.dice].sort().join()===dice&&c.options.priority!==-20),[...saved.state.dice].sort().join()),'touch requests equity for its actual checker roll');
   await page.screenshot({path:path.join(out,`${name}-ready-${touch?'phone':'desktop'}.png`)});
   assert.deepEqual(errors,[]);reports.push({touch,coarse,...result});
  }catch(error){
   const state=await page.evaluate(()=>({
    coarse:matchMedia('(pointer: coarse)').matches,
    rollDisabled:document.querySelector('#roll')?.disabled,
    equity:document.querySelector('#equity-bar')?.dataset.state,
    calls:window.readiness?.calls.map(c=>({
     phase:c.state.phase,turn:c.state.turn,priority:c.options.priority,
     readyOnly:c.options.readyOnly,result:!!c.result,error:c.error,ms:c.ms,cached:c.result?.cached
    }))
   })).catch(e=>String(e));
   console.error('action-readiness failure',JSON.stringify({touch,errors,state},null,2));
   throw error;
  }finally{await ctx.close()}
 }
 return reports;
};
