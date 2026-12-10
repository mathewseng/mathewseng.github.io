// Fixed independent deals. The solver never receives the actual hole cards.
// Usage: node scripts/reference.mjs [hands=100000] [table=as] [workers=all cores]
// Each deal has its own seed, so the results do not depend on the worker count.
import { tables } from '../tables.mjs';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { DECK, shuffled, express, handName, score, qualifying } from '../engine.mjs';
import { seeded, analyze } from '../analysis.mjs';
import { deal, publicSpot, act, record, blankStats, dealerChoices } from '../round.mjs';

const samples = 1024;
const dealSeed = (i) => (20261202 ^ Math.imul(i + 1, 0x9e3779b9)) >>> 0;

function play(tableId, first, end, report) {
  const stats = blankStats();
  for (let i = first; i < end; i++) {
    const round = deal(shuffled(DECK, seeded(dealSeed(i))), tableId);
    while (round.phase !== 'done') {
      const decision =
        round.phase === 'dealer' ? dealerChoices(round) : analyze({ ...publicSpot(round), samples });
      act(round, decision.rows[0].id);
    }
    record(stats, round);
    report();
  }
  return stats;
}

// Sum counts from every worker into one stats object.
function merge(into, from) {
  for (const [k, v] of Object.entries(from))
    if (typeof v === 'number') into[k] = (into[k] || 0) + v;
    else merge((into[k] ??= {}), v);
  return into;
}
function sortKeys(value) {
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]));
}

if (!isMainThread) {
  const { tableId, first, end } = workerData;
  let done = 0;
  const stats = play(tableId, first, end, () => {
    if (++done % 100 === 0) parentPort.postMessage({ done: 100 });
  });
  parentPort.postMessage({ done: done % 100, stats });
} else {
  const hands = Number(process.argv[2] || 100000),
    tableId = process.argv[3] || 'as',
    workers = Math.min(hands, Number(process.argv[4] || availableParallelism()));
  if (!tables[tableId]) throw Error('Unknown table ' + tableId);
  const started = Date.now();
  let done = 0;
  const shards = await Promise.all(
    Array.from({ length: workers }, (_, w) => {
      const first = Math.floor((hands * w) / workers),
        end = Math.floor((hands * (w + 1)) / workers);
      return new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { tableId, first, end } });
        worker.on('message', (message) => {
          done += message.done;
          if (message.stats) resolve(message.stats);
          else if (done % 1000 === 0) {
            const seconds = (Date.now() - started) / 1000;
            process.stderr.write(
              `${tableId}: ${done}/${hands} · ${Math.round(seconds)}s elapsed · ~${Math.round((seconds * (hands - done)) / done)}s left\n`,
            );
          }
        });
        worker.on('error', reject);
        worker.on('exit', (code) => code && reject(Error('Worker exited with ' + code)));
      });
    }),
  );
  const stats = shards.reduce((all, shard) => merge(all, shard), blankStats());
  const exact = { hands: 0, dealer: {}, bonus: {} };
  for (let a = 0; a < 48; a++)
    for (let b = a + 1; b < 49; b++)
      for (let c = b + 1; c < 50; c++)
        for (let d = c + 1; d < 51; d++)
          for (let e = d + 1; e < 52; e++) {
            const cards = [a, b, c, d, e],
              value = score(...cards),
              bonus = express(cards, tables[tableId])[0];
            const label = value < qualifying ? 'No qualification' : handName(value);
            exact.hands++;
            exact.dealer[label] = (exact.dealer[label] || 0) + 1;
            exact.bonus[bonus] = (exact.bonus[bonus] || 0) + 1;
          }
  writeFileSync(
    new URL(`../reference-${tableId}.json`, import.meta.url),
    JSON.stringify({ samples, stats: sortKeys(stats), exact }, null, 2) + '\n',
  );
}
