import test from "node:test";
import assert from "node:assert/strict";
import { EngineClient } from "../engine/client.mjs";
import { NEXT_CUBE_PRIORITY } from "../core/prethink.mjs";
import { initialState, legalTurns, legalPaths, boardKey } from "../core/rules.mjs";
class WorkerMock {
  constructor() {
    this.messages = [];
    this.terminated = false;
  }
  postMessage(m) {
    this.messages.push(m);
    if (m.type === "init")
      queueMicrotask(() =>
        this.onmessage({ data: { id: 0, type: "ready", elapsedMs: 2 } }),
      );
  }
  terminate() {
    this.terminated = true;
  }
  reply(data) {
    this.onmessage({ data });
  }
}
const wait = () => new Promise((r) => setTimeout(r, 0));
test("a quick hypothetical cube score cannot satisfy the real Auto decision", async () => {
  const worker = new WorkerMock(), client = new EngineClient({workerFactory: () => worker, openingBook:null});
  const state = initialState({phase:'roll',matchLength:7});
  try {
    const planning = client.analyze(state,{preset:'quick',priority:-20});
    await wait();
    worker.reply({id:worker.messages.at(-1).id,type:'result',result:{type:'cube',settings:{plies:0},equity:.1}});
    await planning;
    assert.equal(client.readyResult(state,{preset:'auto'}),null);
    const actual = client.analyze(state,{preset:'auto',readyOnly:true,priority:NEXT_CUBE_PRIORITY});
    await wait();
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,2);
    assert.equal(worker.messages.at(-1).preset,'auto');
    worker.reply({id:worker.messages.at(-1).id,type:'result',result:{type:'cube',settings:{plies:3},equity:.12}});
    assert.equal((await actual).settings.plies,3);
  } finally {client.destroy();}
});
test("next-turn cube preparation survives background grades and equity, and Roll shares its worker", async () => {
  const worker = new WorkerMock(), client = new EngineClient({workerFactory: () => worker, openingBook:null});
  const state = initialState({phase:'roll',matchLength:7});
  const pending = [];
  try {
    const prepared = client.analyze(state,{preset:'auto',priority:NEXT_CUBE_PRIORITY,readyOnly:true});
    pending.push(prepared); prepared.catch(()=>{});
    await wait();
    const id = worker.messages.at(-1).id;
    for (const options of [{preset:'auto',priority:-10}, {preset:'quick',priority:0,displayOnly:true}]) {
      const work = client.analyze({...state,turn:1},options);
      work.catch(()=>{}); pending.push(work);
    }
    const rolled = client.analyze(state,{preset:'auto',priority:20,readyOnly:true});
    pending.push(rolled); rolled.catch(()=>{});
    await wait();
    assert.equal(worker.terminated,false,'no unnecessary worker restart');
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,1,'foreground roll reuses the running cube check');
    assert.equal(client.active.id,id);
    assert.equal(client.active.priority,20);
    worker.reply({id,type:'result',result:{type:'cube',settings:{plies:3},action:'roll',equity:.05}});
    assert.equal((await prepared).equity,.05);
    assert.equal((await rolled).equity,.05);
  } finally {client.destroy(); await Promise.allSettled(pending);}
});
test("queued grades and rollout options retain the exact request despite caller edits", async () => {
  const worker = new WorkerMock(), client = new EngineClient({ workerFactory: () => worker, openingBook: null });
  const state = initialState({ phase: "move", dice: [3, 1] });
  const submitted = structuredClone(legalTurns(state).at(-1).steps);
  const original = structuredClone(submitted);
  const rollout = { trials: 64, seed: 7788, resume: { completed: 32, moments: [1, 2] } };
  const originalRollout = structuredClone(rollout);
  try {
    const busy = client.analyze(initialState({ phase: "roll" }), { priority: 20 });
    await wait();
    const grade = client.analyze(state, { preset: "expert", submitted, priority: 0 });
    const rolled = client.analyze(state, { submitted, rollout, priority: 0 });
    // Cleanup may cancel these if an assertion fails before worker replies.
    grade.catch(() => {}); rolled.catch(() => {});
    submitted[0].to = "off";
    submitted.pop();
    rollout.trials = 256; rollout.seed = 9999; rollout.resume.moments[0] = 500;
    worker.reply({ id: worker.messages.at(-1).id, type: "result", result: { valid: true } });
    await busy; await wait();
    assert.deepEqual(worker.messages.at(-1).submitted, original);
    worker.reply({ id: worker.messages.at(-1).id, type: "result", result: { valid: true } });
    await grade; await wait();
    assert.deepEqual(worker.messages.at(-1).submitted, original);
    assert.deepEqual(worker.messages.at(-1).rollout, originalRollout);
    worker.reply({ id: worker.messages.at(-1).id, type: "result", result: { valid: true } });
    await rolled;
  } finally { client.destroy(); }
});
test("worker deduplicates requests, rejects cancellation and ignores terminated worker results", async () => {
  const workers = [],
    client = new EngineClient({
      workerFactory: () => {
        const w = new WorkerMock();
        workers.push(w);
        return w;
      },
    }),
    state = initialState({ phase: "move", dice: [3, 1] });
  const a = client.analyze(state),
    b = client.analyze(state);
  // Each caller gets its own context-tagged copy of the shared computation.
  await wait();
  assert.equal(workers[0].messages.filter(m=>m.type === "analyze").length,1);
  const id = workers[0].messages.at(-1).id;
  const rejected = assert.rejects(a, { name: "AbortError" });
  const rejectedB = assert.rejects(b, { name: "AbortError" });
  client.cancel();
  await rejectedB;
  await rejected;
  assert.equal(workers[0].terminated, true);
  const c = client.analyze(state);
  await wait();
  workers[0].reply({ id, type: "result", result: { wrong: true } });
  workers[0].onerror({ message: "late error from terminated worker" });
  workers[1].reply({
    id: workers[1].messages.at(-1).id,
    type: "result",
    result: { valid: true },
  });
  assert.equal((await c).valid, true);
  assert.equal((await client.analyze(state)).cached, true);
  client.destroy();
});
test("worker failure rejects work and permits retry", async () => {
  const workers = [],
    client = new EngineClient({
      workerFactory: () => {
        const w = new WorkerMock();
        workers.push(w);
        return w;
      },
    }),
    s = initialState({ phase: "roll" });
  const promise = client.analyze(s);
  await wait();
  const rejected = assert.rejects(promise, /failed/);
  workers[0].onerror({ message: "worker failed" });
  await rejected;
  const next = client.analyze(s);
  await wait();
  workers[1].reply({
    id: workers[1].messages.at(-1).id,
    type: "result",
    result: { valid: true },
  });
  assert.ok((await next).valid);
  client.destroy();
});
test("cancel during initialization then immediately queue a new position", async () => {
  const workers = [];
  const client = new EngineClient({
    workerFactory: () => {
      const w = new WorkerMock();
      workers.push(w);
      return w;
    },
  });
  try {
    const first = client.analyze(initialState({ phase: "roll" }));
    const rejected = assert.rejects(first, { name: "AbortError" });
    client.cancel();
    const next = client.analyze(initialState({ phase: "move", dice: [3, 1] }));
    await rejected;
    await wait();
    assert.equal(workers.length, 2);
    assert.equal(workers[0].terminated, true);
    assert.equal(workers[1].messages.at(-1).type, "analyze");
    workers[1].reply({
      id: workers[1].messages.at(-1).id,
      type: "result",
      result: { valid: true },
    });
    assert.equal((await next).valid, true);
  } finally {
    client.destroy();
  }
});
test("priority current request terminates background work", async () => {
  const workers = [],
    client = new EngineClient({
      workerFactory: () => {
        const w = new WorkerMock();
        workers.push(w);
        return w;
      },
    });
  const s = initialState({ phase: "roll" }),
    a = client.analyze(s, { priority: 0 });
  await wait();
  const rejected = assert.rejects(a, { name: "AbortError" });
  const b = client.analyze({ ...s, turn: 1 }, { priority: 10 });
  await rejected;
  await wait();
  assert.ok(workers[0].terminated);
  workers[1].reply({
    id: workers[1].messages.at(-1).id,
    type: "result",
    result: { valid: true },
  });
  await b;
  client.destroy();
});

