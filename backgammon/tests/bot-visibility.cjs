const assert = require('node:assert/strict');
const {waitWork, work} = require('./play-helpers.cjs');

module.exports = async (browser, base) => {
  const context = await browser.newContext({hasTouch:true, reducedMotion:'reduce'});
  const page = await context.newPage();
  try {
    await page.goto(base + '/backgammon/');
    await page.evaluate(async () => {
      const {initialState} = await import('/backgammon/core/rules.mjs');
      const {put,saveSettings} = await import('/backgammon/core/storage.mjs');
      const {localConfig} = await import('/backgammon/core/play-session.mjs');
      const state = initialState({turn:1, phase:'move', dice:[4,1], matchLength:7});
      saveSettings({analysisAhead:false, equityBar:false, motion:'reduce'});
      await put('work',{id:'play',game:{id:'hidden-bot',started:true,state,initial:state,
        events:[],names:['You','GNUbg'],config:localConfig({matchLength:7})},draft:[]});
    });
    await page.goto(base + '/backgammon/play/');
    await page.locator('#resume-match').waitFor();
    await page.evaluate(async () => {
      const {AnalysisPanel} = await import('/backgammon/ui/analysis.mjs');
      const {legalTurns,positionKey} = await import('/backgammon/core/rules.mjs');
      window.pendingBot = [];
      window.background = hidden => {
        Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
        document.dispatchEvent(new Event('visibilitychange',{bubbles:true}));
      };
      AnalysisPanel.prototype.run = state => new Promise(resolve => {
        const candidate = {...legalTurns(state)[0],equity:0,probabilities:[.5,.1,0,.1,0]};
        pendingBot.push(() => resolve({type:'checker',status:'complete',settings:{plies:3},
          positionKey:positionKey(state),perspective:state.turn,candidates:[candidate]}));
      });
    });
    await page.locator('#resume-match').tap();
    await page.waitForFunction(() => pendingBot.length === 1);
    await page.evaluate(() => { background(true); pendingBot[0](); });
    assert.equal((await work(page)).game.events.length, 0);
    await page.evaluate(() => background(false));
    await page.waitForFunction(() => pendingBot.length === 2);
    await page.evaluate(() => pendingBot[1]());
    const saved = await waitWork(page, w => w?.game.events.length > 0);
    assert.equal(saved.game.events.length,1);
    assert.equal(saved.game.events[0].action.type,'move');
    assert.equal(saved.game.state.turn,0);
  } finally { await context.close(); }
};
