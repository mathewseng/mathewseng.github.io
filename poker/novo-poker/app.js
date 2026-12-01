import { tables, exchangeFee } from './tables.mjs';
import {
  code,
  face,
  names,
  betOdds,
  expressTable,
  parseCards,
  playerValue,
  score,
  handName,
  qualifying,
  actionLabel,
  exchangeCards,
  express,
} from './engine.mjs';
import {
  act,
  deal,
  dealerBonusNet,
  publicSpot,
  dealerChoices,
  blankStats,
  record,
  phaseNames,
  outcomes,
} from './round.mjs';

const $ = (id) => document.getElementById(id);
const money = (x, digits = 2) => (x > 0 ? '+' : '') + x.toFixed(digits);
const number = (n) => n.toLocaleString('en-US');
const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const table = (heads, rows, cls = '') =>
  `<table class="${cls}"><thead><tr>${heads.map((x) => '<th scope="col">' + x + '</th>').join('')}</tr></thead><tbody>${rows.map((r) => '<tr>' + r.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('')}</tbody></table>`;
const workers = {};
function cancel(channel) {
  workers[channel]?.terminate();
  delete workers[channel];
}
function solve(channel, spot, onResult, onProgress, onError) {
  cancel(channel);
  const worker = (workers[channel] = new Worker(new URL('./worker.mjs', import.meta.url), {
    type: 'module',
  }));
  const fail = (message) => {
    cancel(channel);
    onError(message);
  };
  worker.onerror = () => fail('Analysis failed to load. Try again.');
  worker.onmessage = ({ data }) => {
    if (workers[channel] !== worker) return;
    if (data.error) return fail(data.error);
    if (data.result) {
      cancel(channel);
      onResult(data.result);
    } else onProgress(data.progress);
  };
  worker.postMessage(spot);
}

function label(id, hand) {
  if (typeof id === 'string' && id.startsWith('insurance-')) {
    const n = Number(id.slice(10));
    return n ? 'Insure ' + n : 'Skip insurance';
  }
  return actionLabel(id, hand);
}
function comparison(result, hand, chosen) {
  const best = result.rows[0];
  const action = result.rows.find((r) => r.id === chosen);
  const row = (r) => [
    escape(label(r.id, hand)) + (r.id === chosen ? ' ✓' : ''),
    '<span class="num">' + money(r.ev, 3) + '</span>',
    r.exact !== false ? 'Exact' : r.se === 0 ? 'Sampled' : '±' + (1.96 * r.se).toFixed(3),
  ];
  const all = result.rows.map(row);
  const estimated = result.rows.some((r) => r.exact === false);
  const delta = action
    ? `<p>You chose <strong>${escape(label(chosen, hand))}</strong> · ${money(action.ev, 3)} EV · ${(best.ev - action.ev).toFixed(3)} below the top action.</p>`
    : '';
  const bestLabel =
    best.id === 'instant' ? 'Automatic payout' : estimated ? 'Highest estimated EV' : 'Highest EV';
  return `<p>${bestLabel}</p><p class="lead">${escape(label(best.id, hand))} <b>${money(best.ev, 3)}</b></p>${delta}
  ${table(['Action', 'Net EV', 'Precision'], all.slice(0, 5), 'ev-table')}
  ${all.length > 5 ? `<details><summary>All ${all.length} actions</summary>${table(['Action', 'Net EV', 'Precision'], all, 'ev-table')}</details>` : ''}
  <p>${estimated ? number(result.samples) + ' samples per draw action. ± is an approximate 95% sampling margin. Close actions can change order. ' : ''}
  ${result.completions ? number(result.completions) + ' possible dealer hands · ' + (100 * result.q).toFixed(2) + '% fail to qualify.' : ''}</p>`;
}