test("cube grading reverses response perspective and honors the opponent’s optimal response", async () => {
  const { gradeCube } = await import("../engine/cube-grade.mjs");
  const r = { type: "cube", outcomes: [0.8, 1.2, 1] };
  assert.ok(
    Math.abs(gradeCube({ phase: "roll", turn: 0 }, r, "roll").error - 0.2) <
      1e-8,
  );
  assert.equal(gradeCube({ phase: "roll", turn: 0 }, r, "double").error, 0);
  assert.ok(
    Math.abs(
      gradeCube({ phase: "double", turn: 0, pending: { by: 0 } }, r, "take")
        .error - 0.2,
    ) < 1e-8,
  );
  assert.equal(
    gradeCube({ phase: "double", turn: 0, pending: { by: 0 } }, r, "pass")
      .error,
    0,
  );
  const tooGood = { type: "cube", outcomes: [1.4, 1.8, 1] };
  assert.ok(
    Math.abs(
      gradeCube({ phase: "roll", turn: 0 }, tooGood, "double").error - 0.4,
    ) < 1e-8,
  );
});

test("hint and arbitrary-move grades reuse one full search, including equivalent dice orders", async () => {
  const worker = new WorkerMock(), client = new EngineClient({workerFactory: () => worker});
  const state = initialState({phase:"move",dice:[3,1]}), turns = legalTurns(state);
  const candidates = turns.map((t,i) => ({...t,equity:1-i/100}));
  const result = {type:"checker",candidates,actual:null,error:null};
  try {
    const hint = client.analyze(state, {preset:"deep"});
    const grade = client.analyze(state, {preset:"deep",submitted:turns.at(-1).steps});
    await wait();
    assert.equal(worker.messages.filter(m=>m.type==="analyze").length,1);
    assert.equal(worker.messages.at(-1).submitted,null);
    worker.reply({id:worker.messages.at(-1).id,type:"result",result});
    assert.equal((await hint).actual,null);
    assert.equal((await grade).actual.key,turns.at(-1).key);
    assert.ok(Math.abs((await grade).error-(turns.length-1)/100)<1e-12);
    const equivalent = legalPaths(state).filter(p=>boardKey(p.state)===turns.at(-1).key);
    for(const path of equivalent) {
      const r=await client.analyze(state,{preset:"deep",submitted:path.steps});
      assert.equal(r.cached,true); assert.equal(r.actual.key,turns.at(-1).key);
    }
    assert.equal(result.actual,null,"caller-specific grading does not contaminate cached hint");
    await assert.rejects(client.analyze(state,{preset:"deep",submitted:turns[0].steps.slice(0,1)}),/Complete/);
    assert.equal(worker.messages.filter(m=>m.type==="analyze").length,1);
  } finally {client.destroy();}
});

