const assert = require("node:assert/strict");

const Core = require("../../fantasyland-core.js");
const Game = require("../game.js");

function placementForAction(state) {
  const action = state.actionQueue[state.actionIndex];
  const player = state.players.find((entry) => entry.id === state.activePlayerId);
  const draw = player.draw.slice();
  const rowsByRound = action.round === 0
    ? ["top", "top", "top", "middle", "middle"]
    : action.round === 1
      ? ["middle", "middle"]
      : action.round === 2
        ? ["middle", "bottom"]
        : ["bottom", "bottom"];
  return {
    placements: rowsByRound.map((row, index) => ({ cardId: draw[index], row })),
    discards: draw.slice(rowsByRound.length),
  };
}

function playNaturalHand(state) {
  let next = state;
  while (next.phase === "placement") {
    const player = next.players.find((p) => p.id === next.activePlayerId);
    next = Game.submitPlacement(next, Game.ownerId(player), placementForAction(next));
  }
  return next;
}

{
  let state = Game.createGame([
    { id: "a", name: "Ada" },
    { id: "b", name: "Ben" },
  ], { variant: "high" }, "cadence");
  assert.equal(state.phase, "placement");
  assert.equal(state.actionQueue.length, 10, "two natural players take five turns each");
  assert.equal(state.players.find((player) => player.id === state.activePlayerId).draw.length, 5);

  const firstPlayer = state.activePlayerId;
  state = Game.submitPlacement(state, firstPlayer, placementForAction(state));
  assert.notEqual(state.activePlayerId, firstPlayer);
  assert.equal(state.players.find((player) => player.id === state.activePlayerId).draw.length, 5);
  state = Game.submitPlacement(state, state.activePlayerId, placementForAction(state));
  assert.equal(state.activePlayerId, firstPlayer);
  assert.equal(state.players.find((player) => player.id === state.activePlayerId).draw.length, 3);

  state = playNaturalHand(state);
  assert.equal(state.phase, "showdown");
  assert.equal(state.ledger.length, 1);
  state.players.forEach((player) => {
    assert.deepEqual(Object.fromEntries(Object.entries(player.board).map(([row, cards]) => [row, cards.length])), {
      top: 3,
      middle: 5,
      bottom: 5,
    });
    assert.equal(player.discards.length, 4);
    assert.ok(Number.isFinite(player.score));
    assert.ok(Number.isFinite(player.evaluation.points));
  });
}

{
  const state = Game.createGame([
    { id: "a", name: "Ada" },
    { id: "b", name: "Ben" },
  ], { variant: "high" }, "validation");
  const draw = state.players.find((player) => player.id === state.activePlayerId).draw;
  assert.throws(() => Game.submitPlacement(state, state.activePlayerId, {
    placements: draw.slice(0, 5).map((cardId) => ({ cardId, row: "top" })),
    discards: [],
  }), /Top is full/);
  assert.throws(() => Game.submitPlacement(state, state.activePlayerId, {
    placements: draw.slice(0, 4).map((cardId) => ({ cardId, row: "bottom" })),
    discards: [],
  }), /Set 5 cards/);
}

{
  const full = Game.createGame([
    { id: "a", name: "Ada" },
    { id: "b", name: "Ben" },
  ], { variant: "high" }, "privacy");
  const activeId = full.activePlayerId;
  const otherId = activeId === "a" ? "b" : "a";
  const otherView = Game.filterStateForPlayer(full, otherId);
  assert.equal("deck" in otherView, false);
  assert.ok(otherView.players.find((player) => player.id === activeId).draw.every((card) => card === "BACK"));
  const ownView = Game.filterStateForPlayer(full, activeId);
  assert.ok(ownView.players.find((player) => player.id === activeId).draw.every((card) => card !== "BACK"));
}

{
  const player = {
    inFantasyland: false,
    fantasyQueue: 0,
    nextFantasyCards: 14,
    evaluation: {
      legal: true,
      rowEvals: {
        top: { category: Core.CATEGORY.PAIR, mainRank: 13 },
        middle: { cribbagePoints: 0 },
        bottom: { category: Core.CATEGORY.HIGH },
      },
    },
  };
  Game.awardFantasyland(Game.normalizeSettings({ variant: "high", progressive: true }), player);
  assert.equal(player.fantasyQueue, 1);
  assert.equal(player.nextFantasyCards, 15, "progressive high awards 15 cards for kings");
}

