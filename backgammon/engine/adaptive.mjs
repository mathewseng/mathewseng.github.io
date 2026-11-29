// SPDX-License-Identifier: GPL-3.0-or-later
import { chooseSearchDecision, leadInfo, SEARCH_POLICY_VERSION, SEARCH_LIMITS } from './search-policy.mjs';
export const ADAPTIVE_SEARCH = Object.freeze({
  version: SEARCH_POLICY_VERSION,
  ...SEARCH_LIMITS,
  presets: Object.freeze(["quick", "standard", "deep", "expert", "research"]),
});
// Broad 0-ply screening before automatic 1/2-ply searches. Keep sixteen even
// outside the window, up to twenty-four within it, plus the user's actual move.
// Fixed Quick/Standard/Deep remain exhaustive over legal resulting boards.
export const ADAPTIVE_ROOT = Object.freeze({ plies: 0, minimum: 16, maximum: 24, threshold: 0.16 });

// Publish whole evaluations, always completing at least three plies. Deeper
// stages are gated by estimated cost/stability, not an elapsed-time cutoff.
function* searchRequests(state, submitted, now = () => performance.now(), readyOnly = () => false) {
  const start = now(), levels = [], evaluations = [];
  let result;
  for (const preset of ADAPTIVE_SEARCH.presets) {
    // On a live decision the 1-ply winner is already inside the 0-ply
    // shortlist used at 2 ply. Cube searches have no shortlist at all.
    // Keep the instant reading and the exact search that chooses the action.
    if (readyOnly() && (preset === 'standard' || (preset === 'deep' && state.phase !== 'move'))) continue;
    const previous = evaluations.at(-1), began = now();
    const evaluation = yield { preset, options: {
      automatic: true,
      retainKeys: previous?.candidates?.length ? [previous.candidates[0].key] : [],
    } };
    const stageMs = now() - began;
    const completed = { ...evaluation, stageMs,
      settings: { ...evaluation.settings, searchPolicy: SEARCH_POLICY_VERSION, ...SEARCH_LIMITS } };
    evaluations.push(completed);
    levels.push({ preset, plies: completed.settings.plies, elapsedMs: stageMs });
    const elapsedMs = now() - start;
    const decision = completed.settings.plies < ADAPTIVE_SEARCH.minimumPlies
      ? { reason: 'searching', lead: null, forecast: null }
      : chooseSearchDecision(state, evaluations, submitted);
    const reason = levels.length === ADAPTIVE_SEARCH.presets.length ? 'maximum-depth'
      : decision.reason;
    result = {
      ...completed,
      elapsedMs,
      budget: { ...SEARCH_LIMITS, levels: [...levels], reason,
        policy: SEARCH_POLICY_VERSION, lead: leadInfo(completed, previous), forecast: decision.forecast },
    };
    yield { result };
    if (reason !== 'searching') break;
  }
  return result;
}

export function* adaptiveStages(evaluator, state, kind, submitted, now) {
  const requests = searchRequests(state, submitted, now);
  let step = requests.next();
  while (!step.done) {
    const {preset, options} = step.value;
    const evaluation = evaluator.analyze(state, preset, kind, submitted, options);
    step = requests.next(evaluation);
    yield step.value.result;
    step = requests.next();
  }
  return step.value;
}

export function runAdaptive(evaluator, state, kind, submitted, publish, now) {
  let result;
  for (result of adaptiveStages(evaluator, state, kind, submitted, now)) publish(result);
  return result;
}

// Yield to worker messages between complete depths. A live decision can stop
// at the minimum depth without reloading the WASM instance and its warm cache.
export async function runAdaptiveAsync(evaluator, state, kind, submitted, publish,
  readyOnly = () => false, yieldStage = () => new Promise(resolve => setTimeout(resolve, 0))) {
  const requests = searchRequests(state, submitted, undefined, readyOnly);
  let step = requests.next(), result;
  while (!step.done) {
    const {preset, options} = step.value;
    const evaluation = evaluator.analyzeAsync
      ? await evaluator.analyzeAsync(state, preset, kind, submitted, options, yieldStage)
      : evaluator.analyze(state, preset, kind, submitted, options);
    step = requests.next(evaluation);
    result = step.value.result;
    publish(result);
    await yieldStage();
    if (readyOnly() && result.settings.plies >= ADAPTIVE_SEARCH.minimumPlies) {
      return {...result, budget:{...result.budget, reason:'ready-to-play'}};
    }
    step = requests.next();
  }
  return result;
}