const storage = 'novo-poker.trainer.v1';
let casino = tables.prague;
try {
  casino = tables[localStorage.getItem(storage + '.table')] || casino;
} catch {}
const fromUrl = new URLSearchParams(location.search).get('table');
if (Object.hasOwn(tables, fromUrl)) casino = tables[fromUrl];
const statsKey = () => storage + '.' + casino.id;
function loadStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(statsKey()));
    if (saved && Number.isSafeInteger(saved.hands) && Object.keys(blankStats()).every((k) => k in saved))
      return saved;
  } catch {}
  return blankStats();
}
let stats = loadStats();
const suspended = new Map();
let game, result, reviews, reviewIndex, shown, selected, failure, savedHand;
function newHand(dealerBet = false) {
  game = deal(undefined, casino.id, dealerBet);
  reviews = [];
  savedHand = false;
  prepare();
}
function saveHand() {
  if (savedHand) return;
  savedHand = true;
  record(stats, game);
  try {
    localStorage.setItem(statsKey(), JSON.stringify(stats));
  } catch {}
}
function prepare() {
  result = null;
  selected = 0;
  shown = false;
  failure = '';
  reviewIndex = reviews.length - 1;
  cancel('trainer');
  if (game.phase === 'done') {
    saveHand();
    if (!reviews.length) {
      reviews.push({
        hand: [...game.hand],
        phase: 'opening',
        result: { rows: [{ id: 'instant', ev: game.net, se: 0 }] },
        id: 'instant',
      });
      reviewIndex = 0;
    }
  } else if (game.phase === 'dealer') result = dealerChoices(game);
  else
    solve(
      'trainer',
      { ...publicSpot(game), samples: 2048 },
      (r) => {
        result = r;
        renderGame();
      },
      () => {},
      (msg) => {
        failure = msg;
        renderGame();
      },
    );
  renderGame();
}
function decide(id) {
  if (!result || game.phase === 'done') return;
  reviews.push({ phase: game.phase, hand: [...game.hand], result, id });
  act(game, id);
  prepare();
}
function renderAnalysis() {
  const target = $('trainer-analysis');
  const reviewing = reviewIndex >= 0 && reviewIndex < reviews.length;
  const options = reviews
    .map(
      (v, i) =>
        `<option value="${i}" ${reviewIndex === i ? 'selected' : ''}>${phaseNames[v.phase]} · ${escape(label(v.id, v.hand))}</option>`,
    )
    .join('');
  const chooser = reviews.length
    ? `<label>Review decision<select id="review">${options}${game.phase !== 'done' ? `<option value="-1" ${reviewing ? '' : 'selected'}>Current decision</option>` : ''}</select></label>`
    : '';
  if (reviewing) {
    const v = reviews[reviewIndex];
    target.innerHTML = chooser + comparison(v.result, v.hand, v.id);
    if (game.phase !== 'done')
      target.innerHTML += '<button class="btn btn--ghost" id="current-ev">Show current EVs</button>';
  } else if (shown && result) target.innerHTML = chooser + comparison(result, game.hand);
  else
    target.innerHTML =
      chooser +
      `<p>Choose an action to review its expected profit, or reveal the comparison before you act.</p><button class="btn btn--ghost" id="reveal-ev" ${result ? '' : 'disabled'}>${failure ? 'EVs unavailable' : result ? 'Reveal EVs' : 'Calculating EVs…'}</button>`;
  if (!reviewing && !shown && result?.q !== undefined) {
    target.insertAdjacentHTML(
      'beforeend',
      `<section class="range-note"><h3>Dealer qualification</h3>
      <div class="range-meter" aria-hidden="true"><i style="width:${100 * (1 - result.q)}%"></i></div>
      <div class="range-values"><span>Opens <b>${(100 * (1 - result.q)).toFixed(1)}%</b></span><span>No game <b>${(100 * result.q).toFixed(1)}%</b></span></div>
      <p>Across ${number(result.completions)} dealer hands possible from your visible cards.</p></section>`,
    );
  }
  $('review')?.addEventListener('change', (e) => {
    reviewIndex = Number(e.target.value);
    shown = true;
    renderAnalysis();
  });
  for (const id of ['current-ev', 'reveal-ev'])
    $(id)?.addEventListener('click', () => {
      reviewIndex = -1;
      shown = true;
      renderAnalysis();
    });
}
function renderGame() {
  const phase = game.phase,
    open = phase === 'opening',
    done = phase === 'done';
  const revealed = done || phase === 'dealer';
  $('session-count').textContent = number(stats.hands) + ' settled · ' + money(stats.net, 0) + ' net';
  $('dealer-label').textContent = revealed
    ? score(...game.dealer) < qualifying
      ? 'No qualification'
      : handName(score(...game.dealer))
    : 'One card showing';
  $('dealer-cards').innerHTML = game.dealer
    .map((c, i) => PlayingCards.html(revealed || !i ? code(c) : 'BACK'))
    .join('');
  $('hand-label').textContent = handName(playerValue(game.hand, casino).value);
  $('player-cards').innerHTML = game.hand
    .map((c, i) =>
      PlayingCards.html(
        code(c),
        open
          ? {
              tag: 'button',
              interactive: true,
              pressed: Boolean(selected & (1 << i)),
              attrs: { 'data-index': i },
              label: face(c) + ' · select for exchange',
            }
          : {},
      ),
    )
    .join('');
  $('decision-title').textContent = done
    ? game.outcome + ' · ' + money(game.net, 0) + ' net'
    : phaseNames[phase];
  const count = exchangeCards(game.hand, selected).length,
    cost = exchangeFee(casino, count);
  $('instruction').textContent = {
    opening: count
      ? `Exchange ${count} selected ${count === 1 ? 'card' : 'cards'} for ${cost} ${cost === 1 ? 'ante' : 'antes'}.`
      : `Select ${casino.minExchange}–5 cards to exchange, buy a sixth card, play, or fold.`,
    final: 'Your draw is complete. Play for two antes or fold.',
    insurance: 'Choose an insurance stake before the dealer reveals.',
    dealer: game.purchases
      ? 'The replacement matched rank. Stop with a push or buy again.'
      : 'Collect one ante or pay one ante to replace the dealer’s highest card.',
    done: 'The dealer and all wagers are settled.',
  }[phase];
  const btn = (id, title, primary = false, disabled = false) =>
    `<button class="btn btn--${primary ? 'primary' : 'ghost'}" data-act="${id}" ${disabled ? 'disabled' : ''}>${title}</button>`;
  let buttons = '';
  if (open || phase === 'final') {
    buttons = btn('play', 'Play · 2×', true, !result);
    if (open)
      buttons +=
        btn('buy', 'Buy sixth · 1×', false, !result) +
        btn(
          'exchange',
          count ? 'Exchange ' + count : 'Exchange',
          false,
          count < casino.minExchange || !result,
        );
    buttons += btn('fold', 'Fold', false, !result);
  } else if (phase === 'insurance') {
    const max = playerValue(game.hand, casino).odds;
    buttons =
      '<label>Stake<select id="stake">' +
      Array.from({ length: max - 1 }, (_, i) => `<option value="${i + 2}">${i + 2} antes</option>`).join('') +
      '</select></label>' +
      btn('insure', 'Insure', true, !result) +
      btn('insurance-0', 'Skip insurance', false, !result);
  } else if (phase === 'dealer')
    buttons =
      btn('collect', game.purchases ? 'Stop' : 'Collect · +1', true) + btn('redraw', 'Buy dealer card · 1×');
  else buttons = btn('next', 'Deal next hand →', true) + btn('next-d', 'Deal with dealer bonus · 1×');
  if (failure) buttons += btn('retry', 'Retry analysis');
  $('actions').innerHTML = buttons;
  $('settlement').textContent =
    failure ||
    'Express ' +
      money(express(game.initial, casino)[1], 0) +
      ' · ' +
      game.bonus +
      (game.dealerBet
        ? revealed
          ? ' · Dealer bonus ' + money(dealerBonusNet(game), 0)
          : ' · Dealer bonus staked 1'
        : '') +
      (game.dead.length ? ' · Discarded ' + game.dead.map(face).join(' ') : '') +
      (game.dealerDead.length ? ' · Dealer replaced ' + game.dealerDead.map(face).join(' ') : '');
  if (done) {
    const hand = game,
      venue = casino;
    referenceFor(venue.id)
      .then(({ exact }) => {
        if (game === hand)
          $('next-deal-ev').textContent =
            'Next deal · Skipping the dealer bonus adds 0 EV. Betting one ante adds ' +
            money(bonusEV(exact, venue), 4) +
            ' EV.';
      })
      .catch(() => {});
  }
  $('next-deal-ev').textContent = '';
  renderAnalysis();
}
$('actions').addEventListener('click', (e) => {
  const id = e.target.closest('button')?.dataset.act;
  if (!id) return;
  if (id === 'next' || id === 'next-d') newHand(id === 'next-d');
  else if (id === 'retry') prepare();
  else decide(id === 'exchange' ? selected : id === 'insure' ? 'insurance-' + $('stake').value : id);
});
$('player-cards').addEventListener('click', (e) => {
  const target = e.target.closest('[data-index]');
  if (!target || game.phase !== 'opening') return;
  const i = Number(target.dataset.index);
  selected ^= 1 << i;
  renderGame();
  $('player-cards').children[i].focus();
});