{
  const player = {
    inFantasyland: false,
    fantasyQueue: 0,
    nextFantasyCards: 17,
    evaluation: {
      legal: true,
      rowEvals: {
        top: { wheel: true },
        middle: { wheel: true },
        bottom: { category: Core.CATEGORY.FLUSH },
      },
    },
  };
  Game.awardFantasyland(Game.normalizeSettings({ variant: "bdp", fantasyMode: "stack" }), player);
  assert.equal(player.fantasyQueue, 3, "BDP Natural triggers stack independently");
  assert.equal(player.nextFantasyCards, 17);
}

{
  const player = {
    inFantasyland: false,
    fantasyQueue: 0,
    nextFantasyCards: 14,
    evaluation: {
      legal: true,
      rowEvals: {
        top: { category: Core.CATEGORY.HIGH },
        middle: { cribbagePoints: 24 },
        bottom: { category: Core.CATEGORY.HIGH },
      },
    },
  };
  Game.awardFantasyland(Game.normalizeSettings({ variant: "cribbage", fantasyMode: "super" }), player);
  assert.equal(player.fantasyQueue, 1);
  assert.equal(player.nextFantasyCards, 15, "24 cribbage points earns an extra Fantasyland card");
}

{
  // Cribbage natural entry: KK+ on top, a 20+ middle and a 24+ middle are one
  // award each. Boards are scored through the same path as a settled hand.
  const table = Game.createGame([{ id: "a", name: "Ada" }, { id: "b", name: "Ben" }], { variant: "cribbage" }, "cribbage-entry");
  assert.equal(table.settings.fantasyMode, "super", "Cribbage defaults to Super Fantasyland");
  const tripNines = ["9s", "9h", "9d", "3h", "4d"];
  const elevenPoints = ["Ac", "Kc", "Qc", "Tc", "5c"];
  const twentyPoints = ["5s", "5h", "5d", "5c", "Ah"];
  const twentyFourPoints = ["Js", "Jh", "5s", "5h", "5d"];
  const award = (board, fantasyMode, inFantasyland = false, extra = {}) => {
    const player = {
      inFantasyland,
      currentFantasyCards: inFantasyland ? 14 : 0,
      fantasyQueue: 0,
      nextFantasyCards: 14,
      evaluation: Game.previewBoard({ ...table, settings: { ...table.settings, ...extra } }, board),
    };
    Game.awardFantasyland(Game.normalizeSettings({ variant: "cribbage", fantasyMode, ...extra }), player);
    return player;
  };
  [
    // label, top, middle, bottom, awards
    ["KK top", ["Ks", "Kh", "2d"], elevenPoints, tripNines, 1],
    ["AA top", ["As", "Ah", "2d"], elevenPoints, tripNines, 1],
    ["222 top", ["2s", "2h", "2d"], elevenPoints, tripNines, 1],
    ["QQ top", ["Qs", "Qh", "2d"], elevenPoints, tripNines, 0],
    ["20-point middle", ["Ks", "Qh", "2d"], twentyPoints, tripNines, 1],
    ["24-point middle", ["Ks", "Qh", "2d"], twentyFourPoints, tripNines, 2],
    ["KK top with a 20-point middle", ["Ks", "Kh", "2d"], twentyPoints, tripNines, 2],
    ["KK top with a 24-point middle", ["Ks", "Kh", "2d"], twentyFourPoints, tripNines, 3],
    ["bottom quads", ["Ks", "Qh", "2d"], elevenPoints, ["9s", "9h", "9d", "9c", "4d"], 0],
    ["fouled KK top over a pair", ["Ks", "Kh", "2d"], twentyFourPoints, ["9s", "9h", "8d", "3h", "4d"], 0],
    ["fouled KK top over a ten-point middle", ["Ks", "Kh", "2d"], ["Ac", "Kc", "Qc", "Jc", "Tc"], tripNines, 0],
  ].forEach(([label, top, middle, bottom, awards]) => {
    const board = { top, middle, bottom };
    const superHand = award(board, "super");
    assert.equal(superHand.fantasyQueue, awards ? 1 : 0, label + ": Super Fantasyland entry");
    assert.equal(superHand.nextFantasyCards, awards ? 13 + awards : 14, label + ": Super Fantasyland cards");
    const stacked = award(board, "stack");
    assert.equal(stacked.fantasyQueue, awards, label + ": stacked Fantasyland hands");
    assert.equal(stacked.nextFantasyCards, 14, label + ": stacked hands use 14 cards");
    const single = award(board, "none");
    assert.equal(single.fantasyQueue, awards ? 1 : 0, label + ": single Fantasyland entry");
    assert.equal(single.nextFantasyCards, 14, label + ": single Fantasyland uses 14 cards");
  });

  // In Fantasyland nothing changes: KK or AA on top does not repeat.
  for (const mode of ["super", "stack", "none"]) {
    assert.equal(award({ top: ["Ks", "Kh", "2d"], middle: elevenPoints, bottom: tripNines }, mode, true).fantasyQueue, 0, "KK top does not repeat (" + mode + ")");
    assert.equal(award({ top: ["As", "Ah", "2d"], middle: twentyPoints, bottom: tripNines }, mode, true).fantasyQueue, 0, "AA top with 20 points does not repeat (" + mode + ")");
  }
  const kingsRepeat = award({ top: ["Ks", "Kh", "2d"], middle: twentyFourPoints, bottom: tripNines }, "super", true);
  assert.equal(kingsRepeat.fantasyQueue, 1);
  assert.equal(kingsRepeat.nextFantasyCards, 14, "KK top adds nothing to a 24-point repeat");
  const tripsRepeat = award({ top: ["2s", "2h", "2d"], middle: elevenPoints, bottom: tripNines }, "super", true);
  assert.equal(tripsRepeat.fantasyQueue, 1, "trips on top repeat");
  assert.equal(tripsRepeat.nextFantasyCards, 14);
  const lowTripsJacksPlus = award({ top: ["2s", "2h", "2d"], middle: elevenPoints, bottom: tripNines }, "super", true, { topRepeatJacksPlus: true });
  assert.equal(lowTripsJacksPlus.fantasyQueue, 0, "the JJJ+ option still excludes low trips from repeating");
  const lowTripsNatural = award({ top: ["2s", "2h", "2d"], middle: elevenPoints, bottom: tripNines }, "super", false, { topRepeatJacksPlus: true });
  assert.equal(lowTripsNatural.fantasyQueue, 1, "the JJJ+ option only restricts repeats, not natural entry");
  const allThree = { top: ["2s", "2h", "2d"], middle: twentyFourPoints, bottom: ["9s", "9h", "9d", "9c", "4d"] };
  assert.equal(award(allThree, "super", true).nextFantasyCards, 16, "three repeat awards give 16 cards in Super");
  assert.equal(award(allThree, "stack", true).fantasyQueue, 3, "three repeat awards stack three hands");
}

