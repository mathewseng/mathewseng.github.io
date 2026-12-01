// Fixed independent deals. The solver never receives the actual hole cards.
import { tables } from '../tables.mjs';
import { writeFileSync } from 'node:fs';
import { DECK, shuffled, express, handName, score, qualifying } from '../engine.mjs';
import { seeded, analyze } from '../analysis.mjs';
import { deal, publicSpot, act, record, blankStats, dealerChoices } from '../round.mjs';

const random = seeded(20261202),
  stats = blankStats();
const samples = 1024,
  hands = Number(process.argv[2] || 1000);
const tableId = process.argv[3] || 'as';
for (let i = 0; i < hands; i++) {
  const round = deal(shuffled(DECK, random), tableId);
  while (round.phase !== 'done') {
    const decision =
      round.phase === 'dealer' ? dealerChoices(round) : analyze({ ...publicSpot(round), samples });
    act(round, decision.rows[0].id);
  }
  record(stats, round);
}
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
  JSON.stringify({ samples, stats, exact }, null, 2) + '\n',
);