function stageFields() {
  const stage = $('stage').value;
  $('dead-label').hidden = stage === 'opening';
  $('up-label').textContent = stage === 'dealer' ? 'Dealer hand · all five cards' : 'Dealer upcard';
  $('precision').disabled = stage !== 'opening';
}
$('stage').addEventListener('change', stageFields);
$('solve-form').addEventListener('submit', (e) => {
  e.preventDefault();
  cancel('solver');
  const pane = $('solver-results');
  $('input-error').textContent = '';
  try {
    const phase = $('stage').value,
      raw = $('hand-input').value;
    const size = phase === 'opening' ? 5 : raw.trim().split(/[\s,]+/).length;
    if (![5, 6].includes(size)) throw Error('Enter five or six player cards.');
    const hand = parseCards(raw, size),
      dealer = parseCards($('up-input').value, phase === 'dealer' ? 5 : 1);
    const deadText = phase === 'opening' ? '' : $('dead-input').value.trim();
    const dead = deadText ? parseCards(deadText, deadText.split(/[\s,]+/).length) : [];
    if (dead.length > 5) throw Error('Enter at most five exposed discards.');
    const known = [...hand, ...dealer, ...dead];
    if (new Set(known).size !== known.length) throw Error('A card appears twice across the fields.');
    if (phase === 'insurance' && playerValue(hand, casino).odds < 2)
      throw Error('This hand is ineligible for insurance.');
    if (phase === 'dealer' && score(...dealer) >= qualifying) throw Error('This dealer already qualifies.');
    const header =
      '<div class="solver-cards cards">' +
      hand.map((c) => PlayingCards.html(code(c))).join('') +
      '</div><p>Dealer ' +
      dealer.map(face).join(' ') +
      '</p>';
    const note =
      phase === 'opening'
        ? 'EV includes your settled Express bonus.'
        : 'EV includes the ante. Previously settled bonuses and purchase fees are excluded.';
    const display = (r) => {
      pane.innerHTML = header + comparison(r, hand) + '<p>' + note + '</p>';
    };
    if (phase === 'dealer')
      display(
        dealerChoices({
          tableId: casino.id,
          hand,
          dealer,
          originalDealer: dealer,
          dealerBet: $('solver-d').checked,
          dead,
          dealerDead: [],
          purchases: 0,
          offset: 0,
        }),
      );
    else {
      pane.innerHTML = header + '<p id="solve-progress">Calculating decision EVs…</p>';
      solve(
        'solver',
        {
          tableId: casino.id,
          phase,
          hand,
          up: dealer[0],
          dealerBet: $('solver-d').checked,
          dead,
          offset: phase === 'opening' ? express(hand, casino)[1] : 0,
          samples: Number($('precision').value),
        },
        display,
        (p) => {
          $('solve-progress').textContent = 'Comparing draws · ' + Math.round(p * 100) + '%';
        },
        (msg) => {
          pane.textContent = msg;
        },
      );
    }
  } catch (error) {
    $('input-error').textContent = error.message;
    pane.textContent = 'Correct the cards and solve again.';
  }
});