console.log("OFC play game tests passed.");

const people = [{ id: "a", name: "Ada" }, { id: "b", name: "Ben" }];

{
  assert.equal(Game.normalizeSettings().fantasyMode, "none");
  assert.equal(Game.normalizeSettings().progressive, false);
  assert.equal(Game.normalizeSettings({ variant: "high", ultimate: true }).ultimate, false);
  assert.equal(Game.normalizeSettings({ variant: "progressive", ultimate: true }).ultimate, true);
  assert.equal(Game.normalizeSettings({ variant: "low" }).fantasyMode, "super");
  assert.throws(() => Game.normalizeSettings({ variant: "dealerschoice", dealerChoices: [] }), /Enable at least one/);
  for (const mode of ["none", "super", "stack"]) {
    const p = { inFantasyland: true, fantasyQueue: 0, currentFantasyCards: 17, evaluation: { legal: true, repeatMask: 5 } };
    Game.awardFantasyland(Game.normalizeSettings({ fantasyMode: mode }), p);
    assert.equal(p.nextFantasyCards, mode === "super" ? 15 : 14);
    assert.equal(p.fantasyQueue, mode === "stack" ? 2 : 1);
  }
  for (const ultimate of [true, false]) {
    const p = { inFantasyland: true, fantasyQueue: 0, currentFantasyCards: 17, evaluation: { legal: true, repeatMask: 5 } };
    Game.awardFantasyland(Game.normalizeSettings({ variant: "progressive", ultimate }), p);
    assert.equal(p.nextFantasyCards, ultimate ? 17 : 14);
  }
}

