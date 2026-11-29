// SPDX-License-Identifier: GPL-3.0-or-later
// Canonical points[0..23] are White's 1..24. Positive = White (0), negative = Black (1).
// White moves down; Black up. bar/off use player indexes. Display orientation never changes state.
import { certainBearoff } from './certain-bearoff.mjs';
export const clone = (value) => structuredClone(value);
export const sign = (player) => (player === 0 ? 1 : -1);
export const distance = (point, player) =>
  player === 0 ? point + 1 : 24 - point;
export const playerName = (p) => (p === 0 ? "White" : "Black");
// GNUbg cubeinfo uses a signed 32-bit cube; retain room for a doubled offer.
export const MAX_CUBE = 2 ** 29;
export const STANDARD_RULES = Object.freeze({
  cube: true,
  jacoby: false,
  automaticDoubles: 0,
  immediateRedoubles: 0,
});
export const rulesOf = (s) => ({ ...STANDARD_RULES, ...s.rules });
export const decisionPlayer = (s) =>
  s.phase === "double"
    ? 1 - s.pending.by
    : s.phase === "resign"
      ? 1 - s.turn
      : s.turn;
export const offerDepth = (s) =>
  s.pending?.depth === undefined ? 0 : s.pending.depth;
export const offerName = (s) =>
  offerDepth(s) === 0 ? "Double" : offerDepth(s) % 2 ? "Beaver" : "Raccoon";
export const immediateRedoubleAction = (s) =>
  offerDepth(s) % 2 ? "raccoon" : "beaver";