test("screened search keeps submitted move in its job identity", async () => {
  const worker = new WorkerMock(), client = new EngineClient({workerFactory:()=>worker});
  const state=initialState({phase:"move",dice:[3,1]}), steps=legalTurns(state).at(-1).steps;
  try {
    const hint=client.analyze(state,{preset:"expert"}); await wait();
    worker.reply({id:worker.messages.at(-1).id,type:"result",result:{candidates:[]}}); await hint;
    const grade=client.analyze(state,{preset:"expert",submitted:steps}); await wait();
    assert.equal(worker.messages.filter(m=>m.type==="analyze").length,2);
    assert.deepEqual(worker.messages.at(-1).submitted,steps);
    worker.reply({id:worker.messages.at(-1).id,type:"result",result:{actual:{key:"scored"}}});
    assert.equal((await grade).actual.key,"scored");
  } finally {client.destroy();}
});

test("a foreground request promotes an already queued background search", async () => {
  const workers=[],client=new EngineClient({workerFactory:()=>{const w=new WorkerMock();workers.push(w);return w;}});
  const state=initialState({phase:"roll"});
  try {
    const busy=client.analyze(state,{priority:0}); await wait();
    const queued=client.analyze({...state,turn:1},{priority:-10});
    const rejected=assert.rejects(busy,{name:"AbortError"});
    const foreground=client.analyze({...state,turn:1},{priority:10});
    await rejected; await wait();
    assert.equal(workers.length,2); assert.ok(workers[0].terminated);
    workers[1].reply({id:workers[1].messages.at(-1).id,type:"result",result:{valid:true}});
    assert.equal((await queued).valid,true);assert.equal((await foreground).valid,true);
  } finally {client.destroy();}
});

test("worker creation and initialization-send failures permit a clean retry", async () => {
  for (const phase of ["create", "send"]) {
    let attempts = 0, worker;
    const client = new EngineClient({ workerFactory: () => {
      if (attempts++ === 0) {
        if (phase === "create") throw new Error("worker unavailable");
        return { terminate() {}, postMessage() { throw new Error("worker unavailable"); } };
      }
      return worker = new WorkerMock();
    } });
    try {
      await assert.rejects(client.analyze(initialState({phase:"roll"})), /unavailable/);
      const retry = client.analyze(initialState({phase:"roll"}));
      await wait();
      worker.reply({id:worker.messages.at(-1).id,type:"result",result:{valid:true}});
      assert.equal((await retry).valid,true);
    } finally { client.destroy(); }
  }
});

test("shared search grades every caller separately even when a grade arrives before the hint", async () => {
  const worker = new WorkerMock(), client = new EngineClient({workerFactory: () => worker});
  const state = initialState({phase:"move",dice:[2,2]}), turns = legalTurns(state);
  const candidates = turns.map((t,i) => ({...t,equity:1-i/100}));
  try {
    const worst = client.analyze(state,{submitted:turns.at(-1).steps});
    const best = client.analyze(state,{submitted:turns[0].steps});
    const hint = client.analyze(state);
    await wait();
    worker.reply({id:worker.messages.at(-1).id,type:"result",result:{candidates,actual:null,error:null}});
    assert.equal((await worst).actual.key,turns.at(-1).key);
    assert.equal((await best).error,0);
    assert.equal((await hint).actual,null);
    assert.equal(worker.messages.filter(m=>m.type==="analyze").length,1);
    assert.equal((await client.analyze(state)).actual,null);
  } finally { client.destroy(); }
});

test("reuse never crosses dice, player, cube, match or rule context", async () => {
  const worker = new WorkerMock(), client = new EngineClient({workerFactory: () => worker});
  const original = initialState({phase:"move",dice:[3,1]});
  const contexts = [
    original,
    {...original, dice:[4,2]},
    {...original, turn:1},
    {...original, cube:{value:2,owner:0}},
    {...original, cube:{value:2,owner:1}},
    {...original, rules:{...original.rules,jacoby:!original.rules.jacoby}},
    initialState({phase:"move",dice:[3,1],matchLength:5,scores:[1,2]}),
    initialState({phase:"move",dice:[3,1],matchLength:5,scores:[2,1]}),
  ];
  try {
    for (const state of contexts) {
      const pending = client.analyze(state);
      await wait();
      worker.reply({id:worker.messages.at(-1).id,type:"result",result:{valid:true}});
      await pending;
    }
    assert.equal(worker.messages.filter(m=>m.type==="analyze").length,contexts.length);
    assert.equal((await client.analyze(original)).cached,true);
  } finally { client.destroy(); }
});

