// SPDX-License-Identifier: GPL-3.0-or-later
import { el, button, dialog, select, field } from "./shell.mjs";
import {
  decisionHistory,
  decisionTotals,
  compactEvaluation,
  gradeDecision,
} from "../core/decision-history.mjs";
import { clone } from "../core/rules.mjs";
import { PRESETS } from "../engine/metadata.mjs";
import { EngineClient } from "../engine/client.mjs";
import { historyExplorer } from "./history-tree.mjs";
import { decisionReview } from "./decision-review.mjs";
import { returnIcon } from "./return-icon.mjs";
export function sessionReview(
  model,
  {
    onSave = async () => {},
    allowAnalysis = true,
    gameNumber = null,
    onReturn,
    onHistoryReturn,
  } = {},
) {
  const snapshot = clone(model),
    names = model.names || ["White", "Black"];
  const engine = new EngineClient(),
    body = el("div", { class: "session-review" }),
    status = el("p", { role: "status", class: "muted" });
  let preset = PRESETS[model.config?.reviewStrength]
    ? model.config.reviewStrength
    : "deep";
  // Against GNUbg the list starts with the player's own decisions, as in Play.
  const viewer = model.config?.mode === "computer" && [0, 1].includes(model.config.humanSide)
    ? model.config.humanSide : null;
  let rows = decisionHistory(snapshot),
    sideFilter = viewer === null ? "all" : "self",
    busy = false,
    closed = false,
    generation = 0;
  const d = dialog("Session review", body);
  d.classList.add("session-dialog");
  d.addEventListener(
    "close",
    () => {
      closed = true;
      generation++;
      engine.destroy();
    },
    { once: true },
  );
  function render() {
    const shown = rows.filter(
      (r) => gameNumber === null || r.game === gameNumber,
    );
    const games = [...new Set(rows.map((r) => r.game))];
    const sideOf = (r) => (r.player === viewer ? "self" : "opponent");
    const listed = shown.filter((r) => sideFilter === "all" || sideOf(r) === sideFilter);
    const filters = viewer === null ? [] : [el(
      "div",
      { class: "history-filters", role: "group", "aria-label": "Filter decisions" },
      ...["all", "self", "opponent"].map((value) => {
        const player = value === "self" ? viewer : 1 - viewer;
        const label = value === "all" ? "All" : names[player];
        const count = value === "all" ? shown.length : shown.filter((r) => sideOf(r) === value).length;
        const control = button("", () => {
          sideFilter = value;
          render();
          body.querySelector(`[data-history-filter="${value}"]`)?.focus();
        }, "", {
          "data-history-filter": value,
          "data-player": value === "all" ? null : player,
          "aria-pressed": value === sideFilter,
          "aria-label": `${label} · ${count} decision${count === 1 ? "" : "s"}`,
          title: label,
        });
        control.append(el("span", { class: "history-filter-label" }, label),
          el("span", { class: "history-filter-count", "aria-hidden": true }, count));
        return control;
      }),
    )];
    const totals = el(
      "div",
      { class: "session-totals" },
      ...[0, 1].map((p) => {
        const t = decisionTotals(shown, p);
        // Like Library rows: a loss once anything is graded, no zero counts.
        const counts = [t.evaluated && `${t.evaluated} evaluated`, t.pending && `${t.pending} unreviewed`, t.forced && `${t.forced} forced`].filter(Boolean).join(" · ");
        return el(
          "div",
          {},
          el("strong", {}, names[p]),
          t.evaluated ? el(
            "p",
            {},
            `${t.loss.toFixed(3)} ${t.money ? "EV lost" : "normalized equity lost"}`,
          ) : null,
          counts ? el("p", { class: "muted small" }, counts) : null,
        );
      }),
    );
    const actions = el(
      "div",
      { class: "row wrap" },
      button("History tree", () => historyExplorer(snapshot, {onReturn: onHistoryReturn ? async path => { await onHistoryReturn(path); d.close(); } : undefined})),
      field(
        "Game",
        select(
          [
            ["all", "All games"],
            ...games.map((n) => [String(n), `Game ${n}`]),
          ],
          gameNumber === null ? "all" : String(gameNumber),
          (v) => {
            gameNumber = v === "all" ? null : Number(v);
            render();
          },
        ),
      ),
      field(
        "Review strength",
        select(
          Object.entries(PRESETS).map(([k, p]) => [
            k,
            `${p.name} · ${p.plies} ply`,
          ]),
          preset,
          (v) => {
            if (!busy) preset = v;
          },
        ),
      ),
      button(
        busy ? "Cancel analysis" : "Analyze unreviewed decisions",
        () => {
          if (busy) {
            generation++;
            engine.cancel();
          } else run();
        },
        "primary",
        {
          id: "analyze-session",
          disabled:
            !allowAnalysis ||
            (!busy && !shown.some((r) => r.status === "pending")),
        },
      ),
    );
    body.replaceChildren(
      actions,
      totals,
      status,
      ...filters,
      el(
        "div",
        { class: "session-decisions", role: "list" },
        ...listed.map((r) => {
          const title = el(
            "span",
            {},
            `Game ${r.game} · ${r.index + 1} · ${names[r.player]} · ${r.label}`,
          );
          const back = onReturn && button(
            "",
            async () => {
              await onReturn(r);
              d.close();
            },
            "ghost btn--icon",
            { "aria-label": "Return to this position", title: "Return to this position" },
          );
          back?.append(returnIcon());
          const row = el(
            "div",
            { class: "session-decision", role: "listitem" },
            back ? el("div", { class: "row spread" }, title, back) : title,
          );
          if (r.feedback)
            row.append(
              button(
                `${r.feedback.label} ${r.feedback.value} · ${r.result.settings.name}`,
                () =>
                  decisionReview(r.source, {
                    beforeRoll: shown.find(other => other.game === r.game && other.turn === r.turn && other.player === r.player && other.result?.type === "cube" && other.source.phase === "roll" && other.source.cube.value === r.source.cube.value)?.result,
                    title: "Decision review",
                    names,
                    opponent: [0, 1].includes(model.config?.humanSide) && r.player !== model.config.humanSide,
                  }).result(r.result),
                "history-evaluation",
                { "data-loss-tone": r.feedback.tone },
              ),
            );
          else
            row.append(
              el(
                "span",
                { class: "muted small" },
                r.forced ? "Forced · no choice" : "Not analyzed",
              ),
            );
          return row;
        }),
      ),
    );
  }
  async function run() {
    if (busy) return;
    busy = true;
    const token = ++generation;
    render();
    const jobs = rows.filter(
      (r) =>
        (gameNumber === null || r.game === gameNumber) &&
        r.status === "pending",
    );
    try {
      for (let i = 0; i < jobs.length; i++) {
        if (closed || token !== generation)
          throw new DOMException("Cancelled", "AbortError");
        const row = jobs[i];
        status.textContent = `Analyzing ${i + 1} of ${jobs.length} decisions · ${PRESETS[preset].name}`;
        let result = await engine.analyze(row.source, {
          preset,
          submitted: row.action.type === "move" ? row.action.steps : null,
          priority: 0,
        });
        if (closed || token !== generation)
          throw new DOMException("Cancelled", "AbortError");
        result = gradeDecision(row.source, result, row.action);
        snapshot.events[row.index].evaluation = compactEvaluation(
          row.source,
          result,
        );
        await onSave(snapshot, row.index);
        rows = decisionHistory(snapshot);
        render();
        status.textContent = `Completed ${i + 1} of ${jobs.length} decisions`;
      }
    } catch (error) {
      status.textContent =
        error.name === "AbortError"
          ? "Analysis stopped. Completed decisions are saved."
          : error.message;
    } finally {
      busy = false;
      if (!closed) render();
    }
  }
  render();
  return d;
}