const references = new Map();
function referenceFor(tableId) {
  if (!references.has(tableId)) {
    references.set(
      tableId,
      fetch('./reference-' + tableId + '.json')
        .then((response) => {
          if (!response.ok) throw Error();
          return response.json();
        })
        .catch((error) => {
          references.delete(tableId);
          throw error;
        }),
    );
  }
  return references.get(tableId);
}
function bonusEV(data, casino) {
  return expressTable.reduce(
    (sum, [name, odds], i) => sum + (data.bonus[name] || 0) * (i ? odds : casino.quadsExpress),
    0,
  ) / data.hands;
}
async function reports() {
  const source = $('report-source').value;
  const tableId = casino.id;
  let ref;
  if (source !== 'session') {
    $('report-content').textContent = 'Loading reference deals…';
    try {
      ref = await referenceFor(tableId);
    } catch {
      if ($('report-source').value === source && casino.id === tableId)
        $('report-content').textContent =
          'Reference unavailable. Select My trainer hands or reload to retry.';
      return;
    }
    if ($('report-source').value !== source || casino.id !== tableId) return;
  }
  const exact = source === 'exact',
    data = exact ? ref.exact : source === 'session' ? stats : ref.stats;
  $('report-note').textContent = exact
    ? 'Every possible five-card deal from a standard deck.'
    : source === 'session'
      ? 'Completed trainer hands saved in this browser.'
      : `Independent deals played using the highest solver EV at each decision, with ${number(ref.samples)} draw samples per action. Frequencies are estimates.`;
  function distribution(
    title,
    counts = {},
    keys = Object.keys(counts),
    denom = data.hands,
    pretty = (k) => k,
  ) {
    const rows = keys.map((k) => {
      const n = counts[k] || 0,
        pct = denom ? (100 * n) / denom : 0;
      return [
        escape(pretty(k)),
        `<span aria-hidden="true" class="bar" style="width:${pct}%"></span>`,
        number(n),
        denom ? (pct && pct < 0.01 ? pct.toFixed(5) : pct.toFixed(2)) + '%' : '—',
      ];
    });
    return `<section><h3>${title}</h3>${table(['Result', '', 'Count', 'Share'], rows)}</section>`;
  }
  let html = '';
  if (!exact) {
    const actionKeys = {
      opening: [
        'fold',
        'play',
        'buy',
        ...Array.from({ length: 6 - casino.minExchange }, (_, i) => 'Exchange ' + (i + casino.minExchange)),
      ],
      final: ['play', 'fold'],
      dealer: ['collect', 'redraw'],
    };
    for (const phase of Object.keys(phaseNames)) {
      const counts = data.actions[phase] || {},
        n = Object.values(counts).reduce((a, b) => a + b, 0);
      const keys =
        actionKeys[phase] ||
        [...new Set(['insurance-0', ...Object.keys(counts)])].sort(
          (a, b) => parseInt(a.slice(10)) - parseInt(b.slice(10)),
        );
      html += distribution(phaseNames[phase] + ' · ' + number(n) + ' decisions', counts, keys, n, (k) =>
        label(k, []),
      );
    }
    const placed = data.dealerBets || 0;
    html += distribution('Dealer side bet before the deal', {
      Skip: data.hands - placed,
      'Bet one ante': placed,
    });
    html += distribution('Hand outcomes', data.outcomes, outcomes);
    html += distribution(
      'Net payout per hand',
      data.payouts,
      Object.keys(data.payouts).sort((a, b) => Number(a) - Number(b)),
      data.hands,
      (k) => money(Number(k), 0),
    );
  }
  const dealers = ['No qualification', 'Ace–king', ...names.slice(1)];
  html += distribution('Dealer’s original five cards', data.dealer, dealers);
  if (!exact) html += distribution('Dealer’s final five cards', data.finalDealer, dealers);
  html += distribution(
    'Express payout',
    data.bonus,
    expressTable.map((x) => x[0]),
    data.hands,
    (k) =>
      k +
      ' (' +
      money(k === expressTable[0][0] ? casino.quadsExpress : expressTable.find((x) => x[0] === k)[1], 0) +
      ')',
  );
  if (exact) {
    const expected = bonusEV(data, casino);
    html += `<section><h3>Dealer bonus decision</h3>${table(
      ['Before the deal', 'Exact net EV'],
      [
        ['Skip', '0.000'],
        ['Bet one ante', money(expected, 4)],
      ],
    )}<p>The dealer bonus pays the Express schedule on the dealer’s original five cards.</p></section>`;
    const royal = data.dealer['Royal flush'],
      straight = data.dealer['Straight flush'];
    html += distribution(
      'Novo bonus on the opening deal',
      { 'Royal flush': royal, 'Straight flush': straight, 'No bonus': data.hands - royal - straight },
      ['Royal flush', 'Straight flush', 'No bonus'],
      data.hands,
      (k) =>
        k === 'No bonus'
          ? k
          : k + ' (+' + (k === 'Royal flush' ? casino.royalBonus : casino.straightBonus) + ')',
    );
  }
  $('report-content').innerHTML =
    `<div class="overview">${number(data.hands)} ${exact ? 'deals' : data.hands === 1 ? 'settled hand' : 'settled hands'}${!exact && data.hands ? ' · ' + money(data.net / data.hands, 3) + ' net antes / hand' : ''}</div>${source === 'session' && !data.hands ? '<p>Finish a trainer hand to start your report.</p>' : ''}<div class="report-grid">${html}</div>`;
}
$('report-source').addEventListener('change', reports);
$('bet-table').innerHTML = table(
  ['Combination', 'Pays to 1'],
  [['Ace–king', 1], ...names.slice(1).map((name, i) => [name, betOdds[i + 1]])],
);
const venues = Object.values(tables).sort((a, b) => b.reviews - a.reviews);
$('casino').innerHTML = venues.map((t) => `<option value="${t.id}">${t.name} · ${t.place}</option>`).join('');
$('ranking').innerHTML = table(
  ['Venue', 'Reviews'],
  venues.map((t) => [`<a href="${t.reviewSource}">${t.name}</a>`, t.reviews]),
);
function tableInfo() {
  $('casino').value = casino.id;
  const fee = casino.perCard ? '1 ante per card' : '1 ante per exchange';
  $('table-summary').textContent = `Exchange ${casino.minExchange}–5 · ${fee}`;
  $('exchange-rule').textContent = `Exchange ${casino.minExchange}–5 cards for ${fee}.`;
  $('ante-rule').textContent = casino.anteWin
    ? 'Ante also pays even money.'
    : 'The ante pushes on a qualifying win.';
  $('straight-bonus').textContent = casino.straightBonus;
  $('royal-bonus').textContent = casino.royalBonus;
  $('ak-rule').textContent = casino.fiveCardAK
    ? 'Five-card hands can also earn a second ace–king payout.'
    : 'Double combinations require six cards.';
  $('insurance-rule').textContent = casino.insurancePush
    ? 'Insurance pushes when the dealer beats the player.'
    : 'Insurance loses when the dealer qualifies.';
  $('repeat-rule').textContent = casino.repeats
    ? 'A same-rank miss offers up to four repeats.'
    : 'One dealer purchase is available.';
  $('venue-note').textContent =
    casino.id === 'prague'
      ? 'The Hilton venue lists Novo Poker. This preset uses the King’s operator plan and interprets its exchange price as one ante for the whole exchange.'
      : casino.id === 'as'
        ? 'Exchange pricing follows the per-card wording on the casino’s English game page.'
        : 'Senator publishes bonus odds and double-hand examples. For ordinary Bet odds this preset uses the Bet schedule shown here.';
  $('venue-link').href = casino.venue;
  $('rules-link').href = casino.rules;
  $('express-table').innerHTML = table(
    ['Initial five', 'Pays to 1'],
    expressTable.slice(0, -1).map(([k, v], i) => [k, i ? v : casino.quadsExpress]),
  );
}
$('casino').addEventListener('change', () => {
  if (game) suspended.set(casino.id, { game, reviews, savedHand });
  cancel('trainer');
  cancel('solver');
  casino = tables[$('casino').value];
  stats = loadStats();
  const url = new URL(location.href);
  url.searchParams.set('table', casino.id);
  history.replaceState(null, '', url);
  try {
    localStorage.setItem(storage + '.table', casino.id);
  } catch {}
  const previous = suspended.get(casino.id);
  game = previous?.game;
  reviews = previous?.reviews || [];
  savedHand = previous?.savedHand || false;
  $('input-error').textContent = '';
  $('solver-results').textContent = 'Solve a hand to compare its legal actions.';
  tableInfo();
  navigate();
  if (game && previous) prepare();
  if (location.hash === '#solver') $('solve-form').requestSubmit();
});
tableInfo();
function navigate() {
  const view = ['solver', 'reports', 'rules'].find((v) => location.hash === '#' + v) || 'trainer';
  document.querySelectorAll('.view').forEach((el) => (el.hidden = el.id !== view));
  document.querySelectorAll('.modes a').forEach((a) => {
    if (a.hash === '#' + view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (view === 'reports') reports();
  if (view === 'trainer' && !game) newHand();
}
window.addEventListener('hashchange', navigate);
stageFields();
navigate();
