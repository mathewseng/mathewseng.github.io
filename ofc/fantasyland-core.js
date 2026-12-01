(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.OFCFantasylandCore = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const SUITS = ["s", "h", "d", "c"];
  const RANKS = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
  const RANK_LABEL = { 14: "A", 13: "K", 12: "Q", 11: "J", 10: "T", 9: "9", 8: "8", 7: "7", 6: "6", 5: "5", 4: "4", 3: "3", 2: "2" };
  const RANK_NAME = { 14: "aces", 13: "kings", 12: "queens", 11: "jacks", 10: "tens", 9: "nines", 8: "eights", 7: "sevens", 6: "sixes", 5: "fives", 4: "fours", 3: "threes", 2: "twos" };
  const CATEGORY = { HIGH: 0, PAIR: 1, TWO_PAIR: 2, TRIPS: 3, STRAIGHT: 4, FLUSH: 5, FULL_HOUSE: 6, QUADS: 7, STRAIGHT_FLUSH: 8 };
  const cardCache = new Map();
  const VARIANT_ORDER = ["high", "low", "badeucey", "bdp", "badugijack", "doubleblackjack", "cribbage"];
  const VARIANTS = {
    high: {
      id: "high",
      seedLabel: "HIGH",
      label: "High",
      middleSize: 5,
      short: "Natural Pineapple OFC with standard 3–5–5 high-poker rankings.",
    },
    low: {
      id: "low",
      seedLabel: "LOW",
      label: "Low",
      middleSize: 5,
      short: "Middle must make an unpaired, non-straight, non-flush Thi or better 2–7 low.",
    },
    badeucey: {
      id: "badeucey",
      seedLabel: "BADEUCEY",
      label: "Badeucey",
      middleSize: 5,
      short: "14–17 cards. Middle must qualify as both 2–7 low and a four-card 2–5 Badugi.",
    },
    bdp: {
      id: "bdp",
      seedLabel: "BDP",
      label: "BDP",
      minCards: 17,
      middleSize: 5,
      short: "17 cards. Badugi on top, 2–7 low in the middle, and a pair or better on the bottom.",
    },
    badugijack: {
      id: "badugijack",
      seedLabel: "BADUGIJACK",
      label: "BadugiJack",
      archived: true,
      middleSize: 6,
      boardSize: 13,
      short: "Place exactly 13 cards across the board, with a three/four-card Badugi and a two/three-card blackjack hand in the middle.",
    },
    doubleblackjack: {
      id: "doubleblackjack",
      seedLabel: "DOUBLEBLACKJACK",
      label: "Double Blackjack",
      compactLabel: "Double BJ",
      archived: true,
      middleSize: 5,
      short: "Split the middle into fixed three-card and two-card blackjack hands; both need 17 or more without busting.",
    },
    cribbage: {
      id: "cribbage",
      seedLabel: "CRIBBAGE",
      label: "Cribbage",
      middleSize: 5,
      short: "Middle needs at least 11 cribbage points. Royalties equal the cribbage score minus 10.",
    },
  };
  const ACTIVE_VARIANT_ORDER = VARIANT_ORDER.filter((variant) => !VARIANTS[variant].archived);
  const RULE_SECTIONS = [
    {
      id: "high",
      title: "High",
      natural: [
        "Deal five cards first and set all five face up. On each of four later draws, deal three cards, set two, and discard one face down.",
        "Enter Fantasyland: pair of queens or better on top.",
      ],
      qualification: "Set 3 cards on top, 5 in the middle, and 5 on the bottom. Bottom must rank at least as high as middle, and middle at least as high as top.",
      scoring: [
        {
          label: "Top",
          items: [
            "Pair 66: 1pt",
            "Pair 77: 2pts",
            "Pair 88: 3pts",
            "Pair 99: 4pts",
            "Pair TT: 5pts",
            "Pair JJ: 6pts",
            "Pair QQ: 7pts",
            "Pair KK: 8pts",
            "Pair AA: 9pts",
            "Trips 222: 10pts",
            "Trips 333: 11pts",
            "Trips 444: 12pts",
            "Trips 555: 13pts",
            "Trips 666: 14pts",
            "Trips 777: 15pts",
            "Trips 888: 16pts",
            "Trips 999: 17pts",
            "Trips TTT: 18pts",
            "Trips JJJ: 19pts",
            "Trips QQQ: 20pts",
            "Trips KKK: 21pts",
            "Trips AAA: 22pts",
          ],
        },
        {
          label: "Middle",
          items: [
            "Trips: 2pts",
            "Straight: 4pts",
            "Flush: 8pts",
            "Boat: 12pts",
            "Quads: 20pts",
            "Straight Flush: 30pts",
            "Royal Flush: 50pts",
          ],
        },
        {
          label: "Bottom",
          items: [
            "Straight: 2pts",
            "Flush: 4pts",
            "Boat: 6pts",
            "Quads: 10pts",
            "Straight Flush: 15pts",
            "Royal Flush: 25pts",
          ],
        },
      ],
      repeat: "Trips on top or quads or better in the middle or bottom.",
    },
    {
      id: "low",
      title: "Low",
      natural: [
        "Deal five cards first and set all five face up. On each of four later draws, deal three cards, set two, and discard one face down.",
        "Enter Fantasyland: pair of kings or better on top, or a 7-5-4-3-2 wheel in the middle.",
      ],
      qualification: "Middle needs Thi or lower in 2–7 low. Pairs, straights, and flushes do not qualify; aces are high.",
      scoring: [{ label: "Middle", items: ["7hi: 4pts", "8hi: 2pts", "9hi: 1pt", "Thi: 0pts"] }],
      repeat: "Trips on top, 7-5-4-3-2 in the middle, or quads or better on the bottom.",
    },
    {
      id: "badeucey",
      title: "Badeucey",
      natural: [
        "Deal five cards first and set all five face up. On each of four later draws, deal three cards, set two, and discard one face down.",
        "Enter Fantasyland for each condition made: pair of kings or better on top; a 7-5-4-3-2 low wheel in the middle; a 5-4-3-2 four-suit Badugi wheel in the middle; or quads or better on the bottom.",
      ],
      qualification: "Fantasyland uses 14 through 17 cards. The same five middle cards need both a qualifying 2–7 low and four unpaired cards of different suits for 2–5 Badugi. Aces are high.",
      scoring: [
        { label: "2–7 Low", items: ["7hi: 4pts", "8hi: 2pts", "9hi: 1pt", "Thi: 0pts"] },
        { label: "Badugi", items: ["5hi: 12pts", "6hi: 8pts", "7hi: 4pts", "8hi: 0pts", "9hi: 0pts", "Thi: 0pts"] },
      ],
      repeat: "Trips on top; both 7-5-4-3-2 low and a 5-4-3-2 Badugi in the middle; or quads or better on the bottom.",
      stacking: "When several Natural OFC conditions are made together, each one counts. Stacking awards consecutive Fantasyland hands; Super Fantasyland adds one card for each extra condition, capped at 17 cards. All four conditions can be made together.",
    },
    {
      id: "bdp",
      title: "BDP",
      natural: [
        "Deal five cards first and set all five face up. On each of four later draws, deal three cards, set two, and discard one face down.",
        "Enter Fantasyland for each condition made: an A-2-3 three-suit Badugi wheel on top; a 7-5-4-3-2 wheel in the middle; or a flush or better on the bottom.",
      ],
      qualification: "Fantasyland uses 17 cards. Badugi, Deuce, Pair: top needs three unpaired cards of different suits with aces low; middle needs Thi or lower in 2–7 low; bottom needs a pair or better.",
      scoring: [
        { label: "Top · 3-card Badugi", items: ["3hi: 12pts", "4hi: 8pts", "5hi: 4pts", "6hi or higher: 0pts"] },
        { label: "Middle · 2–7 Low", items: ["7hi: 12pts", "8hi: 6pts", "9hi: 3pts", "Thi: 0pts"] },
        {
          label: "Bottom · 3× royalties",
          items: ["Pair, Two Pair, Trips: 0pts", "Straight: 6pts", "Flush: 12pts", "Boat: 18pts", "Quads: 30pts", "Straight Flush: 45pts", "Royal Flush: 75pts"],
        },
      ],
      repeat: "An A-2-3 three-suit Badugi wheel on top or quads or better on the bottom.",
      stacking: "All BDP Fantasyland hands use 17 cards. When several Natural OFC conditions are made together, each one counts. Stacking awards consecutive Fantasyland hands; Super Fantasyland adds cards only up to the 17-card cap.",
    },
    {
      id: "badugijack",
      title: "BadugiJack",
      qualification: "Place exactly 13 cards across the 15 available slots. Badugi needs 3 or 4 unique ranks and suits, with aces low; blackjack needs 2 or 3 cards totaling 17 or more without busting. The two empty slots may be in any row.",
      scoring: [
        {
          label: "Four-card Badugi",
          items: ["9hi: 1pt", "8hi: 2pts", "7hi: 3pts", "6hi: 5pts", "5hi: 8pts", "4hi wheel: 13pts"],
        },
        {
          label: "Blackjack",
          items: ["17: 0pts", "18: 1pt", "19: 2pts", "20: 3pts", "Three-card 21: 5pts", "BJ: 8pts", "Suited 21: 13pts", "Suited BJ: 13pts"],
        },
      ],
      repeat: "Trips on top; a 5hi or better four-card Badugi plus natural blackjack; or quads or better on the bottom.",
    },
    {
      id: "doubleblackjack",
      title: "Double Blackjack",
      qualification: "Split the five middle cards into the marked three-card and two-card hands. Both hands need 17 or more and neither may bust.",
      scoring: [
        {
          label: "3-card blackjack",
          items: ["17: 0pts", "18: 1pt", "19: 2pts", "20: 3pts", "21: 5pts", "Suited 21: 13pts"],
        },
        {
          label: "2-card blackjack",
          items: ["17: 0pts", "18: 1pt", "19: 2pts", "20: 3pts", "BJ: 8pts", "Suited BJ: 13pts"],
        },
      ],
      repeat: "Trips on top; suited 21 plus blackjack in either middle-hand order; or quads or better on the bottom.",
    },
    {
      id: "cribbage",
      title: "Cribbage",
      natural: [
        "Deal five cards first and set all five face up. On each of four later draws, deal three cards, set two, and discard one face down.",
        "The middle needs at least 11 raw cribbage points, or the hand fouls.",
        "Enter Fantasyland for each condition made: pair of kings or better on top; at least 20 raw cribbage points in the middle; and 24 or more raw cribbage points in the middle, which counts as one more condition. Quads on the bottom do not enter Fantasyland.",
      ],
      qualification: "The middle needs at least 11 raw cribbage points, or the hand fouls.",
      scoring: [
        { label: "Fifteens", items: ["Each combination totaling 15: 2pts", "T, J, Q, and K: value 10", "A: value 1"] },
        { label: "Pairs", items: ["Pair: 2pts", "Trips: 6pts", "Quads: 12pts"] },
        {
          label: "Runs",
          items: ["Each three-card run: 3pts", "Each four-card run: 4pts", "Each five-card run: 5pts"],
        },
        { label: "Flushes", items: ["Four-card flush: 4pts", "Five-card flush: 5pts"] },
        { label: "Nobs", items: ["Each J matching another card's suit: 1pt"] },
        { label: "Royalties", items: ["Raw cribbage score minus 10: 11 points = 1 royalty"] },
      ],
      repeat: "Trips on top, 24 or more raw cribbage points in the middle, or quads or better on the bottom. A pair of kings or aces on top does not repeat.",
      stacking: "When several conditions are made together, each one counts. Stacking awards one 14-card Fantasyland hand per condition; Super Fantasyland starts at 14 cards and adds one card for each condition beyond the first, capped at 17. In Natural OFC, kings or better on top alone or 20–23 points alone is 14 cards; 24 or more points alone is 15; kings or better with 20–23 points is 15; kings or better with 24 or more points is 16. In Fantasyland, top trips, 24 or more points and bottom quads together repeat with 16 cards.",
    },
  ];

  // Cribbage middles worth 11+ points, for the rules reference and its lookup.
  // Ranks are values 1-13 with the ace low. Ranks fix the 15s, pairs, and
  // runs; a suiting adds a flush (4 or 5) and nobs (1 per J sharing a suit).
  // A card that scores nothing is written ?, so 2222? stands for every 2222
  // plus a card that adds no points. Ten-cards (T, J, Q, K) whose exact ranks
  // can vary are written X, Y, Z: one letter per rank, so XXXYZ covers
  // TTTJQ, JJJQK, and the rest at that score. In nobs rows a J stays a J.
  // Built on first use and grouped by score, highest first, then by bonus.
  const CRIBBAGE_SUIT_BONUSES = Object.freeze([
    { flush: 0, nobs: 0, label: "No flush or nobs" },
    { flush: 0, nobs: 1, label: "Nobs" },
    { flush: 0, nobs: 2, label: "2 nobs" },
    { flush: 4, nobs: 0, label: "4-flush" },
    { flush: 4, nobs: 1, label: "4-flush + nobs" },
    { flush: 5, nobs: 0, label: "5-flush" },
    { flush: 5, nobs: 1, label: "5-flush + nobs" },
  ]);
  const CRIBBAGE_VALUE_LABEL = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K"];
  let cribbageHandReferenceCache = null;

  function cribbageBonus(flush, nobs) {
    return CRIBBAGE_SUIT_BONUSES.find((bonus) => bonus.flush === flush && bonus.nobs === nobs);
  }

  // Rank points for five values, and which values score (are in a 15, a
  // pair, or a counted run). Equal values always score together as a pair.
  function cribbageRankAnalysis(values) {
    let fifteens = 0;
    let pairs = 0;
    const live = new Set();
    for (let mask = 3; mask < 32; mask += 1) {
      if ((mask & (mask - 1)) === 0) continue;
      let total = 0;
      for (let index = 0; index < 5; index += 1) if (mask & (1 << index)) total += Math.min(values[index], 10);
      if (total !== 15) continue;
      fifteens += 2;
      for (let index = 0; index < 5; index += 1) if (mask & (1 << index)) live.add(values[index]);
    }
    const counts = Array(15).fill(0);
    values.forEach((value) => { counts[value] += 1; });
    for (let value = 1; value <= 13; value += 1) {
      pairs += counts[value] * (counts[value] - 1);
      if (counts[value] > 1) live.add(value);
    }
    let runPoints = 0;
    for (let length = 5; length >= 3 && runPoints === 0; length -= 1) {
      for (let start = 1; start + length - 1 <= 13; start += 1) {
        let multiplier = 1;
        for (let value = start; value < start + length; value += 1) multiplier *= counts[value];
        if (!multiplier) continue;
        runPoints += length * multiplier;
        for (let value = start; value < start + length; value += 1) live.add(value);
      }
    }
    return { points: fifteens + pairs + runPoints, fifteens, pairs, runs: runPoints, live };
  }

  // Sorted label for some of a hand's values: scoring values (and a J that
  // scores nobs) keep their rank; the rest become ?, listed last.
  function cribbagePatternLabel(values, live, nobs) {
    const kept = [];
    let blanks = 0;
    values.forEach((value) => {
      if (live.has(value) || (value === 11 && nobs > 0)) kept.push(value);
      else blanks += 1;
    });
    return kept.sort((left, right) => left - right).map((value) => CRIBBAGE_VALUE_LABEL[value]).join("") + "?".repeat(blanks);
  }

  // The same label with interchangeable ten-cards written X, Y, Z: ranks
  // with more copies come first, then lower ranks. Four different
  // ten-cards (TJQK) have only one choice and keep their ranks.
  function cribbageVariableLabel(values, live, nobs) {
    const kept = values.filter((value) => live.has(value) || (value === 11 && nobs > 0)).sort((left, right) => left - right);
    const blanks = "?".repeat(values.length - kept.length);
    const isVariable = (value) => value >= 10 && !(value === 11 && nobs > 0);
    const tens = kept.filter(isVariable);
    const ranks = [...new Set(tens)];
    if (ranks.length > 3) return null;
    const count = (rank) => tens.filter((value) => value === rank).length;
    ranks.sort((left, right) => count(right) - count(left) || left - right);
    const fixed = kept.filter((value) => !isVariable(value)).map((value) => CRIBBAGE_VALUE_LABEL[value]).join("");
    return fixed + tens.map((value) => "XYZ"[ranks.indexOf(value)]).sort().join("") + blanks;
  }

  function comparePatternLabels(left, right) {
    const order = (label) => label.split("").map((rank) => (rank === "?" ? 17 : "XYZ".includes(rank) ? 14 + "XYZ".indexOf(rank) : CRIBBAGE_VALUE_LABEL.indexOf(rank)));
    const a = order(left);
    const b = order(right);
    for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
      if ((a[index] || 0) !== (b[index] || 0)) return (a[index] || 0) - (b[index] || 0);
    }
    return 0;
  }

  // A partition represents one five-card suit layout up to renaming suits.
  // Build these once. Held cards occupy the prefix, so its longest suit
  // describes the draw and the whole layout describes the eventual bonus.
  const cribbageSuitLayouts = [];
  function buildSuitLayouts(suits, counts) {
    if (suits.length === 5) {
      const longest = Math.max(...counts);
      cribbageSuitLayouts.push({ suits, counts, flush: longest >= 4 ? longest : 0 });
      return;
    }
    for (let suit = 0; suit < Math.min(4, counts.length + 1); suit += 1) {
      const next = counts.slice();
      next[suit] = (next[suit] || 0) + 1;
      buildSuitLayouts(suits.concat(suit), next);
    }
  }
  buildSuitLayouts([], []);

  function cribbageLookupSuits(held = [], { flush = true, nobs = true, suitCount = 0 } = {}) {
    const possibleCounts = new Set();
    const layouts = cribbageSuitLayouts.filter(({ suits }) => {
      const counts = [0, 0, 0, 0];
      for (let i = 0; i < held.length; i += 1) {
        counts[suits[i]] += 1;
        for (let j = 0; j < i; j += 1) {
          const same = suits[i] === suits[j];
          if (same && held[i].value === held[j].value) return false;
          if (held[i].suit && held[j].suit && same !== (held[i].suit === held[j].suit)) return false;
        }
      }
      const longest = Math.max(...counts);
      if (longest) possibleCounts.add(longest);
      return !suitCount || longest === suitCount;
    });
    const project = (bonus) => cribbageBonus(flush ? bonus.flush : 0, nobs ? bonus.nobs : 0);
    const bonuses = (values) => {
      if (!flush && !nobs) return [CRIBBAGE_SUIT_BONUSES[0]];
      const found = new Set();
      for (const layout of layouts) {
        let matches = true;
        let jacks = 0;
        for (let i = 0; matches && i < values.length; i += 1) {
          const suit = layout.suits[i];
          if (values[i] === 11 && layout.counts[suit] > 1) jacks += 1;
          for (let j = 0; j < i; j += 1) {
            if (values[i] === values[j] && suit === layout.suits[j]) matches = false;
          }
        }
        if (matches) found.add(cribbageBonus(flush ? layout.flush : 0, nobs ? jacks : 0));
      }
      return CRIBBAGE_SUIT_BONUSES.filter((bonus) => found.has(bonus));
    };
    return { possibleCounts: [...possibleCounts].sort((a, b) => a - b), project, bonuses };
  }

  const allCribbageSuits = cribbageLookupSuits();

  // Keep the entered ranks first for suit matching. Only the added cards
  // are unordered, so every distinct completion is visited exactly once.
  function visitCribbageCompletions(held, callback) {
    const visit = (start, values) => {
      if (values.length === 5) return callback(values);
      for (let value = start; value <= 13; value += 1) {
        if (values.filter((card) => card === value).length < 4) visit(value, values.concat(value));
      }
    };
    visit(1, held.map(({ value }) => value));
  }

  // Groups scored items into [{ score, royalties, count, groups: [{ label,
  // flush, nobs, hands: [{ label, ... }] }] }], highest score first.
  function groupCribbageByScore(items) {
    const scores = new Map();
    items.forEach((item) => {
      if (!scores.has(item.score)) scores.set(item.score, new Map());
      const bonuses = scores.get(item.score);
      if (!bonuses.has(item.bonus)) bonuses.set(item.bonus, []);
      bonuses.get(item.bonus).push(item);
    });
    return [...scores.entries()]
      .sort(([left], [right]) => right - left)
      .map(([score, bonuses]) => {
        const groups = CRIBBAGE_SUIT_BONUSES.filter((bonus) => bonuses.has(bonus)).map((bonus) => ({
          label: bonus.label,
          flush: bonus.flush,
          nobs: bonus.nobs,
          hands: bonuses.get(bonus).sort((left, right) => comparePatternLabels(left.label, right.label)),
        }));
        return { score, royalties: score - 10, count: groups.reduce((sum, group) => sum + group.hands.length, 0), groups };
      });
  }

  // Every rank combination and suit bonus worth 11+, collapsed to patterns.
  // Each pattern lists the exact rank combinations (`members`) it covers.
  // Hands at one score and bonus that differ only in which ten-cards they
  // hold share an X/Y/Z label; a label that covers one ranking keeps ranks.
  function cribbageHandReference(held = [], suits = allCribbageSuits) {
    const cacheable = !held.length && suits === allCribbageSuits;
    if (cacheable && cribbageHandReferenceCache) return cribbageHandReferenceCache;
    const patterns = new Map();
    visitCribbageCompletions(held, (values) => {
      const { points, live } = cribbageRankAnalysis(values);
      suits.bonuses(values).forEach((bonus) => {
        const score = points + bonus.flush + bonus.nobs;
        if (score < 11) return;
        const exact = cribbagePatternLabel(values, live, bonus.nobs);
        const variable = cribbageVariableLabel(values, live, bonus.nobs) || exact;
        const key = `${score}|${bonus.label}|${variable}`;
        if (!patterns.has(key)) patterns.set(key, { label: exact, variable, exact: new Set(), score, bonus, members: [] });
        const pattern = patterns.get(key);
        pattern.exact.add(exact);
        pattern.members.push(values.slice().sort((a, b) => a - b).map((value) => CRIBBAGE_VALUE_LABEL[value]).join(""));
      });
    });
    const result = groupCribbageByScore([...patterns.values()].map(({ label, variable, exact, score, bonus, members }) => ({
      label: exact.size > 1 ? variable : label,
      score,
      bonus,
      members,
    })));
    if (cacheable) cribbageHandReferenceCache = result;
    return result;
  }

  // The same hands with suit bonuses folded in: one entry per rank shape,
  // grouped by its score from the ranks alone (`score`, which can be under
  // 11 when only a flush or nobs gets there), then by what suits can add:
  //   [{ score, royalties, count, groups: [{ label, plain, outcomes, hands }] }]
  // `outcomes` are the scores a suiting adds, as [{ score, label }]; `plain`
  // is false when every suiting adds one (a J that always matches a suit).
  let cribbageRankShapesCache = null;
  function cribbageRankShapes(held = [], suits = allCribbageSuits) {
    const cacheable = !held.length && suits === allCribbageSuits;
    if (cacheable && cribbageRankShapesCache) return cribbageRankShapesCache;
    const shapes = new Map();
    visitCribbageCompletions(held, (values) => {
      const { points, live } = cribbageRankAnalysis(values);
      const bonuses = suits.bonuses(values);
      if (!bonuses.some((bonus) => points + bonus.flush + bonus.nobs >= 11)) return;
      const plain = bonuses.includes(CRIBBAGE_SUIT_BONUSES[0]);
      const extras = bonuses.filter((bonus) => bonus.flush || bonus.nobs);
      const nobs = extras.some((bonus) => bonus.nobs) ? 1 : 0;
      const exact = cribbagePatternLabel(values, live, nobs);
      const variable = cribbageVariableLabel(values, live, nobs) || exact;
      const signature = bonuses.map((bonus) => CRIBBAGE_SUIT_BONUSES.indexOf(bonus));
      const key = `${points}|${signature.join(",")}|${variable}`;
      if (!shapes.has(key)) shapes.set(key, { points, plain, extras, signature, variable, exact: new Set(), members: [] });
      const shape = shapes.get(key);
      shape.exact.add(exact);
      shape.members.push(values.slice().sort((a, b) => a - b).map((value) => CRIBBAGE_VALUE_LABEL[value]).join(""));
    });
    const scores = new Map();
    shapes.forEach((shape) => {
      if (!scores.has(shape.points)) scores.set(shape.points, new Map());
      const rows = scores.get(shape.points);
      const rowKey = shape.signature.join(",");
      if (!rows.has(rowKey)) {
        const outcomes = shape.extras.map((bonus) => ({ score: shape.points + bonus.flush + bonus.nobs, label: bonus.label }));
        const list = outcomes.map(({ score, label }) => `${label.toLowerCase()} → ${score}`).join(" · ");
        rows.set(rowKey, {
          label: !outcomes.length ? "No suit bonus" : shape.plain ? list.charAt(0).toUpperCase() + list.slice(1) : `Always ${list}`,
          plain: shape.plain,
          outcomes,
          signature: shape.signature,
          hands: [],
        });
      }
      rows.get(rowKey).hands.push({ label: shape.exact.size > 1 ? shape.variable : [...shape.exact][0], members: shape.members });
    });
    const compareSignatures = (left, right) => {
      if (left.length !== right.length) return left.length - right.length;
      for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
        const a = left[index] ?? 99;
        const b = right[index] ?? 99;
        if (a !== b) return a - b;
      }
      return 0;
    };
    const result = [...scores.entries()]
      .sort(([left], [right]) => right - left)
      .map(([score, rows]) => {
        const groups = [...rows.values()]
          .sort((left, right) => compareSignatures(left.signature, right.signature))
          .map(({ label, plain, outcomes, hands }) => ({
            label,
            plain,
            outcomes,
            hands: hands.sort((left, right) => comparePatternLabels(left.label, right.label)),
          }));
        return { score, royalties: score - 10, count: groups.reduce((sum, group) => sum + group.hands.length, 0), groups };
      });
    if (cacheable) cribbageRankShapesCache = result;
    return result;
  }

  // Reads typed cards: ranks (A, 2-9, T or 10, J, Q, K) each optionally
  // followed by a suit letter or symbol, with spaces and commas ignored.
  // Returns { cards: [{ value, suit }], suited } or null when unreadable.
  function cribbageParseCards(text) {
    const symbols = { "♠": "S", "♥": "H", "♦": "D", "♣": "C" };
    const compact = String(text || "")
      .toUpperCase()
      .replace(/[♠♥♦♣]/g, (symbol) => symbols[symbol])
      .replace(/10/g, "T")
      .replace(/[\s,]/g, "");
    if (!compact) return { cards: [], suited: false };
    if (!/^([A2-9TJQK][SHDC]?)+$/.test(compact) || compact.length > 10) return null;
    const cards = (compact.match(/[A2-9TJQK][SHDC]?/g) || []).map((token) => ({
      value: CRIBBAGE_VALUE_LABEL.indexOf(token[0]),
      suit: token[1] ? token[1].toLowerCase() : null,
    }));
    if (cards.length > 5) return null;
    const counts = {};
    if (cards.some(({ value }) => (counts[value] = (counts[value] || 0) + 1) > 4)) return null;
    const suited = cards.every(({ suit }) => suit);
    const named = cards.filter(({ suit }) => suit);
    if (new Set(named.map(({ value, suit }) => `${value}${suit}`)).size !== named.length) return null;
    return { cards, suited };
  }

  function cribbageSuitedBonus(cards) {
    const counts = {};
    cards.forEach(({ suit }) => { counts[suit] = (counts[suit] || 0) + 1; });
    const longest = Math.max(...Object.values(counts));
    const nobs = cards.filter(({ value, suit }) => value === 11 && counts[suit] > 1).length;
    return cribbageBonus(longest === 5 ? 5 : longest === 4 ? 4 : 0, nobs);
  }

  // Where a five-card score comes from, as [{ label, points }] without zeros.
  function cribbageScoreParts(analysis, bonus) {
    return [
      { label: "Fifteens", points: analysis.fifteens },
      { label: "Pairs", points: analysis.pairs },
      { label: "Runs", points: analysis.runs },
      { label: `${bonus.flush}-flush`, points: bonus.flush },
      { label: bonus.nobs > 1 ? "2 nobs" : "Nobs", points: bonus.nobs },
    ].filter(({ points }) => points > 0);
  }

  // Score of five typed cards with suits; null for anything else.
  function cribbageLookupCards(text) {
    const parsed = typeof text === "string" ? cribbageParseCards(text) : text;
    if (!parsed || !parsed.suited || parsed.cards.length !== 5) return null;
    const values = parsed.cards.map(({ value }) => value).sort((left, right) => left - right);
    const bonus = cribbageSuitedBonus(parsed.cards);
    const analysis = cribbageRankAnalysis(values);
    const score = analysis.points + bonus.flush + bonus.nobs;
    return {
      score,
      flush: bonus.flush,
      nobs: bonus.nobs,
      ranks: values.map((value) => CRIBBAGE_VALUE_LABEL[value]).join(""),
      parts: cribbageScoreParts(analysis, bonus),
    };
  }

  // Five ranks without suits: the score from the ranks alone, and every
  // score a suiting can add to it, as [{ score, label }].
  function cribbageRankScores(text) {
    const parsed = typeof text === "string" ? cribbageParseCards(text) : text;
    if (!parsed || parsed.cards.length !== 5) return null;
    const values = parsed.cards.map(({ value }) => value).sort((left, right) => left - right);
    const analysis = cribbageRankAnalysis(values);
    return {
      score: analysis.points,
      ranks: values.map((value) => CRIBBAGE_VALUE_LABEL[value]).join(""),
      parts: cribbageScoreParts(analysis, CRIBBAGE_SUIT_BONUSES[0]),
      suitings: allCribbageSuits.bonuses(values)
        .filter((bonus) => bonus.flush || bonus.nobs)
        .map((bonus) => ({ score: analysis.points + bonus.flush + bonus.nobs, label: bonus.label })),
    };
  }

  // The 1 or 2 cards that take three or four typed cards to 11+, grouped like
  // the reference. Drawn cards that score nothing are written ?. With suits
  // on every typed card, draws come from the cards left in the deck and each
  // carries its number of outs; without suits, any suiting is allowed.
  function cribbageDraws(text, suits) {
    const parsed = typeof text === "string" ? cribbageParseCards(text) : text;
    if (!parsed || parsed.cards.length < 3 || parsed.cards.length > 4) return null;
    const held = parsed.cards;
    suits = suits || cribbageLookupSuits(held);
    const need = 5 - held.length;
    const draws = new Map();
    const record = (drawn, bonus, outs, cards) => {
      const values = held.map(({ value }) => value).concat(drawn).sort((left, right) => left - right);
      const { points, live } = cribbageRankAnalysis(values);
      const score = points + bonus.flush + bonus.nobs;
      if (score < 11) return;
      const label = cribbagePatternLabel(drawn, live, bonus.nobs);
      const key = `${score}|${bonus.label}|${label}`;
      if (!draws.has(key)) draws.set(key, { label, score, bonus, outs: 0, cards: [] });
      draws.get(key).outs += outs;
      if (cards) draws.get(key).cards.push(cards);
    };
    if (parsed.suited) {
      const used = new Set(held.map(({ value, suit }) => `${value}${suit}`));
      const deck = [];
      for (let value = 1; value <= 13; value += 1) {
        ["s", "h", "d", "c"].forEach((suit) => { if (!used.has(`${value}${suit}`)) deck.push({ value, suit }); });
      }
      const take = (start, picked) => {
        if (picked.length === need) {
          record(
            picked.map(({ value }) => value),
            suits.project(cribbageSuitedBonus(held.concat(picked))),
            1,
            picked.map(({ value, suit }) => `${CRIBBAGE_VALUE_LABEL[value]}${suit}`).join(""),
          );
          return;
        }
        for (let index = start; index < deck.length; index += 1) take(index + 1, picked.concat(deck[index]));
      };
      take(0, []);
    } else {
      visitCribbageCompletions(held, (values) => {
        const drawn = values.slice(held.length);
        suits.bonuses(values).forEach((bonus) => record(drawn, bonus, 0));
      });
    }
    return {
      held: held.map(({ value }) => CRIBBAGE_VALUE_LABEL[value]).join(""),
      suited: parsed.suited,
      need,
      scores: groupCribbageByScore([...draws.values()]),
    };
  }

  const virtualDeck = [];
  SUITS.forEach((suit) => RANKS.forEach((rank) => virtualDeck.push(makeCard(`${RANK_LABEL[rank]}${suit}`))));
  const virtualCardById = new Map(virtualDeck.map((card) => [card.id, card]));
  const maskCache = new Map();
  const wildFiveMiddleCaches = [null, new Map(), new Map()];
  const wildFiveBottomCaches = [null, new Map(), new Map()];
  const badugiJackBadugiEvaluationCache = new Map();
  const badugiJackBlackjackEvaluationCache = new Map();
  const MEMO_ENTRY_LIMIT = 30000;
  const WILD_FIVE_MEMO_LIMITS = [0, 280000, 24000];

  function setBoundedMemo(cache, key, value, limit = MEMO_ENTRY_LIMIT) {
    if (!cache.has(key) && cache.size >= limit) cache.delete(cache.keys().next().value);
    cache.set(key, value);
    return value;
  }

  function wildFiveMemo(caches, ids) {
    const jokers = ids.filter((id) => makeCard(id).joker).length;
    return jokers ? { cache: caches[jokers], limit: WILD_FIVE_MEMO_LIMITS[jokers] } : null;
  }

  function normalizeVariant(value) {
    const id = String(value || "high").toLowerCase();
    return VARIANTS[id] ? id : "high";
  }

  function variantCardCounts(value) {
    const variant = VARIANTS[normalizeVariant(value)];
    const minimum = Number(variant.minCards) || 14;
    return [14, 15, 16, 17].filter((cards) => cards >= minimum);
  }

  function variantScenarios(value) {
    const cardCounts = variantCardCounts(value);
    return [0, 1, 2].flatMap((jokers) => cardCounts.map((cards) => ({ cards, jokers })));
  }

  // Analysis may include hypothetical deals without changing playable rules.
  function analysisCardCounts(value) {
    return ["badeucey", "bdp"].includes(normalizeVariant(value))
      ? [13, 14, 15, 16, 17, 18, 19]
      : [13, 14, 15, 16, 17];
  }

  function analysisScenarios(value) {
    return [0, 1, 2].flatMap((jokers) => analysisCardCounts(value).map((cards) => ({ cards, jokers })));
  }

  function supportsVariantCardCount(value, cards) {
    return variantCardCounts(value).includes(Number(cards));
  }

  // The EV page's configuration key ("14-2" for 14 cards with two jokers) and
  // the hypergeometric chance of drawing exactly `jokers` jokers in `cards`
  // from a 52-card deck with `deckJokers` jokers added. Shared here so the EV
  // page needs no solver script (ofc/fantasyland-ev/app.js).
  function scenarioKey(scenario) {
    return `${scenario.cards}-${scenario.jokers}`;
  }

  function choose(n, k) {
    if (k < 0 || k > n) return 0;
    const size = Math.min(k, n - k);
    let value = 1;
    for (let index = 1; index <= size; index += 1) value = (value * (n - size + index)) / index;
    return value;
  }

  function hypergeometricJokers(cards, jokers, deckJokers = 2) {
    return (choose(deckJokers, jokers) * choose(52, cards - jokers)) / choose(52 + deckJokers, cards);
  }

  function assertVariantCardCount(value, cards) {
    const variant = VARIANTS[normalizeVariant(value)];
    const supported = variantCardCounts(variant.id);
    if (supported.includes(Number(cards))) return;
    const requirement = supported.length === 1 ? `${supported[0]} cards` : `${supported[0]} to ${supported[supported.length - 1]} cards`;
    throw new RangeError(`${variant.label} Fantasyland needs ${requirement}.`);
  }

  function makeCard(id) {
    const text = String(id);
    const cached = cardCache.get(text);
    if (cached) return cached;
    if (/^JK[12]$/i.test(text)) {
      const canonicalId = text.toUpperCase();
      const card = cardCache.get(canonicalId) || { id: canonicalId, rank: 0, suit: "", joker: true };
      cardCache.set(canonicalId, card);
      cardCache.set(text, card);
      return card;
    }
    const rankText = text[0].toUpperCase();
    const rank = rankText === "A" ? 14 : rankText === "K" ? 13 : rankText === "Q" ? 12 : rankText === "J" ? 11 : rankText === "T" ? 10 : Number(rankText);
    const suit = text[1].toLowerCase();
    const canonicalId = `${RANK_LABEL[rank]}${suit}`;
    const card = cardCache.get(canonicalId) || { id: canonicalId, rank, suit, joker: false };
    cardCache.set(canonicalId, card);
    cardCache.set(text, card);
    return card;
  }

  function parseCards(ids) {
    return ids.map((id, handIndex) => ({ ...makeCard(id), handIndex }));
  }

  function encodeStrength(category, ranks) {
    let value = category;
    for (let index = 0; index < 5; index += 1) value = value * 15 + (ranks[index] || 0);
    return value;
  }

  function makeHighEval(category, ranks, name) {
    return { category, ranks, mainRank: ranks[0] || 0, name, strength: encodeStrength(category, ranks) };
  }

  function rankGroups(cards) {
    const counts = new Map();
    cards.forEach((card) => counts.set(card.rank, (counts.get(card.rank) || 0) + 1));
    return Array.from(counts, ([rank, count]) => ({ rank, count })).sort((a, b) => b.count - a.count || b.rank - a.rank);
  }

  function straightHigh(ranks) {
    const unique = Array.from(new Set(ranks)).sort((a, b) => b - a);
    if (unique.includes(14)) unique.push(1);
    for (let index = 0; index <= unique.length - 5; index += 1) {
      if (unique[index] - unique[index + 4] === 4) return unique[index] === 5 ? 5 : unique[index];
    }
    return 0;
  }

  function evaluateHighPartial(cards) {
    const groups = rankGroups(cards);
    const sorted = cards.map((card) => card.rank).sort((a, b) => b - a);
    if (!groups.length) return makeHighEval(CATEGORY.HIGH, [], "Empty");
    if (groups[0].count === 4) return makeHighEval(CATEGORY.QUADS, [groups[0].rank], `Four ${RANK_NAME[groups[0].rank]}`);
    if (groups[0].count === 3) {
      const kickers = groups.filter((group) => group.count === 1).map((group) => group.rank).sort((a, b) => b - a);
      return makeHighEval(CATEGORY.TRIPS, [groups[0].rank].concat(kickers), `Three ${RANK_NAME[groups[0].rank]}`);
    }
    if (groups[0].count === 2 && groups[1] && groups[1].count === 2) {
      const pairs = groups.filter((group) => group.count === 2).map((group) => group.rank).sort((a, b) => b - a);
      return makeHighEval(CATEGORY.TWO_PAIR, pairs, `${RANK_LABEL[pairs[0]]} and ${RANK_LABEL[pairs[1]]}`);
    }
    if (groups[0].count === 2) {
      const kickers = groups.filter((group) => group.count === 1).map((group) => group.rank).sort((a, b) => b - a);
      return makeHighEval(CATEGORY.PAIR, [groups[0].rank].concat(kickers), `Pair of ${RANK_NAME[groups[0].rank]}`);
    }
    return makeHighEval(CATEGORY.HIGH, sorted, `${RANK_LABEL[sorted[0]]}-high`);
  }

  function evaluateHighFive(cards) {
    if (cards.length < 5) return evaluateHighPartial(cards);
    const groups = rankGroups(cards);
    const ranks = cards.map((card) => card.rank);
    const flush = cards.every((card) => card.suit === cards[0].suit);
    const straight = straightHigh(ranks);
    if (flush && straight) return makeHighEval(CATEGORY.STRAIGHT_FLUSH, [straight], straight === 14 ? "Royal flush" : `${RANK_LABEL[straight]}-high straight flush`);
    if (groups[0].count === 4) return makeHighEval(CATEGORY.QUADS, [groups[0].rank, groups[1].rank], `Four ${RANK_NAME[groups[0].rank]}`);
    if (groups[0].count === 3 && groups[1] && groups[1].count === 2) return makeHighEval(CATEGORY.FULL_HOUSE, [groups[0].rank, groups[1].rank], `${RANK_LABEL[groups[0].rank]} full of ${RANK_LABEL[groups[1].rank]}`);
    const sorted = ranks.slice().sort((a, b) => b - a);
    if (flush) return makeHighEval(CATEGORY.FLUSH, sorted, `${RANK_LABEL[sorted[0]]}-high flush`);
    if (straight) return makeHighEval(CATEGORY.STRAIGHT, [straight], `${RANK_LABEL[straight]}-high straight`);
    if (groups[0].count === 3) {
      const kickers = groups.filter((group) => group.count === 1).map((group) => group.rank).sort((a, b) => b - a);
      return makeHighEval(CATEGORY.TRIPS, [groups[0].rank].concat(kickers), `Three ${RANK_NAME[groups[0].rank]}`);
    }
    if (groups[0].count === 2 && groups[1] && groups[1].count === 2) {
      const pairs = groups.filter((group) => group.count === 2).map((group) => group.rank).sort((a, b) => b - a);
      const kicker = groups.find((group) => group.count === 1).rank;
      return makeHighEval(CATEGORY.TWO_PAIR, pairs.concat(kicker), `${RANK_LABEL[pairs[0]]} and ${RANK_LABEL[pairs[1]]}`);
    }
    if (groups[0].count === 2) {
      const kickers = groups.filter((group) => group.count === 1).map((group) => group.rank).sort((a, b) => b - a);
      return makeHighEval(CATEGORY.PAIR, [groups[0].rank].concat(kickers), `Pair of ${RANK_NAME[groups[0].rank]}`);
    }
    return makeHighEval(CATEGORY.HIGH, sorted, `${RANK_LABEL[sorted[0]]}-high`);
  }

  function evaluateHighFiveFast(cards) {
    if (cards.length < 5) {
      const evaluation = evaluateHighPartial(cards);
      return { category: evaluation.category, ranks: evaluation.ranks, mainRank: evaluation.mainRank, strength: evaluation.strength };
    }
    const counts = Array(15).fill(0);
    const ranks = [];
    cards.forEach((card) => {
      counts[card.rank] += 1;
      ranks.push(card.rank);
    });
    ranks.sort((a, b) => b - a);
    const flush = cards.every((card) => card.suit === cards[0].suit);
    let straight = 0;
    for (let high = 14; high >= 6 && !straight; high -= 1) {
      if (counts[high] && counts[high - 1] && counts[high - 2] && counts[high - 3] && counts[high - 4]) straight = high;
    }
    if (!straight && counts[14] && counts[5] && counts[4] && counts[3] && counts[2]) straight = 5;

    const groups = [];
    for (let rank = 14; rank >= 2; rank -= 1) if (counts[rank]) groups.push({ rank, count: counts[rank] });
    groups.sort((a, b) => b.count - a.count || b.rank - a.rank);
    let category = CATEGORY.HIGH;
    let kickers = ranks;
    if (flush && straight) {
      category = CATEGORY.STRAIGHT_FLUSH;
      kickers = [straight];
    } else if (groups[0].count === 4) {
      category = CATEGORY.QUADS;
      kickers = [groups[0].rank, groups[1].rank];
    } else if (groups[0].count === 3 && groups[1]?.count === 2) {
      category = CATEGORY.FULL_HOUSE;
      kickers = [groups[0].rank, groups[1].rank];
    } else if (flush) {
      category = CATEGORY.FLUSH;
    } else if (straight) {
      category = CATEGORY.STRAIGHT;
      kickers = [straight];
    } else if (groups[0].count === 3) {
      category = CATEGORY.TRIPS;
      kickers = [groups[0].rank].concat(groups.filter((group) => group.count === 1).map((group) => group.rank));
    } else if (groups[0].count === 2 && groups[1]?.count === 2) {
      category = CATEGORY.TWO_PAIR;
      kickers = groups.filter((group) => group.count === 2).map((group) => group.rank).concat(groups.find((group) => group.count === 1).rank);
    } else if (groups[0].count === 2) {
      category = CATEGORY.PAIR;
      kickers = [groups[0].rank].concat(groups.filter((group) => group.count === 1).map((group) => group.rank));
    }
    return { category, ranks: kickers, mainRank: kickers[0] || 0, strength: encodeStrength(category, kickers) };
  }

  function highFiveStrengthOnly(cards) {
    if (cards.length < 5) return evaluateHighFiveFast(cards).strength;
    let r0 = cards[0].rank;
    let r1 = cards[1].rank;
    let r2 = cards[2].rank;
    let r3 = cards[3].rank;
    let r4 = cards[4].rank;
    let swap;
    if (r0 < r1) { swap = r0; r0 = r1; r1 = swap; }
    if (r3 < r4) { swap = r3; r3 = r4; r4 = swap; }
    if (r2 < r4) { swap = r2; r2 = r4; r4 = swap; }
    if (r2 < r3) { swap = r2; r2 = r3; r3 = swap; }
    if (r0 < r3) { swap = r0; r0 = r3; r3 = swap; }
    if (r0 < r2) { swap = r0; r0 = r2; r2 = swap; }
    if (r1 < r4) { swap = r1; r1 = r4; r4 = swap; }
    if (r1 < r3) { swap = r1; r1 = r3; r3 = swap; }
    if (r1 < r2) { swap = r1; r1 = r2; r2 = swap; }
    const flush = cards[0].suit === cards[1].suit && cards[0].suit === cards[2].suit && cards[0].suit === cards[3].suit && cards[0].suit === cards[4].suit;
    const distinct = r0 !== r1 && r1 !== r2 && r2 !== r3 && r3 !== r4;
    const straight = distinct && r0 - r4 === 4 ? r0 : distinct && r0 === 14 && r1 === 5 && r2 === 4 && r3 === 3 && r4 === 2 ? 5 : 0;
    if (flush && straight) return encodeStrength5(CATEGORY.STRAIGHT_FLUSH, straight);
    if (r0 === r3) return encodeStrength5(CATEGORY.QUADS, r0, r4);
    if (r1 === r4) return encodeStrength5(CATEGORY.QUADS, r1, r0);
    if (r0 === r2 && r3 === r4) return encodeStrength5(CATEGORY.FULL_HOUSE, r0, r3);
    if (r0 === r1 && r2 === r4) return encodeStrength5(CATEGORY.FULL_HOUSE, r2, r0);
    if (flush) return encodeStrength5(CATEGORY.FLUSH, r0, r1, r2, r3, r4);
    if (straight) return encodeStrength5(CATEGORY.STRAIGHT, straight);
    if (r0 === r2) return encodeStrength5(CATEGORY.TRIPS, r0, r3, r4);
    if (r1 === r3) return encodeStrength5(CATEGORY.TRIPS, r1, r0, r4);
    if (r2 === r4) return encodeStrength5(CATEGORY.TRIPS, r2, r0, r1);
    if (r0 === r1 && r2 === r3) return encodeStrength5(CATEGORY.TWO_PAIR, r0, r2, r4);
    if (r0 === r1 && r3 === r4) return encodeStrength5(CATEGORY.TWO_PAIR, r0, r3, r2);
    if (r1 === r2 && r3 === r4) return encodeStrength5(CATEGORY.TWO_PAIR, r1, r3, r0);
    if (r0 === r1) return encodeStrength5(CATEGORY.PAIR, r0, r2, r3, r4);
    if (r1 === r2) return encodeStrength5(CATEGORY.PAIR, r1, r0, r3, r4);
    if (r2 === r3) return encodeStrength5(CATEGORY.PAIR, r2, r0, r1, r4);
    if (r3 === r4) return encodeStrength5(CATEGORY.PAIR, r3, r0, r1, r2);
    return encodeStrength5(CATEGORY.HIGH, r0, r1, r2, r3, r4);
  }

  function encodeStrength5(category, first = 0, second = 0, third = 0, fourth = 0, fifth = 0) {
    return (((((category * 15 + first) * 15 + second) * 15 + third) * 15 + fourth) * 15 + fifth);
  }

  function evaluateHighTop(cards) {
    const groups = rankGroups(cards);
    if (groups[0].count === 3) return makeHighEval(CATEGORY.TRIPS, [groups[0].rank], `Three ${RANK_NAME[groups[0].rank]}`);
    if (groups[0].count === 2) {
      const kicker = groups.find((group) => group.count === 1)?.rank || 0;
      return makeHighEval(CATEGORY.PAIR, [groups[0].rank, kicker], `Pair of ${RANK_NAME[groups[0].rank]}`);
    }
    const ranks = cards.map((card) => card.rank).sort((a, b) => b - a);
    return makeHighEval(CATEGORY.HIGH, ranks, `${RANK_LABEL[ranks[0]]}-high`);
  }

  function topRoyalty(evaluation) {
    if (evaluation.category === CATEGORY.PAIR && evaluation.mainRank >= 6) return evaluation.mainRank - 5;
    if (evaluation.category === CATEGORY.TRIPS) return evaluation.mainRank + 8;
    return 0;
  }

  function highFiveRoyalty(evaluation, role) {
    const middle = role === "middle";
    if (evaluation.category === CATEGORY.TRIPS) return middle ? 2 : 0;
    if (evaluation.category === CATEGORY.STRAIGHT) return middle ? 4 : 2;
    if (evaluation.category === CATEGORY.FLUSH) return middle ? 8 : 4;
    if (evaluation.category === CATEGORY.FULL_HOUSE) return middle ? 12 : 6;
    if (evaluation.category === CATEGORY.QUADS) return middle ? 20 : 10;
    if (evaluation.category === CATEGORY.STRAIGHT_FLUSH) {
      if (evaluation.mainRank === 14) return middle ? 50 : 25;
      return middle ? 30 : 15;
    }
    return 0;
  }

  function isTopLegalAgainstFive(top, five) {
    // Both strengths include kickers and pad missing top-row cards with zeroes.
    // Equal ranks are legal; a five-card row wins an equal prefix on extra kickers.
    return top.strength <= five.strength;
  }

  function lowQuality(ranks, aceLow) {
    const normalized = ranks.map((rank) => (aceLow && rank === 14 ? 1 : rank)).sort((a, b) => b - a);
    return normalized.reduce((value, rank) => value * 15 + (15 - rank), 0);
  }

  function highCardLabel(rank) {
    return `${RANK_LABEL[rank] || rank}hi`;
  }

  function evaluateDeuceSeven(cards) {
    const groups = rankGroups(cards);
    const ranks = cards.map((card) => card.rank);
    const sorted = ranks.slice().sort((a, b) => b - a);
    const flush = cards.every((card) => card.suit === cards[0].suit);
    const straight = Boolean(straightHigh(ranks));
    const clean = groups.every((group) => group.count === 1) && !flush && !straight;
    const qualifies = clean && sorted[0] <= 10;
    const high = clean ? sorted[0] : 99;
    const points = qualifies ? (high <= 7 ? 4 : high === 8 ? 2 : high === 9 ? 1 : 0) : 0;
    const wheel = qualifies && sorted.join(",") === "7,5,4,3,2";
    const reason = groups.some((group) => group.count > 1) ? "paired" : flush ? "flush" : straight ? "straight" : sorted[0] > 10 ? "above 10-high" : "not qualified";
    const label = qualifies ? highCardLabel(high) : clean && high !== 99 ? `${highCardLabel(high)} Foul` : "Foul";
    return {
      qualifies,
      points,
      repeat: wheel,
      wheel,
      high,
      ranks: sorted,
      quality: clean ? lowQuality(sorted, false) : -1,
      status: qualifies ? "ok" : "foul",
      scoreComponents: [{ key: "low", label, points: qualifies && points ? points : null, status: qualifies ? "ok" : "foul" }],
      name: label,
      detail: qualifies ? label : reason,
    };
  }

  function deuceSevenFastFacts(cards) {
    const ranks = cards.map((card) => card.rank).sort((a, b) => b - a);
    let paired = false;
    for (let left = 0; left < ranks.length && !paired; left += 1) {
      for (let right = left + 1; right < ranks.length; right += 1) {
        if (ranks[left] === ranks[right]) {
          paired = true;
          break;
        }
      }
    }
    const flush = cards.length > 0 && cards.every((card) => card.suit === cards[0].suit);
    const straight = !paired && ranks.length === 5 && ranks[0] - ranks[4] === 4;
    const clean = !paired && !flush && !straight;
    const high = clean ? ranks[0] : 99;
    const qualifies = clean && high <= 10;
    const wheel = qualifies && ranks[0] === 7 && ranks[1] === 5 && ranks[2] === 4 && ranks[3] === 3 && ranks[4] === 2;
    const quality = clean ? ranks.reduce((value, rank) => value * 15 + (15 - rank), 0) : -1;
    return { ranks, clean, high, qualifies, wheel, quality };
  }

  function lowFastRank(cards) {
    let r0 = cards[0].rank;
    let r1 = cards[1].rank;
    let r2 = cards[2].rank;
    let r3 = cards[3].rank;
    let r4 = cards[4].rank;
    let swap;
    if (r0 < r1) { swap = r0; r0 = r1; r1 = swap; }
    if (r3 < r4) { swap = r3; r3 = r4; r4 = swap; }
    if (r2 < r4) { swap = r2; r2 = r4; r4 = swap; }
    if (r2 < r3) { swap = r2; r2 = r3; r3 = swap; }
    if (r0 < r3) { swap = r0; r0 = r3; r3 = swap; }
    if (r0 < r2) { swap = r0; r0 = r2; r2 = swap; }
    if (r1 < r4) { swap = r1; r1 = r4; r4 = swap; }
    if (r1 < r3) { swap = r1; r1 = r3; r3 = swap; }
    if (r1 < r2) { swap = r1; r1 = r2; r2 = swap; }
    const paired = r0 === r1 || r1 === r2 || r2 === r3 || r3 === r4;
    const flush = cards[0].suit === cards[1].suit && cards[0].suit === cards[2].suit && cards[0].suit === cards[3].suit && cards[0].suit === cards[4].suit;
    const straight = !paired && r0 - r4 === 4;
    if (paired || flush || straight) return -1;
    const quality = ((((15 - r0) * 15 + (15 - r1)) * 15 + (15 - r2)) * 15 + (15 - r3)) * 15 + (15 - r4);
    const qualifies = r0 <= 10;
    if (!qualifies) return quality;
    const wheel = r0 === 7 && r1 === 5 && r2 === 4 && r3 === 3 && r4 === 2;
    const points = r0 <= 7 ? 4 : r0 === 8 ? 2 : r0 === 9 ? 1 : 0;
    return 1e15 + (wheel ? 1e14 : 0) + points * 1e10 + quality;
  }

  function combinations(items, size) {
    const result = [];
    function visit(start, picked) {
      if (picked.length === size) {
        result.push(picked.slice());
        return;
      }
      for (let index = start; index <= items.length - (size - picked.length); index += 1) {
        picked.push(items[index]);
        visit(index + 1, picked);
        picked.pop();
      }
    }
    visit(0, []);
    return result;
  }

  function isBadugi(cards) {
    return new Set(cards.map((card) => card.rank)).size === cards.length && new Set(cards.map((card) => card.suit)).size === cards.length;
  }

  function bestBadugi(cards, size, aceLow) {
    let best = null;
    combinations(cards, size).forEach((subset) => {
      if (!isBadugi(subset)) return;
      const ranks = subset.map((card) => (aceLow && card.rank === 14 ? 1 : card.rank)).sort((a, b) => b - a);
      const quality = lowQuality(ranks, false);
      const candidate = { cards: subset, ranks, high: ranks[0], quality, qualifies: true };
      if (!best || candidate.quality > best.quality) best = candidate;
    });
    return best;
  }

  function evaluateBadeucey(cards) {
    const low = evaluateDeuceSeven(cards);
    const badugi = bestBadugi(cards, 4, false);
    const badugiPoints = !badugi ? 0 : badugi.high <= 5 ? 12 : badugi.high === 6 ? 8 : badugi.high === 7 ? 4 : 0;
    const qualifies = low.qualifies && Boolean(badugi);
    const repeat = qualifies && low.wheel && badugi.ranks.join(",") === "5,4,3,2";
    const badugiLabel = badugi ? highCardLabel(badugi.high) : "Foul";
    const scoreComponents = qualifies
      ? [
          { key: "badugi", label: badugiLabel, points: badugiPoints || null, status: "ok" },
          { key: "low", label: low.name, points: low.points || null, status: "ok" },
        ]
      : [{ key: "foul", label: "Foul", points: null, status: "foul" }];
    return {
      qualifies,
      points: qualifies ? low.points + badugiPoints : 0,
      repeat,
      quality: qualifies ? low.quality * 1e6 + badugi.quality : -1,
      low,
      badugi: badugi ? { ...badugi, points: badugiPoints } : null,
      scoreComponents,
      name: qualifies ? `${badugiLabel} + ${low.name}` : "Badeucey does not qualify",
      detail: qualifies ? scoreComponents.map((component) => component.label).join(" + ") : "Foul",
    };
  }

  function badeuceyFastRank(cards) {
    let r0 = cards[0].rank;
    let r1 = cards[1].rank;
    let r2 = cards[2].rank;
    let r3 = cards[3].rank;
    let r4 = cards[4].rank;
    let swap;
    if (r0 < r1) { swap = r0; r0 = r1; r1 = swap; }
    if (r3 < r4) { swap = r3; r3 = r4; r4 = swap; }
    if (r2 < r4) { swap = r2; r2 = r4; r4 = swap; }
    if (r2 < r3) { swap = r2; r2 = r3; r3 = swap; }
    if (r0 < r3) { swap = r0; r0 = r3; r3 = swap; }
    if (r0 < r2) { swap = r0; r0 = r2; r2 = swap; }
    if (r1 < r4) { swap = r1; r1 = r4; r4 = swap; }
    if (r1 < r3) { swap = r1; r1 = r3; r3 = swap; }
    if (r1 < r2) { swap = r1; r1 = r2; r2 = swap; }
    const paired = r0 === r1 || r1 === r2 || r2 === r3 || r3 === r4;
    const flush = cards[0].suit === cards[1].suit && cards[0].suit === cards[2].suit && cards[0].suit === cards[3].suit && cards[0].suit === cards[4].suit;
    const straight = !paired && r0 - r4 === 4;
    if (paired || flush || straight || r0 > 10) return -1;
    const lowQualityValue = ((((15 - r0) * 15 + (15 - r1)) * 15 + (15 - r2)) * 15 + (15 - r3)) * 15 + (15 - r4);
    const lowPoints = r0 <= 7 ? 4 : r0 === 8 ? 2 : r0 === 9 ? 1 : 0;
    const lowWheel = r0 === 7 && r1 === 5 && r2 === 4 && r3 === 3 && r4 === 2;
    let badugiHigh = 99;
    let badugiQuality = -1;
    let badugiWheel = false;

    const considerBadugi = (first, second, third, fourth) => {
      const a = cards[first];
      const b = cards[second];
      const c = cards[third];
      const d = cards[fourth];
      if (
        a.rank === b.rank || a.rank === c.rank || a.rank === d.rank || b.rank === c.rank || b.rank === d.rank || c.rank === d.rank ||
        a.suit === b.suit || a.suit === c.suit || a.suit === d.suit || b.suit === c.suit || b.suit === d.suit || c.suit === d.suit
      ) return;
      let firstRank = a.rank;
      let secondRank = b.rank;
      let thirdRank = c.rank;
      let fourthRank = d.rank;
      if (firstRank < secondRank) { swap = firstRank; firstRank = secondRank; secondRank = swap; }
      if (thirdRank < fourthRank) { swap = thirdRank; thirdRank = fourthRank; fourthRank = swap; }
      if (firstRank < thirdRank) { swap = firstRank; firstRank = thirdRank; thirdRank = swap; }
      if (secondRank < fourthRank) { swap = secondRank; secondRank = fourthRank; fourthRank = swap; }
      if (secondRank < thirdRank) { swap = secondRank; secondRank = thirdRank; thirdRank = swap; }
      const quality = (((15 - firstRank) * 15 + (15 - secondRank)) * 15 + (15 - thirdRank)) * 15 + (15 - fourthRank);
      if (quality <= badugiQuality) return;
      badugiHigh = firstRank;
      badugiQuality = quality;
      badugiWheel = firstRank === 5 && secondRank === 4 && thirdRank === 3 && fourthRank === 2;
    };

    considerBadugi(1, 2, 3, 4);
    considerBadugi(0, 2, 3, 4);
    considerBadugi(0, 1, 3, 4);
    considerBadugi(0, 1, 2, 4);
    considerBadugi(0, 1, 2, 3);
    if (badugiQuality < 0) return -1;
    const badugiPoints = badugiHigh <= 5 ? 12 : badugiHigh === 6 ? 8 : badugiHigh === 7 ? 4 : 0;
    const repeat = lowWheel && badugiWheel;
    return 4e15 + (repeat ? 2e15 : 0) + (lowPoints + badugiPoints) * 1e13 + lowQualityValue * 1e6 + badugiQuality;
  }

  function evaluateBdpTop(cards) {
    const complete = cards.length === 3;
    const badugi = complete ? bestBadugi(cards, 3, true) : null;
    const qualifies = Boolean(badugi);
    const points = !badugi ? 0 : badugi.high <= 3 ? 12 : badugi.high === 4 ? 8 : badugi.high === 5 ? 4 : 0;
    const wheel = qualifies && badugi.ranks.join(",") === "3,2,1";
    const label = qualifies ? highCardLabel(badugi.high) : complete ? "Foul" : "";
    return {
      qualifies,
      points,
      repeat: wheel,
      wheel,
      quality: qualifies ? badugi.quality : -1,
      badugi: badugi ? { ...badugi, points } : null,
      status: qualifies ? "ok" : complete ? "foul" : "pending",
      scoreComponents: label ? [{ key: "badugi", label, points: points || null, status: qualifies ? "ok" : "foul" }] : [],
      name: label,
      detail: label,
    };
  }

  function bdpTopFastRank(cards) {
    let qualifies = cards.length === 3;
    for (let left = 0; left < cards.length && qualifies; left += 1) {
      for (let right = left + 1; right < cards.length; right += 1) {
        if (cards[left].rank === cards[right].rank || cards[left].suit === cards[right].suit) {
          qualifies = false;
          break;
        }
      }
    }
    if (!qualifies) return -1;
    const ranks = cards.map((card) => (card.rank === 14 ? 1 : card.rank)).sort((a, b) => b - a);
    const high = ranks[0];
    const points = high <= 3 ? 12 : high === 4 ? 8 : high === 5 ? 4 : 0;
    const quality = ranks.reduce((value, rank) => value * 15 + (15 - rank), 0);
    const wheel = ranks[0] === 3 && ranks[1] === 2 && ranks[2] === 1;
    return 1e15 + (wheel ? 1e14 : 0) + points * 1e10 + quality;
  }

  function evaluateBdpLow(cards) {
    const low = evaluateDeuceSeven(cards);
    const points = low.qualifies ? (low.high <= 7 ? 12 : low.high === 8 ? 6 : low.high === 9 ? 3 : 0) : 0;
    const label = low.name;
    return {
      ...low,
      points,
      repeat: false,
      scoreComponents: [{ key: "low", label, points: points || null, status: low.status }],
      name: label,
      detail: label,
    };
  }

  function bdpLowFastRank(cards) {
    const low = deuceSevenFastFacts(cards);
    const points = low.qualifies ? (low.high <= 7 ? 12 : low.high === 8 ? 6 : low.high === 9 ? 3 : 0) : 0;
    return (low.qualifies ? 1e15 : 0) + points * 1e10 + low.quality;
  }

  function bdpBottomLabel(evaluation) {
    if (evaluation.category === CATEGORY.PAIR) return "Pair";
    if (evaluation.category === CATEGORY.TWO_PAIR) return "Two Pair";
    if (evaluation.category === CATEGORY.TRIPS) return "Trips";
    if (evaluation.category === CATEGORY.STRAIGHT) return "Straight";
    if (evaluation.category === CATEGORY.FLUSH) return "Flush";
    if (evaluation.category === CATEGORY.FULL_HOUSE) return "Boat";
    if (evaluation.category === CATEGORY.QUADS) return "Quads";
    if (evaluation.category === CATEGORY.STRAIGHT_FLUSH) return evaluation.mainRank === 14 ? "Royal Flush" : "Straight Flush";
    return "Foul";
  }

  function evaluateBdpBottom(cards) {
    const complete = cards.length === 5;
    const high = complete ? evaluateHighFive(cards) : null;
    const qualifies = Boolean(high && high.category >= CATEGORY.PAIR);
    const points = qualifies ? highFiveRoyalty(high, "bottom") * 3 : 0;
    const label = high ? bdpBottomLabel(high) : "";
    const status = qualifies ? "ok" : complete ? "foul" : "pending";
    return {
      ...(high || {}),
      qualifies,
      points,
      repeat: qualifies && high.category >= CATEGORY.QUADS,
      quality: qualifies ? high.strength : -1,
      status,
      scoreComponents: label ? [{ key: "bottom", label, points: points || null, status }] : [],
      name: label,
      detail: label,
    };
  }

  function blackjackValue(cards) {
    const aceCount = cards.filter((card) => card.rank === 14).length;
    const hardTotal = cards.reduce((sum, card) => sum + (card.rank === 14 ? 1 : Math.min(card.rank, 10)), 0);
    const softTotal = aceCount > 0 && hardTotal + 10 <= 21 ? hardTotal + 10 : null;
    const total = softTotal === null ? hardTotal : softTotal;
    const natural = cards.length === 2 && cards.some((card) => card.rank === 14) && cards.some((card) => card.rank >= 10 && card.rank <= 13);
    const suitedNatural = natural && cards[0].suit === cards[1].suit;
    return { total, hardTotal, softTotal, soft: softTotal !== null, natural, suitedNatural, bust: total > 21 };
  }

  function blackjackTotalLabel(cards, value) {
    if (cards.length === 1 && value.soft && cards[0].rank === 14) return "A";
    return value.soft ? `${value.hardTotal}/${value.softTotal}` : String(value.total);
  }

  function evaluateBlackjack(cards, options = {}) {
    const final = options.final !== false;
    const value = blackjackValue(cards);
    const requiredCards = Number.isFinite(options.requiredCards) ? Number(options.requiredCards) : 0;
    const complete = requiredCards ? cards.length === requiredCards : cards.length >= 2 && cards.length <= 3;
    const natural = options.allowNatural !== false && value.natural;
    const suitedNatural = natural && value.suitedNatural;
    const sameSuit = cards.length > 1 && cards.every((card) => card.suit === cards[0].suit);
    const suitedTwentyOne = complete && value.total === 21 && sameSuit && (cards.length === 3 || suitedNatural);
    const qualifies = complete && !value.bust && value.total >= 17;
    let points = 0;
    let label = blackjackTotalLabel(cards, value);
    let status = "ok";

    if (value.bust) {
      label = `${value.total} Bust`;
      status = "bust";
    } else if (suitedNatural) {
      label = "Suited BJ";
      points = 13;
    } else if (natural) {
      label = "BJ";
      points = 8;
    } else if (suitedTwentyOne) {
      label = value.soft ? `Suited ${blackjackTotalLabel(cards, value)}` : "Suited 21";
      points = 13;
    } else if (cards.length === 3 && value.total === 21) {
      label = blackjackTotalLabel(cards, value);
      points = 5;
    } else if (qualifies) {
      points = value.total === 20 ? 3 : value.total === 19 ? 2 : value.total === 18 ? 1 : 0;
    } else if (final && complete) {
      label = `${blackjackTotalLabel(cards, value)} Foul`;
      status = "foul";
    } else {
      status = "pending";
    }

    return {
      ...value,
      natural,
      suitedNatural,
      complete,
      qualifies,
      suitedTwentyOne,
      points: qualifies ? points : 0,
      label,
      name: label,
      status,
      quality: qualifies ? value.total + (natural ? 30 : 0) + (suitedTwentyOne ? 60 : 0) : -1,
    };
  }

  function evaluateBadugiCards(cards, options = {}) {
    const minimumSize = Number.isFinite(options.minimumSize) ? options.minimumSize : 3;
    const final = options.final !== false;
    const validSize = cards.length >= minimumSize && cards.length <= 4;
    const valid = validSize && isBadugi(cards);
    const ranks = cards.map((card) => (card.rank === 14 ? 1 : card.rank)).sort((a, b) => b - a);
    const high = valid ? ranks[0] : 99;
    const pointsTable = options.pointsTable || { 4: 13, 5: 8, 6: 5, 7: 3, 8: 2, 9: 1 };
    const points = valid && cards.length === 4 ? pointsTable[high] || 0 : 0;
    const label = valid ? highCardLabel(high) : final && cards.length >= minimumSize ? "Foul" : "";
    return {
      valid,
      qualifies: valid,
      ranks,
      high,
      points,
      label,
      name: label,
      status: valid ? "ok" : final && cards.length >= minimumSize ? "foul" : "pending",
      quality: valid ? lowQuality(ranks, false) : -1,
    };
  }

  function combineBadugiJackEvaluations(badugi, blackjack, badugiSize, blackjackSize) {
    const validSizes = badugiSize >= 3 && badugiSize <= 4 && blackjackSize >= 2 && blackjackSize <= 3;
    const qualifies = validSizes && badugi.qualifies && blackjack.qualifies;
    const repeat = qualifies && badugiSize === 4 && badugi.high <= 5 && blackjack.natural;
    const scoreComponents = [];
    if (badugi.label) scoreComponents.push({ key: "badugi", label: badugi.label, points: badugi.points || null, status: badugi.status });
    if (blackjackSize) scoreComponents.push({ key: "blackjack", label: blackjack.label, points: blackjack.points || null, status: blackjack.status });
    return {
      qualifies,
      points: qualifies ? badugi.points + blackjack.points : 0,
      repeat,
      quality: qualifies ? (15 - badugi.high) * 100 + blackjack.total + (blackjack.natural ? 50 : 0) + (blackjack.suitedTwentyOne ? 25 : 0) : -1,
      badugi,
      blackjack,
      scoreComponents,
      name: scoreComponents.map((component) => component.label).join(" + ") || "BadugiJack",
      detail: qualifies ? scoreComponents.map((component) => component.label).join(" + ") : "Foul",
    };
  }

  function evaluateBadugiJackConcrete(badugiCards, blackjackCards) {
    const badugi = evaluateBadugiCards(badugiCards, { final: badugiCards.length >= 3 });
    const blackjack = evaluateBlackjack(blackjackCards, { final: blackjackCards.length >= 2 });
    return combineBadugiJackEvaluations(badugi, blackjack, badugiCards.length, blackjackCards.length);
  }

  function combineDoubleBlackjackEvaluations(three, two, validSizes, threePresent = true, twoPresent = true) {
    const qualifies = validSizes && three.qualifies && two.qualifies;
    const repeat = qualifies && ((three.suitedTwentyOne && two.natural) || (three.total === 21 && two.suitedNatural));
    const scoreComponents = [];
    if (threePresent) scoreComponents.push({ key: "blackjackThree", label: three.label, points: three.points || null, status: three.status });
    if (twoPresent) scoreComponents.push({ key: "blackjackTwo", label: two.label, points: two.points || null, status: two.status });
    return {
      qualifies,
      points: qualifies ? three.points + two.points : 0,
      repeat,
      quality: qualifies ? three.quality * 1000 + two.quality : -1,
      blackjackThree: three,
      blackjackTwo: two,
      scoreComponents,
      name: scoreComponents.map((component) => component.label).join(" + ") || "Double Blackjack",
      detail: qualifies ? scoreComponents.map((component) => component.label).join(" + ") : "Foul",
    };
  }

  function evaluateDoubleBlackjackConcrete(threeCardHand, twoCardHand) {
    const validSizes = threeCardHand.length === 3 && twoCardHand.length === 2;
    const three = evaluateBlackjack(threeCardHand, { final: threeCardHand.length === 3, requiredCards: 3, allowNatural: false });
    const two = evaluateBlackjack(twoCardHand, { final: twoCardHand.length === 2, requiredCards: 2 });
    return combineDoubleBlackjackEvaluations(three, two, validSizes, threeCardHand.length > 0, twoCardHand.length > 0);
  }

  function cribbageScore(cards) {
    let fifteens = 0;
    for (let mask = 1; mask < 1 << cards.length; mask += 1) {
      if ((mask & (mask - 1)) === 0) continue;
      let total = 0;
      for (let index = 0; index < cards.length; index += 1) {
        if (mask & (1 << index)) total += cards[index].rank === 14 ? 1 : Math.min(cards[index].rank, 10);
      }
      if (total === 15) fifteens += 2;
    }

    const groups = rankGroups(cards);
    const pairs = groups.reduce((sum, group) => sum + group.count * (group.count - 1), 0);
    const countByRank = new Map(groups.map((group) => [group.rank === 14 ? 1 : group.rank, group.count]));
    let runPoints = 0;
    let runLength = 0;
    for (let length = 5; length >= 3 && runPoints === 0; length -= 1) {
      for (let start = 1; start <= 14 - length + 1; start += 1) {
        let multiplier = 1;
        for (let rank = start; rank < start + length; rank += 1) {
          multiplier *= countByRank.get(rank) || 0;
        }
        if (multiplier) {
          runPoints += length * multiplier;
          runLength = length;
        }
      }
    }

    const suitCounts = new Map();
    cards.forEach((card) => suitCounts.set(card.suit, (suitCounts.get(card.suit) || 0) + 1));
    const maxSuit = suitCounts.size ? Math.max(...suitCounts.values()) : 0;
    const flush = maxSuit >= 5 ? 5 : maxSuit === 4 ? 4 : 0;
    const nobs = cards.filter((card) => card.rank === 11 && cards.some((other) => other !== card && other.suit === card.suit)).length;
    const total = fifteens + pairs + runPoints + flush + nobs;
    const pairCounts = groups.map((group) => group.count).filter((count) => count >= 2).sort((a, b) => b - a);
    let pairLabel = "";
    if (pairCounts[0] === 4) pairLabel = "Quads";
    else if (pairCounts[0] === 3 && pairCounts[1] === 2) pairLabel = "Boat";
    else if (pairCounts[0] === 3) pairLabel = "Trips";
    else if (pairCounts.filter((count) => count === 2).length === 2) pairLabel = "2 Pairs";
    else if (pairCounts[0] === 2) pairLabel = "Pair";
    const fifteenCount = fifteens / 2;
    const runCount = runLength ? runPoints / runLength : 0;
    const scoreComponents = [];
    if (flush) scoreComponents.push({ key: "flush", label: `${flush} Card Flush`, points: flush, status: "ok" });
    if (runPoints) scoreComponents.push({ key: "runs", label: runCount === 1 ? `Run of ${runLength}` : `${runCount} Runs of ${runLength}`, points: runPoints, status: "ok" });
    if (pairs) scoreComponents.push({ key: "pairs", label: pairLabel, points: pairs, status: "ok" });
    if (fifteens) scoreComponents.push({ key: "fifteens", label: fifteenCount === 1 ? "15" : `${fifteenCount} 15s`, points: fifteens, status: "ok" });
    if (nobs) scoreComponents.push({ key: "nobs", label: nobs === 1 ? "Suited J" : `${nobs} Suited Js`, points: nobs, status: "ok" });
    return { total, fifteens, fifteenCount, pairs, pairLabel, runs: runPoints, runLength, runCount, flush, nobs, scoreComponents };
  }

  function cribbageScoreTotal(cards) {
    let total = 0;
    for (let mask = 1; mask < 1 << cards.length; mask += 1) {
      if ((mask & (mask - 1)) === 0) continue;
      let value = 0;
      for (let index = 0; index < cards.length; index += 1) {
        if (mask & (1 << index)) value += cards[index].rank === 14 ? 1 : Math.min(cards[index].rank, 10);
      }
      if (value === 15) total += 2;
    }

    const rankCounts = Array(15).fill(0);
    const suitCounts = [0, 0, 0, 0];
    cards.forEach((card) => {
      rankCounts[card.rank === 14 ? 1 : card.rank] += 1;
      suitCounts[SUITS.indexOf(card.suit)] += 1;
    });
    for (let rank = 1; rank <= 13; rank += 1) total += rankCounts[rank] * (rankCounts[rank] - 1);

    let runPoints = 0;
    for (let length = 5; length >= 3 && runPoints === 0; length -= 1) {
      for (let start = 1; start <= 14 - length + 1; start += 1) {
        let multiplier = 1;
        for (let rank = start; rank < start + length; rank += 1) multiplier *= rankCounts[rank];
        if (multiplier) runPoints += length * multiplier;
      }
    }
    total += runPoints;

    const maxSuit = Math.max(...suitCounts);
    if (maxSuit >= 5) total += 5;
    else if (maxSuit === 4) total += 4;
    cards.forEach((card) => {
      if (card.rank === 11 && suitCounts[SUITS.indexOf(card.suit)] > 1) total += 1;
    });
    return total;
  }

  function cribbageScoreTotalFast(cards) {
    return cribbageRankScoreFast(cards) + cribbageSuitScoreFast(cards);
  }

  function cribbageRankScoreFast(cards) {
    const values = [
      cards[0].rank === 14 ? 1 : Math.min(cards[0].rank, 10),
      cards[1].rank === 14 ? 1 : Math.min(cards[1].rank, 10),
      cards[2].rank === 14 ? 1 : Math.min(cards[2].rank, 10),
      cards[3].rank === 14 ? 1 : Math.min(cards[3].rank, 10),
      cards[4].rank === 14 ? 1 : Math.min(cards[4].rank, 10),
    ];
    let total = 0;
    for (let mask = 3; mask < 32; mask += 1) {
      if ((mask & (mask - 1)) === 0) continue;
      let value = 0;
      if (mask & 1) value += values[0];
      if (mask & 2) value += values[1];
      if (mask & 4) value += values[2];
      if (mask & 8) value += values[3];
      if (mask & 16) value += values[4];
      if (value === 15) total += 2;
    }

    for (let left = 0; left < 5; left += 1) {
      for (let right = left + 1; right < 5; right += 1) if (cards[left].rank === cards[right].rank) total += 2;
    }

    const countRank = (rank) => {
      if (rank === 14) return 0;
      const wanted = rank === 1 ? 14 : rank;
      return (
        (cards[0].rank === wanted ? 1 : 0) +
        (cards[1].rank === wanted ? 1 : 0) +
        (cards[2].rank === wanted ? 1 : 0) +
        (cards[3].rank === wanted ? 1 : 0) +
        (cards[4].rank === wanted ? 1 : 0)
      );
    };
    let runPoints = 0;
    for (let length = 5; length >= 3 && runPoints === 0; length -= 1) {
      for (let start = 1; start <= 14 - length + 1; start += 1) {
        let multiplier = 1;
        for (let rank = start; rank < start + length; rank += 1) multiplier *= countRank(rank);
        if (multiplier) runPoints += length * multiplier;
      }
    }
    return total + runPoints;
  }

  function cribbageSuitScoreFast(cards) {
    let total = 0;
    let maxSuit = 0;
    for (let suitIndex = 0; suitIndex < SUITS.length; suitIndex += 1) {
      const suit = SUITS[suitIndex];
      let count = 0;
      for (let index = 0; index < 5; index += 1) if (cards[index].suit === suit) count += 1;
      if (count > maxSuit) maxSuit = count;
    }
    if (maxSuit === 5) total += 5;
    else if (maxSuit === 4) total += 4;
    for (let index = 0; index < 5; index += 1) {
      if (cards[index].rank !== 11) continue;
      for (let other = 0; other < 5; other += 1) {
        if (other !== index && cards[other].suit === cards[index].suit) {
          total += 1;
          break;
        }
      }
    }
    return total;
  }

  function evaluateCribbage(cards) {
    const breakdown = cribbageScore(cards);
    const complete = cards.length === 5;
    const cribbagePoints = breakdown.total;
    const points = complete ? Math.max(0, cribbagePoints - 10) : 0;
    return {
      qualifies: complete && cribbagePoints >= 11,
      points,
      cribbagePoints,
      fantasy: complete && cribbagePoints >= 20,
      repeat: complete && cribbagePoints >= 24,
      extraFantasyCard: complete && cribbagePoints >= 24,
      complete,
      quality: cribbagePoints,
      breakdown,
      scoreComponents: breakdown.scoreComponents,
      name: `${cribbagePoints} cribbage pt${cribbagePoints === 1 ? "" : "s"}`,
      detail: breakdown.scoreComponents.map((component) => component.label).join(" + "),
    };
  }

  function assignmentValue(assignments) {
    return assignmentValueCards(Array.from(assignments.values()));
  }

  function assignmentValueCards(cards) {
    let value = 0;
    cards.forEach((card) => {
      value = value * 100 + assignmentCardValue(card);
    });
    return value;
  }

  function assignmentCardValue(card) {
    return card.rank * 5 + (SUITS.length - SUITS.indexOf(card.suit));
  }

  function enumerateWild(ids, evaluator, options = {}) {
    const cards = ids.map(makeCard);
    const jokers = cards.filter((card) => card.joker);
    const naturals = cards.filter((card) => !card.joker);
    const blocked = new Set(naturals.map((card) => card.id));
    (options.blockedIds || []).forEach((id) => blocked.add(id));
    const available = virtualDeck.filter((card) => !blocked.has(card.id));
    const candidates = [];
    const consider = (replacements) => {
      const replacementById = new Map();
      jokers.forEach((joker, index) => replacementById.set(joker.id, replacements[index]));
      const concrete = cards.map((card) => (card.joker ? replacementById.get(card.id) : card));
      const evaluation = evaluator(concrete, replacementById);
      candidates.push({ evaluation, assignments: replacementById, assignmentValue: assignmentValue(replacementById) });
    };
    if (!jokers.length) consider([]);
    else if (jokers.length === 1) available.forEach((card) => consider([card]));
    else {
      for (let first = 0; first < available.length; first += 1) {
        for (let second = first + 1; second < available.length; second += 1) {
          const forward = [available[first], available[second]];
          const reverse = [available[second], available[first]];
          const forwardMap = new Map([[jokers[0].id, forward[0]], [jokers[1].id, forward[1]]]);
          const reverseMap = new Map([[jokers[0].id, reverse[0]], [jokers[1].id, reverse[1]]]);
          consider(assignmentValue(forwardMap) >= assignmentValue(reverseMap) ? forward : reverse);
        }
      }
    }

    if (options.dedupe === false) return candidates;
    const deduped = new Map();
    candidates.forEach((candidate) => {
      const key = options.key ? options.key(candidate.evaluation) : JSON.stringify(candidate.evaluation);
      const current = deduped.get(key);
      if (!current || candidate.assignmentValue > current.assignmentValue) deduped.set(key, candidate);
    });
    return Array.from(deduped.values());
  }

  function bestWildCandidate(ids, evaluator, fastRanker = null) {
    const cards = ids.map(makeCard);
    const jokers = cards.filter((card) => card.joker);
    const naturals = cards.filter((card) => !card.joker);
    const blocked = new Set(naturals.map((card) => card.id));
    const available = virtualDeck.filter((card) => !blocked.has(card.id));
    let best = null;
    let bestFastRank = -Infinity;
    let bestFastValue = -Infinity;
    let bestFastReplacements = null;
    const jokerPositions = [];
    cards.forEach((card, index) => { if (card.joker) jokerPositions.push(index); });
    const reusableConcrete = fastRanker ? cards.slice() : null;

    const consider = (replacements, value = assignmentValueCards(replacements)) => {
      if (fastRanker) {
        for (let index = 0; index < jokerPositions.length; index += 1) reusableConcrete[jokerPositions[index]] = replacements[index];
        const rank = fastRanker(reusableConcrete);
        if (rank > bestFastRank || (rank === bestFastRank && value > bestFastValue)) {
          bestFastRank = rank;
          bestFastValue = value;
          bestFastReplacements = replacements.slice();
        }
        return;
      }
      let replacementIndex = 0;
      const concrete = cards.map((card) => (card.joker ? replacements[replacementIndex++] : card));
      const evaluation = evaluator(concrete);
      const evaluationComparison = best ? compareRowEvaluations(evaluation, best.evaluation) : 1;
      if (evaluationComparison < 0 || (evaluationComparison === 0 && value <= best.assignmentValue)) return;
      const replacementById = new Map();
      jokers.forEach((joker, index) => replacementById.set(joker.id, replacements[index]));
      best = { evaluation, assignments: replacementById, assignmentValue: value };
    };

    if (!jokers.length) consider([], 0);
    else if (jokers.length === 1) {
      const replacements = [null];
      available.forEach((card) => {
        replacements[0] = card;
        consider(replacements, assignmentCardValue(card));
      });
    }
    else {
      const replacements = [null, null];
      for (let first = 0; first < available.length; first += 1) {
        const firstCard = available[first];
        const firstValue = assignmentCardValue(firstCard);
        for (let second = first + 1; second < available.length; second += 1) {
          const secondCard = available[second];
          const secondValue = assignmentCardValue(secondCard);
          if (firstValue >= secondValue) {
            replacements[0] = firstCard;
            replacements[1] = secondCard;
            consider(replacements, firstValue * 100 + secondValue);
          } else {
            replacements[0] = secondCard;
            replacements[1] = firstCard;
            consider(replacements, secondValue * 100 + firstValue);
          }
        }
      }
    }
    if (fastRanker && bestFastReplacements) {
      const assignments = new Map();
      jokers.forEach((joker, index) => assignments.set(joker.id, bestFastReplacements[index]));
      let replacementIndex = 0;
      const concrete = cards.map((card) => (card.joker ? bestFastReplacements[replacementIndex++] : card));
      return { evaluation: evaluator(concrete), assignments, assignmentValue: bestFastValue };
    }
    return best;
  }

  function bestLowWildCandidate(ids, evaluator, fastRanker) {
    const cards = ids.map(makeCard);
    const jokers = cards.filter((card) => card.joker);
    if (!jokers.length) return bestWildCandidate(ids, evaluator, fastRanker);
    const naturals = cards.filter((card) => !card.joker);
    const naturalRanks = new Set(naturals.map((card) => card.rank));
    let replacements = null;
    let bestRank = -Infinity;
    let bestValue = -Infinity;
    const jokerPositions = [];
    cards.forEach((card, index) => { if (card.joker) jokerPositions.push(index); });
    const concrete = cards.slice();

    const consider = (candidateCards) => {
      const ordered = candidateCards.slice().sort((left, right) => assignmentCardValue(right) - assignmentCardValue(left));
      for (let index = 0; index < jokerPositions.length; index += 1) concrete[jokerPositions[index]] = ordered[index];
      const rank = fastRanker(concrete);
      const value = assignmentValueCards(ordered);
      if (rank > bestRank || (rank === bestRank && value > bestValue)) {
        bestRank = rank;
        bestValue = value;
        replacements = ordered;
      }
    };

    if (naturalRanks.size !== naturals.length) {
      const blocked = new Set(naturals.map((card) => card.id));
      consider(virtualDeck
        .filter((card) => !blocked.has(card.id))
        .sort((left, right) => assignmentCardValue(right) - assignmentCardValue(left))
        .slice(0, jokers.length));
    } else {
      const ranks = RANKS.filter((rank) => !naturalRanks.has(rank));
      const naturalSuit = naturals.length && naturals.every((card) => card.suit === naturals[0].suit) ? naturals[0].suit : "";
      const primarySuit = naturalSuit === "s" ? "h" : "s";
      if (jokers.length === 1) {
        ranks.forEach((rank) => consider([virtualCardById.get(`${RANK_LABEL[rank]}${primarySuit}`)]));
      } else {
        for (let first = 0; first < ranks.length; first += 1) {
          for (let second = first + 1; second < ranks.length; second += 1) {
            const firstSuit = "s";
            const secondSuit = naturalSuit === "s" ? "h" : "s";
            consider([
              virtualCardById.get(`${RANK_LABEL[ranks[first]]}${firstSuit}`),
              virtualCardById.get(`${RANK_LABEL[ranks[second]]}${secondSuit}`),
            ]);
          }
        }
      }
    }

    const assignments = new Map();
    jokers.forEach((joker, index) => assignments.set(joker.id, replacements[index]));
    let replacementIndex = 0;
    const finalCards = cards.map((card) => (card.joker ? replacements[replacementIndex++] : card));
    return { evaluation: evaluator(finalCards), assignments, assignmentValue: bestValue };
  }

  function bestHighWildCandidate(ids, evaluator) {
    const cards = ids.map(makeCard);
    const jokers = cards.filter((card) => card.joker);
    if (!jokers.length) return bestWildCandidate(ids, evaluator, highFiveStrengthOnly);
    const naturals = cards.filter((card) => !card.joker);
    const blocked = new Set(naturals.map((card) => card.id));
    const availableByRank = new Map(RANKS.map((rank) => [rank, virtualDeck
      .filter((card) => card.rank === rank && !blocked.has(card.id))
      .sort((left, right) => assignmentCardValue(right) - assignmentCardValue(left))]));
    const naturalSuit = naturals.length && naturals.every((card) => card.suit === naturals[0].suit) ? naturals[0].suit : "";
    const jokerPositions = [];
    cards.forEach((card, index) => { if (card.joker) jokerPositions.push(index); });
    const concrete = cards.slice();
    let replacements = null;
    let bestStrength = -Infinity;
    let bestValue = -Infinity;

    const consider = (candidateCards) => {
      if (candidateCards.length !== jokers.length || (candidateCards.length === 2 && candidateCards[0].id === candidateCards[1].id)) return;
      const ordered = candidateCards.slice().sort((left, right) => assignmentCardValue(right) - assignmentCardValue(left));
      for (let index = 0; index < jokerPositions.length; index += 1) concrete[jokerPositions[index]] = ordered[index];
      const strength = highFiveStrengthOnly(concrete);
      const value = assignmentValueCards(ordered);
      if (strength > bestStrength || (strength === bestStrength && value > bestValue)) {
        bestStrength = strength;
        bestValue = value;
        replacements = ordered;
      }
    };

    if (jokers.length === 1) {
      RANKS.forEach((rank) => {
        const choices = availableByRank.get(rank);
        if (!choices.length) return;
        consider([choices[0]]);
        if (naturalSuit) {
          const flushCard = choices.find((card) => card.suit === naturalSuit);
          const nonFlushCard = choices.find((card) => card.suit !== naturalSuit);
          if (flushCard) consider([flushCard]);
          if (nonFlushCard) consider([nonFlushCard]);
        }
      });
    } else {
      for (let first = 0; first < RANKS.length; first += 1) {
        for (let second = first; second < RANKS.length; second += 1) {
          const firstChoices = availableByRank.get(RANKS[first]);
          const secondChoices = availableByRank.get(RANKS[second]);
          const sameRank = first === second;
          const highest = sameRank ? [firstChoices[0], firstChoices[1]] : [firstChoices[0], secondChoices[0]];
          if (highest[0] && highest[1]) consider(highest);
          if (!naturalSuit) continue;
          const flushFirst = firstChoices.find((card) => card.suit === naturalSuit);
          const flushSecond = sameRank ? null : secondChoices.find((card) => card.suit === naturalSuit);
          if (flushFirst && flushSecond) consider([flushFirst, flushSecond]);
          if (!sameRank && highest[0]?.suit === naturalSuit && highest[1]?.suit === naturalSuit) {
            const alternateSecond = secondChoices.find((card) => card.suit !== naturalSuit);
            if (alternateSecond) consider([highest[0], alternateSecond]);
          }
        }
      }
    }

    const assignments = new Map();
    jokers.forEach((joker, index) => assignments.set(joker.id, replacements[index]));
    let replacementIndex = 0;
    const finalCards = cards.map((card) => (card.joker ? replacements[replacementIndex++] : card));
    return { evaluation: evaluator(finalCards), assignments, assignmentValue: bestValue };
  }

  function bestCribbageWildCandidate(ids) {
    const cards = ids.map(makeCard);
    const jokers = cards.filter((card) => card.joker);
    if (cards.length !== 5) return bestWildCandidate(ids, evaluateCribbage);
    if (!jokers.length) return bestWildCandidate(ids, evaluateCribbage, cribbageScoreTotalFast);
    const naturals = cards.filter((card) => !card.joker);
    const blocked = new Set(naturals.map((card) => card.id));
    const available = virtualDeck.filter((card) => !blocked.has(card.id));
    const jokerPositions = [];
    cards.forEach((card, index) => { if (card.joker) jokerPositions.push(index); });
    const concrete = cards.slice();
    const rankScoreCache = new Map();
    let replacements = null;
    let bestScore = -Infinity;
    let bestValue = -Infinity;

    const consider = (candidateCards, value) => {
      for (let index = 0; index < jokerPositions.length; index += 1) concrete[jokerPositions[index]] = candidateCards[index];
      const rankKey = candidateCards.length === 1
        ? candidateCards[0].rank
        : Math.max(candidateCards[0].rank, candidateCards[1].rank) * 15 + Math.min(candidateCards[0].rank, candidateCards[1].rank);
      let rankScore = rankScoreCache.get(rankKey);
      if (rankScore === undefined) {
        rankScore = cribbageRankScoreFast(concrete);
        rankScoreCache.set(rankKey, rankScore);
      }
      const score = rankScore + cribbageSuitScoreFast(concrete);
      if (score > bestScore || (score === bestScore && value > bestValue)) {
        bestScore = score;
        bestValue = value;
        replacements = candidateCards.slice();
      }
    };

    if (jokers.length === 1) {
      const replacement = [null];
      available.forEach((card) => {
        replacement[0] = card;
        consider(replacement, assignmentCardValue(card));
      });
    } else {
      const replacement = [null, null];
      for (let first = 0; first < available.length; first += 1) {
        const firstCard = available[first];
        const firstValue = assignmentCardValue(firstCard);
        for (let second = first + 1; second < available.length; second += 1) {
          const secondCard = available[second];
          const secondValue = assignmentCardValue(secondCard);
          if (firstValue >= secondValue) {
            replacement[0] = firstCard;
            replacement[1] = secondCard;
            consider(replacement, firstValue * 100 + secondValue);
          } else {
            replacement[0] = secondCard;
            replacement[1] = firstCard;
            consider(replacement, secondValue * 100 + firstValue);
          }
        }
      }
    }

    const assignments = new Map();
    jokers.forEach((joker, index) => assignments.set(joker.id, replacements[index]));
    let replacementIndex = 0;
    const finalCards = cards.map((card) => (card.joker ? replacements[replacementIndex++] : card));
    return { evaluation: evaluateCribbage(finalCards), assignments, assignmentValue: bestValue };
  }

  function enumerateTopWild(ids, evaluator) {
    const cards = ids.map(makeCard);
    const jokers = cards.filter((card) => card.joker);
    if (!jokers.length) return enumerateWild(ids, evaluator, { key: (evaluation) => String(evaluation.strength) });

    const blocked = new Set(cards.filter((card) => !card.joker).map((card) => card.id));
    const availableByRank = new Map(RANKS.map((rank) => [rank, virtualDeck.filter((card) => card.rank === rank && !blocked.has(card.id))]));
    const candidates = [];
    const selected = [];

    const visit = (index) => {
      if (index === jokers.length) {
        const replacementById = new Map();
        jokers.forEach((joker, jokerIndex) => replacementById.set(joker.id, selected[jokerIndex]));
        const concrete = cards.map((card) => (card.joker ? replacementById.get(card.id) : card));
        candidates.push({ evaluation: evaluator(concrete), assignments: replacementById, assignmentValue: assignmentValue(replacementById) });
        return;
      }

      RANKS.forEach((rank) => {
        const used = new Set(selected.map((card) => card.id));
        const replacement = availableByRank.get(rank).find((card) => !used.has(card.id));
        if (!replacement) return;
        selected.push(replacement);
        visit(index + 1);
        selected.pop();
      });
    };
    visit(0);

    const deduped = new Map();
    candidates.forEach((candidate) => {
      const key = String(candidate.evaluation.strength);
      const current = deduped.get(key);
      if (!current || candidate.assignmentValue > current.assignmentValue) deduped.set(key, candidate);
    });
    return Array.from(deduped.values());
  }

  function highRowEvaluation(cards, role) {
    const top = role === "top";
    const evaluation = top ? evaluateHighTop(cards) : evaluateHighFive(cards);
    const points = top ? topRoyalty(evaluation) : highFiveRoyalty(evaluation, role);
    const repeat = top ? evaluation.category === CATEGORY.TRIPS : evaluation.category >= CATEGORY.QUADS;
    return { ...evaluation, points, repeat, qualifies: true, quality: evaluation.strength };
  }

  function highBottomFastRank(cards) {
    return highFiveStrengthOnly(cards);
  }

  function bdpBottomFastRank(cards) {
    return highFiveStrengthOnly(cards);
  }

  function highRowCandidates(ids, role) {
    const top = role === "top";
    const evaluator = (cards) => highRowEvaluation(cards, role);
    return top ? enumerateTopWild(ids, evaluator) : enumerateWild(ids, evaluator, { key: (evaluation) => String(evaluation.strength) });
  }

  function variantTopCandidates(variant, ids) {
    if (variant === "bdp") return [bestWildCandidate(ids, evaluateBdpTop, bdpTopFastRank)].filter(Boolean);
    return highRowCandidates(ids, "top");
  }

  function variantBottomCandidates(variant, ids) {
    if (variant === "bdp") return [bestHighWildCandidate(ids, evaluateBdpBottom)].filter(Boolean);
    if (variant !== "high") return [bestHighWildCandidate(ids, (cards) => highRowEvaluation(cards, "bottom"))].filter(Boolean);
    return highRowCandidates(ids, "bottom");
  }

  function cachedBadugiJackBadugiEvaluation(cards) {
    const key = cards.map((card) => card.id).sort().join(",");
    if (!badugiJackBadugiEvaluationCache.has(key)) {
      setBoundedMemo(badugiJackBadugiEvaluationCache, key, evaluateBadugiCards(cards, { final: cards.length >= 3 }));
    }
    return badugiJackBadugiEvaluationCache.get(key);
  }

  function cachedBadugiJackBlackjackEvaluation(cards) {
    const key = cards.map((card) => card.id).sort().join(",");
    if (!badugiJackBlackjackEvaluationCache.has(key)) {
      setBoundedMemo(badugiJackBlackjackEvaluationCache, key, evaluateBlackjack(cards, { final: cards.length >= 2 }));
    }
    return badugiJackBlackjackEvaluationCache.get(key);
  }

  function badugiEvaluationKey(evaluation) {
    return [evaluation.valid ? 1 : 0, evaluation.ranks.join("."), evaluation.high, evaluation.points, evaluation.status, evaluation.quality].join("|");
  }

  function blackjackEvaluationKey(evaluation) {
    return [
      evaluation.total,
      evaluation.hardTotal,
      evaluation.softTotal === null ? "" : evaluation.softTotal,
      evaluation.soft ? 1 : 0,
      evaluation.natural ? 1 : 0,
      evaluation.suitedNatural ? 1 : 0,
      evaluation.bust ? 1 : 0,
      evaluation.complete ? 1 : 0,
      evaluation.qualifies ? 1 : 0,
      evaluation.suitedTwentyOne ? 1 : 0,
      evaluation.points,
      evaluation.label,
      evaluation.status,
      evaluation.quality,
    ].join("|");
  }

  function enumerateBadugiJackSubhand(ids, evaluator, evaluationKey, blockedIds) {
    const cards = ids.map(makeCard);
    const jokers = cards.filter((card) => card.joker);
    const blocked = new Set(cards.filter((card) => !card.joker).map((card) => card.id));
    blockedIds.forEach((id) => blocked.add(id));
    const available = virtualDeck.filter((card) => !blocked.has(card.id));
    const candidates = [];
    const consider = (replacements) => {
      const replacementById = new Map();
      jokers.forEach((joker, index) => replacementById.set(joker.id, replacements[index]));
      const concrete = cards.map((card) => (card.joker ? replacementById.get(card.id) : card));
      candidates.push({ evaluation: evaluator(concrete), assignments: replacementById, assignmentValue: assignmentValue(replacementById) });
    };

    if (!jokers.length) consider([]);
    else if (jokers.length === 1) available.forEach((card) => consider([card]));
    else {
      for (let first = 0; first < available.length; first += 1) {
        for (let second = first + 1; second < available.length; second += 1) {
          const forward = [available[first], available[second]];
          const reverse = [available[second], available[first]];
          const forwardMap = new Map([[jokers[0].id, forward[0]], [jokers[1].id, forward[1]]]);
          const reverseMap = new Map([[jokers[0].id, reverse[0]], [jokers[1].id, reverse[1]]]);
          consider(assignmentValue(forwardMap) >= assignmentValue(reverseMap) ? forward : reverse);
        }
      }
    }

    const keepPerEvaluation = jokers.length === 1 ? 2 : 1;
    if (!jokers.length) return candidates;
    const grouped = new Map();
    candidates.forEach((candidate) => {
      const key = evaluationKey(candidate.evaluation);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(candidate);
    });
    return Array.from(grouped.values()).flatMap((group) => group
      .sort((left, right) => right.assignmentValue - left.assignmentValue)
      .slice(0, keepPerEvaluation));
  }

  function badugiJackCandidates(badugiIds, blackjackIds) {
    const allNaturals = badugiIds.concat(blackjackIds).filter((id) => !makeCard(id).joker);
    const badugiCandidates = enumerateBadugiJackSubhand(badugiIds, cachedBadugiJackBadugiEvaluation, badugiEvaluationKey, allNaturals);
    const blackjackCandidates = enumerateBadugiJackSubhand(blackjackIds, cachedBadugiJackBlackjackEvaluation, blackjackEvaluationKey, allNaturals);
    const deduped = new Map();

    badugiCandidates.forEach((badugi) => blackjackCandidates.forEach((blackjack) => {
      const replacementIds = [];
      badugi.assignments.forEach((card) => replacementIds.push(card.id));
      blackjack.assignments.forEach((card) => replacementIds.push(card.id));
      if (new Set(replacementIds).size !== replacementIds.length) return;
      const assignments = mergeAssignments(badugi.assignments, blackjack.assignments);
      const evaluation = combineBadugiJackEvaluations(
        badugi.evaluation,
        blackjack.evaluation,
        badugiIds.length,
        blackjackIds.length
      );
      const candidate = { evaluation, assignments, assignmentValue: assignmentValue(assignments) };
      const key = middleKey(evaluation);
      const current = deduped.get(key);
      if (!current || candidate.assignmentValue > current.assignmentValue) deduped.set(key, candidate);
    }));

    return Array.from(deduped.values());
  }

  function doubleBlackjackCandidates(threeIds, twoIds) {
    const allNaturals = threeIds.concat(twoIds).filter((id) => !makeCard(id).joker);
    const threeCandidates = enumerateWild(
      threeIds,
      (cards) => evaluateBlackjack(cards, { final: cards.length === 3, requiredCards: 3, allowNatural: false }),
      { dedupe: false, blockedIds: allNaturals }
    );
    const twoCandidates = enumerateWild(
      twoIds,
      (cards) => evaluateBlackjack(cards, { final: cards.length === 2, requiredCards: 2 }),
      { dedupe: false, blockedIds: allNaturals }
    );
    const deduped = new Map();

    threeCandidates.forEach((three) => twoCandidates.forEach((two) => {
      const replacementIds = [];
      three.assignments.forEach((card) => replacementIds.push(card.id));
      two.assignments.forEach((card) => replacementIds.push(card.id));
      if (new Set(replacementIds).size !== replacementIds.length) return;
      const assignments = mergeAssignments(three.assignments, two.assignments);
      const evaluation = combineDoubleBlackjackEvaluations(
        three.evaluation,
        two.evaluation,
        threeIds.length === 3 && twoIds.length === 2,
        threeIds.length > 0,
        twoIds.length > 0
      );
      const candidate = { evaluation, assignments, assignmentValue: assignmentValue(assignments) };
      const key = middleKey(evaluation);
      const current = deduped.get(key);
      if (!current || candidate.assignmentValue > current.assignmentValue) deduped.set(key, candidate);
    }));

    return Array.from(deduped.values());
  }

  function variantMiddleCandidates(variant, rows) {
    if (variant === "high") return highRowCandidates(rows.middle || [], "middle");
    if (variant === "low") return [bestLowWildCandidate(rows.middle || [], evaluateDeuceSeven, lowFastRank)].filter(Boolean);
    if (variant === "badeucey") return [bestWildCandidate(rows.middle || [], evaluateBadeucey, badeuceyFastRank)].filter(Boolean);
    if (variant === "bdp") return [bestLowWildCandidate(rows.middle || [], evaluateBdpLow, bdpLowFastRank)].filter(Boolean);
    if (variant === "cribbage") return [bestCribbageWildCandidate(rows.middle || [])].filter(Boolean);
    if (variant === "badugijack") {
      const badugiIds = rows.middleBadugi || [];
      const blackjackIds = rows.middleBlackjack || [];
      return badugiJackCandidates(badugiIds, blackjackIds);
    }
    if (variant === "doubleblackjack") {
      const threeIds = rows.middleBlackjackThree || [];
      const twoIds = rows.middleBlackjackTwo || [];
      return doubleBlackjackCandidates(threeIds, twoIds);
    }
    return [];
  }

  function middleKey(evaluation) {
    return [evaluation.qualifies ? 1 : 0, evaluation.points, evaluation.repeat ? 1 : 0, evaluation.quality, evaluation.name].join("|");
  }

  function bestCandidate(candidates, predicate) {
    let best = null;
    candidates.forEach((candidate) => {
      if (predicate && !predicate(candidate)) return;
      if (!best || compareRowCandidate(candidate, best) > 0) best = candidate;
    });
    return best;
  }

  function compareRowCandidate(left, right) {
    const a = left.evaluation;
    const b = right.evaluation;
    const evaluationComparison = compareRowEvaluations(a, b);
    if (evaluationComparison) return evaluationComparison;
    return left.assignmentValue - right.assignmentValue;
  }

  function compareRowEvaluations(a, b) {
    if (Boolean(a.qualifies) !== Boolean(b.qualifies)) return a.qualifies ? 1 : -1;
    if (Boolean(a.repeat) !== Boolean(b.repeat)) return a.repeat ? 1 : -1;
    if ((a.points || 0) !== (b.points || 0)) return (a.points || 0) - (b.points || 0);
    if ((a.quality || 0) !== (b.quality || 0)) return (a.quality || 0) - (b.quality || 0);
    return 0;
  }

  function rowsComplete(variant, rows) {
    if (!rows) return false;
    if (variant === "badugijack") {
      const top = (rows.top || []).length;
      const bottom = (rows.bottom || []).length;
      const badugi = (rows.middleBadugi || []).length;
      const blackjack = (rows.middleBlackjack || []).length;
      return top >= 1 && top <= 3 && bottom >= 3 && bottom <= 5 && badugi >= 3 && badugi <= 4 && blackjack >= 2 && blackjack <= 3 && top + bottom + badugi + blackjack === 13;
    }
    if ((rows.top || []).length !== 3 || (rows.bottom || []).length !== 5) return false;
    if (variant === "doubleblackjack") {
      return (rows.middleBlackjackThree || []).length === 3 && (rows.middleBlackjackTwo || []).length === 2;
    }
    return (rows.middle || []).length === 5;
  }

  function repeatMaskFromEvaluations(top, middle, bottom, options = {}) {
    const minimumTopRank = Number(options.topRepeatMinRank);
    const topRepeats = Boolean(top?.repeat)
      && (!Number.isFinite(minimumTopRank) || Number(top?.mainRank) >= minimumTopRank);
    return (topRepeats ? 1 : 0) | (middle?.repeat ? 2 : 0) | (bottom?.repeat ? 4 : 0);
  }

  function mergeAssignments() {
    const result = new Map();
    Array.from(arguments).forEach((map) => map && map.forEach((card, id) => result.set(id, card)));
    return result;
  }

  function compareBoard(left, right) {
    if (!right) return 1;
    if (Boolean(left.repeat) !== Boolean(right.repeat)) return left.repeat ? 1 : -1;
    if (left.points !== right.points) return left.points - right.points;
    if (left.tieQuality !== right.tieQuality) return left.tieQuality - right.tieQuality;
    return assignmentValue(left.assignments) - assignmentValue(right.assignments);
  }

  function evaluateBoard(cardIds, rows, options = {}) {
    const variant = normalizeVariant(options.variant);
    if (!rowsComplete(variant, rows)) return { legal: false, complete: false, points: 0, repeat: false, assignments: new Map(), rowEvals: {}, rowNames: {} };
    const topCandidates = variantTopCandidates(variant, rows.top);
    const bottomCandidates = variantBottomCandidates(variant, rows.bottom);
    const middleCandidates = variantMiddleCandidates(variant, rows);
    let best = null;

    bottomCandidates.forEach((bottom) => middleCandidates.forEach((middle) => topCandidates.forEach((top) => {
      const middleEval = middle.evaluation;
      const legal = variant === "high"
        ? bottom.evaluation.strength >= middleEval.strength && isTopLegalAgainstFive(top.evaluation, middleEval)
        : variant === "bdp"
          ? top.evaluation.qualifies && middleEval.qualifies && bottom.evaluation.qualifies
          : middleEval.qualifies && isTopLegalAgainstFive(top.evaluation, bottom.evaluation);
      if (!legal) return;
      const points = top.evaluation.points + middleEval.points + bottom.evaluation.points;
      const repeatMask = repeatMaskFromEvaluations(top.evaluation, middleEval, bottom.evaluation, options);
      const repeat = repeatMask > 0;
      const candidate = {
        legal: true,
        complete: true,
        points,
        repeat,
        repeatMask,
        assignments: mergeAssignments(top.assignments, middle.assignments, bottom.assignments),
        rowEvals: { top: top.evaluation, middle: middleEval, bottom: bottom.evaluation },
        rowNames: { top: top.evaluation.name, middle: middleEval.name, bottom: bottom.evaluation.name },
        rowPoints: { top: top.evaluation.points, middle: middleEval.points, bottom: bottom.evaluation.points },
        details: { middle: middleEval.detail || "" },
        tieQuality: top.evaluation.quality + middleEval.quality + bottom.evaluation.quality,
      };
      if (compareBoard(candidate, best) > 0) best = candidate;
    })));

    if (best) return best;
    if (variant === "bdp") {
      const top = bestCandidate(topCandidates);
      const middle = bestCandidate(middleCandidates);
      const bottom = bestCandidate(bottomCandidates);
      if (top && middle && bottom) {
        const points = top.evaluation.points + middle.evaluation.points + bottom.evaluation.points;
        return {
          legal: false,
          complete: true,
          points,
          repeat: false,
          assignments: mergeAssignments(top.assignments, middle.assignments, bottom.assignments),
          rowEvals: { top: top.evaluation, middle: middle.evaluation, bottom: bottom.evaluation },
          rowNames: { top: top.evaluation.name, middle: middle.evaluation.name, bottom: bottom.evaluation.name },
          rowPoints: { top: top.evaluation.points, middle: middle.evaluation.points, bottom: bottom.evaluation.points },
          details: { middle: middle.evaluation.detail || "" },
        };
      }
    }
    return { legal: false, complete: true, points: 0, repeat: false, assignments: new Map(), rowEvals: {}, rowNames: {} };
  }

  function previewRows(cardIds, rows, options = {}) {
    const variant = normalizeVariant(options.variant);
    if (rowsComplete(variant, rows)) return evaluateBoard(cardIds, rows, { variant });
    const rowEvals = {};
    const assignments = new Map();
    const take = (key, candidates) => {
      const best = bestCandidate(candidates);
      if (!best) return;
      rowEvals[key] = best.evaluation;
      best.assignments.forEach((card, id) => assignments.set(id, card));
    };
    const flexibleOuterRows = variant === "badugijack";
    if ((rows.top || []).length === 3 || (flexibleOuterRows && (rows.top || []).length > 0)) take("top", variantTopCandidates(variant, rows.top));
    if ((rows.bottom || []).length === 5 || (flexibleOuterRows && (rows.bottom || []).length > 0)) take("bottom", variantBottomCandidates(variant, rows.bottom));
    if (variant === "badugijack") {
      const badugi = (rows.middleBadugi || []).length;
      const blackjack = (rows.middleBlackjack || []).length;
      if (badugi + blackjack > 0) take("middle", variantMiddleCandidates(variant, rows));
    } else if (variant === "doubleblackjack") {
      if ((rows.middleBlackjackThree || []).length + (rows.middleBlackjackTwo || []).length > 0) take("middle", variantMiddleCandidates(variant, rows));
    } else if (variant === "cribbage") {
      if ((rows.middle || []).length > 0) take("middle", variantMiddleCandidates(variant, rows));
    } else if ((rows.middle || []).length === 5) take("middle", variantMiddleCandidates(variant, rows));
    return { legal: false, complete: false, assignments, rowEvals, rowNames: Object.fromEntries(Object.entries(rowEvals).map(([key, value]) => [key, value.name])) };
  }

  function combinationMasks(n, size) {
    const key = `${n}:${size}`;
    if (maskCache.has(key)) return maskCache.get(key);
    const result = [];
    function visit(start, picked, mask) {
      if (picked === size) {
        result.push(mask);
        return;
      }
      for (let index = start; index <= n - (size - picked); index += 1) visit(index + 1, picked + 1, mask | (1 << index));
    }
    visit(0, 0, 0);
    maskCache.set(key, result);
    return result;
  }

  function idsForMask(ids, mask) {
    const result = [];
    for (let index = 0; index < ids.length; index += 1) if (mask & (1 << index)) result.push(ids[index]);
    return result;
  }

  function wildFiveCacheKey(ids, namespace) {
    const jokers = ids.filter((id) => makeCard(id).joker).slice().sort();
    if (ids.length !== 5 || jokers.length < 1) return null;
    const naturals = ids.filter((id) => !makeCard(id).joker).slice().sort();
    return `${namespace}:${jokers.length}J:${naturals.join(",")}`;
  }

  function remapCachedJokerAssignments(candidate, ids) {
    if (!candidate?.assignments?.size) return candidate;
    const jokerIds = ids.filter((id) => makeCard(id).joker);
    const cachedIds = Array.from(candidate.assignments.keys());
    if (jokerIds.length === cachedIds.length && jokerIds.every((id) => candidate.assignments.has(id))) return candidate;
    const replacements = Array.from(candidate.assignments.values());
    const assignments = new Map(jokerIds.map((id, index) => [id, replacements[index]]));
    return { ...candidate, assignments, assignmentValue: assignmentValue(assignments) };
  }

  function maskForIds(allIds, selectedIds) {
    const wanted = new Set(selectedIds);
    let mask = 0;
    allIds.forEach((id, index) => { if (wanted.has(id)) mask |= 1 << index; });
    return mask;
  }

  function bestMiddleForMask(variant, ids) {
    const cacheKey = wildFiveCacheKey(ids, variant);
    const memo = cacheKey ? wildFiveMemo(wildFiveMiddleCaches, ids) : null;
    if (memo && memo.cache.has(cacheKey)) return remapCachedJokerAssignments(memo.cache.get(cacheKey), ids);
    if (variant !== "badugijack" && variant !== "doubleblackjack") {
      const candidates = variantMiddleCandidates(variant, { middle: ids });
      const best = bestCandidate(candidates, (candidate) => variant === "high" || candidate.evaluation.qualifies);
      if (memo) setBoundedMemo(memo.cache, cacheKey, best, memo.limit);
      return best;
    }
    let best = null;
    if (variant === "badugijack") {
      [3, 4].filter((badugiSize) => ids.length - badugiSize >= 2 && ids.length - badugiSize <= 3).forEach((badugiSize) => combinations(ids, badugiSize).forEach((badugiIds) => {
        const chosen = new Set(badugiIds);
        const blackjackIds = ids.filter((id) => !chosen.has(id));
        const candidate = bestCandidate(variantMiddleCandidates(variant, { middleBadugi: badugiIds, middleBlackjack: blackjackIds }), (entry) => entry.evaluation.qualifies);
        if (!candidate) return;
        const withSplit = { ...candidate, badugiIds: badugiIds.slice(), blackjackIds };
        if (!best || compareRowCandidate(withSplit, best) > 0) best = withSplit;
      }));
      if (memo) setBoundedMemo(memo.cache, cacheKey, best, memo.limit);
      return best;
    }

    combinations(ids, 3).forEach((threeIds) => {
      const chosen = new Set(threeIds);
      const twoIds = ids.filter((id) => !chosen.has(id));
      const candidate = bestCandidate(
        variantMiddleCandidates(variant, { middleBlackjackThree: threeIds, middleBlackjackTwo: twoIds }),
        (entry) => entry.evaluation.qualifies
      );
      if (!candidate) return;
      const withSplit = { ...candidate, blackjackThreeIds: threeIds.slice(), blackjackTwoIds: twoIds };
      if (!best || compareRowCandidate(withSplit, best) > 0) best = withSplit;
    });
    if (memo) setBoundedMemo(memo.cache, cacheKey, best, memo.limit);
    return best;
  }

  function constraintKey(evaluation) {
    if (evaluation.category >= CATEGORY.STRAIGHT) return "all";
    if (evaluation.category === CATEGORY.TRIPS) return `t${evaluation.mainRank}`;
    if (evaluation.category === CATEGORY.TWO_PAIR) return "no-trips";
    if (evaluation.category === CATEGORY.PAIR) return `p${evaluation.mainRank}:${evaluation.ranks[1] || 0}`;
    return `h${evaluation.strength}`;
  }

  function chooseTop(ids, topMasks, availableMask, constraint, cache, candidateCache = null, variant = "high") {
    const bdp = variant === "bdp";
    const key = `${variant}:${availableMask}:${bdp ? "qualify" : constraintKey(constraint)}`;
    if (cache.has(key)) return cache.get(key);
    let best = null;
    topMasks.forEach((mask) => {
      if ((mask & availableMask) !== mask) return;
      let candidates = candidateCache ? candidateCache.get(mask) : null;
      if (!candidates) {
        candidates = variantTopCandidates(variant, idsForMask(ids, mask));
        if (candidateCache) candidateCache.set(mask, candidates);
      }
      candidates.forEach((candidate) => {
        if (bdp ? !candidate.evaluation.qualifies : !isTopLegalAgainstFive(candidate.evaluation, constraint)) return;
        const entry = { ...candidate, mask, ids: idsForMask(ids, mask) };
        if (!best || compareRowCandidate(entry, best) > 0) best = entry;
      });
    });
    cache.set(key, best);
    return best;
  }

  function maskPatternEstimate(ids, mask, variant, role) {
    const cards = idsForMask(ids, mask).map(makeCard);
    const naturals = cards.filter((card) => !card.joker);
    const groups = rankGroups(naturals);
    const rankCounts = groups.map((group) => group.count).sort((a, b) => b - a);
    const suitCounts = Array.from(new Set(naturals.map((card) => card.suit)), (suit) => naturals.filter((card) => card.suit === suit).length);
    const distinctRanks = new Set(naturals.map((card) => card.rank)).size;
    const distinctSuits = new Set(naturals.map((card) => card.suit)).size;
    const lowRanks = naturals.filter((card) => card.rank <= 10).length;
    const maxRank = naturals.length ? Math.max(...naturals.map((card) => card.rank)) : 0;
    const pairShape = rankCounts.reduce((sum, count) => sum + count * count, 0);
    const flushShape = suitCounts.length ? Math.max(...suitCounts) : 0;

    if (role === "bottom" || variant === "high") {
      let connected = 0;
      const rankSet = new Set(naturals.map((card) => card.rank === 14 ? 1 : card.rank));
      if (naturals.some((card) => card.rank === 14)) rankSet.add(14);
      for (let start = 1; start <= 10; start += 1) {
        let count = 0;
        for (let rank = start; rank < start + 5; rank += 1) if (rankSet.has(rank)) count += 1;
        connected = Math.max(connected, count);
      }
      return pairShape * 10000 + flushShape * 1400 + connected * 500 + naturals.reduce((sum, card) => sum + card.rank, 0);
    }

    if (variant === "low") {
      return distinctRanks * 12000 + lowRanks * 1800 + distinctSuits * 250 - pairShape * 900 - flushShape * 160 - maxRank;
    }
    if (variant === "badeucey") {
      return distinctRanks * 10000 + distinctSuits * 7000 + lowRanks * 1800 - pairShape * 700 - maxRank;
    }
    if (variant === "bdp") {
      return distinctRanks * 12000 + lowRanks * 1800 + distinctSuits * 250 - pairShape * 900 - flushShape * 160 - maxRank;
    }
    if (variant === "badugijack") {
      const blackjackCards = naturals.filter((card) => card.rank === 14 || card.rank >= 7).length;
      return distinctRanks * 7000 + distinctSuits * 6500 + blackjackCards * 1200 - pairShape * 350 - maxRank;
    }
    if (variant === "doubleblackjack") {
      const blackjackCards = naturals.filter((card) => card.rank === 14 || card.rank >= 6).length;
      return blackjackCards * 9000 + naturals.reduce((sum, card) => sum + Math.min(card.rank, 10), 0) * 350 - pairShape * 120;
    }

    let fifteenShape = 0;
    for (let first = 0; first < naturals.length; first += 1) {
      for (let second = first + 1; second < naturals.length; second += 1) {
        const firstValue = naturals[first].rank === 14 ? 1 : Math.min(naturals[first].rank, 10);
        const secondValue = naturals[second].rank === 14 ? 1 : Math.min(naturals[second].rank, 10);
        if (firstValue + secondValue === 15) fifteenShape += 1;
      }
    }
    return pairShape * 8000 + fifteenShape * 5000 + distinctRanks * 500 + flushShape * 300;
  }

  function maskHash(mask) {
    let value = Math.imul(mask ^ 0x9e3779b9, 0x85ebca6b);
    value ^= value >>> 13;
    return value >>> 0;
  }

  function limitMasks(masks, ids, limit, variant, role) {
    if (!limit || masks.length <= limit) return masks;
    const jokerTotal = ids.filter((id) => makeCard(id).joker).length;
    const entries = masks.map((mask) => {
      const jokerCount = idsForMask(ids, mask).filter((id) => makeCard(id).joker).length;
      return { mask, jokerCount, estimate: maskPatternEstimate(ids, mask, variant, role) };
    });
    const weights = jokerTotal === 2 ? [0.25, 0.5, 0.25] : jokerTotal === 1 ? [0.45, 0.55] : [1];
    const selected = new Set();

    weights.forEach((weight, jokerCount) => {
      const group = entries.filter((entry) => entry.jokerCount === jokerCount);
      const quota = Math.min(group.length, Math.max(1, Math.round(limit * weight)));
      const ranked = group.slice().sort((a, b) => b.estimate - a.estimate || a.mask - b.mask);
      const includeWeak = variant === "high" && role === "middle";
      const weakCount = includeWeak ? Math.floor(quota * 0.2) : 0;
      const bestCount = Math.min(quota - weakCount, Math.ceil(quota * (includeWeak ? 0.6 : 0.8)));
      ranked.slice(0, bestCount).forEach((entry) => selected.add(entry.mask));
      if (weakCount) ranked.slice(-weakCount).forEach((entry) => selected.add(entry.mask));
      ranked.filter((entry) => !selected.has(entry.mask)).sort((a, b) => maskHash(a.mask) - maskHash(b.mask)).slice(0, quota - bestCount - weakCount).forEach((entry) => selected.add(entry.mask));
    });

    if (selected.size < limit) {
      entries.filter((entry) => !selected.has(entry.mask)).sort((a, b) => b.estimate - a.estimate || a.mask - b.mask).slice(0, limit - selected.size).forEach((entry) => selected.add(entry.mask));
    }
    return masks.filter((mask) => selected.has(mask)).slice(0, limit);
  }

  function solveBadugiJackHand(ids, options, started, mode) {
    const n = ids.length;
    if (n < 13 || n > 17) throw new Error("BadugiJack Fantasyland needs 13 to 17 cards.");

    const layouts = [
      { middleSize: 5, topSize: 3, bottomSize: 5 },
      { middleSize: 6, topSize: 2, bottomSize: 5 },
      { middleSize: 6, topSize: 3, bottomSize: 4 },
      { middleSize: 7, topSize: 1, bottomSize: 5 },
      { middleSize: 7, topSize: 2, bottomSize: 4 },
      { middleSize: 7, topSize: 3, bottomSize: 3 },
    ];
    const fullMask = (1 << n) - 1;
    const maskLimit = mode === "fast" && Number.isFinite(options.maskLimit) ? Math.max(24, Math.floor(options.maskLimit)) : 0;
    const beamLimit = Number.isFinite(options.beamLimit) ? Math.max(16, Math.floor(options.beamLimit)) : 260;
    const middlePools = new Map();
    const bottomPools = new Map();
    const topMasks = new Map();
    const topCaches = new Map();
    const topCandidateCache = new Map();
    let best = null;
    let bestRoyalty = null;
    let bestRepeat = null;
    let legalBoards = 0;

    const getMiddlePool = (size) => {
      if (middlePools.has(size)) return middlePools.get(size);
      const masks = limitMasks(combinationMasks(n, size), ids, maskLimit, "badugijack", "middle");
      const entries = [];
      masks.forEach((mask) => {
        const candidate = bestMiddleForMask("badugijack", idsForMask(ids, mask));
        if (!candidate) return;
        entries.push({ mask, candidate, estimate: candidate.evaluation.points * 1e7 + candidate.evaluation.quality });
      });
      const pool = mode === "fast" ? takeBeam(entries, beamLimit) : entries;
      middlePools.set(size, pool);
      return pool;
    };

    const getBottomPool = (size) => {
      if (bottomPools.has(size)) return bottomPools.get(size);
      const masks = limitMasks(combinationMasks(n, size), ids, maskLimit, "badugijack", "bottom");
      const entries = masks.map((mask) => {
        const candidate = bestCandidate(highRowCandidates(idsForMask(ids, mask), "bottom"));
        return { mask, candidate, estimate: candidate.evaluation.points * 1e8 + candidate.evaluation.strength };
      });
      const pool = mode === "fast" ? takeBeam(entries, beamLimit) : entries;
      bottomPools.set(size, pool);
      return pool;
    };

    layouts.forEach((layout) => {
      const middlePool = getMiddlePool(layout.middleSize);
      const bottomPool = getBottomPool(layout.bottomSize);
      if (!topMasks.has(layout.topSize)) topMasks.set(layout.topSize, combinationMasks(n, layout.topSize));
      if (!topCaches.has(layout.topSize)) topCaches.set(layout.topSize, new Map());
      const layoutTopMasks = topMasks.get(layout.topSize);
      const topCache = topCaches.get(layout.topSize);

      middlePool.forEach((middleEntry) => bottomPool.forEach((bottomEntry) => {
        if (middleEntry.mask & bottomEntry.mask) return;
        const middle = middleEntry.candidate;
        const bottom = bottomEntry.candidate;
        const availableMask = fullMask ^ middleEntry.mask ^ bottomEntry.mask;
        const top = chooseTop(ids, layoutTopMasks, availableMask, bottom.evaluation, topCache, topCandidateCache);
        if (!top) return;
        legalBoards += 1;
        const repeatMask = repeatMaskFromEvaluations(top.evaluation, middle.evaluation, bottom.evaluation, options);
        const repeat = repeatMask > 0;
        const points = top.evaluation.points + middle.evaluation.points + bottom.evaluation.points;
        const usedMask = top.mask | middleEntry.mask | bottomEntry.mask;
        const solution = {
          points,
          repeat,
          repeatMask,
          usedMask,
          tieQuality: top.evaluation.quality + middle.evaluation.quality + bottom.evaluation.quality,
          top: { ids: top.ids, mask: top.mask, eval: top.evaluation, points: top.evaluation.points, assignments: top.assignments },
          middle: {
            ids: idsForMask(ids, middleEntry.mask),
            mask: middleEntry.mask,
            eval: middle.evaluation,
            points: middle.evaluation.points,
            assignments: middle.assignments,
            badugiIds: middle.badugiIds || null,
            blackjackIds: middle.blackjackIds || null,
          },
          bottom: { ids: idsForMask(ids, bottomEntry.mask), mask: bottomEntry.mask, eval: bottom.evaluation, points: bottom.evaluation.points, assignments: bottom.assignments },
          assignments: mergeAssignments(top.assignments, middle.assignments, bottom.assignments),
        };
        if (!bestRoyalty || points > bestRoyalty.points || (points === bestRoyalty.points && solution.tieQuality > bestRoyalty.tieQuality)) bestRoyalty = solution;
        if (repeat && (!bestRepeat || points > bestRepeat.points || (points === bestRepeat.points && solution.tieQuality > bestRepeat.tieQuality))) bestRepeat = solution;
        if (compareBoard(solution, best) > 0) best = solution;
      }));
    });

    return {
      variant: "badugijack",
      cards: parseCards(ids),
      best: bestRepeat || best || bestRoyalty,
      bestRoyalty,
      bestRepeat,
      legalBoards,
      elapsedMs: now() - started,
      mode,
    };
  }

  function compareMiddlePointEntries(left, right, middleCache) {
    if (!right) return 1;
    const leftCandidate = middleCache.get(left.mask);
    const rightCandidate = middleCache.get(right.mask);
    const leftEval = leftCandidate.evaluation;
    const rightEval = rightCandidate.evaluation;
    if (leftEval.points !== rightEval.points) return leftEval.points - rightEval.points;
    if (leftEval.quality !== rightEval.quality) return leftEval.quality - rightEval.quality;
    if (leftCandidate.assignmentValue !== rightCandidate.assignmentValue) {
      return leftCandidate.assignmentValue - rightCandidate.assignmentValue;
    }
    return right.mask - left.mask;
  }

  function buildBestMiddleSubsetTable(n, middlePool, middleCache, repeatOnly = false) {
    const table = new Int32Array(1 << n);
    table.fill(-1);
    const preference = new Int32Array(middlePool.length);
    middlePool.map((entry, index) => index)
      .sort((a, b) => compareMiddlePointEntries(middlePool[a], middlePool[b], middleCache))
      .forEach((index, rank) => { preference[index] = rank; });
    let populated = false;
    middlePool.forEach((entry, index) => {
      const candidate = middleCache.get(entry.mask);
      if (!candidate || (repeatOnly && !candidate.evaluation.repeat)) return;
      const currentIndex = table[entry.mask];
      if (currentIndex < 0 || preference[index] > preference[currentIndex]) {
        table[entry.mask] = index;
        populated = true;
      }
    });
    if (!populated) return table;

    for (let bit = 0; bit < n; bit += 1) {
      const bitMask = 1 << bit;
      for (let mask = 0; mask < table.length; mask += 1) {
        if (!(mask & bitMask)) continue;
        const sourceIndex = table[mask ^ bitMask];
        if (sourceIndex < 0) continue;
        const currentIndex = table[mask];
        if (currentIndex < 0 || preference[sourceIndex] > preference[currentIndex]) {
          table[mask] = sourceIndex;
        }
      }
    }
    return table;
  }

  function solveIndependentMiddleHand(context) {
    const {
      ids,
      variant,
      mode,
      started,
      fullMask,
      middlePool,
      middleCache,
      bottomPool,
      topMasks,
      repeatOptions,
      wideSearch,
    } = context;
    const n = ids.length;
    const directMiddleLookup = n <= 15;
    const middleIndexByMask = directMiddleLookup ? new Int32Array(1 << n) : null;
    if (middleIndexByMask) {
      middleIndexByMask.fill(-1);
      middlePool.forEach((entry, index) => { middleIndexByMask[entry.mask] = index; });
    }
    const bestMiddle = directMiddleLookup ? null : buildBestMiddleSubsetTable(n, middlePool, middleCache);
    const bestRepeatingMiddle = directMiddleLookup ? null : buildBestMiddleSubsetTable(n, middlePool, middleCache, true);
    const topCandidateCache = new Map();
    const eligibleTopMasks = variant === "bdp"
      ? topMasks.filter((topMask) => {
          const topIds = idsForMask(ids, topMask);
          const candidates = variantTopCandidates(variant, topIds).slice().sort((left, right) => compareRowCandidate(right, left));
          topCandidateCache.set(topMask, { ids: topIds, candidates, bestByConstraint: new Map() });
          return candidates.some((candidate) => candidate.evaluation.qualifies);
        })
      : topMasks;
    const outerByMask = new Array(1 << n);
    const repeatingOuterByMask = new Array(1 << n);
    const nonRepeatingOuterByMask = new Array(1 << n);
    let best = null;
    let bestRoyalty = null;
    let bestRepeat = null;
    let legalBoards = 0;

    const middleIndexFor = (availableMask, repeatOnly = false) => {
      if (!directMiddleLookup) return (repeatOnly ? bestRepeatingMiddle : bestMiddle)[availableMask];
      let bestIndex = -1;
      for (let subset = availableMask; subset; subset = (subset - 1) & availableMask) {
        const index = middleIndexByMask[subset];
        if (index < 0) continue;
        const candidate = middleCache.get(middlePool[index].mask);
        if (repeatOnly && !candidate.evaluation.repeat) continue;
        if (bestIndex < 0 || compareMiddlePointEntries(middlePool[index], middlePool[bestIndex], middleCache) > 0) bestIndex = index;
      }
      return bestIndex;
    };

    const solutionFor = (top, middleEntry, bottomEntry) => {
      const middle = middleCache.get(middleEntry.mask);
      const bottom = bottomEntry.candidate;
      const points = top.evaluation.points + middle.evaluation.points + bottom.evaluation.points;
      const repeatMask = repeatMaskFromEvaluations(top.evaluation, middle.evaluation, bottom.evaluation, repeatOptions);
      const repeat = repeatMask > 0;
      return {
        points,
        repeat,
        repeatMask,
        usedMask: top.mask | middleEntry.mask | bottomEntry.mask,
        tieQuality: top.evaluation.quality + middle.evaluation.quality + bottom.evaluation.quality,
        top: { ids: top.ids, mask: top.mask, eval: top.evaluation, points: top.evaluation.points, assignments: top.assignments },
        middle: {
          ids: idsForMask(ids, middleEntry.mask),
          mask: middleEntry.mask,
          eval: middle.evaluation,
          points: middle.evaluation.points,
          assignments: middle.assignments,
          badugiIds: middle.badugiIds || null,
          blackjackIds: middle.blackjackIds || null,
          blackjackThreeIds: middle.blackjackThreeIds || null,
          blackjackTwoIds: middle.blackjackTwoIds || null,
        },
        bottom: {
          ids: idsForMask(ids, bottomEntry.mask),
          mask: bottomEntry.mask,
          eval: bottom.evaluation,
          points: bottom.evaluation.points,
          assignments: bottom.assignments,
        },
        assignments: mergeAssignments(top.assignments, middle.assignments, bottom.assignments),
      };
    };

    const takeSolution = (top, middleEntry, bottomEntry) => {
      if (n > 17 && wideSearch !== false) {
        const middleEval = middleCache.get(middleEntry.mask).evaluation;
        const bottomEval = bottomEntry.candidate.evaluation;
        const points = top.evaluation.points + middleEval.points + bottomEval.points;
        const quality = top.evaluation.quality + middleEval.quality + bottomEval.quality;
        const improves = (current) => !current || points > current.points || (points === current.points && quality > current.tieQuality);
        const repeats = repeatMaskFromEvaluations(top.evaluation, middleEval, bottomEval, repeatOptions) > 0;
        if (!improves(bestRoyalty) && !(repeats && improves(bestRepeat))) return;
      }
      const solution = solutionFor(top, middleEntry, bottomEntry);
      if (!bestRoyalty || solution.points > bestRoyalty.points || (solution.points === bestRoyalty.points && solution.tieQuality > bestRoyalty.tieQuality)) {
        bestRoyalty = solution;
      }
      if (solution.repeat && (!bestRepeat || solution.points > bestRepeat.points || (solution.points === bestRepeat.points && solution.tieQuality > bestRepeat.tieQuality))) {
        bestRepeat = solution;
      }
      if (compareBoard(solution, best) > 0) best = solution;
    };

    const compareOuter = (top, bottomEntry, points, quality, current) => {
      if (!current) return 1;
      if (points !== current.points) return points - current.points;
      if (quality !== current.quality) return quality - current.quality;
      if (top.assignmentValue !== current.top.assignmentValue) return top.assignmentValue - current.top.assignmentValue;
      return bottomEntry.candidate.assignmentValue - current.bottomEntry.candidate.assignmentValue;
    };

    const considerOuter = (topMask, bottomEntry) => {
      const bottom = bottomEntry.candidate;
      let topData = topCandidateCache.get(topMask);
      if (!topData) {
        const topIds = idsForMask(ids, topMask);
        const candidates = variantTopCandidates(variant, topIds).slice().sort((left, right) => compareRowCandidate(right, left));
        topData = { ids: topIds, candidates, bestByConstraint: new Map() };
        topCandidateCache.set(topMask, topData);
      }
      const topConstraintKey = variant === "bdp" ? "qualify" : constraintKey(bottom.evaluation);
      let top = topData.bestByConstraint.get(topConstraintKey);
      if (top === undefined) {
        top = null;
        for (let candidateIndex = 0; candidateIndex < topData.candidates.length; candidateIndex += 1) {
          const candidate = topData.candidates[candidateIndex];
          const legal = variant === "bdp"
            ? candidate.evaluation.qualifies
            : isTopLegalAgainstFive(candidate.evaluation, bottom.evaluation);
          if (legal) {
            top = candidate;
            break;
          }
        }
        topData.bestByConstraint.set(topConstraintKey, top);
      }
      if (!top) return;
      const usedMask = bottomEntry.mask | topMask;
      const outerRepeats = repeatMaskFromEvaluations(top.evaluation, null, bottom.evaluation, repeatOptions) > 0;
      const points = top.evaluation.points + bottom.evaluation.points;
      const quality = top.evaluation.quality + bottom.evaluation.quality;
      const repeatTable = outerRepeats ? repeatingOuterByMask : nonRepeatingOuterByMask;
      const keepAny = compareOuter(top, bottomEntry, points, quality, outerByMask[usedMask]) > 0;
      const keepRepeatState = compareOuter(top, bottomEntry, points, quality, repeatTable[usedMask]) > 0;
      if (!keepAny && !keepRepeatState) return;
      const outer = { points, quality, top, topMask, topIds: topData.ids, bottomEntry };
      if (keepAny) outerByMask[usedMask] = outer;
      if (keepRepeatState) repeatTable[usedMask] = outer;
    };

    const takeOuterMask = (usedMask) => {
      const outer = outerByMask[usedMask];
      if (!outer) return;
      const availableMask = fullMask ^ usedMask;
      const middleIndex = middleIndexFor(availableMask);
      if (middleIndex < 0) return;
      const topEntry = { ...outer.top, mask: outer.topMask, ids: outer.topIds };
      legalBoards += 1;
      takeSolution(topEntry, middlePool[middleIndex], outer.bottomEntry);

      const repeatingOuter = repeatingOuterByMask[usedMask];
      if (repeatingOuter) {
        takeSolution(
          { ...repeatingOuter.top, mask: repeatingOuter.topMask, ids: repeatingOuter.topIds },
          middlePool[middleIndex],
          repeatingOuter.bottomEntry
        );
      }
      const nonRepeatingOuter = nonRepeatingOuterByMask[usedMask];
      const repeatIndex = middleIndexFor(availableMask, true);
      if (nonRepeatingOuter && repeatIndex >= 0) {
        takeSolution(
          { ...nonRepeatingOuter.top, mask: nonRepeatingOuter.topMask, ids: nonRepeatingOuter.topIds },
          middlePool[repeatIndex],
          nonRepeatingOuter.bottomEntry
        );
      }
    };

    if (mode === "exact" && n > 17 && wideSearch !== false) {
      // Sorted upper bounds only skip boards that cannot improve either
      // optimum. Middle lookup still considers every qualifying subset.
      const tops = eligibleTopMasks.map((mask) => {
        let data = topCandidateCache.get(mask);
        if (!data) {
          const topIds = idsForMask(ids, mask);
          data = { ids: topIds, candidates: variantTopCandidates(variant, topIds).slice().sort((a, b) => compareRowCandidate(b, a)) };
        }
        const candidates = data.candidates.filter((candidate) => variant !== "bdp" || candidate.evaluation.qualifies);
        return { mask, ids: data.ids, candidates, upper: Math.max(...candidates.map((candidate) => candidate.evaluation.points)) };
      }).filter((entry) => entry.candidates.length).sort((a, b) => b.upper - a.upper);
      const bottoms = bottomPool.slice().sort((a, b) => b.candidate.evaluation.points - a.candidate.evaluation.points);
      const maxMiddle = Math.max(0, ...middlePool.map((entry) => middleCache.get(entry.mask).evaluation.points));
      const repeatPossible = bestRepeatingMiddle[fullMask] >= 0
        || tops.some((entry) => entry.candidates.some((top) => repeatMaskFromEvaluations(top.evaluation, null, null, repeatOptions)))
        || bottoms.some((entry) => repeatMaskFromEvaluations(null, null, entry.candidate.evaluation, repeatOptions));
      const couldImprove = (upper) => !bestRoyalty || upper >= bestRoyalty.points
        || (repeatPossible && (!bestRepeat || upper >= bestRepeat.points));
      for (const bottomEntry of bottoms) {
        const bottom = bottomEntry.candidate;
        if (!tops.length || !couldImprove(bottom.evaluation.points + tops[0].upper + maxMiddle)) break;
        for (const topEntry of tops) {
          if (!couldImprove(bottom.evaluation.points + topEntry.upper + maxMiddle)) break;
          if (bottomEntry.mask & topEntry.mask) continue;
          const availableMask = fullMask ^ (bottomEntry.mask | topEntry.mask);
          const middleIndex = middleIndexFor(availableMask);
          if (middleIndex < 0) continue;
          const candidate = topEntry.candidates.find((top) => variant === "bdp" || isTopLegalAgainstFive(top.evaluation, bottom.evaluation));
          if (!candidate) continue;
          legalBoards += 1;
          const top = { ...candidate, mask: topEntry.mask, ids: topEntry.ids };
          takeSolution(top, middlePool[middleIndex], bottomEntry);
          if (!repeatMaskFromEvaluations(top.evaluation, null, bottom.evaluation, repeatOptions)) {
            const repeatIndex = middleIndexFor(availableMask, true);
            if (repeatIndex >= 0 && repeatIndex !== middleIndex) takeSolution(top, middlePool[repeatIndex], bottomEntry);
          }
        }
      }
    } else if (mode === "exact") {
      const bottomByMask = new Array(1 << n);
      bottomPool.forEach((entry) => { bottomByMask[entry.mask] = entry; });
      const eligibleTopLookup = variant === "bdp" ? new Uint8Array(1 << n) : null;
      if (eligibleTopLookup) eligibleTopMasks.forEach((mask) => { eligibleTopLookup[mask] = 1; });
      combinationMasks(n, 8).forEach((usedMask) => {
        const bits = [];
        for (let index = 0; index < n; index += 1) {
          const bit = 1 << index;
          if (usedMask & bit) bits.push(bit);
        }
        for (let first = 0; first < 6; first += 1) {
          for (let second = first + 1; second < 7; second += 1) {
            for (let third = second + 1; third < 8; third += 1) {
              const topMask = bits[first] | bits[second] | bits[third];
              if (eligibleTopLookup && !eligibleTopLookup[topMask]) continue;
              const bottomEntry = bottomByMask[usedMask ^ topMask];
              if (bottomEntry) considerOuter(topMask, bottomEntry);
            }
          }
        }
        takeOuterMask(usedMask);
      });
    } else {
      for (let bottomIndex = 0; bottomIndex < bottomPool.length; bottomIndex += 1) {
        const bottomEntry = bottomPool[bottomIndex];
        for (let topIndex = 0; topIndex < eligibleTopMasks.length; topIndex += 1) {
          const topMask = eligibleTopMasks[topIndex];
          if (!(topMask & bottomEntry.mask)) considerOuter(topMask, bottomEntry);
        }
      }
      for (let usedMask = 0; usedMask < outerByMask.length; usedMask += 1) takeOuterMask(usedMask);
    }

    return {
      variant,
      cards: parseCards(ids),
      best: bestRepeat || best || bestRoyalty,
      bestRoyalty,
      bestRepeat,
      legalBoards,
      elapsedMs: now() - started,
      mode,
    };
  }

  function solveHand(cardIds, options = {}) {
    const started = now();
    const variant = normalizeVariant(options.variant);
    const mode = options.mode === "fast" ? "fast" : "exact";
    const ids = cardIds.slice();
    const n = ids.length;
    const variantMeta = VARIANTS[variant];
    const boardSize = variantMeta.boardSize || 3 + variantMeta.middleSize + 5;
    if (options.allowUnsupportedCardCount) {
      const maximum = Math.max(...analysisCardCounts(variant));
      if (n < boardSize || n > maximum) throw new RangeError(`${variantMeta.label} analysis needs ${boardSize} to ${maximum} cards.`);
    } else {
      assertVariantCardCount(variant, n);
    }
    if (variant === "badugijack") return solveBadugiJackHand(ids, options, started, mode);
    const middleSize = variantMeta.middleSize;

    const fullMask = (1 << n) - 1;
    const allMiddleMasks = combinationMasks(n, middleSize);
    const allBottomMasks = combinationMasks(n, 5);
    const topMasks = combinationMasks(n, 3);
    const maskLimit = mode === "fast" && Number.isFinite(options.maskLimit) ? Math.max(24, Math.floor(options.maskLimit)) : 0;
    const middleMasks = limitMasks(allMiddleMasks, ids, maskLimit, variant, "middle");
    const bottomMasks = limitMasks(allBottomMasks, ids, maskLimit, variant, "bottom");
    const middleEntries = [];
    const middleCache = new Map();
    middleMasks.forEach((mask) => {
      const rowIds = idsForMask(ids, mask);
      let candidate;
      if (variant === "high") candidate = highRowCandidates(rowIds, "middle");
      else candidate = bestMiddleForMask(variant, rowIds);
      if (variant !== "high" && !candidate) return;
      middleCache.set(mask, candidate);
      const bestHigh = variant === "high" ? bestCandidate(candidate) : null;
      const estimate = bestHigh
        ? bestHigh.evaluation.points * 1e8 + bestHigh.evaluation.strength
        : candidate.evaluation.points * 1e7 + candidate.evaluation.quality;
      middleEntries.push({ mask, estimate });
    });

    const bottomEntries = [];
    bottomMasks.forEach((mask) => {
      const rowIds = idsForMask(ids, mask);
      const cacheKey = wildFiveCacheKey(rowIds, variant === "bdp" ? "bdp" : "high");
      const memo = cacheKey ? wildFiveMemo(wildFiveBottomCaches, rowIds) : null;
      let candidate;
      if (memo && memo.cache.has(cacheKey)) {
        candidate = remapCachedJokerAssignments(memo.cache.get(cacheKey), rowIds);
      } else {
        candidate = bestCandidate(variantBottomCandidates(variant, rowIds), (entry) => variant !== "bdp" || entry.evaluation.qualifies);
        if (memo) setBoundedMemo(memo.cache, cacheKey, candidate, memo.limit);
      }
      if (!candidate) return;
      bottomEntries.push({ mask, candidate, estimate: candidate.evaluation.points * 1e8 + candidate.evaluation.quality });
    });
    const beamLimit = Number.isFinite(options.beamLimit) ? Math.max(16, Math.floor(options.beamLimit)) : variant === "badugijack" || variant === "doubleblackjack" ? 260 : 360;
    const middlePool = mode === "fast" ? takeBeam(middleEntries, beamLimit, variant === "high") : middleEntries;
    const bottomPool = mode === "fast" ? takeBeam(bottomEntries, beamLimit) : bottomEntries;
    if (variant !== "high" && !options.legacyIndependentSearch) {
      return solveIndependentMiddleHand({
        wideSearch: options.wideSearch,
        ids,
        variant,
        mode,
        started,
        fullMask,
        middlePool,
        middleCache,
        bottomPool,
        topMasks,
        repeatOptions: options,
      });
    }
    const topCache = new Map();
    const topCandidateCache = new Map();
    let best = null;
    let bestRoyalty = null;
    let bestRepeat = null;
    let legalBoards = 0;

    middlePool.forEach((middleEntry) => bottomPool.forEach((bottomEntry) => {
      if (middleEntry.mask & bottomEntry.mask) return;
      const bottom = bottomEntry.candidate;
      let middle = middleCache.get(middleEntry.mask);
      if (variant === "high") {
        middle = bestCandidate(middle, (candidate) => candidate.evaluation.strength <= bottom.evaluation.strength);
        if (!middle) return;
      }
      const availableMask = fullMask ^ middleEntry.mask ^ bottomEntry.mask;
      const topConstraint = variant === "high" ? middle.evaluation : bottom.evaluation;
      const top = chooseTop(ids, topMasks, availableMask, topConstraint, topCache, topCandidateCache, variant);
      if (!top) return;
      legalBoards += 1;
      const repeatMask = repeatMaskFromEvaluations(top.evaluation, middle.evaluation, bottom.evaluation, options);
      const repeat = repeatMask > 0;
      const points = top.evaluation.points + middle.evaluation.points + bottom.evaluation.points;
      const usedMask = top.mask | middleEntry.mask | bottomEntry.mask;
      const solution = {
        points,
        repeat,
        repeatMask,
        usedMask,
        tieQuality: top.evaluation.quality + middle.evaluation.quality + bottom.evaluation.quality,
        top: { ids: top.ids, mask: top.mask, eval: top.evaluation, points: top.evaluation.points, assignments: top.assignments },
        middle: {
          ids: idsForMask(ids, middleEntry.mask),
          mask: middleEntry.mask,
          eval: middle.evaluation,
          points: middle.evaluation.points,
          assignments: middle.assignments,
          badugiIds: middle.badugiIds || null,
          blackjackIds: middle.blackjackIds || null,
          blackjackThreeIds: middle.blackjackThreeIds || null,
          blackjackTwoIds: middle.blackjackTwoIds || null,
        },
        bottom: { ids: idsForMask(ids, bottomEntry.mask), mask: bottomEntry.mask, eval: bottom.evaluation, points: bottom.evaluation.points, assignments: bottom.assignments },
        assignments: mergeAssignments(top.assignments, middle.assignments, bottom.assignments),
      };
      if (!bestRoyalty || points > bestRoyalty.points || (points === bestRoyalty.points && solution.tieQuality > bestRoyalty.tieQuality)) bestRoyalty = solution;
      if (repeat && (!bestRepeat || points > bestRepeat.points || (points === bestRepeat.points && solution.tieQuality > bestRepeat.tieQuality))) bestRepeat = solution;
      if (compareBoard(solution, best) > 0) best = solution;
    }));

    return {
      variant,
      cards: parseCards(ids),
      best: bestRepeat || best || bestRoyalty,
      bestRoyalty,
      bestRepeat,
      legalBoards,
      elapsedMs: now() - started,
      mode,
    };
  }

  function takeBeam(entries, limit, includeWeak = false) {
    if (entries.length <= limit) return entries;
    const selected = new Map();
    entries.slice().sort((a, b) => b.estimate - a.estimate).slice(0, limit).forEach((entry) => selected.set(entry.mask, entry));
    entries.slice().sort((a, b) => (b.candidate?.evaluation?.strength || b.estimate) - (a.candidate?.evaluation?.strength || a.estimate)).slice(0, Math.ceil(limit / 3)).forEach((entry) => selected.set(entry.mask, entry));
    if (includeWeak) entries.slice().sort((a, b) => a.estimate - b.estimate).slice(0, Math.ceil(limit / 3)).forEach((entry) => selected.set(entry.mask, entry));
    return Array.from(selected.values());
  }

  function hasQualifyingMiddle(cardIds, variantValue, options = {}) {
    const variant = normalizeVariant(variantValue);
    if (!options.allowUnsupportedCardCount && !supportsVariantCardCount(variant, cardIds.length)) return false;
    if (variant === "high") return true;
    if (variant === "bdp") {
      return Boolean(solveHand(cardIds, { variant, mode: "fast", maskLimit: 180, beamLimit: 120, allowUnsupportedCardCount: options.allowUnsupportedCardCount }).best);
    }
    const sizes = variant === "badugijack" ? [5, 6, 7] : [VARIANTS[variant].middleSize];
    for (const size of sizes) {
      const masks = combinationMasks(cardIds.length, size);
      for (const mask of masks) {
        if (bestMiddleForMask(variant, idsForMask(cardIds, mask))) return true;
      }
    }
    return false;
  }

  function buildSeed(dateKey, cards, jokers, variantValue, counter) {
    const variantId = normalizeVariant(variantValue);
    assertVariantCardCount(variantId, cards);
    const variant = VARIANTS[variantId];
    return `${dateKey}-${cards}C-${jokers}J-${variant.seedLabel}-${counter}`;
  }

  function hashSeed(seed) {
    const text = String(seed);
    let hash = 1779033703 ^ text.length;
    for (let index = 0; index < text.length; index += 1) {
      hash = Math.imul(hash ^ text.charCodeAt(index), 3432918353);
      hash = (hash << 13) | (hash >>> 19);
    }
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    return (hash ^ (hash >>> 16)) >>> 0;
  }

  function seededRandom(seed) {
    let value = hashSeed(seed);
    return function next() {
      value += 0x6d2b79f5;
      let result = Math.imul(value ^ (value >>> 15), 1 | value);
      result ^= result + Math.imul(result ^ (result >>> 7), 61 | result);
      return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dealSeeded(cards, jokers, seed) {
    const rng = seededRandom(seed);
    const naturals = virtualDeck.map((card) => card.id);
    shuffle(naturals, rng);
    const hand = naturals.slice(0, Math.max(0, cards - jokers));
    for (let index = 1; index <= jokers; index += 1) hand.push(`JK${index}`);
    shuffle(hand, rng);
    return hand.slice(0, cards);
  }

  function shuffle(items, rng) {
    for (let index = items.length - 1; index > 0; index -= 1) {
      const target = Math.floor(rng() * (index + 1));
      [items[index], items[target]] = [items[target], items[index]];
    }
    return items;
  }

  function findQualifyingDeal(base, cards, jokers, variantValue, options = {}) {
    const variant = normalizeVariant(variantValue);
    assertVariantCardCount(variant, cards);
    const daily = options.daily !== false;
    const maxAttempts = options.maxAttempts || 5000;
    for (let counter = 0; counter < maxAttempts; counter += 1) {
      const rawSeed = daily
        ? buildSeed(base, cards, jokers, variant, counter)
        : `RANDOM-${base}-${cards}C-${jokers}J-${VARIANTS[variant].seedLabel}-${counter}`;
      const seed = daily ? rawSeed : hashSeed(rawSeed).toString(16).padStart(8, "0").toUpperCase();
      const ids = dealSeeded(cards, jokers, seed);
      if (hasQualifyingMiddle(ids, variant)) return { seed, rawSeed, counter, ids };
    }
    throw new Error(`Could not find a qualifying ${VARIANTS[variant].label} hand.`);
  }

  function naturalFantasyTriggers(variantValue, boardEvaluation) {
    const variant = normalizeVariant(variantValue);
    if (!boardEvaluation?.legal) return [];
    const top = boardEvaluation.rowEvals?.top;
    const middle = boardEvaluation.rowEvals?.middle;
    const bottom = boardEvaluation.rowEvals?.bottom;
    const triggers = [];
    const topPairAtLeast = (minimumRank) => top?.category === CATEGORY.TRIPS
      || (top?.category === CATEGORY.PAIR && top.mainRank >= minimumRank);

    if (variant === "high" && topPairAtLeast(12)) {
      triggers.push({ key: "top", row: "top", label: "QQ+ top" });
    }
    if (variant === "low") {
      if (topPairAtLeast(13)) triggers.push({ key: "top", row: "top", label: "KK+ top" });
      if (middle?.wheel) triggers.push({ key: "low-wheel", row: "middle", label: "7-5-4-3-2 low wheel" });
    }
    if (variant === "badeucey") {
      if (topPairAtLeast(13)) triggers.push({ key: "top", row: "top", label: "KK+ top" });
      if (middle?.low?.wheel) triggers.push({ key: "low-wheel", row: "middle", label: "7-5-4-3-2 low wheel" });
      if (middle?.badugi?.ranks?.join(",") === "5,4,3,2") triggers.push({ key: "badugi-wheel", row: "middle", label: "5-4-3-2 Badugi wheel" });
      if (bottom?.category >= CATEGORY.QUADS) triggers.push({ key: "bottom", row: "bottom", label: "Quads+ bottom" });
    }
    if (variant === "bdp") {
      if (top?.wheel) triggers.push({ key: "top-wheel", row: "top", label: "A-2-3 Badugi wheel" });
      if (middle?.wheel) triggers.push({ key: "low-wheel", row: "middle", label: "7-5-4-3-2 low wheel" });
      if (bottom?.category >= CATEGORY.FLUSH) triggers.push({ key: "bottom", row: "bottom", label: "Flush+ bottom" });
    }
    if (variant === "cribbage") {
      // Each line is its own award: a 24+ middle counts on top of the 20+ entry.
      if (topPairAtLeast(13)) triggers.push({ key: "top", row: "top", label: "KK+ top" });
      if (middle?.cribbagePoints >= 20) triggers.push({ key: "middle", row: "middle", label: "20+ cribbage points" });
      if (middle?.cribbagePoints >= 24) triggers.push({ key: "middle-24", row: "middle", label: "24+ cribbage points" });
    }
    return triggers;
  }

  // ---------- Rules article ----------
  // The rules article shared by the trainer's rules dialog and the EV page's
  // Rules tab (styled by ofc/ofc.css). DOM-optional: nodes are built only
  // through the document passed in, so Node callers never touch the DOM.
  //   createRulesArticle(document, "cribbage", {
  //     repeatExtra: ["JJJ+ option: ..."],  // lines appended to Repeat Fantasyland
  //     note: "...",                        // the closing .rules-seed-note
  //   })
  const RULE_KEYWORDS = "Fantasyland|Badugi|blackjack|flush|flushes|straight|pair|pairs|trips|quads|royal flush|foul|bust";
  const RULE_TOKEN_PATTERN = new RegExp(`(\\b\\d+(?:[-–]\\d+)?(?:pts?)?\\+?\\b|\\b(?:${RULE_KEYWORDS})\\b)`, "gi");
  const RULE_KEYWORD_PATTERN = new RegExp(`^(?:${RULE_KEYWORDS})$`, "i");

  function createRulesArticle(doc, variantValue, options = {}) {
    if (!doc || typeof doc.createElement !== "function") return null;
    const active = normalizeVariant(variantValue);
    const rules = RULE_SECTIONS.find((section) => section.id === active);
    if (!rules) return null;
    const article = doc.createElement("article");
    article.className = "rules-article";
    const heading = doc.createElement("div");
    heading.className = "rules-article-heading";
    const title = doc.createElement("h3");
    title.textContent = rules.title;
    const short = doc.createElement("p");
    short.textContent = VARIANTS[active].short;
    heading.append(title, short);
    article.appendChild(heading);
    const sections = [];
    if (rules.natural) sections.push(["Natural OFC", rules.natural]);
    sections.push(["Fantasyland board", [rules.qualification]], ["Royalties", rules.scoring]);
    if (rules.fantasy) sections.push(["Enter Fantasyland", [rules.fantasy]]);
    sections.push(["Repeat Fantasyland", [rules.repeat].concat(options.repeatExtra || [])]);
    if (rules.stacking) sections.push(["Stacking / Super FL", [rules.stacking]]);
    if (rules.superFantasy) sections.push(["Super Fantasyland", [rules.superFantasy]]);
    sections.forEach(([label, lines]) => {
      const section = doc.createElement("section");
      const sectionTitle = doc.createElement("h4");
      sectionTitle.textContent = label;
      section.appendChild(sectionTitle);
      if (label === "Royalties") {
        section.classList.add("royalties-section");
        section.appendChild(createRoyaltyGroups(doc, lines));
      } else {
        const list = doc.createElement("ul");
        lines.forEach((line) => {
          const item = doc.createElement("li");
          appendRuleLine(doc, item, line);
          list.appendChild(item);
        });
        section.appendChild(list);
      }
      article.appendChild(section);
    });
    if (active === "cribbage") {
      if (options.cribbageLookupHref) {
        const link = doc.createElement("a");
        link.href = options.cribbageLookupHref;
        link.textContent = "Open cribbage lookup";
        article.appendChild(link);
      } else {
        const section = doc.createElement("section");
        section.className = "cribbage-hand-reference";
        const title = doc.createElement("h4");
        title.textContent = "11+ hands";
        section.append(title, createCribbageLookup(doc));
        article.appendChild(section);
      }
    }
    if (options.note) {
      const note = doc.createElement("p");
      note.className = "rules-seed-note";
      note.textContent = options.note;
      article.appendChild(note);
    }
    return article;
  }

  function createRoyaltyGroups(doc, groups) {
    const wrapper = doc.createElement("div");
    wrapper.className = "royalty-groups";
    groups.forEach((group) => {
      const block = doc.createElement("div");
      block.className = "royalty-group";
      const title = doc.createElement("h5");
      title.textContent = group.label;
      const list = doc.createElement("ul");
      list.className = "royalty-list";
      group.items.forEach((line) => {
        const item = doc.createElement("li");
        appendRuleLine(doc, item, line);
        list.appendChild(item);
      });
      block.append(title, list);
      wrapper.appendChild(block);
    });
    return wrapper;
  }

  const CRIBBAGE_SUIT_SYMBOL = { s: "♠", h: "♥", d: "♦", c: "♣" };

  function royaltiesText(score) {
    const royalties = score - 10;
    return royalties >= 1 ? `${royalties} royalt${royalties === 1 ? "y" : "ies"}` : "does not qualify";
  }

  // A list of chips: [{ text, note, detail }]. `note` names a needed flush or
  // nobs; `detail` is a count such as ×3.
  function createCribbageChips(doc, chips) {
    const list = doc.createElement("ul");
    list.className = "cribbage-hand-chips";
    chips.forEach(({ text, note, detail }) => {
      const item = doc.createElement("li");
      item.className = "cribbage-hand-pattern";
      item.textContent = text;
      item.setAttribute("aria-label", [text.split("").join(" "), note, detail].filter(Boolean).join(", "));
      [[note, "cribbage-chip-note"], [detail, "cribbage-chip-count"]].forEach(([value, className]) => {
        if (!value) return;
        const small = doc.createElement("small");
        small.className = className;
        small.textContent = value;
        small.setAttribute("aria-hidden", "true");
        item.appendChild(small);
      });
      list.appendChild(item);
    });
    return list;
  }

  // A row with a short label on the left and chips on the right.
  function createCribbageRow(doc, labelNode, chips) {
    const row = doc.createElement("div");
    row.className = "cribbage-hand-row";
    row.append(labelNode, createCribbageChips(doc, chips));
    return row;
  }

  function cribbageScoreLabel(doc, score) {
    const label = doc.createElement("span");
    label.className = "cribbage-row-score";
    label.innerHTML = `<mark>${score}</mark><small>${royaltiesText(score)}</small>`;
    return label;
  }

  // Draw chips for one score. With one suited card to draw, chips name the
  // cards: a rank alone means every card of it left, otherwise its suits.
  function cribbageDrawChips(result, scoreGroup) {
    const draws = scoreGroup.groups.flatMap((group) => group.hands.map((draw) => ({ ...draw, bonusLabel: group.label })));
    if (result.suited && result.need === 1) {
      const byLabel = new Map();
      draws.forEach((draw) => {
        if (!byLabel.has(draw.label)) byLabel.set(draw.label, []);
        byLabel.get(draw.label).push(...draw.cards);
      });
      return [...byLabel.entries()]
        .sort(([left], [right]) => comparePatternLabels(left, right))
        .map(([label, cards]) => {
          const available = label === "?" ? result.labelCounts.get(label) : 4 - [...result.held].filter((rank) => rank === label).length;
          const whole = available === cards.length;
          const suits = [...new Set(cards.map((card) => card.slice(-1)))].sort((a, b) => "shdc".indexOf(a) - "shdc".indexOf(b));
          return {
            text: `+${label}${whole ? "" : suits.map((suit) => CRIBBAGE_SUIT_SYMBOL[suit]).join("")}`,
            detail: `×${cards.length}`,
          };
        });
    }
    return draws.map((draw) => ({
      text: `+${draw.label}`,
      note: draw.bonus.flush || draw.bonus.nobs ? draw.bonusLabel.toLowerCase() : "",
      detail: result.suited ? `×${draw.outs}` : "",
    }));
  }

  // The 11+ reference: type or tap cards, then
  //   0-2 cards: every 11+ hand with them, one score at a time;
  //   3-4 cards: the cards to draw, one row per score;
  //   5 cards:   the hand's score and where it comes from.
  function createCribbageLookup(doc) {
    const body = doc.createElement("div");
    body.className = "cribbage-hand-reference-body";
    const search = doc.createElement("div");
    search.className = "field cribbage-hand-search";
    const searchId = `cribbage-hand-search-${Math.random().toString(36).slice(2, 8)}`;
    const searchLabel = doc.createElement("label");
    searchLabel.htmlFor = searchId;
    searchLabel.textContent = "Your middle cards";
    const input = doc.createElement("input");
    input.id = searchId;
    input.type = "search";
    input.autocomplete = "off";
    input.autocapitalize = "characters";
    input.spellcheck = false;
    input.placeholder = "Tap below or type 55JQ";
    search.append(searchLabel, input);

    // Tap keypad: a rank adds a card; a suit sets the last card's suit.
    const keypad = doc.createElement("div");
    keypad.className = "cribbage-keypad";
    keypad.setAttribute("role", "group");
    keypad.setAttribute("aria-label", "Add cards");
    const key = (text, label, onPress, className = "") => {
      const button = doc.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.className = className;
      button.setAttribute("aria-label", label);
      button.addEventListener("click", () => {
        onPress();
        update();
      });
      return button;
    };
    const tokens = () => {
      const parsed = cribbageParseCards(input.value);
      return parsed
        ? parsed.cards.map(({ value, suit }) => `${CRIBBAGE_VALUE_LABEL[value]}${suit || ""}`)
        : [];
    };
    const setTokens = (list) => { input.value = list.join(" "); };
    const ranks = doc.createElement("div");
    ranks.className = "cribbage-keypad-ranks";
    CRIBBAGE_VALUE_LABEL.slice(1).forEach((rank) => {
      ranks.appendChild(key(rank, `Add ${rank}`, () => {
        const list = tokens();
        if (list.length < 5 && list.filter((token) => token[0] === rank).length < 4) setTokens(list.concat(rank));
      }));
    });
    const suits = doc.createElement("div");
    suits.className = "cribbage-keypad-suits";
    Object.entries(CRIBBAGE_SUIT_SYMBOL).forEach(([suit, symbol]) => {
      suits.appendChild(key(symbol, `Make the last card ${({ s: "spades", h: "hearts", d: "diamonds", c: "clubs" })[suit]}`, () => {
        const list = tokens();
        if (!list.length) return;
        const card = list[list.length - 1][0] + suit;
        if (list.slice(0, -1).includes(card)) return;
        list[list.length - 1] = card;
        setTokens(list);
      }, suit === "h" || suit === "d" ? "is-red" : ""));
    });
    suits.append(
      key("⌫", "Remove the last card", () => setTokens(tokens().slice(0, -1))),
      key("Clear", "Clear cards", () => setTokens([])),
    );
    keypad.append(ranks, suits);

    const status = doc.createElement("p");
    status.className = "cribbage-hand-search-status";
    status.setAttribute("aria-live", "polite");
    const tabs = doc.createElement("div");
    tabs.className = "cribbage-score-tabs";
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "Score");
    const results = doc.createElement("div");
    results.className = "cribbage-hand-results";
    const legend = doc.createElement("p");
    legend.className = "cribbage-hand-legend";
    legend.innerHTML = "<b>?</b> any card that scores nothing · <b>X Y Z</b> different ten-cards (T J Q K)";
    const options = doc.createElement("div");
    options.className = "cribbage-hand-options";
    const countLabel = doc.createElement("label");
    countLabel.className = "field field--select";
    const countCaption = doc.createElement("span");
    countCaption.className = "field-label";
    countCaption.textContent = "Cards to flush";
    const suitCount = doc.createElement("select");
    countLabel.append(countCaption, suitCount);
    options.appendChild(countLabel);
    const checkbox = (text, checked = false) => {
      const label = doc.createElement("label");
      const box = doc.createElement("input");
      box.type = "checkbox";
      box.checked = checked;
      box.addEventListener("change", () => update());
      label.append(box, ` ${text}`);
      options.appendChild(label);
      return box;
    };
    const flush = checkbox("Show flush");
    const nobs = checkbox("Show nobs");
    const combine = checkbox("Combine flush and nobs into each hand", true);
    const ranksOnly = checkbox("Only hands that make 11 without suits", true);
    suitCount.addEventListener("change", () => {
      if (Number(suitCount.value)) flush.checked = true;
      update();
    });
    body.append(search, keypad, options, status, legend, tabs, results);

    // "all" shows every score stacked; a number shows just that score.
    let selectedScore = "all";

    const createScoreSection = (scoreGroup) => {
      const group = doc.createElement("div");
      group.className = "cribbage-score-group";
      const heading = doc.createElement("p");
      heading.className = "cribbage-score-heading";
      const note = scoreGroup.score >= 11 ? royaltiesText(scoreGroup.score) : "needs suits";
      heading.innerHTML = `<strong><mark>${scoreGroup.score}</mark> points</strong><span>${note}</span>`;
      group.appendChild(heading);
      scoreGroup.groups.forEach((bonusGroup) => {
        const label = doc.createElement("span");
        label.className = "cribbage-hand-breakdown";
        label.textContent = bonusGroup.label;
        const row = createCribbageRow(doc, label, bonusGroup.hands.map((pattern) => ({ text: pattern.label })));
        if (!flush.checked && !nobs.checked) {
          label.remove();
          row.classList.add("cribbage-hand-row--ranks");
        }
        group.appendChild(row);
      });
      return group;
    };

    // Patterns with the typed ranks: every score, or one at a time. With
    // suits combined, scores are from the ranks alone.
    let browseKey;
    let browseSource;
    const showBrowse = (parsed, suits) => {
      const key = JSON.stringify([parsed.cards, suitCount.value, flush.checked, nobs.checked, combine.checked]);
      if (key !== browseKey) {
        browseSource = combine.checked
          ? cribbageRankShapes(parsed.cards, suits)
          : cribbageHandReference(parsed.cards, suits);
        browseKey = key;
      }
      const matches = browseSource.map(({ score, groups }) => ({
        score,
        groups: groups.filter((group) => !ranksOnly.checked || score - (group.flush || 0) - (group.nobs || 0) >= 11),
      })).filter(({ groups }) => groups.length);
      if (selectedScore !== "all" && !matches.some(({ score }) => score === selectedScore)) selectedScore = "all";
      tabs.replaceChildren(...["all", ...matches.map(({ score }) => score)].map((score) => {
        const button = doc.createElement("button");
        button.type = "button";
        button.textContent = score === "all" ? "All" : score;
        button.setAttribute("aria-label", score === "all" ? "All scores" : `${score} points`);
        button.setAttribute("aria-pressed", String(score === selectedScore));
        button.addEventListener("click", () => {
          selectedScore = score;
          update();
        });
        return button;
      }));
      const shownScores = selectedScore === "all" ? matches : matches.filter(({ score }) => score === selectedScore);
      results.replaceChildren(...shownScores.map(createScoreSection));
      return matches.reduce((sum, scoreGroup) => sum + scoreGroup.groups.reduce((total, group) => total + group.hands.length, 0), 0);
    };

    const showDraws = (parsed, ranksText, suits) => {
      const result = cribbageDraws(parsed, suits);
      if (result.suited && result.need === 1) {
        result.labelCounts = new Map();
        result.scores.forEach((scoreGroup) => scoreGroup.groups.forEach((group) => group.hands.forEach((draw) => {
          result.labelCounts.set(draw.label, (result.labelCounts.get(draw.label) || 0) + draw.cards.length);
        })));
      }
      results.replaceChildren(...result.scores.map((scoreGroup) => createCribbageRow(
        doc,
        cribbageScoreLabel(doc, scoreGroup.score),
        cribbageDrawChips(result, scoreGroup),
      )));
      const cardWord = result.need === 1 ? "card" : "cards";
      if (!result.scores.length) {
        status.textContent = `No ${result.need} ${cardWord} take ${ranksText} to 11.`;
      } else if (result.suited) {
        status.textContent = `Draw ${result.need} ${cardWord} to ${ranksText}. ×n is how many unseen cards do it.`;
      } else {
        status.textContent = `Draw ${result.need} ${cardWord} to ${ranksText}. Add suits to count outs.`;
      }
    };

    const showScore = (parsed, suits) => {
      const values = parsed.cards.map(({ value }) => value);
      const analysis = cribbageRankAnalysis(values);
      const bonuses = suits.bonuses(values);
      results.replaceChildren(...bonuses.map((bonus) => {
        const score = analysis.points + bonus.flush + bonus.nobs;
        const card = doc.createElement("div");
        card.className = "cribbage-hand-score";
        card.innerHTML = `<strong><mark>${score}</mark> points</strong><span>${royaltiesText(score)}</span>`;
        const parts = cribbageScoreParts(analysis, bonus);
        const breakdown = doc.createElement("p");
        breakdown.textContent = parts.length
          ? parts.map(({ label, points }) => `${label} ${points}`).join(" · ")
          : "Nothing scores";
        card.appendChild(breakdown);
        return card;
      }));
      status.textContent = bonuses.length > 1 ? "Add suits to narrow the possible scores." : "";
    };

    const update = () => {
      const parsed = cribbageParseCards(input.value);
      const held = parsed ? parsed.cards : [];
      const settings = { flush: flush.checked, nobs: nobs.checked };
      let suits = cribbageLookupSuits(held, settings);
      const previous = Number(suitCount.value);
      const counts = suits.possibleCounts;
      const selected = counts.includes(previous) ? previous : 0;
      suitCount.replaceChildren(...[0, ...counts].map((count) => {
        const option = doc.createElement("option");
        option.value = String(count);
        option.textContent = count ? `${count} of one suit` : "No flush draw";
        return option;
      }));
      suitCount.value = String(selected);
      suitCount.disabled = !counts.length;
      if (selected) suits = cribbageLookupSuits(held, { ...settings, suitCount: selected });
      const browseOptions = parsed && held.length < 3 && (flush.checked || nobs.checked);
      combine.parentElement.hidden = !browseOptions;
      ranksOnly.parentElement.hidden = !browseOptions;
      tabs.hidden = true;
      if (!parsed) {
        results.replaceChildren();
        status.textContent = "Use ranks A 2-9 T J Q K, each with an optional suit: 5h 5d Jh Qh.";
        return;
      }
      const count = parsed.cards.length;
      const ranksText = parsed.cards
        .map(({ value }) => value)
        .sort((left, right) => left - right)
        .map((value) => CRIBBAGE_VALUE_LABEL[value])
        .join("");
      if (count >= 3 && count <= 4) {
        showDraws(parsed, ranksText, suits);
      } else if (count === 5) {
        showScore(parsed, suits);
      } else {
        tabs.hidden = false;
        const shown = showBrowse(parsed, suits);
        status.textContent = count
          ? shown
            ? `${shown.toLocaleString("en-US")} hands with ${ranksText}.`
            : ranksOnly.checked ? `No hand with ${ranksText} makes 11 without suits.` : `No 11+ hand has ${ranksText}.`
          : `${shown.toLocaleString("en-US")} hands. Add 3 or 4 cards to see what to draw.`;
      }
    };
    input.addEventListener("input", update);
    update();

    return body;
  }

  function appendRuleLine(doc, item, line) {
    const separator = line.indexOf(":");
    if (separator > 0) {
      const term = doc.createElement("strong");
      term.className = "rule-term";
      term.textContent = line.slice(0, separator);
      item.appendChild(term);
      appendRuleDetail(doc, item, line.slice(separator + 1));
      return;
    }
    appendRuleDetail(doc, item, line);
  }

  function appendRuleDetail(doc, item, text) {
    const detail = doc.createElement("span");
    detail.className = "rule-detail";
    String(text).split(RULE_TOKEN_PATTERN).forEach((token) => {
      if (!token) return;
      if (/^\d/.test(token)) {
        const value = doc.createElement("mark");
        value.className = "rule-number";
        value.textContent = token;
        detail.appendChild(value);
      } else if (RULE_KEYWORD_PATTERN.test(token)) {
        const keyword = doc.createElement("em");
        keyword.className = /^(?:foul|bust)$/i.test(token) ? "rule-keyword danger" : "rule-keyword";
        keyword.textContent = token;
        detail.appendChild(keyword);
      } else {
        detail.appendChild(doc.createTextNode(token));
      }
    });
    item.appendChild(detail);
  }

  function now() {
    return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  }

  return {
    CATEGORY,
    VARIANTS,
    VARIANT_ORDER,
    ACTIVE_VARIANT_ORDER,
    RULE_SECTIONS,
    CRIBBAGE_SUIT_BONUSES,
    cribbageHandReference,
    cribbageRankShapes,
    createCribbageLookup,
    cribbageParseCards,
    cribbageLookupCards,
    cribbageRankScores,
    cribbageDraws,
    normalizeVariant,
    variantCardCounts,
    variantScenarios,
    analysisCardCounts,
    analysisScenarios,
    supportsVariantCardCount,
    scenarioKey,
    choose,
    hypergeometricJokers,
    makeCard,
    evaluateHighFive,
    evaluateHighFiveFast,
    highFiveStrengthOnly,
    evaluateHighTop,
    evaluateDeuceSeven,
    evaluateBadeucey,
    evaluateBdpTop,
    evaluateBdpLow,
    evaluateBdpBottom,
    evaluateBlackjack,
    evaluateBadugiJackConcrete,
    evaluateDoubleBlackjackConcrete,
    cribbageScore,
    cribbageScoreTotal,
    cribbageScoreTotalFast,
    evaluateCribbage,
    topRoyalty,
    highFiveRoyalty,
    isTopLegalAgainstFive,
    rowsComplete,
    repeatMaskFromEvaluations,
    evaluateBoard,
    previewRows,
    previewVariantRow: (variant, role, ids) => ids.length ? bestCandidate(role === "top" ? variantTopCandidates(variant, ids) : role === "bottom" ? variantBottomCandidates(variant, ids) : variantMiddleCandidates(variant, { middle: ids })) : null,
    solveHand,
    hasQualifyingMiddle,
    buildSeed,
    hashSeed,
    seededRandom,
    dealSeeded,
    findQualifyingDeal,
    naturalFantasyTriggers,
    createRulesArticle,
  };
});