{
  let state = Game.createGame(people, { variant: "dealerschoice", dealerChoices: ["low", "progressive"] }, "dealer");
  assert.equal(state.phase, "choose-variant");
  assert.equal(state.deck.length, 42);
  assert.ok(state.players.every((p) => p.draw.length === 5));
  const original = state.players.map((p) => p.draw.slice());
  assert.throws(() => Game.chooseVariant(state, "b", "low"), /Only BTN/);
  assert.throws(() => Game.chooseVariant(state, "a", "cribbage"), /not enabled/);
  assert.throws(() => Game.submitPlacement(state, "a", {}), /not accepting/);
  state = Game.chooseVariant(state, "a", "progressive");
  assert.equal(Game.scoringVariant(state), "high");
  assert.equal(state.phase, "placement");
  assert.deepEqual(state.players.map((p) => p.draw), original, "choosing does not redeal or consume extra cards");
  assert.throws(() => Game.chooseVariant(state, "a", "low"), /already chosen/);
  state = playNaturalHand(state);
  assert.equal(state.ledger[0].variant, "progressive");
  state = Game.startHand(state);
  assert.equal(state.phase, "choose-variant");
  assert.equal(state.buttonIndex, 1);
}

{
  let state = Game.createGame(people, { seats: "2btn" }, "double-button");
  assert.equal(state.settings.seats, 2);
  assert.equal(state.players.length, 3);
  assert.deepEqual(state.actionQueue.slice(0, 6).map((a) => a.playerId), ["b", "a", "a:second", "b", "a", "a:second"]);
  state = Game.submitPlacement(state, "b", placementForAction(state));
  assert.equal(state.players[2].draw.length, 0, "second hand draw is not dealt until its turn");
  assert.throws(() => Game.submitPlacement(state, "b", placementForAction(state)), /Wait for your turn/);
  state = Game.submitPlacement(state, "a", placementForAction(state));
  assert.equal(state.activePlayerId, "a:second");
  const view = Game.filterStateForPlayer(state, "a");
  assert.equal(view.players[2].draw.length, 5);
  assert.ok(view.players[2].draw.every((id) => id !== "BACK"));
  assert.throws(() => Game.submitPlacement(state, "a:second", placementForAction(state)), /Wait for your turn/);
  state = Game.submitPlacement(state, "a", placementForAction(state));
  state = playNaturalHand(state);
  assert.equal(state.handResult.pairResults.length, 2, "owned boards never score against each other");
  assert.equal(state.players[0].score + state.players[1].score, 0);
  assert.equal(state.players[2].score, 0);
  assert.deepEqual(Object.keys(state.ledger[0].deltas), ["a", "b"]);
  const placed = state.players.flatMap((p) => Object.values(p.board).flat().concat(p.discards));
  assert.equal(new Set(placed).size, 51, "three natural boards use distinct cards");
  state.players[2].fantasyQueue = 1;
  state.players[2].nextFantasyCards = 16;
  state = Game.startHand(state);
  assert.equal(state.players[2].ownerId, "b");
  assert.equal(state.extraHands.a.fantasyQueue, 1, "extra-hand FL stays with its owner");
  state.players.forEach((p) => { p.fantasyQueue = 0; });
  state = Game.startHand(state);
  assert.equal(state.players[2].ownerId, "a");
  assert.equal(state.players[2].inFantasyland, true);
  assert.equal(state.players[2].currentFantasyCards, 16);
  assert.deepEqual(state.actionQueue.slice(0, 3).map((a) => a.playerId), ["b", "a", "a:second"], "a fantasy extra hand still follows BTN's first hand");
}