test("deduplicated rollouts deliver completed progress to every subscriber", async () => {
  const worker = new WorkerMock(), client = new EngineClient({workerFactory: () => worker});
  const state = initialState({phase:"move",dice:[3,1]}), seen = [[],[]];
  try {
    const a = client.analyze(state,{rollout:{trials:64,seed:1},onProgress:c=>seen[0].push(c)});
    const b = client.analyze(state,{rollout:{trials:64,seed:1},onProgress:c=>seen[1].push(c)});
    await wait();
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,1);
    const id=worker.messages.at(-1).id;
    worker.reply({id,type:"progress",checkpoint:{trials:32}});
    assert.deepEqual(seen,[[{trials:32}],[{trials:32}]]);
    worker.reply({id,type:"result",result:{valid:true}});
    await Promise.all([a,b]);
  } finally { client.destroy(); }
});

test("rollout grades keep the submitted move in their search identity", async () => {
  const worker = new WorkerMock(), client = new EngineClient({workerFactory:()=>worker});
  const state=initialState({phase:"move",dice:[3,1]}), steps=legalTurns(state).at(-1).steps;
  try {
    const hint=client.analyze(state,{rollout:{trials:64,seed:1}}); await wait();
    worker.reply({id:worker.messages.at(-1).id,type:"result",result:{candidates:[]}}); await hint;
    const grade=client.analyze(state,{submitted:steps,rollout:{trials:64,seed:1}}); await wait();
    assert.equal(worker.messages.filter(m=>m.type==="analyze").length,2);
    assert.deepEqual(worker.messages.at(-1).submitted,steps);
    worker.reply({id:worker.messages.at(-1).id,type:"result",result:{valid:true}}); await grade;
  } finally {client.destroy();}
});

const screenedFixture = (state, plies) => ({
  type: 'checker', status: 'complete', settings: {plies},
  candidates: legalTurns(state).slice(0,2).map((t,i)=>({key:t.key,steps:t.steps,equity:.2-i*.03,probabilities:[.5,.1,0,.1,0]})),
  actual: null, error: null, screening: {plies:2,finalists:2},
});
test('3/4-ply hints grade a listed legal move without repeating search, with isolated returned data', async()=>{
  const s=initialState({phase:'move',dice:[3,1]});
  for(const [preset,plies] of [['expert',3],['research',4]]){
    const worker=new WorkerMock(),client=new EngineClient({workerFactory:()=>worker,openingBook:null});
    try{
      const pending=client.analyze(s,{preset});await wait();
      const result=screenedFixture(s,plies);
      worker.reply({id:worker.messages.at(-1).id,type:'result',result});
      const hint=await pending,steps=structuredClone(hint.candidates[1].steps),key=hint.candidates[1].key;
      hint.candidates[1].equity=999;hint.candidates[0].probabilities[0]=999;
      const grade=await client.analyze(s,{preset,submitted:steps});
      assert.equal(grade.actual.key,key);assert.ok(Math.abs(grade.error-.03)<1e-12);
      assert.equal(grade.reusedHint,true);assert.equal(grade.settings.plies,plies);
      assert.equal(grade.candidates[0].probabilities[0],.5);
      grade.actual.equity=999;grade.screening.finalists=999;
      const again=await client.analyze(s,{preset,submitted:steps});
      assert.equal(again.screening.finalists,2);assert.ok(Math.abs(again.error-.03)<1e-12);
      const plain=await client.analyze(s,{preset});assert.equal(plain.actual,null);
      plain.candidates[0].equity=999;
      assert.equal((await client.analyze(s,{preset})).candidates[0].equity,.2);
      assert.equal(worker.messages.filter(m=>m.type==='analyze').length,1);
    }finally{client.destroy();}
  }
});
test('queued screened grades reuse a completed hint and promote it without cancelling its work',async()=>{
  const worker=new WorkerMock(),client=new EngineClient({workerFactory:()=>worker,openingBook:null});
  const s=initialState({phase:'move',dice:[3,1]}),result=screenedFixture(s,3);
  try{
    const hint=client.analyze(s,{preset:'expert',priority:-10});await wait();
    const a=client.analyze(s,{preset:'expert',submitted:result.candidates[1].steps,priority:-10});
    const b=client.analyze(s,{preset:'expert',submitted:result.candidates[1].steps,priority:10});
    assert.equal(client.queue.length,1);assert.equal(client.active.priority,10);assert.equal(worker.terminated,false);
    worker.reply({id:worker.messages.at(-1).id,type:'result',result});await hint;
    assert.equal((await a).reusedHint,true);assert.equal((await b).actual.key,result.candidates[1].key);
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,1);
  }finally{client.destroy();}
});
test('an omitted move, different preset or context, Auto and rollouts still require their own search',async()=>{
  const s=initialState({phase:'move',dice:[3,1]});
  for(const change of [
    {submitted:legalTurns(s).at(-1).steps},
    {preset:'research'}, {preset:'auto'}, {rollout:{trials:64,seed:1}},
    {state:{...s,cube:{value:2,owner:0}}},
    {state:{...s,matchLength:7,scores:[2,4]}},
    {state:{...s,rules:{...s.rules,jacoby:true}}},
  ]){
    const worker=new WorkerMock(),client=new EngineClient({workerFactory:()=>worker,openingBook:null});
    try{
      const r=screenedFixture(s,3),hint=client.analyze(s,{preset:'expert'});await wait();
      worker.reply({id:worker.messages.at(-1).id,type:'result',result:r});await hint;
      const {state=s,...options}=change;
      const grade=client.analyze(state,{preset:'expert',submitted:r.candidates[1].steps,...options});await wait();
      assert.equal(worker.messages.filter(m=>m.type==='analyze').length,2,JSON.stringify(change));
      worker.reply({id:worker.messages.at(-1).id,type:'result',result:screenedFixture(state,options.preset==='research'?4:3)});await grade;
    }finally{client.destroy();}
  }
});

