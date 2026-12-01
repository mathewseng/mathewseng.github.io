import { tables, exchangeFee } from './tables.mjs';
import {
  DECK,
  shuffled,
  playerValue,
  score,
  instant,
  express,
  unknown,
  qualifying,
  showdown,
  highestIndex,
  dealerBuyEV,
  handName,
} from './engine.mjs';

export function deal(deck = shuffled(DECK), tableId = 'as', dealerBet = false) {
  const table = tables[tableId];
  const hand = deck.slice(0, 5),
    dealer = deck.slice(5, 10);
  const bonus = express(hand, table);
  const r = {
    tableId,
    dealerBet,
    hand,
    initial: [...hand],
    dealer,
    originalDealer: [...dealer],
    deck: deck.slice(10),
    dead: [],
    dealerDead: [],
    phase: 'opening',
    offset: bonus[1],
    bonus: bonus[0],
    log: [],
    insurance: 0,
    purchases: 0,
  };
  if (instant(hand, table)) finish(r, 'Novo bonus', instant(hand, table));
  return r;
}
export function publicSpot(r) {
  return {
    tableId: r.tableId,
    dealerBet: r.dealerBet,
    hand: r.hand,
    up: r.dealer[0],
    dead: r.dead,
    phase: r.phase,
    offset: r.offset,
  };
}
export function drawsAvailable(r) {
  return unknown([...r.hand, ...r.dead, ...r.dealer, ...r.dealerDead]);
}
export function dealerChoices(r) {
  const table = tables[r.tableId];
  const offset = r.offset + dealerBonusNet(r);
  const collect = r.purchases ? 0 : 1;
  return {
    rows: [
      { id: 'collect', ev: offset + collect, se: 0 },
      {
        id: 'redraw',
        ev:
          offset +
          dealerBuyEV(
            playerValue(r.hand, table),
            r.dealer,
            drawsAvailable(r),
            Math.max(0, table.repeats - r.purchases),
            table,
          ),
        se: 0,
      },
    ].sort((a, b) => b.ev - a.ev),
    samples: 0,
  };
}

export function dealerBonusNet(r) {
  return r.dealerBet ? express(r.originalDealer, tables[r.tableId])[1] : 0;
}
function finish(r, result, pay) {
  r.phase = 'done';
  r.outcome = result;
  r.net = pay + r.offset + dealerBonusNet(r);
}
function reveal(r) {
  const ds = score(...r.dealer);
  const table = tables[r.tableId];
  const push = table.insurancePush && ds > playerValue(r.hand, table).value;
  r.offset += ds < qualifying ? r.insurance : push ? 0 : -r.insurance;
  r.phase = 'dealer';
  if (ds >= qualifying) settle(r, ds);
}
function settle(r, ds) {
  const pay = showdown(playerValue(r.hand, tables[r.tableId]), ds, tables[r.tableId]);
  finish(r, pay > 0 ? 'Player wins' : pay < 0 ? 'Dealer wins' : 'Tie', pay);
}
export function act(r, id) {
  const phase = r.phase,
    table = tables[r.tableId];
  if (phase === 'done') throw Error('This hand has ended.');
  if (phase === 'opening' && (id === 'buy' || (Number.isInteger(id) && id > 0 && id < 32))) {
    if (id === 'buy') {
      r.hand.push(r.deck.shift());
      r.offset--;
    } else {
      const count = r.hand.filter((_, i) => id & (1 << i)).length;
      if (count < table.minExchange) throw Error('Too few exchange cards.');
      r.offset -= exchangeFee(table, count);
      r.hand = r.hand.map((c, i) => {
        if (!(id & (1 << i))) return c;
        r.dead.push(c);
        return r.deck.shift();
      });
    }
    r.phase = 'final';
  } else if (['opening', 'final'].includes(phase) && id === 'fold') finish(r, 'Folded', -1);
  else if (['opening', 'final'].includes(phase) && id === 'play') {
    if (playerValue(r.hand, table).odds >= 2) r.phase = 'insurance';
    else reveal(r);
  } else if (phase === 'insurance' && /^insurance-\d+$/.test(id)) {
    const stake = Number(id.slice(10));
    if (stake !== 0 && (stake < 2 || stake > playerValue(r.hand, table).odds))
      throw Error('Invalid insurance stake.');
    r.insurance = stake;
    reveal(r);
  } else if (phase === 'dealer' && id === 'collect') finish(r, 'Dealer did not qualify', r.purchases ? 0 : 1);
  else if (phase === 'dealer' && id === 'redraw') {
    const i = highestIndex(r.dealer),
      old = r.dealer[i];
    r.dealerDead.push(old);
    r.dealer[i] = r.deck.shift();
    r.purchases++;
    r.offset--;
    const ds = score(...r.dealer);
    if (ds >= qualifying) settle(r, ds);
    else if (old >> 2 !== r.dealer[i] >> 2 || r.purchases > table.repeats)
      finish(r, 'Dealer did not qualify', 0);
  } else throw Error('That decision is unavailable.');
  r.log.push({ phase, id });
}

export const phaseNames = {
  opening: 'Opening action',
  final: 'After buying cards',
  insurance: 'Insurance',
  dealer: 'Dealer decision',
};
export const outcomes = [
  'Player wins',
  'Dealer wins',
  'Tie',
  'Dealer did not qualify',
  'Folded',
  'Novo bonus',
];
export function blankStats() {
  return { hands: 0, net: 0, actions: {}, outcomes: {}, payouts: {}, dealer: {}, finalDealer: {}, bonus: {} };
}
export function record(stats, r) {
  if (r.phase !== 'done') throw Error('Count only settled hands.');
  const add = (group, k) => (group[k] = (group[k] || 0) + 1);
  stats.hands++;
  stats.net += r.net;
  stats.dealerBets = (stats.dealerBets || 0) + Number(Boolean(r.dealerBet));
  for (const { phase, id } of r.log) {
    const key = typeof id === 'number' ? 'Exchange ' + id.toString(2).replaceAll('0', '').length : id;
    add((stats.actions[phase] ??= {}), key);
  }
  add(stats.outcomes, r.outcome);
  add(stats.payouts, r.net);
  add(stats.bonus, r.bonus);
  const dealerLabel = (cards) =>
    score(...cards) < qualifying ? 'No qualification' : handName(score(...cards));
  add(stats.dealer, dealerLabel(r.originalDealer));
  add(stats.finalDealer, dealerLabel(r.dealer));
}