{
  let state = Game.createGame(people, { seats: "2btn", variant: "dealerschoice" }, "private-choice");
  const view = Game.filterStateForPlayer(state, "a");
  assert.ok(view.players[0].draw.every((id) => id !== "BACK"));
  assert.ok(view.players[2].draw.every((id) => id === "BACK"), "BTN cannot preview second hand while choosing");
  assert.equal("seed" in view, false);
  assert.equal("extraHands" in view, false);
  state = Game.chooseVariant(state, "a", "high");
  state = Game.submitPlacement(state, "b", placementForAction(state));
  assert.ok(Game.filterStateForPlayer(state, "a").players[2].draw.every((id) => id === "BACK"));
  state = Game.submitPlacement(state, "a", placementForAction(state));
  assert.ok(Game.filterStateForPlayer(state, "a").players[2].draw.every((id) => id !== "BACK"));
  state = playNaturalHand(state);
  assert.equal(state.phase, "showdown");
}

for (const variant of Game.VARIANTS.filter((v) => v !== "dealerschoice")) {
  const players = [...people, { id: "c", name: "Cal" }];
  const state = playNaturalHand(Game.createGame(players, { seats: 3, variant }, "all-variants"));
  assert.equal(state.phase, "showdown");
  assert.equal(state.players.reduce((sum, p) => sum + p.score, 0), 0, variant + " is zero-sum");
  assert.ok(state.players.every((p) => Number.isFinite(p.score)));
}
console.log("Dealer's Choice, Progressive, multiple FL, and 2 on BTN tests passed.");

{
  let state = Game.createGame(people, {}, "auto-discard-history");
  while (state.phase === "placement") {
    const p = state.players.find((p) => p.id === state.activePlayerId);
    const payload = placementForAction(state);
    delete payload.discards;
    state = Game.submitPlacement(state, Game.ownerId(p), payload);
  }
  for (const p of state.players) {
    assert.equal(p.discards.length, 4);
    assert.deepEqual(p.discardHistory.map((e) => e.set), [2, 3, 4, 5]);
    assert.equal(Object.keys(p.placedAt).length, 13);
    assert.equal(Object.values(p.placedAt).filter((n) => n === 1).length, 5);
    assert.equal(p.lastSet, 5);
  }
  assert.equal(state.ledger[0].boards.length, 2);
  const own = Game.filterStateForPlayer(state, "a");
  assert.ok(own.ledger[0].boards.find((p) => p.id === "b").discards.every((id) => id === "BACK"));
  assert.ok(own.ledger[0].boards.find((p) => p.id === "a").discards.every((id) => id !== "BACK"));
  assert.ok(own.players.find((p) => p.id === "b").discardHistory.every((e) => e.cards.every((id) => id === "BACK")));
  const preview = Game.previewBoard(state, { top: ["Qs", "Qh"], middle: ["7s", "7h", "JK1"], bottom: ["Ts", "Th", "Td", "Tc"] });
  assert.equal(preview.rowEvals.top.points, 7);
  assert.equal(preview.rowEvals.middle.points, 2);
  assert.equal(preview.rowEvals.bottom.points, 10);
  assert.equal(preview.previewPoints, 19);
  assert.ok(/^7/.test(preview.assignments.JK1));
}
console.log("Auto discards, private history, set provenance, and live royalty tests passed.");

{
  // The host can auto-set a seat that left mid-hand; the hand still settles.
  let state = Game.createGame(people, {}, "auto-set");
  const first = state.players.find((p) => p.id === state.activePlayerId);
  const payload = Game.autoPlacement(state);
  assert.equal(payload.placements.length, 5);
  assert.ok(payload.placements.every((p) => p.row === "bottom"));
  state = Game.autoSetActive(state);
  assert.equal(first.board.bottom.length, 0, "the source state is not mutated");
  assert.equal(state.players.find((p) => p.id === first.id).board.bottom.length, 5);
  while (state.phase === "placement") state = Game.autoSetActive(state);
  assert.equal(state.phase, "showdown");
  assert.equal(state.ledger.length, 1);
  let choice = Game.createGame(people, { variant: "dealerschoice", dealerChoices: ["low", "high"] }, "auto-choice");
  assert.equal(choice.phase, "choose-variant");
  choice = Game.autoSetActive(choice);
  assert.equal(choice.phase, "placement");
  assert.equal(choice.handVariant, "low");
}
console.log("Auto-set recovery tests passed.");