test('Auto grading does not reuse an Auto hint that stopped on a clear lead',async()=>{
  const s=initialState({phase:'move',dice:[3,1]}),worker=new WorkerMock();
  const client=new EngineClient({workerFactory:()=>worker,openingBook:null});
  try{
    const hint=client.analyze(s,{preset:'auto'});await wait();
    const r={...screenedFixture(s,3),budget:{reason:'clear-lead'}};
    worker.reply({id:worker.messages.at(-1).id,type:'result',result:r});await hint;
    const grade=client.analyze(s,{preset:'auto',submitted:r.candidates[1].steps});await wait();
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,2);
    worker.reply({id:worker.messages.at(-1).id,type:'result',result:{...screenedFixture(s,3),budget:{reason:'predicted-cost'}}});
    assert.equal((await grade).settings.plies,3);
  }finally{client.destroy();}
});

test('playing the clear Auto leader reuses its completed evaluation without a second search',async()=>{
  const s=initialState({phase:'move',dice:[3,1]}),worker=new WorkerMock();
  const client=new EngineClient({workerFactory:()=>worker,openingBook:null});
  try {
    const pending=client.analyze(s,{preset:'auto'});await wait();
    const r={...screenedFixture(s,3),budget:{reason:'clear-lead'}};
    worker.reply({id:worker.messages.at(-1).id,type:'result',result:r});await pending;
    const grade=await client.analyze(s,{preset:'auto',submitted:r.candidates[0].steps});
    assert.equal(grade.error,0);assert.equal(grade.reusedHint,true);assert.equal(grade.settings.plies,3);
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,1);
  } finally {client.destroy();}
});

test('book and cube cache hits are isolated from edits to returned outcomes',async()=>{
  const source={type:'checker',status:'complete',settings:{plies:3},candidates:[{equity:.12,probabilities:[.5,.1,0,.1,0]}]};
  const book=new EngineClient({openingBook:{lookup:async()=>structuredClone(source)},workerFactory:()=>{throw Error('Unexpected native worker');}});
  try{
    const s=initialState({phase:'move',dice:[3,1],matchLength:0,rules:{jacoby:true}});
    const first=await book.analyze(s);first.candidates[0].equity=99;
    const second=await book.analyze(s);assert.equal(second.candidates[0].equity,.12);
    second.candidates[0].probabilities[0]=99;
    assert.equal((await book.analyze(s)).candidates[0].probabilities[0],.5);
  }finally{book.destroy();}
  const worker=new WorkerMock(),client=new EngineClient({workerFactory:()=>worker,openingBook:null});
  try{
    const s=initialState({phase:'roll'}),pending=client.analyze(s);await wait();
    worker.reply({id:worker.messages.at(-1).id,type:'result',result:{type:'cube',outcomes:[.2,.1,1]}});
    (await pending).outcomes[0]=99;
    assert.equal((await client.analyze(s)).outcomes[0],.2);
  }finally{client.destroy();}
});

