import { tables, exchangeFee } from './tables.mjs';
import {
  unknown,
  score,
  playerValue,
  qualifying,
  dealerBuyEV,
  instant,
  express,
  exchangeCards,
} from './engine.mjs';

export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let x = Math.imul(seed ^ (seed >>> 15), seed | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function below(sorted, threshold) {
  let lo = 0,
    hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid] < threshold) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const pairKey = (a, b) => 52 * a + b;
const tripleKey = (a, b, c) => 2704 * a + 52 * b + c;
const compare = (a, b) => a - b;

// Index dealer completions once. Inclusion-exclusion removes any replacements
// the player draws, so every continuation uses exactly the visible blockers.
export function dealerIndex(up, deck, indexDraws, onDealer) {
  let all = [];
  const single = [],
    pair = [],
    triple = [];
  function add(table, key, value) {
    (table[key] ??= []).push(value);
  }
  for (let i = 0; i < deck.length; i++)
    for (let j = i + 1; j < deck.length; j++)
      for (let k = j + 1; k < deck.length; k++)
        for (let l = k + 1; l < deck.length; l++) {
          const a = deck[i],
            b = deck[j],
            c = deck[k],
            d = deck[l],
            s = score(up, a, b, c, d);
          all.push(s);
          if (onDealer) onDealer([up, a, b, c, d], s);
          if (!indexDraws) continue;
          for (const card of [a, b, c, d]) add(single, card, s);
          for (const key of [
            pairKey(a, b),
            pairKey(a, c),
            pairKey(a, d),
            pairKey(b, c),
            pairKey(b, d),
            pairKey(c, d),
          ])
            add(pair, key, s);
          for (const key of [tripleKey(a, b, c), tripleKey(a, b, d), tripleKey(a, c, d), tripleKey(b, c, d)])
            add(triple, key, s);
        }
  // Scores are small non-negative integers, so a native typed-array sort is
  // exact and far faster than sorting boxed arrays with a comparator.
  const sorted = (list) => {
    const out = Int32Array.from(list).sort();
    out.noGame = below(out, qualifying);
    return out;
  };
  all = sorted(all);
  for (const table of [single, pair, triple]) table.forEach((list, i) => (table[i] = sorted(list)));
  return function range(blockers = []) {
    const plus = [all],
      minus = [],
      quads = [];
    const cards = [...blockers].sort(compare);
    for (let i = 0; i < cards.length; i++) {
      const a = cards[i];
      minus.push(single[a]);
      for (let j = i + 1; j < cards.length; j++) {
        const b = cards[j];
        plus.push(pair[pairKey(a, b)]);
        for (let k = j + 1; k < cards.length; k++) {
          const c = cards[k];
          minus.push(triple[tripleKey(a, b, c)]);
          for (let l = k + 1; l < cards.length; l++) quads.push(score(up, a, b, c, cards[l]));
        }
      }
    }
    const total =
      plus.reduce((n, x) => n + x.length, 0) - minus.reduce((n, x) => n + x.length, 0) + quads.length;
    const noGame =
      plus.reduce((n, x) => n + x.noGame, 0) -
      minus.reduce((n, x) => n + x.noGame, 0) +
      quads.filter((x) => x < qualifying).length;
    function countBelow(value) {
      return (
        plus.reduce((n, x) => n + below(x, value), 0) -
        minus.reduce((n, x) => n + below(x, value), 0) +
        quads.filter((x) => x < value).length
      );
    }
    return { total, noGame, q: noGame / total, countBelow };
  };
}

function standValue(player, range, table) {
  const win = player.value >= qualifying ? range.countBelow(player.value) - range.noGame : 0;
  const loss =
    player.value >= qualifying
      ? range.total - range.countBelow(player.value + 1)
      : range.total - range.noGame;
  return {
    bet: (range.noGame + win * (table.anteWin + 2 * player.odds) - 3 * loss) / range.total,
    insurance: 2 * range.q - 1 + (table.insurancePush ? loss / range.total : 0),
  };
}
function bestInsurance(player, insuranceEV) {
  return player.odds >= 2 && insuranceEV > 0 ? player.odds : 0;
}

function moment() {
  return { sum: 0, squares: 0, n: 0 };
}
function observe(m, x) {
  m.sum += x;
  m.squares += x * x;
  m.n++;
}
function mean(m) {
  return m.sum / m.n;
}
function error(m) {
  return Math.sqrt(Math.max(0, m.squares - (m.sum * m.sum) / m.n) / (m.n * (m.n - 1)));
}

// Evaluate the extra option after seeing the entire dealer hand. The base EV
// already includes collecting one ante. A single-payout hand cannot improve
// on collecting: only matching a retained rank or making AK could pay it.
function uplift(player, dealer, remaining, dealerScore, table) {
  if (player.odds < 2 || dealerScore >= qualifying) return 0;
  return Math.max(0, dealerBuyEV(player, dealer, remaining, table.repeats, table) - 1);
}

