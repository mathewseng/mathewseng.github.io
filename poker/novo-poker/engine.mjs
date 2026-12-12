import { tables } from './tables.mjs';
import '../play/game-catalog.js';
import '../play/evaluator.js';

export const DECK = Array.from({ length: 52 }, (_, i) => i);
const ranks = '23456789TJQKA',
  suits = 'shdc';
export const code = (card) => ranks[card >> 2] + suits[card % 4];
export const face = (card) => ranks[card >> 2] + '♠♥♦♣'[card % 4];
export const names = [
  'High card',
  'One pair',
  'Two pair',
  'Three of a kind',
  'Straight',
  'Flush',
  'Full house',
  'Four of a kind',
  'Straight flush',
  'Royal flush',
];
export const betOdds = [0, 1, 2, 3, 4, 5, 7, 20, 50, 100];
export const expressTable = [
  ['Four of a kind', 200],
  ['Five face cards', 120],
  ['Full house', 100],
  ['Flush', 60],
  ['Straight', 30],
  ['Three of a kind', 8],
  ['Ace–king–queen', 5],
  ['Five of one colour', 2],
  ['No bonus', -1],
];

export function parseCards(text, size) {
  const tokens = text.trim().split(/[\s,]+/);
  const cards = tokens.map((token) => {
    const m = token.match(/^(10|[2-9tjqka])([shdc♠♥♦♣])$/i);
    if (!m) throw Error('Use a rank and suit for each card, such as As or 10h.');
    const suit = m[2].toLowerCase();
    return (
      4 * ranks.indexOf(m[1].toUpperCase().replace('10', 'T')) +
      Math.max(suits.indexOf(suit), '♠♥♦♣'.indexOf(suit))
    );
  });
  if (cards.length !== size)
    throw Error(`Enter ${size === 1 ? 'one dealer upcard' : size + ' player cards'}.`);
  if (new Set(cards).size !== size) throw Error('Each card can appear only once.');
  return cards;
}

export function shuffled(cards = DECK, random = Math.random) {
  const deck = [...cards];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// Cache the site's five-card evaluator by rank multiset and flush flag.
const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41];
const scores = new Map();
const unit = 15 ** 5;
export const qualifying = 14 * 15 ** 4 + 13 * 15 ** 3;
export function score(a, b, c, d, e) {
  const product = primes[a >> 2] * primes[b >> 2] * primes[c >> 2] * primes[d >> 2] * primes[e >> 2];
  const flush = (((a ^ b) | (a ^ c) | (a ^ d) | (a ^ e)) & 3) === 0;
  const key = flush ? -product : product;
  let value = scores.get(key);
  if (value === undefined) {
    value = globalThis.MixedPokerEvaluator.evaluateFiveHigh([a, b, c, d, e].map(code)).quality;
    scores.set(key, value);
  }
  return value;
}
export function category(value) {
  return value === 8 * unit + 14 * 15 ** 4 ? 9 : Math.floor(value / unit);
}
export function handName(value) {
  return category(value) === 0 && value >= qualifying ? 'Ace–king' : names[category(value)];
}
export function express(cards, table = tables.as) {
  const cat = category(score(...cards));
  const rs = cards.map((c) => c >> 2);
  const facts = [
    cat === 7,
    rs.every((r) => r >= 9 && r <= 11),
    cat === 6,
    cat === 5 || cat >= 8,
    cat === 4,
    cat === 3,
    [10, 11, 12].every((r) => rs.includes(r)),
    cards.every((c) => [1, 2].includes(c % 4) === [1, 2].includes(cards[0] % 4)),
    true,
  ];
  const tier = facts.indexOf(true);
  return tier === 0 ? [expressTable[0][0], table.quadsExpress] : expressTable[tier];
}
export function instant(cards, table = tables.as) {
  const cat = category(score(...cards));
  return cat === 9 ? table.royalBonus : cat === 8 ? table.straightBonus : 0;
}