test('opposite dice orders share one evaluation with exact caller metadata and independent results',async()=>{
  const worker=new WorkerMock(),client=new EngineClient({workerFactory:()=>worker,openingBook:null});
  const {positionKey}=await import('../core/rules.mjs');
  try {
    const a=initialState({phase:'move',dice:[1,4]}),b={...a,dice:[4,1]};
    const first=client.analyze(a,{preset:'deep'});await wait();
    worker.reply({id:worker.messages.at(-1).id,type:'result',result:{type:'checker',positionKey:positionKey(b),settings:{plies:2},candidates:[]}});
    const one=await first,two=await client.analyze(b,{preset:'deep'});
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,1);
    assert.equal(one.positionKey,positionKey(a));assert.equal(two.positionKey,positionKey(b));assert.equal(two.cached,true);
    one.candidates.push({bad:true});assert.deepEqual(two.candidates,[]);
  } finally {client.destroy();}
});
test('completed Auto forecasts/max-depth can grade evaluated finalists without rerunning; other stops cannot',async()=>{
  for(const reason of ['predicted-cost','maximum-depth']) {
    const worker=new WorkerMock(),client=new EngineClient({workerFactory:()=>worker,openingBook:null});
    const s=initialState({phase:'move',dice:[4,1]});
    try {
      const candidates=legalTurns(s).slice(0,2).map((c,i)=>({...c,equity:.3-i*.01}));
      const first=client.analyze(s,{preset:'auto',priority:-5});await wait();
      const grade=client.analyze(s,{preset:'auto',submitted:candidates[1].steps,priority:20});
      worker.reply({id:worker.messages.at(-1).id,type:'result',result:{type:'checker',status:'complete',settings:{plies:3},budget:{reason},candidates}});
      await first;const result=await grade;
      assert.equal(worker.messages.filter(m=>m.type==='analyze').length,1);
      assert.equal(result.reusedHint,true);assert.equal(result.actual.key,candidates[1].key);
      assert.ok(Math.abs(result.error-.01)<1e-8);
    } finally {client.destroy();}
  }
});

test('queued unlisted Auto grade sends the completed root basis without restarting its search',async()=>{
  const worker=new WorkerMock(),client=new EngineClient({workerFactory:()=>worker,openingBook:null});
  const s=initialState({phase:'move',dice:[4,1]}),turns=legalTurns(s);
  let unlisted=0;
  try {
    const candidates=turns.slice(0,2).map((c,i)=>({...c,equity:.3-i*.01}));
    const hint=client.analyze(s,{preset:'auto',priority:-5});await wait();
    const grade=client.analyze(s,{preset:'auto',submitted:turns.at(-1).steps,priority:20,onUnlisted:()=>unlisted++});
    const result={type:'checker',status:'complete',settings:{plies:3},budget:{reason:'predicted-cost'},candidates};
    worker.reply({id:worker.messages.at(-1).id,type:'result',result});await hint;await wait();
    const request=worker.messages.at(-1);
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,2);
    assert.deepEqual(request.prepared,result);
    assert.equal(unlisted,1,"unlisted notification arrives before its score");
    assert.deepEqual(request.submitted,turns.at(-1).steps);
    worker.reply({id:request.id,type:'result',result:{...result,actual:{key:turns.at(-1).key,equity:.2},error:.1}});
    assert.equal((await grade).actual.key,turns.at(-1).key);
  } finally {client.destroy();}
});

test('live equity can reuse prepared and intermediate results without resolving Auto early', async () => {
  const worker = new WorkerMock(), client = new EngineClient({workerFactory:()=>worker, openingBook:null});
  const state=initialState({phase:'move', dice:[1,4]}), candidates=legalTurns(state).slice(0,3).map((c,i)=>({...c,equity:.3-i*.02}));
  try {
    let resolved=false;
    const first=client.analyze(state,{preset:'auto',priority:-20}).then(r=>{resolved=true;return r;});
    await wait();
    const result={status:'complete',type:'checker',perspective:0,candidates,settings:{plies:0,name:'Quick'}};
    const id=worker.messages.at(-1).id;
    worker.reply({id,type:'evaluation',result});
    assert.equal(resolved,false,'display progress does not bypass minimum search depth');
    const stages=[];
    const joined=client.analyze(state,{preset:'auto',onEvaluation:r=>stages.push(r),priority:10});
    assert.equal(stages.length,1,'late subscriber immediately sees the completed stage');
    const display=client.peek({...state,dice:[4,1]},{preset:'auto',submitted:candidates[1].steps});
    assert.ok(Math.abs(display.actual.equity-.28)<1e-12);
    display.candidates[0].equity=99;
    assert.equal(client.peek(state,{preset:'auto'}).candidates[0].equity,.3);
    for (const changed of [{...state,turn:1},{...state,dice:[2,4]}, {...state,cube:{value:2,owner:0}}])
      assert.equal(client.peek(changed,{preset:'auto'}),null,'no reading crosses decision context');
    assert.equal(client.peek(state,{preset:'expert'}),null);
    worker.reply({id,type:'result',result:{...result,settings:{plies:3,name:'Expert'},budget:{reason:'predicted-cost'}}});
    await first;await joined;
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,1,'one worker search serves both consumers');
    assert.equal(client.peek(state,{preset:'auto'}).settings.plies,3);
  } finally {client.destroy();}
});