export function canImmediateRedouble(s) {
  return (
    s.phase === "double" &&
    !s.matchLength &&
    (rulesOf(s).immediateRedoubles === -1 || offerDepth(s) < rulesOf(s).immediateRedoubles) &&
    s.cube.value * 4 <= MAX_CUBE
  );
}
export function ruleSummary(s) {
  const r = rulesOf(s);
  return [
    r.cube ? "Cube" : "No cube",
    s.matchLength
      ? "Crawford"
      : r.jacoby
        ? "Jacoby"
        : "Gammons always count",
    !s.matchLength && r.automaticDoubles
      ? r.automaticDoubles === -1
        ? "Every opening tie doubles"
        : `Opening doubles · limit ${r.automaticDoubles}`
      : null,
    r.immediateRedoubles === -1
      ? "Beavers + raccoons · no limit"
      : r.immediateRedoubles === 1
      ? "Beavers"
      : r.immediateRedoubles === 2
        ? "Beavers + raccoons"
        : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function initialState(options = {}) {
  const points = Array(24).fill(0);
  for (const [p, n] of [
    [23, 2],
    [12, 5],
    [7, 3],
    [5, 5],
    [0, -2],
    [11, -5],
    [16, -3],
    [18, -5],
  ])
    points[p] = n;
  const length = options.matchLength ?? 5;
  const s = {
    version: 1,
    points,
    bar: [0, 0],
    off: [0, 0],
    turn: 0,
    dice: [],
    phase: "opening",
    cube: { value: 1, owner: null },
    scores: [0, 0],
    matchLength: length,
    rules: { ...STANDARD_RULES },
    crawford: length === 1,
    crawfordPlayed: false,
    gameNumber: 1,
    sequence: 0,
    result: null,
    pending: null,
    ...options,
  };
  s.rules = { ...STANDARD_RULES, ...options.rules };
  assertState(s);
  return s;
}
export function errors(s) {
  const e = [];
  const whole = (v, min, max) =>
    Number.isInteger(v) && v >= min && v <= max;
  if (!s || s.version !== 1) return ["Unsupported position version."];
  if (
    !Array.isArray(s.points) ||
    s.points.length !== 24 ||
    s.points.some((n) => !whole(n, -15, 15))
  )
    e.push(
      "Points must contain 24 integer checker counts between −15 and 15.",
    );
  for (const field of ["bar", "off", "scores"])
    if (
      !Array.isArray(s[field]) ||
      s[field].length !== 2 ||
      s[field].some((n) => !whole(n, 0, field === "scores" ? (s.matchLength ? 100000 : Number.MAX_SAFE_INTEGER - MAX_CUBE * 3) : 15))
    )
      e.push(`${field} must contain two non-negative integer counts.`);
  if (e.length) return e;
  if (!e.length)
    for (let p = 0; p < 2; p++) {
      const total = s.points.reduce(
        (n, v) => n + (v * sign(p) > 0 ? Math.abs(v) : 0),
        s.bar[p] + s.off[p],
      );
      if (total !== 15)
        e.push(
          `${playerName(p)} has ${total} checkers; exactly 15 are required.`,
        );
    }
  if (![0, 1].includes(s.turn)) e.push("Choose the player on turn.");
  if (
    !["opening", "roll", "move", "double", "resign", "over"].includes(
      s.phase,
    )
  )
    e.push("Unknown turn phase.");
  if (
    !Array.isArray(s.dice) ||
    ![0, 2].includes(s.dice.length) ||
    s.dice.some((d) => !whole(d, 1, 6))
  )
    e.push("Dice must be empty or two values from 1 to 6.");
  else if (s.phase === "move" && s.dice.length !== 2)
    e.push("A checker decision requires two dice.");
  else if (["opening", "roll", "double"].includes(s.phase) && s.dice.length)
    e.push("This phase cannot have rolled dice.");
  if (
    !s.cube ||
    ![null, 0, 1].includes(s.cube.owner) ||
    !whole(s.cube.value, 1, MAX_CUBE) ||
    !Number.isInteger(Math.log2(s.cube.value))
  )
    e.push(
      `Cube must be a power of two, from 1 to ${MAX_CUBE}, with a valid owner.`,
    );
  else if (s.cube.value === 1 && s.cube.owner !== null)
    e.push("The initial cube must be centered.");
  else if (s.cube.value > 1 && s.cube.owner === null && s.matchLength)
    e.push(
      "A turned match cube must have an owner; automatic doubles are money-session rules.",
    );
  if (!whole(s.matchLength, 0, 25))
    e.push("Match length must be 0 (unlimited) to 25.");
  if (
    !s.rules ||
    typeof s.rules.cube !== "boolean" ||
    typeof s.rules.jacoby !== "boolean" ||
    !whole(s.rules.automaticDoubles ?? 0, -1, 10) ||
    !whole(s.rules.immediateRedoubles ?? 0, -1, 2) ||
    Object.keys(s.rules).some((k) => !Object.hasOwn(STANDARD_RULES, k))
  )
    e.push(
      "Invalid rules: opening doubles must be -1 (no limit) or 0–10 and immediate redoubles -1 (no limit) or 0–2.",
    );
  else if (
    (s.matchLength || !s.rules.cube) &&
    (s.rules.jacoby ||
      s.rules.automaticDoubles ||
      s.rules.immediateRedoubles)
  )
    e.push(
      "Jacoby, automatic doubles, beavers and raccoons require an unlimited session with the cube enabled.",
    );
  if (
    s.rules?.cube === false &&
    (s.cube?.value !== 1 || s.cube?.owner !== null)
  )
    e.push("A game without the cube must use a centered cube of 1.");
  if (
    typeof s.crawford !== "boolean" ||
    typeof s.crawfordPlayed !== "boolean"
  )
    e.push("Crawford state is required.");
  if (
    s.crawford &&
    (!s.matchLength ||
      s.cube?.value !== 1 ||
      (s.phase !== "over" && !s.scores?.includes(s.matchLength - 1)))
  )
    e.push("Crawford requires a one-away score and an unturned cube.");
  if (
    s.matchLength &&
    s.phase !== "over" &&
    s.scores?.some((n) => n >= s.matchLength)
  )
    e.push("An active match cannot have a score at or above its length.");
  if (s.crawford && s.crawfordPlayed)
    e.push(
      "The current Crawford game cannot also be marked already played.",
    );
  if (s.off?.every((n) => n === 15))
    e.push("Both players cannot have finished.");
  if (!whole(s.sequence, 0, 1000000) || !whole(s.gameNumber, 1, 10000))
    e.push("Invalid game sequence.");
  if (
    s.phase === "double" &&
    (!s.pending ||
      s.pending.type !== "double" ||
      !whole(offerDepth(s), 0, Math.log2(MAX_CUBE) - 1) ||
      s.pending.by !== (offerDepth(s) % 2 ? 1 - s.turn : s.turn) ||
      (rulesOf(s).immediateRedoubles !== -1 && offerDepth(s) > rulesOf(s).immediateRedoubles) ||
      (offerDepth(s) === 0 && ![null, s.turn].includes(s.cube?.owner)) ||
      (offerDepth(s) > 0 &&
        (s.matchLength ||
          s.cube?.owner !== 1 - s.turn ||
          s.cube?.value < 2 ** offerDepth(s))) ||
      !s.rules?.cube ||
      s.crawford ||
      s.cube?.value >= MAX_CUBE)
  )
    e.push("A cube response needs its original offer.");
  if (
    s.phase === "resign" &&
    (!s.pending ||
      s.pending.type !== "resign" ||
      s.pending.by !== s.turn ||
      !whole(s.pending.level, 1, 3) ||
      !["roll", "move"].includes(s.pending.phase))
  )
    e.push("Invalid resignation offer.");
  if (
    s.bar?.[0] &&
    s.bar?.[1] &&
    s.points?.slice(0, 6).every((n) => n >= 2) &&
    s.points?.slice(18).every((n) => n <= -2)
  )
    e.push("Both players cannot be closed out on the bar.");
  return e;
}
export function assertState(s) {
  const e = errors(s);
  if (e.length) throw new Error(e.join(" "));
  return s;
}
export const boardKey = (s) => [...s.points, ...s.bar, ...s.off].join(",");
export const positionKey = (s) =>
  JSON.stringify([
    boardKey(s),
    s.turn,
    s.dice,
    s.phase,
    s.cube,
    s.scores,
    s.matchLength,
    s.rules,
    s.crawford,
    s.crawfordPlayed,
    s.pending,
  ]);
export function pipCount(s, p) {
  return s.points.reduce(
    (n, v, i) => n + (v * sign(p) > 0 ? Math.abs(v) * distance(i, p) : 0),
    s.bar[p] * 25,
  );
}
export function stepsForDie(s, die, p = s.turn) {
  if (s.off[p] === 15) return [];
  const sg = sign(p);
  if (s.bar[p]) {
    const to = p === 0 ? 24 - die : die - 1;
    return s.points[to] * sg >= -1 ? [{ from: "bar", to, die }] : [];
  }
  const farthest = p === 0
    ? s.points.findLastIndex(n => n > 0)
    : s.points.findIndex(n => n < 0);
  const home = distance(farthest, p) <= 6;
  const steps = [];
  for (let from = 0; from < s.points.length; from++) {
    if (s.points[from] * sg <= 0) continue;
    const to = from - sg * die;
    if (to >= 0 && to < 24) {
      if (s.points[to] * sg >= -1) steps.push({ from, to, die });
    } else if (home && (distance(from, p) === die || from === farthest)) {
      steps.push({ from, to: "off", die });
    }
  }
  return steps;
}
export function applyStep(source, step, p = source.turn) {
  return moveChecker(clone(source), step, p);
}
function moveChecker(s, step, p) {
  const sg = sign(p);
  if (step.from === "bar") s.bar[p]--;
  else s.points[step.from] -= sg;
  if (step.to === "off") s.off[p]++;
  else {
    if (s.points[step.to] === -sg) {
      s.points[step.to] = 0;
      s.bar[1 - p]++;
    }
    s.points[step.to] += sg;
  }
  return s;
}
// Positions and saved local tables contain JSON records. Copy their arrays
// directly instead of paying structured-serialization cost on every branch or
// confirmation. Keep alias/cycle identity and independent writable snapshots.
export function cloneRecord(value, seen = new Map()) {
  if (!value || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return clone(value);
  const result = Array.isArray(value) ? [] : {};
  seen.set(value, result);
  for (const key of Object.keys(value)) {
    const copied = cloneRecord(value[key], seen);
    if (key === "__proto__") Object.defineProperty(result, key, {value:copied, enumerable:true, writable:true, configurable:true});
    else result[key] = copied;
  }
  return result;
}
const stepEqual = (a, b) =>
  a.from === b.from && a.to === b.to && a.die === b.die;
function enumeratePaths(s, distinctResults = false) {
  if (s.phase !== "move") return [];
  const dice = s.dice[0] === s.dice[1] ? Array(4).fill(s.dice[0]) : s.dice;
  const paths = [];
  // Two routes to the same partial board with the same dice left have exactly
  // the same completions. Solver callers need only the first route to each
  // result; interactive drafts still require every legal path. Keep remaining
  // dice in the key so maximum-use and higher-die checks retain their meaning.
  // Ordinary rolls only meet again at their final board, which legalTurns
  // already deduplicates. Avoid adding a per-node lookup to those short trees.
  const visited = distinctResults && dice.length === 4 ? new Set() : null;
  function walk(b, remaining, steps) {
    if (visited) {
      const key = `${remaining.join(",")}|${boardKey(b)}`;
      if (visited.has(key)) return;
      visited.add(key);
    }
    if (!remaining.length || b.off[s.turn] === 15) {
      paths.push({ steps, state: b });
      return;
    }
    let any = false;
    for (const d of new Set(remaining)) {
      const moves = stepsForDie(b, d);
      if (!moves.length) continue;
      any = true;
      const rest = [...remaining];
      rest.splice(rest.indexOf(d), 1);
      for (const step of moves) {
        walk(moveChecker(cloneRecord(b), step, b.turn), rest, [...steps, step]);
      }
    }
    if (!any) paths.push({ steps, state: b });
  }
  walk(s, dice, []);
  const max = Math.max(...paths.map((x) => x.steps.length));
  // A forced pass has no child board. Give its caller an independent snapshot.
  if (max === 0) return [{ steps: [], state: cloneRecord(s) }];
  let valid = paths.filter(
    (x) => x.steps.length === max || x.state.off[s.turn] === 15,
  );
  if (max === 1 && dice[0] !== dice[1]) {
    const high = Math.max(...valid.map((x) => x.steps[0].die));
    valid = valid.filter((x) => x.steps[0].die === high);
  }
  return valid;
}
export function legalPaths(s) {
  return enumeratePaths(s);
}
export function legalTurns(s) {
  const map = new Map();
  for (const path of enumeratePaths(s, true)) {
    const key = boardKey(path.state);
    if (!map.has(key)) map.set(key, { ...path, key });
  }
  return [...map.values()];
}
export function matchingPaths(paths, draft) {
  return paths.filter((x) =>
    draft.every((st, i) => x.steps[i] && stepEqual(st, x.steps[i])),
  );
}
export function nextSteps(paths, draft) {
  const seen = new Set();
  return matchingPaths(paths, draft).flatMap((x) => {
    const st = x.steps[draft.length];
    const k = JSON.stringify(st);
    if (!st || seen.has(k)) return [];
    seen.add(k);
    return [st];
  });
}
export function commitTurn(s, steps) {
  if (!Array.isArray(steps) || steps.length > 4)
    throw new Error("Invalid turn.");
  if (s.phase !== "move")
    throw new Error("Complete the legal turn using all playable dice.");
  // A legal sequence that consumes every die (or wins) is already maximal.
  // Validate it in O(number of steps), instead of expanding every alternate
  // double and copying hundreds of boards during Confirm and presolving.
  // Partial turns still need the exhaustive maximum-use / higher-die rule.
  const remaining = s.dice[0] === s.dice[1] ? Array(4).fill(s.dice[0]) : [...s.dice];
  const current = clone(s);
  for (const step of steps) {
    const index = remaining.indexOf(step?.die);
    if (index < 0 || !stepsForDie(current, step.die).some(legal => stepEqual(legal, step)))
      throw new Error("Complete the legal turn using all playable dice.");
    moveChecker(current, step, current.turn);
    remaining.splice(index, 1);
  }
  // Even a winning single-die turn must use the higher die when neither
  // ordering can use both. Doubles have no such tie-break.
  if (!remaining.length || (s.dice[0] === s.dice[1] && current.off[s.turn] === 15)) return current;
  const legal = legalPaths(s).some(
    (x) =>
      x.steps.length === steps.length &&
      steps.every((st, i) => stepEqual(st, x.steps[i])),
  );
  if (!legal)
    throw new Error("Complete the legal turn using all playable dice.");
  return current;
}
// Every possible roll is unplayable. This proves a checker pass, not a cube
// decision: the player may still double before choosing to skip the roll.
export function blockedBarRoll(s) {
  if (s.phase !== "roll" || s.pending || !s.bar[s.turn]) return false;
  const start = s.turn ? 0 : 18, opponent = s.turn ? 1 : -1;
  return s.points.slice(start, start + 6).every(n => n * opponent >= 2);
}
export function canDouble(s) {
  return (
    s.phase === "roll" &&
    s.rules.cube &&
    !s.crawford &&
    s.cube.value < MAX_CUBE &&
    (s.cube.owner === null || s.cube.owner === s.turn) &&
    (!s.matchLength || s.scores[s.turn] + s.cube.value < s.matchLength)
  );
}
export function winLevel(s, winner) {
  const loser = 1 - winner;
  if (s.off[loser] > 0) return 1;
  return s.bar[loser] ||
    s.points.some((v, i) => v * sign(loser) > 0 && distance(i, winner) <= 6)
    ? 3
    : 2;
}
function finish(s, winner, level, reason) {
  if (!s.matchLength && s.rules.jacoby && s.cube.owner === null) level = 1;
  const points = level * s.cube.value;
  s.scores[winner] = s.matchLength
    ? Math.min(s.matchLength, s.scores[winner] + points)
    : s.scores[winner] + points;
  s.result = {
    winner,
    level,
    points,
    reason,
    matchOver: !!s.matchLength && s.scores[winner] >= s.matchLength,
  };
  s.phase = "over";
  s.dice = [];
  s.pending = null;
  return s;
}
export function transition(source, action, actor = source.turn) {
  assertState(source);
  const s = clone(source);
  if (action.type !== "next" && actor !== decisionPlayer(s))
    throw new Error("It is not your turn.");
  switch (action.type) {
    case "finish-race": {
      const certain = certainBearoff(source);
      if (!certain) throw new Error("The bearoff result is not certain.");
      finish(s, certain.winner, certain.level, "certain bearoff");
      break;
    }
    case "opening": {
      if (s.phase !== "opening")
        throw new Error("The opening roll is already committed.");
      checkDice(action.dice);
      const [a, b] = action.dice;
      if (
        a === b &&
        !s.matchLength &&
        s.rules.cube &&
        (rulesOf(s).automaticDoubles === -1 || s.cube.value < 2 ** rulesOf(s).automaticDoubles)
      ) {
        if (s.cube.value >= MAX_CUBE) throw new Error("The engine’s numeric cube limit has been reached. Start a new session to continue.");
        s.cube.value *= 2;
      }
      if (a !== b) {
        s.turn = a > b ? 0 : 1;
        s.dice = [a, b];
        s.phase = "move";
      }
      break;
    }
    case "skip-roll":
      if (!blockedBarRoll(s) || action.dice !== undefined)
        throw new Error("Only a fully closed-out player may pass without rolling.");
      s.turn = 1 - s.turn;
      s.dice = [];
      break;
    case "roll":
      if (s.phase !== "roll") throw new Error("Dice cannot be rolled now.");
      checkDice(action.dice);
      s.dice = [...action.dice];
      s.phase = "move";
      break;
    case "practice-roll":
      if (!["roll", "move"].includes(s.phase))
        throw new Error("Practice dice need a checker turn.");
      checkDice(action.dice);
      s.dice = [...action.dice];
      s.phase = "move";
      break;
    case "move": {
      if (s.phase !== "move") throw new Error("Roll before moving.");
      const b = commitTurn(s, action.steps);
      Object.assign(s, { points: b.points, bar: b.bar, off: b.off });
      if (s.off[s.turn] === 15)
        finish(s, s.turn, winLevel(s, s.turn), "bearoff");
      else {
        s.turn = 1 - s.turn;
        s.phase = "roll";
        s.dice = [];
      }
      break;
    }
    case "double":
      if (!canDouble(s))
        throw new Error("The cube is unavailable at this decision.");
      s.pending = { type: "double", by: s.turn };
      s.phase = "double";
      break;
    case "take":
      if (s.phase !== "double") throw new Error("No cube offer to accept.");
      s.cube = {
        value: s.cube.value * 2,
        owner: offerDepth(s) ? s.cube.owner : actor,
      };
      s.phase = "roll";
      s.pending = null;
      break;
    case "pass":
      if (s.phase !== "double") throw new Error("No cube offer to pass.");
      finish(s, s.pending.by, 1, "cube pass");
      break;
    case "beaver":
    case "raccoon":
      if (
        !canImmediateRedouble(s) ||
        action.type !== immediateRedoubleAction(s)
      )
        throw new Error(
          "That immediate redouble is not available under this game's rules.",
        );
      s.cube = {
        value: s.cube.value * 2,
        owner: offerDepth(s) ? s.cube.owner : actor,
      };
      s.pending = { type: "double", by: actor, depth: offerDepth(s) + 1 };
      break;
    case "resign":
      if (
        !["roll", "move"].includes(s.phase) ||
        ![1, 2, 3].includes(action.level) ||
        (s.off[s.turn] > 0 && action.level > 1) ||
        (s.rules.jacoby && s.cube.owner === null && action.level > 1)
      )
        throw new Error(
          "Only a single may be conceded after bearing off or before the cube is turned under Jacoby.",
        );
      s.pending = {
        type: "resign",
        by: s.turn,
        level: action.level,
        phase: s.phase,
      };
      s.phase = "resign";
      break;
    case "accept":
      if (s.phase !== "resign")
        throw new Error("No resignation to accept.");
      finish(s, actor, s.pending.level, "resignation");
      break;
    case "reject":
      if (s.phase !== "resign")
        throw new Error("No resignation to reject.");
      s.phase = s.pending.phase;
      s.pending = null;
      break;
    case "next": {
      if (s.phase !== "over" || s.result?.matchOver)
        throw new Error("This match cannot advance.");
      const played = s.crawfordPlayed || s.crawford;
      return initialState({
        scores: [...s.scores],
        matchLength: s.matchLength,
        rules: clone(s.rules),
        crawford:
          !!s.matchLength &&
          !played &&
          s.scores.includes(s.matchLength - 1),
        crawfordPlayed: played,
        gameNumber: s.gameNumber + 1,
        sequence: s.sequence + 1,
      });
    }
    default:
      throw new Error("Unknown action.");
  }
  s.sequence++;
  return assertState(s);
}
function checkDice(d) {
  if (
    !Array.isArray(d) ||
    d.length !== 2 ||
    d.some((n) => !Number.isInteger(n) || n < 1 || n > 6)
  )
    throw new Error("Two valid committed dice are required.");
}
export function cryptoDice(random = crypto) {
  const die = () => {
    const b = new Uint8Array(1);
    do {
      random.getRandomValues(b);
    } while (b[0] >= 252);
    return (b[0] % 6) + 1;
  };
  return [die(), die()];
}
export function seededDice(seed = 1) {
  let n = seed >>> 0;
  return () => {
    const d = () => {
      n = (Math.imul(1664525, n) + 1013904223) >>> 0;
      return 1 + Math.floor((n / 4294967296) * 6);
    };
    return [d(), d()];
  };
}
export function notation(steps, player = 0) {
  return steps.length
    ? steps
        .map(
          (st) =>
            `${st.from === "bar" ? "bar" : distance(st.from, player)}/${st.to === "off" ? "off" : distance(st.to, player)}`,
        )
        .join(" ")
    : "Pass — no legal move";
}
export function replay(initial, events) {
  let s = assertState(clone(initial));
  if (!Array.isArray(events) || events.length > 10000)
    throw new Error("Match history is too large.");
  return events.reduce(
    (states, e) => {
      s = transition(s, e.action, e.actor);
      states.push(s);
      return states;
    },
    [s],
  );
}