export function playerValue(cards, table = tables.as) {
  if (cards.length === 5) {
    const value = score(...cards);
    const cat = category(value);
    let odds = betOdds[cat] || Number(value >= qualifying);
    if (table.fiveCardAK && cat > 0 && cards.some((c) => c >> 2 === 12) && cards.some((c) => c >> 2 === 11)) {
      // AK is additional only if at least one of its cards is outside the scoring core.
      if ([1, 2, 3, 7].includes(cat) && [11, 12].some((r) => cards.filter((c) => c >> 2 === r).length === 1))
        odds++;
    }
    return { value, odds };
  }
  // Score only the cards that make a combination. Changing a kicker cannot
  // turn a single pair into two payable pairs.
  const groups = [];
  let value = 0;
  for (let omitted = 0; omitted < 6; omitted++) {
    const five = cards.filter((_, i) => i !== omitted);
    const strength = score(...five),
      cat = category(strength);
    value = Math.max(value, strength);
    if (strength < qualifying) continue;
    let mask = 0;
    for (let i = 0; i < cards.length; i++) {
      if (i === omitted) continue;
      const rank = cards[i] >> 2;
      if (
        (cat >= 4 && cat !== 7) ||
        (cat === 0 && rank >= 11) ||
        (cat > 0 && five.some((c) => c !== cards[i] && c >> 2 === rank))
      )
        mask |= 1 << i;
    }
    groups.push({ strength, mask, odds: betOdds[cat] || 1 });
  }
  // AK can be the second combination even if every five-card subset pairs.
  for (let a = 0; a < 6; a++)
    for (let k = 0; k < 6; k++) {
      if (cards[a] >> 2 === 12 && cards[k] >> 2 === 11)
        groups.push({ strength: 0, mask: (1 << a) | (1 << k), odds: 1 });
    }
  let odds = 0;
  for (const main of groups.filter((group) => group.strength === value)) {
    const second = groups.reduce((best, g) => (g.mask & ~main.mask ? Math.max(best, g.odds) : best), 0);
    odds = Math.max(odds, main.odds + second);
  }
  return { value, odds };
}
export const unknown = (known) => DECK.filter((c) => !known.includes(c));
export const exchangeCards = (hand, mask) => hand.filter((_, i) => mask & (1 << i));
export function actionLabel(id, hand) {
  if (typeof id === 'number') return 'Exchange ' + exchangeCards(hand, id).map(face).join(' ');
  return (
    {
      play: 'Play',
      fold: 'Fold',
      buy: 'Buy sixth',
      collect: 'Collect',
      redraw: 'Buy dealer card',
      instant: 'Novo bonus',
    }[id] ?? id
  );
}
export function showdown(player, dealerScore, table = tables.as) {
  if (dealerScore < qualifying) return 1;
  if (player.value === dealerScore) return 0;
  return player.value > dealerScore ? table.anteWin + 2 * player.odds : -3;
}
export function highestIndex(cards) {
  return cards.indexOf(Math.max(...cards));
}

// After a failed dealer purchase the main wagers push. Only a same-rank
// replacement offers a repeat. Those failed cards have identical future EV.
export function dealerBuyEV(player, dealer, remaining, repeats = 4, table = tables.as) {
  const at = highestIndex(dealer),
    high = dealer[at] >> 2;
  const a = dealer[at === 0 ? 1 : 0],
    b = dealer[at <= 1 ? 2 : 1],
    c = dealer[at <= 2 ? 3 : 2],
    d = dealer[at <= 3 ? 4 : 3];
  let cash = 0,
    same = 0;
  for (const card of remaining) {
    const s = score(a, b, c, d, card);
    if (s >= qualifying) cash += showdown(player, s, table);
    else if (card >> 2 === high) same++;
  }
  function purchase(n, matches, limit) {
    const retry = limit && matches ? Math.max(0, purchase(n - 1, matches - 1, limit - 1)) : 0;
    return -1 + (cash + matches * retry) / n;
  }
  return purchase(remaining.length, same, repeats);
}