test('equity observers reuse every preset, preserve deepest/reference readings, and detach', () => {
  const client = new EngineClient({openingBook:null});
  const state = initialState({phase:'move',dice:[1,4]});
  const seen = [], other = [];
  const unsubscribe = client.subscribeReading(state, r => seen.push(r));
  const detachOther = client.subscribeReading({...state,dice:[2,4]}, r => other.push(r));
  const job = {key:'fixed',preset:'expert',state:{...state,dice:[4,1]}};
  const result = {status:'complete',type:'checker',perspective:0,settings:{plies:3},candidates:[{key:'a',equity:.12}]};
  try {
    client.rememberReading(job, result);
    assert.equal(seen.length,1);
    assert.equal(client.peek(state,{preset:'auto'}),null,'actual preset-specific consumers remain isolated');
    assert.equal(client.peek(state,{preset:null}).settings.plies,3);
    client.rememberReading(job,{...result,settings:{plies:0}});
    assert.equal(seen.length,1,'late shallow stage cannot replace a deeper result');
    client.rememberReading({...job,key:'quick',preset:'quick'},{...result,settings:{plies:0}});
    assert.equal(seen.at(-1).settings.plies,3,'another preset cannot downgrade the bar');
    client.rememberReading({...job,key:'book'},{...result,method:'reference',settings:{plies:0}});
    assert.equal(seen.at(-1).method,'reference');
    client.rememberReading({...job,key:'research',preset:'research'},{...result,settings:{plies:4}});
    assert.equal(seen.at(-1).method,'reference','published rollout takes priority over a tree estimate');
    assert.equal(other.length,0,'different rolls never receive the reading');
    let immediate;
    const detach = client.subscribeReading(state, r => immediate=r);
    assert.equal(immediate.method,'reference'); detach();
    const count=seen.length; unsubscribe();
    client.rememberReading(job,result);
    assert.equal(seen.length,count);
    detachOther();
    assert.equal(client.readingListeners.size,0);
  } finally {unsubscribe();detachOther();client.destroy();}
});

test('fixed-depth preview and a queued equity request share the worker without resolving play early', async () => {
  const worker=new WorkerMock(),client=new EngineClient({workerFactory:()=>worker,openingBook:null});
  const state=initialState({phase:'move',dice:[3,1]});
  let resolved=false;
  const stop=client.subscribeReading(state,()=>client.cancelWhere(j=>j.displayOnly));
  try {
    const full=client.analyze(state,{preset:'expert',priority:-5}).then(r=>{resolved=true;return r;});
    await wait();const id=client.active.id;
    const preview=client.analyze(state,{preset:'quick',priority:0,displayOnly:true});
    const rejected=assert.rejects(preview,{name:'AbortError'});
    assert.equal(worker.terminated,false);
    assert.equal(client.active.id,id);
    assert.equal(client.active.priority,-5,'a display observer must not promote speculation into uncancellable foreground work');
    const result={status:'complete',type:'checker',perspective:0,settings:{plies:0},candidates:[]};
    worker.reply({id,type:'evaluation',result});
    await rejected;
    assert.equal(resolved,false,'quick equity is not a completed fixed-depth analysis');
    assert.equal(client.queue.length,0,'ready equity drops its unnecessary queued preview');
    worker.reply({id,type:'result',result:{...result,settings:{plies:3}}});
    assert.equal((await full).settings.plies,3);
    assert.equal(worker.messages.filter(m=>m.type==='analyze').length,1);
  } finally {stop();client.destroy();}
});

test('an actual Quick decision still preempts a slower same-position search', async () => {
  const workers=[],client=new EngineClient({openingBook:null,workerFactory:()=>{
    const w=new WorkerMock();workers.push(w);return w;
  }});
  const state=initialState({phase:'move',dice:[6,4]});
  try {
    const background=client.analyze(state,{preset:'expert',priority:-5});
    const cancelled=assert.rejects(background,{name:'AbortError'});
    await wait();
    const action=client.analyze(state,{preset:'quick',priority:10});
    await cancelled;await wait();
    assert.equal(workers[0].terminated,true);
    workers[1].reply({id:client.active.id,type:'result',result:{valid:true}});
    assert.equal((await action).valid,true);
  } finally {client.destroy();}
});

test('a real decision joining an equity preview protects it from display cancellation', async () => {
  const worker=new WorkerMock(),client=new EngineClient({workerFactory:()=>worker,openingBook:null});
  const state=initialState({phase:'roll'});
  try {
    const display=client.analyze(state,{preset:'quick',priority:0,displayOnly:true});
    await wait();
    const playing=client.analyze(state,{preset:'quick',priority:10});
    client.cancelWhere(j=>j.displayOnly);
    assert.ok(client.active);
    assert.equal(client.active.displayOnly,false);
    worker.reply({id:client.active.id,type:'result',result:{valid:true}});
    assert.equal((await display).valid,true);assert.equal((await playing).valid,true);
  } finally {client.destroy();}
});

test('a stalled book lookup does not block a new display or discard a warm native worker', async () => {
  const worker=new WorkerMock();let finishBook;
  const client=new EngineClient({workerFactory:()=>worker,openingBook:{
    eligible:(_s,o)=>o.useBook,lookup:()=>new Promise(r=>{finishBook=r;})}});
  const state=initialState({phase:'move',dice:[3,1]});
  try {
    const warm=client.analyze(state,{preset:'quick',useBook:false});await wait();
    worker.reply({id:client.active.id,type:'result',result:{valid:true}});await warm;
    const background=client.analyze(state,{preset:'auto',priority:-5});
    const cancelled=assert.rejects(background,{name:'AbortError'});
    const fresh={...state,dice:[4,2]};
    const display=client.analyze(fresh,{preset:'quick',useBook:false,priority:0,displayOnly:true});
    await cancelled;await wait();
    assert.equal(client.active?.preset,'quick','no wait for slow book fetch');
    assert.equal(worker.terminated,false,'idle native worker survives book cancellation');
    finishBook({status:'complete',settings:{plies:4},candidates:[]});await wait();
    assert.equal(client.peek(state,{preset:'auto'}),null,'late cancelled book result cannot publish');
    worker.reply({id:client.active.id,type:'result',result:{valid:true}});
    assert.equal((await display).valid,true);
  } finally {client.destroy();}
});

