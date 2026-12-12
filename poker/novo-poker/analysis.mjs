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
  // Each fixed subset occurs in C(n - k, 4 - k) completions.
  const n = deck.length;
  const all = new Int32Array(n * (n - 1) * (n - 2) * (n - 3) / 24);
  let cursor = 0;
  const single = [],
    pair = [],
    triple = [];
  function add(table, key, value) {
    let list = table[key];
    if (!list) {
      const size = table === single ? (n - 1) * (n - 2) * (n - 3) / 6
        : table === pair ? (n - 2) * (n - 3) / 2 : n - 3;
      list = table[key] = new Int32Array(size);
      list.cursor = 0;
    }
    list[list.cursor++] = value;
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
          all[cursor++] = s;
          if (onDealer) onDealer([up, a, b, c, d], s);
          if (!indexDraws) continue;
          add(single, a, s);
          add(single, b, s);
          add(single, c, s);
          add(single, d, s);
          add(pair, pairKey(a, b), s);
          add(pair, pairKey(a, c), s);
          add(pair, pairKey(a, d), s);
          add(pair, pairKey(b, c), s);
          add(pair, pairKey(b, d), s);
          add(pair, pairKey(c, d), s);
          add(triple, tripleKey(a, b, c), s);
          add(triple, tripleKey(a, b, d), s);
          add(triple, tripleKey(a, c, d), s);
          add(triple, tripleKey(b, c, d), s);
        }
  function prepare(list) {
    list.sort();
    list.noGame = below(list, qualifying);
  }
  prepare(all);
  for (const table of [single, pair, triple]) table.forEach(prepare);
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

// Cards are sorted and each ID is a base-52 digit. Each option has a
// fixed draw length, so leading zeroes never cause a collision.
function drawKey(cards) {
  let key = 0;
  for (const card of cards) key = 52 * key + card;
  return key;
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
    const value = standValue(p, range, table);
    return { p, play: value.bet + bestInsurance(p, value.insurance) * value.insurance };
  }
  // Share the same blocker range across every keep for a given draw.
  // Always integrate singles and pairs. Include triples and quads once
  // the budget covers every possible draw of that size.
  let exactDraws = 0, combinations = 1;
  for (let count = 1; opening && count <= 4; count++) {
    combinations *= (deck.length + 1 - count) / count;
    if (count > 2 && Math.round(combinations) > samples) break;
    exactDraws = count;
    const group = options.filter((o) => o.count === count);
    for (const option of group) option.base = 0;
    function integrate(drawn) {
      const range = ranges(drawn);
      const key = drawKey(drawn);
      for (const option of group) {
        const state = continuation(option, drawn, range);
        option.base += Math.max(-1, state.play);
        // Only a multi-payout hand can improve on collecting an ante.
        if (state.play < -1 || state.p.odds < 2) continue;
        // Control variate for rare, high-paying draws. Approximate the
        // premium by assuming 12 pairing outs among ~40 live cards. Add
        // its exact expectation here and subtract the very same proxy on
        // sampled misses below. The approximation affects variance only.
        state.proxy = Math.max(0, 0.3 * (table.anteWin + 2 * state.p.odds) - 2);
        option.base += range.q * state.proxy;
        option.cache.set(key, state);
      }
    }
    const drawn = [];
    function enumerate(start) {
      if (drawn.length === count) return integrate(drawn);
      for (let i = start; i <= deck.length - (count - drawn.length); i++) {
        drawn.push(deck[i]);
        enumerate(i + 1);
        drawn.pop();
      }
    }
    enumerate(0);
    for (const option of group) option.base /= Math.round(combinations);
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
    const draws = [], contexts = [], keys = [], live = [];
    for (let n = 1; n <= 5; n++) {
      const draw = draws[n] = order.slice(0, n).sort(compare);
      if (n > exactDraws) contexts[n] = ranges(draw);
      else if (ds < qualifying) keys[n] = drawKey(draw);
    }
    for (const option of options) {
      const { count, cache } = option;
      const integrated = count <= exactDraws;
      const state = integrated
        ? ds < qualifying && cache.get(keys[count])
        : continuation(option, draws[count], contexts[count]);
      // Fold/Play and insurance use the public range, never the sampled dealer.
      let value = integrated ? 0 : Math.max(-1, state.play);
      if (state && state.play >= -1 && state.p.odds >= 2 && ds < qualifying) {
        const cards = (live[count] ??= remaining.slice(count));
        const buy = dealerBuyEV(state.p, dealer, cards, table.repeats, table);
        value += Math.max(0, buy - 1) - (state.proxy ?? 0);
      }
      observe(option.stats, value);
    }
    if (progress && (s + 1) % Math.max(256, Math.floor(samples / 100)) === 0) progress((s + 1) / samples);
  }
  const bet = stand.bet + premiums / base.total;
  if (phase === 'insurance') {
    for (const amount of [0, ...Array.from({ length: Math.max(0, player.odds - 1) }, (_, i) => i + 2)])
      row('insurance-' + amount, bet + amount * stand.insurance);
  } else row('play', bet + insurance * stand.insurance);
  for (const { id, base, stats, fee, cache } of options)
    row(id, (base ?? 0) + mean(stats) - fee, error(stats), base !== undefined && !cache.size);
  rows.sort((a, b) => b.ev - a.ev);
  return { rows, samples, exactDraws, q, completions: base.total };
}
