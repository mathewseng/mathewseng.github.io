import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCards,
  instant,
  express,
  playerValue,
  score,
  unknown,
  qualifying,
  showdown,
  dealerBuyEV,
} from '../engine.mjs';
import { tables } from '../tables.mjs';
import { dealerIndex, analyze } from '../analysis.mjs';
import { deal, act, publicSpot, dealerChoices, record, blankStats } from '../round.mjs';

const cards = (text) => parseCards(text, text.split(' ').length);
const ordered = (text) => {
  const first = cards(text);
  return first.concat(unknown(first));
};
test('distinct-card parsing, bonuses and five- versus six-card payout cores', () => {
  assert.throws(() => cards('As As'));
  assert.equal(instant(cards('Ts Js Qs Ks As'), tables.prague), 500);
  assert.equal(instant(cards('Ts Js Qs Ks As'), tables.senator), 1000);
  assert.deepEqual(express(cards('Jc Jd Js Jh Qd'), tables.senator), ['Four of a kind', 250]);
  assert.equal(express(cards('2s 5c 8c 9s As'))[1], 2);
  assert.equal(express(cards('2s Qh 8d Kc As'))[1], 5);
  for (const [text, odds] of [
    ['2h 2s 7d 9c Jh Qs', 1],
    ['2h 2s 4s 4c 5h 5d', 4],
    ['2h 2s 2c 4s 4c 4h', 14],
    ['2h 2s 2c 2d 4c 4h', 27],
    ['Ts Js Qs Ks As 9s', 150],
    ['2h 3h 4h 5h 6d 2s', 8],
  ]) {
    assert.equal(playerValue(cards(text)).odds, odds, text);
  }
  assert.equal(playerValue(cards('2h 2s 4s Ac Kh'), tables.senator).odds, 2);
  assert.equal(playerValue(cards('2h 2s 4s Ac Kh'), tables.prague).odds, 1);
});
test('dealer qualification includes AK, breaks ties on kickers, and accepts a wheel', () => {
  const rank = (text) => score(...cards(text));
  assert.ok(rank('As 2h 3s 4c 5d') > rank('As Kh Qs Jc 9d'));
  assert.ok(rank('As Kh 2s 3c 4d') >= qualifying);
  assert.ok(rank('As Qh Js 9c 8d') < qualifying);
  const player = playerValue(cards('Js Jd Qs 9c 8d'));
  assert.equal(showdown(player, rank('Jh Jc Qd 9s 8h')), 0);
  assert.equal(showdown(player, rank('Jh Jc Qd 9s 7h'), tables.prague), 3);
  assert.equal(showdown(player, rank('Jh Jc Qd 9s 7h'), tables.senator), 2);
});
test('exact blocker inclusion-exclusion agrees with direct enumeration', () => {
  const deck = cards('2s 2h 3s 4c 5d 6h 7d 8h 9c Ts Jc Qd Kh').sort((a, b) => a - b);
  const [up] = cards('As');
  const index = dealerIndex(up, deck, true);
  for (let n = 0; n <= 5; n++) {
    const excluded = deck.slice(2, 2 + n),
      residual = deck.filter((c) => !excluded.includes(c)),
      scores = [];
    for (let a = 0; a < residual.length; a++)
      for (let b = a + 1; b < residual.length; b++)
        for (let c = b + 1; c < residual.length; c++)
          for (let d = c + 1; d < residual.length; d++)
            scores.push(score(up, residual[a], residual[b], residual[c], residual[d]));
    const range = index(excluded);
    assert.equal(range.total, scores.length);
    assert.equal(range.noGame, scores.filter((s) => s < qualifying).length);
    for (const value of scores.slice(0, 6))
      assert.equal(range.countBelow(value), scores.filter((s) => s < value).length);
  }
});
test('all legal opening EVs include venue exchange costs and visible bonuses', () => {
  const spot = { hand: cards('2s 4h 6s 8c Qd'), up: cards('As')[0], offset: -1, samples: 32 };
  const results = Object.values(tables).map((t) => analyze({ ...spot, tableId: t.id }));
  assert.deepEqual(
    results.map((r) => r.rows.length),
    [34, 34, 29],
  );
  const ev = (r, id) => r.rows.find((x) => x.id === id).ev;
  assert.equal(ev(results[0], 'fold'), -2);
  assert.equal(results[0].completions, 163185);
  assert.ok(Math.abs(ev(results[0], 31) - ev(results[1], 31) - 4) < 1e-10);
  assert.equal(ev(results[0], 'play'), ev(results[1], 'play'));
  assert.ok(results[2].rows.every((x) => x.id !== 1));
});
test('trainer pays exchange fees once, keeps discards dead and hides the dealer', () => {
  for (const [id, fee] of [
    ['as', 3],
    ['prague', 1],
    ['senator', 1],
  ]) {
    const r = deal(ordered('2s 3h 4s 6d 8d Qc 9s Jc 7h Td'), id);
    const original = r.offset;
    assert.equal(publicSpot(r).dealer, undefined);
    if (id === 'senator') assert.throws(() => act(r, 1));
    act(r, 7);
    assert.equal(r.offset, original - fee);
    assert.equal(r.dead.length, 3);
    act(r, 'fold');
    assert.equal(r.net, original - fee - 1);
    const stats = blankStats();
    record(stats, r);
    assert.equal(stats.actions.opening['Exchange 3'], 1);
    assert.equal(stats.payouts[r.net], 1);
  }
});
test('dealer redraw EV agrees with every legal actual card; insurance settles on initial reveal', () => {
  const r = deal(ordered('Qs Qh Qd 4c 3c 2s 5s 8d 9h Kc'), 'senator');
  act(r, 'play');
  act(r, 'insurance-2');
  assert.equal(r.phase, 'dealer');
  const recommendation = dealerChoices(r).rows.find((x) => x.id === 'redraw');
  let sum = 0;
  for (const replacement of r.deck) {
    const trial = structuredClone(r);
    trial.deck = [replacement, ...r.deck.filter((x) => x !== replacement)];
    act(trial, 'redraw');
    assert.equal(trial.phase, 'done');
    sum += trial.net;
  }
  assert.ok(Math.abs(recommendation.ev - sum / r.deck.length) < 1e-12);
  const p = playerValue(r.hand);
  assert.ok(
    Math.abs(dealerBuyEV(p, r.dealer, r.deck, 0, tables.senator) - (recommendation.ev - r.offset)) < 1e-12,
  );
});