test('a hung display-only quick search has a short bounded timeout and can retry', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const workers=[],client=new EngineClient({openingBook:null,workerFactory:()=>{
    const w=new WorkerMock();workers.push(w);return w;
  }});
  const state=initialState({phase:'roll'});
  try {
    const first=client.analyze(state,{preset:'quick',displayOnly:true});
    const rejected=assert.rejects(first,/time limit/);
    await new Promise(setImmediate);
    t.mock.timers.tick(5001);await rejected;
    assert.equal(workers[0].terminated,true);
    const retry=client.analyze(state,{preset:'quick',displayOnly:true});
    await new Promise(setImmediate);
    workers[1].reply({id:client.active.id,type:'result',result:{valid:true}});
    assert.equal((await retry).valid,true);
  } finally {client.destroy();}
});
test("a book-eligible request queued during worker startup still uses the opening book", async () => {
  // A display-only quick search starts the worker. A bot decision for a book
  // position, queued at higher priority before startup finishes, must not be
  // sent straight to WASM once the worker is ready.
  class SlowStartWorker extends WorkerMock {
    postMessage(m) { this.messages.push(m); }
    ready() { this.onmessage({ data: { id: 0, type: "ready", elapsedMs: 2 } }); }
  }
  const worker = new SlowStartWorker();
  const book = {
    eligible: (_state, { useBook = true } = {}) => useBook,
    mayHave: () => true,
    lookup: async () => ({ type: "checker", status: "complete", method: "precomputed", book: { stage: "third-turn" },
      settings: { plies: 3 }, candidates: [{ steps: [], equity: 0, key: "book" }] }),
  };
  const client = new EngineClient({ workerFactory: () => worker, openingBook: book });
  const state = initialState({ phase: "move", dice: [3, 1], matchLength: 0, rules: { jacoby: true } });
  try {
    client.analyze(state, { preset: "quick", useBook: false, displayOnly: true, priority: 0 }).catch(() => {});
    await wait();
    const decision = client.analyze(state, { preset: "quick", priority: 10 });
    await wait();
    worker.ready();
    const result = await Promise.race([decision, new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Book-eligible decision was sent to the worker")), 1000))]);
    assert.equal(result.book?.stage, "third-turn");
    // Only the display-only search may reach the worker.
    assert.ok(worker.messages.filter(m => m.type === "analyze").length <= 1);
  } finally {
    client.destroy();
  }
});
test("a stored opening answer never waits for an engine that is still loading", async () => {
  const worker = new WorkerMock();
  worker.postMessage = m => worker.messages.push(m); // Never becomes ready.
  const rules = {cube:true, jacoby:true, automaticDoubles:0, immediateRedoubles:-1};
  const opening = initialState({phase:'move', dice:[3,1], matchLength:0, rules});
  const answer = {type:'checker', status:'complete', method:'reference', settings:{plies:null}, candidates:[{key:'best'}], book:{}};
  const lookups = [];
  const book = {eligible:(s,{kind}) => kind === 'checker', mayHave:() => true, hasEntry:() => false,
    lookup:async s => { lookups.push(s.dice.join('')); return s.dice[0] === 3 ? structuredClone(answer) : null; }};
  const client = new EngineClient({workerFactory:() => worker, openingBook:book});
  const swallow = promise => { promise.catch(() => {}); return promise; };
  try {
    // A higher-priority cube search and an unlisted position are both stuck
    // behind the download; the opening still answers, and only once each.
    swallow(client.analyze({...opening, phase:'roll', dice:[]}, {preset:'auto', priority:30}));
    await wait();
    swallow(client.analyze({...opening, dice:[6,5]}, {preset:'auto', priority:20}));
    await wait();
    assert.equal((await client.analyze(opening, {preset:'auto', priority:5})).method, 'reference');
    assert.deepEqual(lookups, ['65', '31']);
    assert.equal(worker.terminated, false, 'the engine keeps loading');
    assert.equal(worker.messages.length, 1, 'one init, no search');
    // Cancelling a lookup in progress must not abandon the loading engine.
    book.lookup = () => new Promise(() => {});
    const stuck = swallow(client.analyze({...opening, dice:[4,2]}, {preset:'auto', priority:-5}));
    await wait();
    client.cancelWhere(job => job.priority < 0);
    await assert.rejects(stuck, {name:'AbortError'});
    assert.equal(worker.terminated, false);
    worker.reply({id:0, type:'ready', elapsedMs:1});
    await wait();
    assert.equal(worker.messages.filter(m => m.type === 'analyze').length, 1, 'live work starts once ready');
    assert.equal(worker.messages.at(-1).kind, 'cube', 'highest priority first');
  } finally { client.destroy(); }
});