export function analyze({
  hand,
  up,
  dead = [],
  phase = 'opening',
  offset = 0,
  samples = 1024,
  progress,
  tableId = 'as',
  dealerBet = false,
}) {
  const table = tables[tableId];
  const bonus = phase === 'opening' ? instant(hand, table) : 0;
  if (bonus && !dealerBet)
    return { rows: [{ id: 'instant', ev: bonus + offset, se: 0, exact: true }], samples: 0 };
  const deck = unknown([...hand, up, ...dead]);
  const opening = phase === 'opening';
  const player = playerValue(hand, table);
  let premiums = 0,
    dealerBonusSum = 0;
  const visit =
    dealerBet || player.odds >= 2
      ? (dealer, strength) => {
          if (dealerBet) dealerBonusSum += express(dealer, table)[1];
          if (!bonus && player.odds >= 2 && strength < qualifying) {
            const remaining = deck.filter((c) => !dealer.includes(c));
            premiums += Math.max(0, dealerBuyEV(player, dealer, remaining, table.repeats, table) - 1);
          }
        }
      : null;
  const ranges = dealerIndex(up, deck, opening && !bonus, visit);
  const base = ranges();
  // The original dealer side bet settles even on folds and is unaffected
  // by a later dealer purchase. Its conditional expectation is common to all actions.
  offset += dealerBonusSum / base.total;
  if (bonus) return { rows: [{ id: 'instant', ev: bonus + offset, se: 0, exact: true }], samples: 0 };
  const stand = standValue(player, base, table),
    q = base.q;
  const insurance = bestInsurance(player, stand.insurance);
  const rows = [];
  const row = (id, ev, se = 0, exact = true) => rows.push({ id, ev: ev + offset, se, exact });
  if (phase !== 'insurance') row('fold', -1);

  const random = seeded(
    [...hand]
      .sort(compare)
      .concat(up, ...dead)
      .reduce((s, c) => Math.imul(s, 31) + c + 1, 91227),
  );
  const order = [...deck];
  const options = opening
    ? ['buy', ...Array.from({ length: 31 }, (_, i) => i + 1)]
        .filter((id) => id === 'buy' || exchangeCards(hand, id).length >= table.minExchange)
        .map((id) => {
          const replaced = id === 'buy' ? [] : exchangeCards(hand, id);
          return {
            id,
            count: replaced.length || 1,
            keep: hand.filter((c) => !replaced.includes(c)),
            fee: exchangeFee(table, replaced.length || 1),
            stats: moment(),
            cache: new Map(),
          };
        })
    : [];
  function continuation(option, drawn, range) {
    const p = playerValue(option.keep.concat(drawn), table);
    const value = standValue(p, range(), table);
    return { p, play: value.bet + bestInsurance(p, value.insurance) * value.insurance };
  }
  // Integrate all single- and two-card draws exactly, sampling only the
  // extra value of the dealer purchase for these actions.
  for (const option of options.filter((o) => o.count <= 2)) {
    let total = 0;
    for (let i = 0; i < deck.length; i++) {
      const first = deck[i];
      const choices = option.count === 1 ? [null] : deck.slice(i + 1);
      for (const second of choices) {
        const drawn = second === null ? [first] : [first, second];
        const state = continuation(option, drawn, () => ranges(drawn));
        option.cache.set(second === null ? first : pairKey(first, second), state);
        total += Math.max(-1, state.play);
      }
    }
    option.base = total / option.cache.size;
  }
  for (let s = 0; opening && s < samples; s++) {
    // A shuffled prefix gives each action a uniform draw plus four dealer
    // cards disjoint from it. Common random numbers reduce ranking noise.
    for (let i = 0; i < 9; i++) {
      const j = i + Math.floor(random() * (order.length - i));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const dealer = [up, ...order.slice(5, 9)],
      ds = score(...dealer);
    const remaining = ds < qualifying ? order.filter((_, i) => i < 5 || i >= 9) : [];
    const draws = [],
      contexts = [];
    for (let n = 1; n <= 5; n++) draws[n] = order.slice(0, n);
    for (const option of options) {
      const { count, cache } = option,
        drawn = draws[count];
      const key = count === 1 ? drawn[0] : count === 2 ? pairKey(Math.min(...drawn), Math.max(...drawn)) : -1;
      let state = cache.get(key);
      if (!state) {
        state = continuation(option, drawn, () => (contexts[count] ??= ranges(drawn)));
      }
      // Hands that can benefit from a dealer purchase already prefer Play.
      // Fold/Play and insurance use the public range, never the sampled dealer.
      const extra =
        state.play >= -1 && state.p.odds >= 2 && ds < qualifying
          ? uplift(state.p, dealer, remaining.slice(count), ds, table)
          : 0;
      observe(option.stats, (option.base ?? Math.max(-1, state.play)) + extra - option.fee);
    }
    if (progress && (s + 1) % 256 === 0) progress((s + 1) / samples);
  }
  const bet = stand.bet + premiums / base.total;
  if (phase === 'insurance') {
    for (const amount of [0, ...Array.from({ length: Math.max(0, player.odds - 1) }, (_, i) => i + 2)])
      row('insurance-' + amount, bet + amount * stand.insurance);
  } else row('play', bet + insurance * stand.insurance);
  for (const option of options) row(option.id, mean(option.stats), error(option.stats), false);
  rows.sort((a, b) => b.ev - a.ev);
  return { rows, samples, q, completions: base.total };
}