test('dealer bonus stays live on a fold and shifts every hidden-card EV by the same amount', () => {
  const r = deal(ordered('2s 3h 4s 6d 8d Qc Qs Qd Qh Td'), 'senator', true);
  const old = r.offset;
  const spot = { ...publicSpot(r), phase: 'final' };
  const withBonus = analyze(spot),
    without = analyze({ ...spot, dealerBet: false });
  const difference = (id) =>
    withBonus.rows.find((row) => row.id === id).ev - without.rows.find((row) => row.id === id).ev;
  assert.ok(Math.abs(difference('play') - difference('fold')) < 1e-12);
  assert.ok(difference('fold') < 1); // The four hidden queens never enter the solver input.
  act(r, 'fold');
  assert.equal(r.net, old - 1 + 250);
});
test('published frequency reports reconcile to their denominators and net totals', async () => {
  const { readFile } = await import('node:fs/promises');
  const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
  for (const id of Object.keys(tables)) {
    const { stats, exact } = JSON.parse(
      await readFile(new URL('../reference-' + id + '.json', import.meta.url)),
    );
    assert.equal(exact.hands, 2598960);
    assert.equal(exact.dealer['Royal flush'], 4);
    assert.equal(exact.dealer['No qualification'], 1135260);
    assert.equal(sum(exact.dealer), exact.hands);
    assert.equal(sum(exact.bonus), exact.hands);
    for (const group of ['outcomes', 'payouts', 'dealer', 'finalDealer', 'bonus'])
      assert.equal(sum(stats[group]), stats.hands);
    assert.equal(
      stats.net,
      Object.entries(stats.payouts).reduce((n, [p, count]) => n + Number(p) * count, 0),
    );
    assert.equal(sum(stats.actions.opening) + (stats.outcomes['Novo bonus'] || 0), stats.hands);
  }
});

test('standard solver counts triples and estimates the sixth card against exact continuations', () => {
  const spot = { hand: cards('As Ks Qs Js 2d'), up: cards('9h')[0], tableId: 'prague' };
  const result = analyze({ ...spot, samples: 16384 });
  assert.equal(result.exactDraws, 3);
  const buy = result.rows.find((r) => r.id === 'buy');
  // Average of max(fold, play) across all 46 final-stage solves, less the
  // purchase fee. Each final solve enumerates the remaining dealer hands.
  const exactBuy = 3.761181710161156;
  assert.ok(Math.abs(buy.ev - exactBuy) < 0.025);
  assert.ok(buy.se > 0 && buy.se < 0.015);
  const quick = analyze({ ...spot, samples: 2048 });
  assert.equal(quick.exactDraws, 2);
  assert.deepEqual(result.rows.find((r) => r.id === 'play'), quick.rows.find((r) => r.id === 'play'));
  assert.ok(result.rows.every((r) => Number.isFinite(r.ev) && Number.isFinite(r.se)));
});
