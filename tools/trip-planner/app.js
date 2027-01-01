import { vietnamTrip, photos, photoIds, dong, migrateTrip, islandOption, addIslandOption, coastOption, addCoastOption, lanternNight } from "./cities.mjs";
import {
  stays, syncRoute, scenarios, blank,
  parseCSV,
  validate,
  day,
  nights,
  price,
  summary,
  known,
  quoteMatch,
  defaultFlightQuery,
  flightQueryIssue,
  explicitFlightQuery,
  updateHomeAirport,
  variantPlan,
  coveredNights,
  isCoveredStay,
  orderedDayItems, moveItineraryItem, addItineraryIdea, ideaCityMismatch,
} from "./model.mjs";
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  dialog = $("dialog"),
  form = $("form");
const key = "trip-explorer-v1",
  seed = await fetch("vietnam.json").then((r) => r.json());
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const enc = encodeURIComponent;
const link = (url, label) =>
  /^https?:\/\//i.test(url)
    ? `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)} ↗</a>`
    : "";
const maps = (x) =>
  link(
    "https://www.google.com/maps/search/?api=1&query=" +
      enc([x.name, x.city].filter(Boolean).join(", ")),
    "Map",
  );
const btn = (label, action, cls = "") =>
  `<button type="button" class="${cls}" data-act="${esc(action)}">${esc(label)}</button>`;
const row = (...a) => '<div class="row">' + a.join("") + "</div>";
const date = (s) =>
  s
    ? new Date(s).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })
    : "Unconfirmed";
const weekday = (s) =>
  new Date(s).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
const emoji = {Shopping:"🛍️",Photos:"📸",Food:"🍜",Wellness:"💆",Culture:"🏛️",History:"🏛️",Nightlife:"🎷",Show:"🎭",Nature:"🌿",Beach:"🏖️",Transfer:"🚕",Hotel:"🏨"};
const icon = (x) => emoji[x.category] || emoji[x.type] || "✨";
const slotIcon = {Morning:"🌅",Afternoon:"☀️",Evening:"🌙"};
const dur = (m) => m < 60 ? m + "m" : Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : "");
const fact = (glyph, text, cls = "") =>
  `<span class="fact ${cls}"><span aria-hidden="true">${glyph}</span>${esc(text)}</span>`;
const tool = (glyph, label, action) =>
  `<button type="button" data-act="${esc(action)}" aria-label="${esc(label)}" title="${esc(label)}"><span aria-hidden="true">${glyph}</span></button>`;
const itemIcon = (y) => icon((y.place != null && t.places.find((z) => z.id === y.place)) || y);
const cash = (x, plan = p) => !x.currency || x.currency === t.currency ? fmt(price(x, plan)) : x.currency + " " + x.amount;
const ticketPrice = (x, value) => x.priceQualifier === "From" ? "From " + value : x.priceQualifier === "+ VAT" ? value + " + VAT" : value;
const range = (x) => date(x.start) + " – " + date(x.end);
const today = () => new Date().toISOString().slice(0, 10);
const freshness = x => !x.checked ? "No check date" : x.checked === today() ? "Observed today · recheck before booking" :
  (nights(x.checked,today())>7?"Stale · ":"")+"Observed " + x.checked + " · " + Math.max(0,nights(x.checked,today())) + " days old · not live";
const tabs = [
  "Overview",
  "Explore",
  "Itinerary",
  "Flights",
  "Hotels",
  "Compare",
  "Budget",
  "Checklist",
  "My trips",
];
let state,
  t,
  p,
  b,
  view = 0,
  undo,
  raw,
  filter = "",
  city = "",
  kind = "",
  saved = false,
  sort = "", area = "", tag = "", timeLimit = "", spend = "",
  drag = null, suppressGripClick = false,
  fillDay = "",
  slotPick = "",
  volatile = false;
const fmt = (v) =>
  known(v)
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: t.currency,
        minimumFractionDigits: Number.isInteger(+v) ? 0 : 2,
        maximumFractionDigits: 2,
      }).format(v)
    : "Unknown";
const amount = (x, plan = p) =>
  x.currency && x.currency !== t.currency ? esc(x.currency) + " " + esc(x.amount ?? "Unknown") + " (not converted)" : fmt(price(x, plan)) +
  (price(x, plan) !== null && known(x.high) && +x.high !== +x.amount
    ? " – " + fmt(price(x, plan, true))
    : "");
const total = (s) =>
  s.rows.some((x) => known(x.amount) && !x.review && x.status !== "Unavailable")
    ? fmt(s.low) + (s.high !== s.low ? " – " + fmt(s.high) : "")
    : "Unknown";
const days = () =>
  Array.from({ length: nights(p.start, p.end) + 1 }, (_, i) => day(p.start, i));
const list = (k) => (["tasks", "items", "costs"].includes(k) ? p[k] : t[k]);
const options = (xs, v) =>
  xs
    .map(
      (x, i) =>
        `<option value="${i}" ${i === v ? "selected" : ""}>${esc(x.name)}</option>`,
    )
    .join("");
function change(fn) {
  const prev = structuredClone(state);
  try {
    fn();
    if (!state.trips[state.current]) throw Error("Select a trip");
    for (const trip of state.trips) for (const plan of trip.plans) syncRoute(trip,plan);
    state.trips.forEach(validate);
    for (const trip of state.trips) for (const plan of trip.plans) {
      for (const cost of plan.costs.filter(x=>["Flight","Hotel"].includes(x.type) && known(x.amount) && !x.review)) {
        const m = quoteMatch(cost,trip,plan,cost.type==="Hotel");
        if (m.state !== "match") cost.review = "Plan no longer matches: " + [...m.mismatch,...m.unknown].join(", ");
      }
    }
    if (!volatile) {
      if (localStorage.getItem(key) !== raw)
        throw Error("Data changed in another tab. Reload before editing.");
      const next = JSON.stringify(state);
      localStorage.setItem(key, next);
      raw = next;
    }
    undo = prev;
    render();
  } catch (e) {
    state = prev;
    render();
    throw e;
  }
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("nav details[open]")) {
    $("nav details").open = false;
    $("nav summary").focus();
  }
});
function nav(i) {
  view = +i;
  filter = city = kind = sort = area = tag = timeLimit = spend = fillDay = "";
  saved = false;
  render();
  window.scrollTo(0, 0);
}
function render() {
  t = state.trips[state.current];
  p = t.plans[t.active];
  b = summary(p);
  app.innerHTML = `<a class="skip-link" href="#main">Skip to planner</a><header class="topbar"><div class="row"><strong><span class="mark" aria-hidden="true">✈</span> Trip Explorer</strong></div>
 ${row(undo ? btn("Undo", "undo", "undo") : "", state.trips.length > 1 ? '<select id="trip" aria-label="Current trip">' + options(state.trips.map((x,i)=>({name:tripLabel(x,i)})), state.current) + "</select>" : "", btn("+ New trip", "new", "plain"))}</header>
 <div class="layout"><nav>${navigation()}<small>${volatile ? "Storage unavailable • export before leaving" : "Saved on this device"}</small></nav>
 <main id="main" tabindex="-1">${view && view < 8 ? `<section class="planbar">${row('<select id="plan" aria-label="Current plan">' + options(t.plans, t.active) + "</select>", btn("Edit", "plan"))}<span>${range(p)}, ${p.end.slice(0, 4)}</span></section>` : ""}
 ${[overview, explore, itinerary, () => quotes("flights"), () => quotes("hotels"), compare, budget, checklist, library][view]()}</main></div>`;
}
const palette = [
  "var(--watermelon)",
  "var(--lagoon)",
  "var(--family-dice)",
  "var(--family-home)",
  "var(--family-blackjack)",
  "var(--family-poker)",
];
const tint = (i) => palette[i % palette.length];
function navigation() {
  const icons = [
    "M3 10L12 3L21 10V21H15V14H9V21H3Z",
    "M12 2a10 10 0 1 0 .01 0M16 8l-3 5-5 3 3-5z",
    "M3 5h18v16H3zM7 3v5m10-5v5M3 11h18M7 15h3m4 0h3",
    "M2 12l8-8V2h4v2l8 8-1 2-7-4v7l3 3v1H7v-1l3-3v-7l-7 4z",
    "M3 20V6m18 14v-7H3m4 0V8h5v5M3 17h18",
    "M4 20V9h3v11zm7 0V3h3v17zm7 0V6h3v14z",
    "M3 6h18v14H3zM3 6l14-3v3m4 5h-6v4h6",
    "M3 6l2 2 4-5M3 16l2 2 4-5M12 6h9m-9 10h9",
    "M3 7h18v14H3zM8 7V3h8v4M7 7v14M17 7v14",
    "M4 12h1m6 0h1m6 0h1",
  ];
  const icon = (i) =>
    `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[i]}"/></svg>`;
  const tab = (i) =>
    `<button data-act="nav:${i}" ${view === i ? 'class="active" aria-current="page"' : ""}>${icon(i)}${tabs[i]}</button>`;
  const extra = [3, 4, 6, 7, 8];
  return (
    [0, 1, 2, 5].map(tab).join("") +
    `<details><summary class="${extra.includes(view) ? "active" : ""}">${icon(9)}More</summary><div>${extra.map(tab).join("")}</div></details><div class="desktopLinks">${extra.map(tab).join("")}</div>`
  );
}
function routeStops(q) {
  if (q.segments) return stays(q);
  const byDay = new Map();
  for (const x of q.items)
    if (x.city && !byDay.has(x.start)) byDay.set(x.start, x.city);
  const stops = [];
  for (let i = 0; i < nights(q.start, q.end); i++) {
    const city = byDay.get(day(q.start, i)) || "Open";

    if (stops.at(-1)?.city === city) stops.at(-1).count++;
    else stops.push({ city, count: 1, start: day(q.start, i) });
  }
  return stops;
}
function routes() {
  const routes = t.plans.map(routeStops);
  const cities = [...new Set(routes.flat().map((x) => x.city))];

  const color = (c) =>
    c === "Open" ? "var(--quiet)" : tint(cities.indexOf(c));
  return `<article class="routes"><div class="legend">${cities.map((c) => `<span><i style="background:${color(c)}"></i>${esc(c)}</span>`).join("")}<span>Nights</span></div>${routes
    .map((stops, i) => {
      const active = i === t.active;
      return `<button data-act="${active ? "nav:2" : "use:" + i}" aria-label="${esc(t.plans[i].name)} · ${esc(stops.map((x) => x.city + " " + x.count + " nights").join(", "))} · ${active ? "View itinerary" : "Use plan"}"><span><b>${esc(t.plans[i].name)}</b><small>${active ? "✓ Selected  ›" : "Choose  ›"}</small></span><span class="ribbon">${stops.map((x) => `<strong style="background:${color(x.city)};flex:${x.count}">${x.count}</strong>`).join("") || "Day trip"}</span></button>`;
    })
    .join("")}</article>`;
}
function bars(title, rows, note, cap = 0) {
  const max = rows.reduce(
    (m, x) => Math.max(m, x.high ?? x.value ?? 0),
    cap || 1,
  );
  if (!rows.some((x) => known(x.value))) return "";
  return `<article class="plot"><h3>${title}</h3><p>${note}</p>${rows.map(({ name, value, high = value, detail }, i) => `<div class="series"><div><b>${esc(name)}</b><strong>${fmt(value)}${high !== value ? " – " + fmt(high) : ""}</strong></div><div class="track" style="--shade:${tint(i)}">${known(value) ? `<span style="width:${(100 * high) / max}%"></span><b style="width:${(100 * value) / max}%"></b>` : ""}${cap ? '<i style="left:' + (100 * cap) / max + '%"></i>' : ""}</div>${detail ? "<small>" + esc(detail) + "</small>" : ""}</div>`).join("")}</article>`;
}
function planChart() {
  return bars(
    "Group cost by plan",
    t.plans.map((q) => {
      const s = summary(q),
        unknown = total(s) === "Unknown";
      return {
        name: q.name,
        value: unknown ? null : s.low,
        high: unknown ? null : s.high,
        detail:
          nights(q.start,q.end)+" nights · "+ (unknown ? "" : "from "+fmt(s.low/q.people)+" each · ") +
          (s.rows.some(
            (x) => x.name === "International flights" && !known(x.amount),
          )
            ? "Airfare missing · "
            : q.people + " travelers · ") +
          s.missing +
          " unpriced · " +
          q.items.filter((x) => x.type === "Transfer").length +
          " transfers",
      };
    }),
    "Estimates and historical prices included. Unknown costs excluded. Shading shows the range." +
      (t.cap ? " Vertical marks show your " + fmt(t.cap) + " target." : ""),
    t.cap,
  );
}
function quoteChart(k, xs) {
  const flight = k === "flights";
  const rows = xs
    .filter((x) => known(price(x, p)) && (!x.currency || x.currency === t.currency))
    .map((x) => ({
      name: x.name,
      value:
        price(x, p) / (flight ? x.people : nights(x.start, x.end) * x.rooms),
      detail: [
        x.end ? range(x) : date(x.start) + " · return unspecified",
        x.start.slice(0, 4),
        x.status,
        x.checked && "checked " + x.checked,
      ]
        .filter(Boolean)
        .join(" · "),
    }));
  return bars(
    flight ? "Fare per traveler" : "Cost per room per night",
    rows,
    "Saved prices only. Dates and inclusions may differ.",
  );
}
function budgetChart() {
  const rows = b.rows
    .filter((x) => known(price(x, p)))
    .map((x) => ({ name: x.name, value: price(x, p), high: price(x, p, true) }))
    .sort((a, b) => b.value - a.value);
  return bars(
    "Where the money goes",
    rows,
    "Group costs from largest to smallest. Shading shows the estimate range.",
  );
}
function calendar(hotel) {
  const dates = hotel ? days().slice(0, -1) : days();
  if (!dates.length) return "";
  return `<article class="calendar"><h3>${hotel ? "Nightly coverage" : "Daily schedule"}</h3><p>${hotel ? "Open · Covered · Overlap" : "Recorded time including transfers. Tap a date to jump."}</p><div>${dates
    .map((d) => {
      const items = hotel
        ? p.costs.filter((x) => isCoveredStay(x) && x.start <= d && x.end > d)
        : p.items.filter((x) => x.start === d);
      const minutes = items.reduce(
        (s, x) => s + (+x.minutes || 0) + (+x.buffer || 0),
        0,
      );
      const label = hotel
        ? ["Open", "Stay", "Overlap"][Math.min(2, items.length)]
        : minutes
          ? Math.round(minutes / 6) / 10 + "h"
          : items.length
            ? "TBD"
            : "Free";
      const shade = hotel
        ? ["var(--quiet)", tint(0), tint(5)][Math.min(2, items.length)]
        : minutes >= 360
          ? tint(1)
          : tint(0);
      const tag = hotel ? "span" : "button";
      return `<${tag} style="--shade:${shade};--portion:${hotel ? (items.length ? 100 : 0) : Math.min(100, minutes / 7.2)}%" ${hotel ? "" : 'data-act="jump:' + d + '"'}>${date(d)}<b>${label}</b></${tag}>`;
    })
    .join("")}</div></article>`;
}

function overview() {
  const favorites = t.places.filter((x) => x.star).length;
  const stops = routeStops(p);
  const n = nights(p.start, p.end);
  const remaining = p.tasks.filter((x) => !x.done).length;
  const started = p.items.length > 0;
  const line = (title, detail, page) =>
    `<button data-act="nav:${page}"><b>${esc(title)}</b><span>${esc(detail)}</span></button>`;
  return `<div class="home"><section class="hero"><div class="postcard">
  <h1>${esc(t.name)}</h1>
  <p>${range(p)}, ${p.end.slice(0, 4)}<br>${n} night${n === 1 ? "" : "s"} · ${p.people} traveler${p.people === 1 ? "" : "s"}</p>
  ${btn(started ? "View itinerary →" : "Plan my days →", "nav:2", "primary")}
  </div></section>
  <div class="homeSections"><section><div class="heading"><h2>Your route</h2>${btn("Compare routes", "nav:5", "plain")}</div>
  <article class="journey">
  ${stops.map((x) => `<button data-act="showDay:${x.start}"><span><b>${esc(x.city === "Open" ? "Choose a city" : x.city==="Saigon" ? "Ho Chi Minh City" : x.city)}</b><span>${date(x.start)} – ${date(day(x.start, x.count))}</span></span><span>${x.count} night${x.count === 1 ? "" : "s"}</span></button>`).join("") || "Day trip"}
  ${row(btn("Edit plan", "plan", "plain"),btn("Edit route","segments","plain"))}
  </article>
  ${favorites ? btn("♥ " + favorites + " saved " + (favorites === 1 ? "idea" : "ideas"), "favorites", "favorites") : ""}
  </section>${ideaStrip()}<section><h2>Trip details</h2><article class="summaryList">
  ${line("Flights", t.flights.length ? t.flights.length + (t.flights.length === 1 ? " saved fare" : " saved fares") : "Find fares", 3)}
  ${line("Hotels", b.overlap ? b.overlap + " overlapping nights" : b.gaps ? b.gaps + " nights to cover" : "Covered", 4)}
  ${line("Budget", total(b) === "Unknown" ? "Add costs" : total(b) + (p.scenarios && b.missing ? " + unknowns" : " subtotal"), 6)}
  ${line("Checklist", remaining ? remaining + " left" : "All done", 7)}
  </article></section></div>${p.scenarios ? practical() : btn("Vietnam 2027 sample","vietnam","plain")}</div>`;
}
function ideaStrip() {
  const xs = t.places.map((x, i) => [x, i]).filter(([x]) => !p.items.some((y) => y.place === x.id)).slice(0, 8);
  if (!xs.length) return "";
  return `<section><div class="heading"><h2>Ideas to add</h2>${btn("See all", "nav:1", "plain")}</div><div class="strip">${xs.map(([x, i]) => `<button type="button" class="mini" data-act="place:${i}">${picture(x)}<b>${esc(x.name)}</b><small>${esc([x.category, x.minutes && "~" + x.minutes + " min"].filter(Boolean).join(" · "))}</small></button>`).join("")}</div></section>`;
}
function planCard(q, i) {
  const s = summary(q);
  return `<details class="breakdown"><summary>${esc(q.name)} · Plan details</summary>
 <b>${total(s)}</b><p>${range(q)} · ${q.people} travelers<br>${s.missing} unknown costs · ${s.gaps} nights uncovered<br>${s.overlap} overlapping nights<br>${q.items.filter((x) => x.type === "Transfer").length} transfers<br>${q.items.reduce((a, x) => a + (+x.buffer || 0) + (x.type === "Transfer" ? +x.minutes || 0 : 0), 0)} min recorded transit<br>${t.cap ? fmt(t.cap - s.high) + " left before unknowns" : ""}</p>${q.costs.map((x) => esc(x.name) + " · " + amount(x, q)).join("<br>")}
 ${row(btn("Duplicate", "clone:" + i), t.plans.length > 1 ? btn("Delete", "drop:" + i) : "")}</details>`;
}
function compare() {
  const island=islandOption(t,p);
  const option=island ? '<article class="islandOption"><b>Try an island break</b><div class="facts">'+
    island.map(s=>fact("🌙",(s.city==="Saigon"?"HCMC":s.city)+" · "+s.count+" nights")).join("")+
    '</div><p>'+date(day(p.start,3))+' – '+date(day(p.start,7))+' on Phú Quốc. Create a separate draft with these dates and travelers. No quotes or activities copied.</p>'+
    btn("Add island option","islandOption","primary")+'</article>' : "";
  const coast=coastOption(t,p);
  const coastStart=coast?day(p.start,coast[0].count):"";
  const coastEnd=coast?day(coastStart,coast[1].count):"";
  const lantern=coast && coastStart<=lanternNight && lanternNight<coastEnd;
  const coastCard=coast ? '<article class="coastOption"><b>Try the central coast instead</b><div class="facts">'+
    coast.map(s=>fact("🌙",(s.city==="Saigon"?"HCMC":s.city)+" · "+s.count+" nights")).join("")+
    '</div><p>'+date(coastStart)+' – '+date(coastEnd)+' in Hội An, via Đà Nẵng airport. February–May is generally a favorable central-coast season; Phú Quốc is wetter from May. '+link("https://vietnam.travel/things-to-do/da-nang-travel-guides/","Đà Nẵng climate")+' · '+link("https://vietnam.travel/place-to-go/mekong-delta/phu-quoc/","Island climate")+'</p>'+
    (lantern?'<p><b>Provisional lantern night: '+date(lanternNight)+'</b> · lunar day 14. Confirm the local program. '+link("https://hoian.vn/en/hoi-an-lantern-festival-schedule","Calendar")+'</p>':"")+
    '<p>'+coast[2].count+' mainland '+(coast[2].count===1?"night":"nights")+' before the planned departure. Verify the actual long-haul date; allow at least one overnight, preferably two. Separate draft; no reservations or activities copied.</p>'+
    btn("Add coast option","coastOption","primary")+'</article>' : "";
  return (
    '<div class="heading"><h2>Compare plans</h2>' +
    "</div>" + btn("Edit route","segments") + (p.segments ? "<p>Each bar shows overnight stays. Select a route to use it.</p>" : "<p>Nights follow the first city each day until you set a route.</p>") +
    routes() + option + coastCard +
    (p.scenarios? '<div class="compareGrid">'+t.plans.map((plan,i)=>{
      const s=summary(plan);
      const counts = {};
      for (const y of plan.items) if (!y.routeTransfer && y.type !== "Transfer") counts[itemIcon(y)] = (counts[itemIcon(y)] || 0) + 1;
      return '<article><b>'+esc(plan.name)+'</b><div class="facts">'+routeStops(plan).map(x=>fact("📍",(x.city==="Saigon"?"HCMC":x.city)+" · "+x.count)).join("")+'</div><div class="tally" aria-label="Planned activities by type">'+Object.entries(counts).map(([g,n])=>'<span><span aria-hidden="true">'+g+'</span>'+n+'</span>').join("")+'</div><h3>'+total(s)+'</h3><div class="facts">'+fact("🌙",nights(plan.start,plan.end)+" nights")+fact("👤",fmt(s.low/plan.people)+" each")+(s.missing?fact("❓",s.missing+" unpriced"):"")+'</div>'+btn(i===t.active?"View itinerary":"Choose plan",i===t.active?"nav:2":"use:"+i)+'</article>';
    }).join("")+"</div>":"") +
    planChart() +
    '<div class="grid">' +
    t.plans.map((q, i) => planCard(q, i)).join("") +
    "</div>"
  );
}
function controls(k) {
  let select = (id, label, values, current) =>
    `<select id="${id}" aria-label="${label}"><option value="">${label}</option>${[...new Set(values.filter(Boolean))].map((v) => `<option ${v === current ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>`;
  const search = `<input type="search" id="search" aria-label="Search" placeholder="Search ${k}" value="${esc(filter)}">`;
  const places = k === "places";
  const chip = (label, act, on) =>
    `<button type="button" class="chip" data-act="${act}" aria-pressed="${!!on}">${label}</button>`;
  const cats = categories(), towns = towns_();
  const chips = !places ? "" :
    `<div class="chips" role="group" aria-label="Categories">${chip("All", "kind:", !kind && !saved)}${chip((saved ? "♥" : "♡") + " Saved", "saved", saved)}${cats.map((c, i) => chip((emoji[c] || "✨") + " " + esc(c), "kind:" + i, kind === c)).join("")}</div>` +
    (towns.length > 1 ? `<div class="chips" role="group" aria-label="Cities">${chip("Everywhere", "town:", !city)}${towns.map((c, i) => chip(esc(c === "Saigon" ? "Ho Chi Minh City" : c), "town:" + i, city === c)).join("")}</div>` : "");
  const toggle = places ? "" : btn(
    saved ? "♥ Saved" : "♡ Saved",
    "saved",
    saved ? "active" : "",
  );
  const filters = row(
    select(
      "city",
      "All cities",
      t[k].map((x) => x.city),
      city,
    ),
    places ? "" : select(
      "kind",
      "All types",
      t[k].map((x) => x.category || x.status),
      kind,
    ),
    select("sort", "Sort by", ["Price", "Duration"], sort),
    k!=="places" ? "" :
      select("area","Neighborhood",t.places.map(x=>x.area),area)+
      select("tag","Interests",t.places.flatMap(x=>x.tags?.split(" ")||[]),tag)+
      select("timeLimit","Minutes up to",["45","90","180","360"],timeLimit)+
      select("spend","Party price",["Free","Up to 10","Up to 50","Unknown"],spend),
  );
  return `${chips}<div class="finder ${places ? "slim" : ""}">${search}${toggle}<details ${city || kind || sort || tag || area || timeLimit || spend ? "open" : ""}><summary>Filters</summary>${filters}</details></div>`;
}
const categories = () => [...new Set(t.places.map((x) => x.category).filter(Boolean))];
const towns_ = () => [...new Set(t.places.map((x) => x.city).filter(Boolean))];
const normalize = (s) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d");
function results(k) {
  let xs = t[k].filter(
    (x) =>
      (!city || city === x.city) &&
      (!kind || kind === (x.category || x.status)) &&
      (!saved || x.star) &&
      (k!=="places" || ((!area || x.area===area) && (!tag || x.tags?.split(" ").includes(tag)) &&
      (!timeLimit || (x.minutes && x.minutes<=+timeLimit)) &&
      (!spend || (spend==="Unknown" ? price(x,p)===null : price(x,p)!==null && price(x,p)<=(spend==="Free"?0:+spend.split(" ").at(-1)))))) &&
      normalize(
        [
          x.name,
          x.city,
          x.notes,
          x.area, x.tags, x.details,
          t.dest.find((y) => y.name === x.city)?.notes,
        ].join(" "),
      ).includes(normalize(filter)),
  );
  const score = (x) =>
    sort === "Price" ? (price(x, p) ?? Infinity) : +x.minutes || Infinity;
  if (sort) xs.sort((x, y) => score(x) - score(y));
  return (
    (k === "places" ? "" : quoteChart(k, xs)) +
      xs
        .map((x) => {
          let i = t[k].indexOf(x),
            a = k + ":" + i,
            flight = k === "flights",
            place = k === "places";
          if (place) {
            const on = p.items.filter((y) => y.place === x.id).map((y) => date(y.start));
            const where = x.area?.split(" · ").at(-1) || x.city || "";
            return `<article class="idea"><button type="button" class="shot" data-act="place:${i}" aria-label="Details for ${esc(x.name)}">${picture(x)}${photoOf(x) ? '<span class="kindBadge" aria-hidden="true">' + icon(x) + "</span>" : ""}${on.length ? '<span class="onDay">✓ ' + esc(on.join(", ")) + "</span>" : ""}</button>
           <button class="star" data-act="star:${a}" aria-pressed="${!!x.star}" aria-label="Save ${esc(x.name)}">${x.star ? "♥" : "♡"}</button>
           <h3>${esc(x.name)}</h3><div class="facts">${where ? fact("📍", where) : ""}${x.minutes ? fact("⏱", dur(+x.minutes)) : ""}${known(x.amount) ? fact("💵", ticketPrice(x,cash(x))) : ""}</div>
           <div class="ideaActions">${fillDay && p.items.some((y) => y.place === x.id && y.start === fillDay) ? '<button type="button" class="add" disabled>✓ Added</button>' : `<button type="button" class="add" data-act="${fillDay ? "addDay:" + i + ":" + fillDay : "schedule:" + i}" aria-label="Add ${esc(x.name)} to ${fillDay ? date(fillDay) : "a day"}">+ Add</button>`}${tool("ⓘ", "Details for " + x.name, "place:" + i)}</div></article>`;
          }
          const match = quoteMatch(x, t, p, !flight);
          const label = !known(x.amount) ? "Research lead" : match.state === "match" ? "Matches plan · verify fees" : match.state === "mismatch" ? "Does not match: " + match.mismatch.join(", ") : "Unconfirmed: " + match.unknown.join(", ");
          return `<article><div class="heading"><small>${esc([x.city, x.category, x.status || "Lead"].filter(Boolean).join(" · "))}</small><button class="star" data-act="star:${a}" aria-pressed="${!!x.star}" aria-label="Save ${esc(x.name)}">${x.star ? "♥" : "♡"}</button></div>
 <h3>${esc(x.name)}</h3><small class="quote-match ${match.state}">${esc(label)}</small><p>${x.start ? (x.end ? range(x) : date(x.start)) + " " + x.start.slice(0, 4) + " · " : ""}${x.minutes ? esc(x.minutes) + " min · " : ""}${amount(x)}${x.taxPercent ? " incl. calculated "+esc(x.taxPercent)+"% tax (quoted base "+fmt(x.amount)+")" : ""}
 ${price(x, p) !== null && x.people && (!x.currency || x.currency === t.currency) ? " · " + fmt(price(x, p) / x.people) + " each" : ""}
 ${x.rooms && known(x.amount) && (!x.currency || x.currency === t.currency) ? " · " + fmt(price(x, p) / nights(x.start, x.end) / x.rooms) + "/room/night" : ""}</p>
 <p>${esc([x.family,x.door,known(x.bags)&&x.bags+" checked bag(s) each",x.inclusive&&"Fees: "+x.inclusive,x.layovers,x.rules,x.roomType,x.breakfast,x.cancel,x.arrival&&"Arrives "+x.arrival+" "+(x.arrivalTime||"")+" local",x.homeArrival&&"Home "+x.homeArrival+" "+(x.homeTime||"")+" local",x.legs, x.details, x.fees, x.protection, x.notes, known(x.amount) && freshness(x), known(x.stops) ? x.stops + (x.stops === 1 ? " stop" : " stops") : "", x.people && x.people + " travelers", x.rooms && x.rooms + " rooms"].filter(Boolean).join(" · "))}</p>
 ${row(link(x.url, "Source"), flight ? "" : maps(x), !flight && p.segments && !x.start ? hotelLinks(x,i) : searchLink(x, k))}
 ${row(btn(known(x.amount) ? (match.state === "match" ? "Use quote" : "Review quote") : "Add rate", "select:" + a), btn("Edit", "edit:" + a), btn("Copy", "copy:" + a))}</article>`;
        })
        .join("") ||
    (k === "places" ? '<p class="empty">Nothing here yet. Try another category or ' + (saved ? "tap ♡ on ideas you like." : "clear the search.") + "</p>" : "<p>No matches. Add a new record or clear your filters.</p>")
  );
}
function cityTicketPreview() {
  if (t.template !== "city-dates-2027" || t.currency !== "USD") return "";
  const tickets=[1,2,71,12].map(id=>t.places.find(x=>x.id===id));
  if (!tickets.every(x=>x?.observed==="2026-12-28" && !x.custom && known(x.amount))) return "";
  const subtotal=tickets.reduce((sum,x)=>sum+Math.round(price(x,p)*100),0)/100;
  return '<details class="guides"><summary>Saigon ticket audit · from '+fmt(subtotal)+' for '+p.people+'</summary><p>'+tickets.map(x=>esc(x.name)+": "+ticketPrice(x,cash(x))).join(" · ")+'</p><p>Optional activities, not automatically added to the itinerary or budget. Published prices checked Dec 28, 2026; meals, rides and other extras excluded. Reconfirm before travel.</p></details>';
}
function explore() {
  const n = fillDay ? p.items.filter((x) => x.start === fillDay && !x.routeTransfer).length : 0;
  return `<div class="heading"><h2 id="places">${fillDay ? "Pick ideas" : "Explore"}</h2>${btn("+ Activity", "add:places", "plain")}</div>
  ${fillDay ? `<div class="fillbar" role="status"><span>Adding to <b>${weekday(fillDay)}, ${date(fillDay)}</b> · ${n} planned</span>${btn("Done", "showDay:" + fillDay, "primary")}</div>` : t.places.length ? "" : ""}
  ${fillDay ? "" : cityTicketPreview()}${controls("places")}<div class="grid ideas" id="results">${results("places")}</div>
  <details class="guides" ${t.dest.length ? "" : "open"}><summary>Destination guides</summary><div class="heading"><h2>Where to?</h2>${btn("+ City", "add:dest")}</div><div class="grid destinations">${t.dest.map((x, i) => `<article>${t.sample && i < 6 ? '<span aria-hidden="true" class="stamp" style="background-position:' + i * 20 + '% center"></span>' : ""}<small>${esc(x.airport)}</small><h3>${esc(x.name)}</h3><p>${esc(x.notes)}</p>${row(maps(x), link(x.url, "Guide"), link(x.climate, "Climate"), btn("Explore", "focus:" + i), btn("Edit", "edit:dest:" + i))}</article>`).join("")}</div>
</details>
  ${p.scenarios ? "<small>Times are estimates. Food photos illustrate dishes. "+fx()+"</small>":""}`;
}
function dayChoices(act, placeId, current, town) {
  const stops = routeStops(p);
  return '<div class="choices">' + days().map((d) => {
    const events = p.items.filter((y) => y.start === d && !y.routeTransfer);
    const has = (placeId != null && events.some((y) => y.place === placeId)) || d === current;
    const stop = stops.find((s) => s.start <= d && d < day(s.start, s.count));
    const away = town && stop && stops.length > 1 && stop.city !== town;
    return `<button type="button" value="${d}" data-act="${act}:${d}" class="${away ? "away" : ""}" ${has ? "disabled" : ""}><small>${weekday(d)}</small>${date(d)}<small>${esc(has ? (d === current ? "Now" : "Added") : away ? stop.city : events.length ? [...new Set(events.map(itemIcon))].slice(0, 3).join("") : "Free")}</small></button>`;
  }).join("") + "</div>";
}
function sheet(i, full) {
  const x = t.places[i];
  slotPick = "";
  const slots = ["", "Morning", "Afternoon", "Evening"].map((s) =>
    `<button type="button" data-act="slot:${s}" aria-pressed="${s === ""}">${s || "Any time"}</button>`).join("");
  form.className = "sheet";
  form.onsubmit = (e) => e.preventDefault();
  form.innerHTML = `<button type="button" class="closeSheet" data-act="close" aria-label="Close">✕</button>
  ${full ? picture(x) : ""}<h2>${esc(x.name)}</h2>
  <div class="facts">${x.category ? fact(icon(x), x.category) : ""}${x.minutes ? fact("⏱", dur(+x.minutes)) : ""}${known(x.amount) ? fact("💵", ticketPrice(x,cash(x)) + (x.basis==="Group"?" group total":" for "+p.people)) : ""}</div>
  ${full ? `<p>${esc(x.notes)}</p>${placeFacts(x)}${row(maps(x), link(x.url, "Website"), link(x.priceSource, "Fare source"), btn(x.star ? "♥ Saved" : "♡ Save", "star:places:" + i), btn("Edit", "edit:places:" + i), btn("Copy", "copy:places:" + i))}` : ""}
  <h3>Which day?</h3><div class="slots" role="group" aria-label="Time of day">${slots}</div>
  ${dayChoices("addDay:" + i, x.id, "", x.city)}<p role="alert"></p>`;
  dialog.showModal();
}
function moveSheet(i) {
  const x = p.items[i];
  form.className = "sheet";
  form.onsubmit = (e) => e.preventDefault();
  const events=orderedDayItems(p,x.start).filter(y=>!y.routeTransfer), pos=events.indexOf(x);
  form.innerHTML = `<button type="button" class="closeSheet" data-act="close" aria-label="Close">✕</button><h2>Move ${esc(x.name)}</h2><div class="moveSteps">${pos>0?btn("↑ Earlier on this day","up:"+i):""}${pos<events.length-1?btn("↓ Later on this day","down:"+i):""}</div><h3>To which day?</h3>${dayChoices("moveTo:" + i, x.place ?? null, x.start, x.city)}<p role="alert"></p>`;
  dialog.showModal();
}
function toast(text, d, back) {
  document.querySelector(".toast")?.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.innerHTML = esc(text) + (d ? btn("View day", "showDay:" + d) : "") + (back ? btn("Undo", "undo") : "");
  app.append(el);
  setTimeout(() => el.remove(), 5000);
}

function itinerary() {
  let stars = t.places
    .map((x, i) =>
      x.star && !p.items.some((y) => y.place === x.id)
        ? `<div class="shelfIdea"><button type="button" class="shelfGrip reorderGrip" draggable="false" data-idea-grip="${i}" data-act="schedule:${i}" aria-label="Add ${esc(x.name)} (drag or tap)" title="Drag or tap to add"><span aria-hidden="true">⠿</span></button><button type="button" class="shelfText" data-act="schedule:${i}"><b>${esc(x.name)}</b><small>${esc([x.city, known(x.amount)?ticketPrice(x,cash(x)):"Price unknown"].filter(Boolean).join(" · "))}</small></button></div>`
        : "",
    )
    .join("");
  const strip = days().map((d) => {
    const n = p.items.filter((x) => x.start === d && !x.routeTransfer).length;
    return `<button type="button" data-act="jump:${d}" data-drop-day="${d}" aria-label="${weekday(d)}, ${date(d)}, ${n} planned"><small>${weekday(d)}</small><b>${+d.slice(8)}</b><span class="dots">${[...new Set(p.items.filter((x) => x.start === d && !x.routeTransfer).map(itemIcon))].slice(0, 2).join("")}</span></button>`;
  }).join("");
  return (
    '<div class="heading"><h2>Itinerary</h2>' +
    row(btn("Edit route","segments"),btn("+ Add event", "event:" + p.start, "plain")) +
    "</div>" +
    (p.notes ? '<p class="lede tip"><span aria-hidden="true">💡</span> ' + esc(p.notes) + "</p>" : "") +
    '<p class="reorderHint">Drag a grip onto a day or event to arrange your plan. Tap instead to choose a day. Times stay as entered.</p>' +
    '<div class="daystrip" role="group" aria-label="Jump to a day">' + strip + "</div>" +
    (stars ? '<section class="unplanned"><div class="shelfHeading"><b>Saved ideas</b><small>Drag or tap to add</small></div><div class="ideaShelf" aria-label="Saved, not planned yet">' + stars + "</div></section>" : "") + routeGuide() +
    days()
      .map((d, k) => {
        const events = orderedDayItems(p,d);
        const stop = routeStops(p).find(s=>s.start<=d && d<day(s.start,s.count));
        const stays = p.costs.filter(
          (x) => isCoveredStay(x) && x.start <= d && x.end > d,
        );
        const minutes=events.reduce((s,x)=>s+(+x.minutes||0)+(+x.buffer||0),0);
        let end = 0, lastStart = -1;
        const tail = `<div class="dayActions">${btn("+ Add ideas", "fill:" + d, "add")}${btn("+ Custom", "event:" + d, "plain")}</div></article>`;
        const slotOf = (x) => x.time ? (+x.time.slice(0, 2) < 12 ? "Morning" : +x.time.slice(0, 2) < 17 ? "Afternoon" : "Evening") : x.slot;
        const meter = Object.entries(slotIcon).map(([name, glyph]) => `<span class="${events.some((x) => !x.routeTransfer && slotOf(x) === name) ? "on" : ""}" title="${name}">${glyph}</span>`).join("");
        const where = stop?.city || events[0]?.city || (d===p.end ? "Departure" : "Open day");
        return `<article data-day="${d}" class="dayCard"><div class="dayHead"><span class="dateTile" aria-hidden="true"><small>${weekday(d)}</small><b>${+d.slice(8)}</b><small>${date(d).split(" ")[0]}</small></span>
 <div><h3><small>Day ${k + 1}</small><span class="sr-only">${date(d)} · </span>${d===p.end && !stop ? "✈️" : "📍"} ${esc(where)}</h3>
 <div class="facts">${fact("🏨", stays.map((x) => x.name).join(" + ") || (d === p.end ? "Check out" : "No hotel yet"))}${minutes ? fact("⏱", dur(minutes)) : ""}</div></div>
 <span class="meter" role="img" aria-label="Morning, afternoon and evening">${meter}</span></div>
 ${events.length?"":'<div class="freeDay"><span aria-hidden="true">😴</span>Free day</div>'}
 ${events
   .map((x) => {
     const i = p.items.indexOf(x),
       [h, m] = (x.time || "").split(":").map(Number),
       start = h * 60 + m;
     const warning =
       start + Number(x.minutes) > 1440
         ? "Overnight • verify arrival date and zone"
         : start < lastStart
           ? "Times out of order"
         : start - (+x.buffer || 0) < end
           ? "Time conflict"
           : h >= 21 && x.type === "Transfer"
             ? "Late travel • check hotel access"
             : x.type === "Transfer" && !x.minutes
               ? "Verify transit time"
               : "";
     if (x.time) {
       end = Math.max(end, start + (+x.minutes || 0));
       lastStart = Math.max(lastStart,start);
     }
     if (x.routeTransfer) return '<section class="event"><div><b>'+esc(x.name)+'</b><p>'+esc(x.notes)+'</p></div>'+btn("Transport","nav:3")+'</section>';
     const next = events[events.indexOf(x)+1];
     const pi = x.place == null ? -1 : t.places.findIndex((y) => y.id === x.place);
     const thumb = pi >= 0
       ? `<button type="button" class="thumb" data-act="place:${pi}" aria-label="Details for ${esc(x.name)}">${picture(t.places[pi])}</button>`
       : `<span class="thumb">${picture(x)}</span>`;
     const slot = x.slot && x.slot !== "Flexible" ? x.slot : "";
     const alert = (stop && x.city && x.city!==stop.city ? "Away from overnight city. " : "") + warning;
     return `<section data-index="${i}" class="event">${thumb}<div><h4>${esc(x.name)}</h4>
     <div class="facts">${fact(x.time ? "🕒" : slotIcon[slot] || "🕒", x.time || slot || "Any time", "slot")}${x.minutes ? fact("⏱", dur(+x.minutes)) : ""}${x.buffer ? fact("🚕", dur(+x.buffer)) : ""}${known(x.amount) ? fact("💵", ticketPrice(x,cash(x))) : ""}${alert ? fact("⚠️", alert, "warn") : ""}</div>
     ${pi < 0 && x.notes ? '<span class="note">' + esc(x.notes) + "</span>" : ""}</div>
     <div class="tools"><button type="button" class="reorderGrip" draggable="false" data-grip="${i}" data-act="moveItem:${i}" aria-label="Move ${esc(x.name)} (drag or tap)" title="Drag or tap to move"><span aria-hidden="true">⠿</span></button>${tool("✏️", "Edit " + x.name, "edit:items:" + i)}${tool("🗑️", "Remove " + x.name, "unplan:" + i)}<details><summary aria-label="More for ${esc(x.name)}" title="More">⋯</summary>${row(link(x.url,"Source"), maps(x), next && next.city && x.city ? link("https://www.google.com/maps/dir/?api=1&origin=" + enc(x.name + " " + x.city) + "&destination=" + enc(next.name + " " + next.city), "Route") : "", events.slice(0,events.indexOf(x)).some(y=>!y.routeTransfer) ? btn("↑", "up:" + i) : "", events.slice(events.indexOf(x)+1).some(y=>!y.routeTransfer) ? btn("↓", "down:" + i) : "")}</details></div></section>`;
   })
   .join("")}${tail}`;
      })
      .join("")
  );
}
function searchLink(x, k) {
  let people = x.people || p.people,
    start =
      x.start || (k === "hotels" ? p.hotelsQuery?.start : null) || p.start,
    end = x.start ? x.end : p.hotelsQuery?.end || p.end;
  if (k === "hotels") {
    people = x.people || p.hotelsQuery?.people || p.people;
    x = { ...x, rooms: x.rooms || p.hotelsQuery?.rooms || 1 };
    let q = [x.name, x.city].filter(Boolean).join(" ");
    return (
      link(
        "https://www.booking.com/searchresults.html?" +
          new URLSearchParams({
            ss: q,
            checkin: start,
            checkout: end,
            group_adults: people,
            no_rooms: x.rooms || 1,
            group_children: 0,
            selected_currency: t.currency,
          }),
        "Booking",
      ) +
      " " +
      link(
        "https://www.google.com/travel/search?q=" +
          enc(
            q +
              " hotels " +
              start +
              " to " +
              end +
              " " +
              people +
              " adults " +
              (x.rooms || 1) +
              " rooms",
          ),
        "Google Hotels",
      )
    );
  }
  const simple = x.name?.match(/^([A-Z]{3})\s*(→|↔)\s*([A-Z]{3})$/);
  let q = simple && !x.legs ? (simple[2] === "↔" && end ? "Round-trip flights from "+simple[1]+" to "+simple[3]+" departing "+start+" returning "+end : "One-way flights from "+simple[1]+" to "+simple[3]+" on "+start)+" for "+people+" adults "+(x.cabin || "Economy") : [
    x.name,
    start,
    end,
    x.legs,
    people + " adults",
    x.cabin || "Economy",
    x.preferences,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    (simple ? link("https://www.kayak.com/flights/"+simple[1]+"-"+simple[3]+"/"+start+(simple[2]==="↔" && end ? "/"+end : "")+"/"+people+"adults","KAYAK")+" " : "") +
    link(
      "https://www.google.com/travel/flights?q=" +
        enc(q) +
        "&curr=" +
        (t.currency),
      "Google Flights",
    ) +
    " " +
    link(
      "https://www.google.com/search?q=" +
        enc("site:skyscanner.com flights " + q),
      "Find on Skyscanner",
    )
  );
}
function journeyLegs() {
  return p.items.map((item, i) => {
    const m = item.type === "Transfer" && item.name.match(/^([A-Z]{3})\s*→\s*([A-Z]{3})/);
    return m ? {index:i, name:m[1]+" → "+m[2], start:m[1] === t.origin ? (p.flightsQuery?.start || item.start) : item.start, people:p.people, cabin:p.flightsQuery?.cabin||"Economy",
      scope: m[1] === t.origin || m[2] === t.origin ? "International" : m[1] === "TYO" || m[2] === "TYO" ? "Other" : "Domestic"} : null;
  }).filter(Boolean);
}
function quotes(k) {
  let flight = k === "flights",
    q = p[k + "Query"] || (flight ? defaultFlightQuery(t, p) : null);
  const originIssue = flight && flightQueryIssue(t,q);
  return `<div class="heading"><h2>${flight ? "Flights" : "Hotels"}</h2>${btn("+ Add quote", "add:" + k, "primary")}</div>
 ${p.scenarios ? travelPanel(flight,q) : ""}
 <details class="providers" ${matchMedia("(min-width:981px)").matches ? "open" : ""}><summary>Search providers & dates</summary><p>Opens an external search. Confirm dates, party, fees and availability there. Prices here are saved observations, not live fares. Use the provider links to refresh exact dates, then save a new quote. Unmatched prices and estimates are never confirmed booking totals.</p>
 ${row(btn("Set route & dates", "query:" + k), q && !originIssue ? searchLink(q, k) : "", flight && t.sample ? link("https://www.vietnamairlines.com/en-vn/flights-from-ho-chi-minh-city-to-phu-quoc", "SGN → PQC") : "")}
 ${q ? "<p>" + esc([q.name, q.start, q.end, q.legs, q.people + " adults", q.cabin, q.preferences].filter(Boolean).join(" · ")) + "</p>" : ""}
 ${originIssue ? '<p class="quote-match mismatch">Review this saved route: ' + esc(originIssue) + '. Set route & dates before using a long-haul quote.</p>' : flight && q?.originMode === "custom" ? '<p>Custom flight origin · independent of home airport ' + esc(t.origin) + '</p>' : ""}
 ${
   flight && q?.end && !q.legs && !originIssue
     ? "<h3>Same length · " +
       nights(q.start, q.end) +
       " nights between flights</h3>" +
       [-2, -1, 0, 1, 2]
         .map((n) => {
           let start = day(q.start, n),
             end = day(q.end, n),
             xs = t.flights.filter(
               (x) =>
                 x.name === q.name &&
                 !x.legs &&
                 x.start === start &&
                 x.end === end &&
                 x.people === q.people &&
                 (x.cabin || "Economy") === q.cabin,
             );
           return row(
             "<b>" + range({ start, end }) + "</b>",
             xs.map((x) => amount(x) + " " + esc(x.status)).join(", ") ||
               "Unknown",
             searchLink({ ...q, start, end }, k),
           );
         })
         .join("")
     : ""
 }
 </details>${flight ? '<details class="providers"><summary>Find flights for each transfer</summary><p>Search individual segments using your itinerary dates. Long-haul segments may need to be booked together; one-way searches are not through-ticket prices.</p>' +
 journeyLegs().map(x => row("<b>"+esc(x.name)+" · "+date(x.start)+"</b>", searchLink(x,k), x.scope !== "International" ? btn("Save leg quote","legquote:"+x.index) : "")).join("") + "</details>" :
 '<details class="providers"><summary>Find hotels for each city</summary><p>Dates come from your itinerary. Verify the location, room count and check-in/out dates.</p>' + routeStops(p).filter(x=>x.city!=="Open").map(x=>row("<b>"+esc(x.city)+" · "+x.count+" nights</b>", searchLink({name:x.city,start:x.start,end:day(x.start,x.count),people:p.people,rooms:p.hotelsQuery?.rooms||1},k))).join("") + "</details>"}
 ${!flight ? "<p>" + b.gaps + " uncovered nights · " + b.overlap + " overlapping nights</p>" : ""}
 ${flight ? "" : calendar(true)}${controls(k)}<div class="grid" id="results">${results(k)}</div>`;
}
function budget() {
  return `<div class="heading"><h2>Budget · ${esc(t.currency)}</h2>${btn("+ Cost", "add:costs", "primary")}</div>
 ${p.scenarios ? scenarioPanel() : ""}
 <article><small>GROUP SUBTOTAL</small><h2>${total(b)}</h2><p>${total(b) === "Unknown" ? "Unknown" : fmt(b.low / p.people) + " – " + fmt(b.high / p.people)} each · ${b.missing} unknowns excluded · target ${fmt(t.cap)}</p>
 <p>${b.rows.filter(x => x.review).length} previous-plan or unmatched costs need review. Unknowns are excluded, not free. ${known(t.cap) ? (b.high > +t.cap ? fmt(b.high - t.cap) + " over target" : fmt(+t.cap - b.high) + " remaining before unknowns") : ""}</p>
 <p>Includes selected estimates and historical prices. Replace allowances as you add exact costs. Review transfer events against flight charges.</p></article>
 ${budgetChart()}${b.rows
   .map((x) => {
     let cost = p.costs.includes(x),
       k = cost ? "costs" : "items";
     return `<section class="event"><div><small>${esc(x.status || "Estimate")} · ${esc(x.basis || "Group")}${x.checked && ["Observed","Historical"].includes(x.status) ? " · "+esc(freshness(x)) : ""} ${esc(x.start || "")}</small><h4>${esc(x.name)}</h4>${x.review ? '<p class="quote-match mismatch">' + esc(x.review) + " · previous amount " + fmt(x.amount) + " (excluded)</p>" : ""}${esc(x.notes)}${x.inclusive && x.inclusive!=="All included"?" · Check extra fees":""}${x.taxPercent ? " · quoted base "+fmt(x.amount)+" + "+esc(x.taxPercent)+"% tax" : ""}${x.rate ? " · " + esc(x.amount) + " " + esc(x.local) + " × " + esc(x.rate) + " " + esc(x.checked) : ""}</div>${row("<strong>" + amount(x) + (price(x,p)!==null ? " · "+fmt(price(x,p)/p.people)+" each" : "") + "</strong>", x.computed ? "" : btn("Edit", "edit:" + k + ":" + list(k).indexOf(x)))}</section>`;
   })
   .join("")}${row(btn("Export CSV", "csv"), btn("Print plan", "print"))}`;
}
function checklist() {
  return (
    '<div class="heading"><h2>Checklist</h2>' +
    btn("+ Task", "add:tasks") +
    "</div><p>Confirm requirements with official sources. Keep sensitive documents and payment details out of this planner.</p>" +
    p.tasks
      .map(
        (x, i) =>
          '<section class="event">' +
          row(
            '<span class="printTask">' + esc(x.name) + "</span>",
            btn(
              (x.done ? "✓ " : "○ ") + x.name,
              "done:" + i,
              x.done ? "active" : "",
            ),
            esc(x.notes),
            link(x.url, "Reference"),
          ) +
          btn("Edit", "edit:tasks:" + i) +
          "</section>",
      )
      .join("")
  );
}
function legacySample(x) {
  return x.sample || x.cityOption || ["vietnam-2027","tokyo-vietnam"].includes(x.template);
}
function tripLabel(x,i) {
  return legacySample(x) && x!==t ? "Archived trip "+(i+1)+" · "+range(x.plans[x.active]) : x.name;
}
function library() {
  return (
    "<h2>My trips</h2>" + btn("Vietnam 2027 sample","vietnam","primary") +
    state.trips
      .map(
        (x, i) =>
          "<article>" +
          row(
            "<h3>" + esc(tripLabel(x,i)) + "</h3>",
            btn("Open", "open:" + i),
            btn("Duplicate", "duplicate:" + i),
            btn("Delete", "delete:" + i),
          ) +
          "</article>",
      )
      .join("") +
    "<h2>Current trip</h2>" +
    row(
      btn("Settings", "settings"),
      btn("Export JSON", "export"),
      btn("Print itinerary & costs", "print"),
    ) +
    '<p>Backups include private notes. Save yours before clearing browser data. Imports add a separate trip.</p><label>Import trip JSON<input type="file" id="file" accept=".json"></label><h2>Import CSV</h2><p>Use the trip currency. Include name, city, notes and url. Activities can include category and minutes. Quotes need start, people, amount and basis (Group or Person). Hotels require end and rooms, with Group or Night basis. Use YYYY-MM-DD dates. Add checked, details and status for price history.</p><select id="collection" aria-label="Import into"><option value="places">Activities</option><option value="flights">Flights</option><option value="hotels">Hotels</option></select><input type="file" id="csvfile" aria-label="Import CSV" accept=".csv">'
  );
}
const field = (key, label, type = "text", required = false) => ({
  key,
  label,
  type,
  required,
});
const period = field("slot","Time of day",["Flexible","Morning","Afternoon","Evening"]);
const name = field("name", "Name", "text", true),
  start = field("start", "Start date", "date", true),
  end = field("end", "End date", "date", true),
  people = field("people", "Adults", "count", true),
  rooms = field("rooms", "Rooms", "count", true),
  notes = field("notes", "Notes", "textarea"),
  url = field("url", "Source URL", "url"),
  locationField = field("city", "City"),
  duration = field("minutes", "Duration (minutes)", "number"),
  checked = field("checked", "Checked on", "date"),
  money = field("amount", "Amount • blank if unknown", "number"),
  basis = field("basis", "Price per", ["Group", "Person"]),
  status = field("status", "Evidence", [
    "Manual",
    "Observed",
    "Estimate",
    "Booked",
    "Historical",
    "Unavailable",
  ]);
function modal(title, x, fields, save, remove) {
  form.className = "";
  const quick = x.place && !remove && x.type === "Activity";
  if (quick) {
    title = x.name;
    fields = [
      field("start", "Which day?", "date", true),
      period, field("time", "Start time (optional)", "time"),
    ];
  }
  form.innerHTML =
    "<h2>" +
    esc(title) +
    '</h2><div class="fields">' +
    fields
      .map(({ key, label, type, required }) => {
        let v = esc(x[key]),
          attrs = ' name="' + key + '" ' + (required ? "required" : "");
        return (
          "<label>" +
          esc(label) +
          (Array.isArray(type)
            ? "<select" +
              attrs +
              ">" +
              type
                .map(
                  (o) =>
                    "<option " +
                    (o === x[key] ? "selected" : "") +
                    ">" +
                    esc(o) +
                    "</option>",
                )
                .join("") +
              "</select>"
            : type === "textarea"
              ? "<textarea" + attrs + ">" + v + "</textarea>"
              : "<input" +
                attrs +
                ' type="' +
                (type === "count" ? "number" : type) +
                '" value="' +
                v +
                '" ' +
                (type === "number"
                  ? 'min="0" step="any"'
                  : type === "count"
                    ? 'min="1" max="999"'
                    : key === "city"
                      ? 'list="cities"'
                      : "") +
                ">") +
          "</label>"
        );
      })
      .join("") +
    '</div><datalist id="cities">' +
    t.dest.map((x) => "<option>" + esc(x.name) + "</option>").join("") +
    '</datalist><p role="alert"></p>' +
    row(
      '<button class="primary">Save</button>',
      btn("Cancel", "close"),
      remove ? btn("Delete", "remove") : "",
    );
  if (quick) {
    const input = form.elements.namedItem("start");
    input.min = p.start;
    input.max = p.end;
    const choices = document.createElement("div");
    choices.className = "choices";
    const dates = days();
    function highlight() {
      for (const choice of choices.children)
        choice.setAttribute("aria-pressed", choice.value === input.value);
    }
    for (const d of dates) {
      const button = document.createElement("button");
      button.type = "button";
      button.value = d;
      const events = p.items.filter((y) => y.start === d);
      const existing = events.some((y) => y.place === x.place);
      button.disabled = existing;
      button.innerHTML =
        date(d) +
        "<small>" +
        esc(
          existing
            ? "Added"
            : events.some((y) => y.type === "Transfer")
              ? "Travel day"
              : events.find((y) => y.city)?.city || "Open",
        ) +
        "</small>";
      button.onclick = () => {
        input.value = d;
        highlight();
      };
      choices.append(button);
    }
    input.value =
      dates.find(
        (d) =>
          p.items.some(
            (y) => y.start === d && y.city === x.city && y.type !== "Transfer",
          ) && !p.items.some((y) => y.start === d && y.place === x.place),
      ) ||
      dates.find(
        (d) => !p.items.some((y) => y.start === d && y.place === x.place),
      ) ||
      p.start;
    input.oninput = highlight;
    highlight();
    form.querySelector("h2").after(choices);
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    try {
      let next = { ...x };
      for (let f of fields) {
        let v = form.elements.namedItem(f.key).value.trim();
        if (f.required && !v) throw Error("Enter " + f.label);
        if (f.type === "url" && v && !/^https?:\/\//i.test(v))
          throw Error("Use an http or https link");
        next[f.key] = ["number", "count"].includes(f.type) && v !== "" ? +v : v;
      }
      change(() => save(next));
      dialog.close();
      if (quick) {
        const toast = document.createElement("div");
        toast.className = "toast";
        toast.setAttribute("role", "status");
        toast.innerHTML =
          "Added to " +
          date(next.start) +
          btn("View day", "showDay:" + next.start);
        app.append(toast);
        setTimeout(() => toast.remove(), 5000);
      }
    } catch (e) {
      $("form [role=alert]").textContent = e.message;
    }
  };
  if (remove)
    $('[data-act="remove"]').onclick = () => {
      if (confirm("Delete this record?")) {
        change(remove);
        dialog.close();
      }
    };
  dialog.showModal();
}

function editor(k, i = -1, defaults = {}) {
  let a = list(k),
    flight = k === "flights",
    hotel = k === "hotels",
    x = a[i] || {
      ...(flight || hotel
        ? {
            ...p[k + "Query"],
            people: p[k + "Query"]?.people || p.people,
            checked: today(),
            ...(hotel
              ? {
                  rooms: p.hotelsQuery?.rooms || 1,
                  start: p.hotelsQuery?.start || p.start,
                  end: p.hotelsQuery?.end || p.end,
                  type: "Hotel",
                }
              : {}),
          }
        : {}),
      ...defaults,
    };
  if (hotel && !x.start) {
    const q = p.hotelsQuery;
    const dates = days().filter((d) =>
      p.items.some((y) => y.start === d && y.city === x.city),
    );
    const segment = stays(p).find(s=>s.city===x.city);
    const first = segment?.start || q?.start || dates[0] || p.start;
    let last = first;
    while (dates.includes(last) && last < p.end) last = day(last, 1);
    x = {
      ...x,
      start: first,
      end: segment?.end || q?.end || (last === first ? p.end : last),
      people: q?.people || p.people,
      rooms: q?.rooms || 1,
      checked: today(),
    };
  }
  if (flight && !x.cabin && /\beconomy\b/i.test(x.details || "")) x = {...x, cabin:"Economy"};
  const fields = {
    dest: [
      name,
      field("airport", "Airport"),
      field("zone", "IANA time zone"),
      notes,
      url,
    ],
    places: [
      name,
      locationField,
      field("category", "Category"), field("area","Neighborhood"), field("tags","Interests (space separated)"), field("hours","Published hours"),
      duration,
      money,
      basis,
      notes,
      url,
    ],
    items: [
      name,
      locationField,
      start,
      period, field("time", "Local start", "time"),
      duration,
      field("buffer", "Travel before (min)", "number"),
      field("type", "Type", ["Activity", "Transfer", "Rest", "Meal", "Other"]),
      field("status", "Status", ["Idea", "Planned", "Booked", "Done"]),
      money,
      basis,
      notes,
      url,
    ],
    costs: [
      name,
      ...(x.type === "Hotel" ? [start, end, rooms, people] : []),
      money,
      field("high", "High estimate", "number"),
      field("taxPercent", "Additional tax % (only if excluded in quote)", "number"),
      field(
        "basis",
        "Price per",
        x.type === "Hotel" ? ["Group", "Night"] : ["Group", "Person", "Daily", "Trip night", "Person-night", "Uncovered night"],
      ),
      status,
      field("local", "Local currency code (optional)"),
      field("rate", "Base currency per local unit", "number"),
      checked,
      notes,
      url,
    ],
    tasks: [name, notes, url],
    flights: [
      field("name", "Route e.g. ATL ↔ SGN", "text", true),
      start,
      field("end", "Return departure", "date"),
      people,
      field("cabin", "Cabin"),
      field("bags","Checked bags per passenger","number"),
      field("arrival","Outbound arrival · local date","date"),field("arrivalTime","Arrival time at destination","time"),
      field("homeArrival","Return arrival · local date","date"),field("homeTime","Arrival time at home","time"),
      field("family","Fare family"),
      field("door","Door-to-door time each way"),
      field("inclusive","Taxes, bags and seat fees",["Unknown","All included","Additional fees"]),
      field("layovers","Layovers and durations"),
      field("rules","Changes, refunds and seat selection"),
      field("scope", "Journey", ["International", "Domestic", "Other"]),
      field("legs", "Extra legs, dates & airports", "textarea"),
      money,
      basis,
      status,
      field("stops", "Stops each way", "number"),
      duration,
      field("details", "Carrier, segments, local times & zones", "textarea"),
      field("fees", "Baggage, seat fees & fare rules"),
      field("currency", "Quote currency (leave blank for trip currency)"),
      field("protection", "Connection protection", [
        "Unknown",
        "Protected",
        "Separate tickets",
      ]),
      notes,
      checked,
      url,
    ],
    hotels: [
      name,
      locationField,
      start,
      end,
      rooms,
      people,
      money,
      field("inclusive","Taxes and fees",["Unknown","All included","Additional fees"]),field("roomType","Room type"),field("breakfast","Breakfast"),field("cancel","Cancellation deadline & policy"),
      field("basis", "Price per", ["Group", "Night"]),
      field("taxPercent", "Additional tax % (only if excluded)", "number"),
      status,
      field(
        "details",
        "Room, view, amenities, taxes & cancellation",
        "textarea",
      ),
      field("currency", "Quote currency (leave blank for trip currency)"),
      notes,
      checked,
      url,
    ],
  };
  modal(
    (i < 0 ? "Add " : "Edit ") +
      {
        flights: "flight",
        hotels: "stay",
        items: "event",
        places: "activity",
        dest: "destination",
        tasks: "task",
        costs: "cost",
      }[k] +
      " · " +
      t.currency,
    x,
    fields[k],
    (y) => {
      if (hotel) y.type = "Hotel";
      if (hotel || flight) {
        y.currency = (y.currency || t.currency).toUpperCase();
        if (!/^[A-Z]{3}$/.test(y.currency)) throw Error("Enter a three-letter currency code.");
      }
      if ((k === "costs" || k === "items") && y.review) {
        if (!confirm("Confirm this amount is appropriate for this plan?")) throw Error("Cost remains excluded until reviewed.");
        if (y.type === "Flight") {
          y.status = "Estimate";
          y.notes = "Manually reviewed planning estimate. " + (y.notes || "");
          delete y.type;
          delete y.start; delete y.end; delete y.people;
        }
        delete y.review;
      }
      if (
        k === "costs" &&
        (y.local || y.rate) &&
        (!y.rate || !y.checked || !y.local)
      )
        throw Error(
          "Enter the local currency code, FX rate and reference date together.",
        );
      if ((hotel || flight) && known(y.amount) && !y.checked)
        throw Error("Add the date this price was checked.");

      if (k === "places" && i < 0) y.id = crypto.randomUUID();
      if (k==="places" && (y.amount!==x.amount || y.basis!==x.basis || y.name!==x.name)) {
        delete y.vnd;
        delete y.priceQualifier;
        delete y.priceSource;
        delete y.photo;
        y.custom=true;
      }
      if (k === "items" && (y.amount!==x.amount || y.basis!==x.basis)) delete y.priceQualifier;
      if (k === "items" && y.start!==x.start) delete y.itineraryOrder;
      if (
        k === "items" &&
        y.place &&
        a.some((z, j) => j !== i && z.place === y.place && z.start === y.start)
      )
        throw Error("Already scheduled on this day.");
      if (flight || hotel) {
        // The budget holds a snapshot. Editing the library never silently
        // substitutes a different quote in an already selected plan.
        if (i<0 || !y.quoteId) y.quoteId=crypto.randomUUID();
        if (i>=0 && x.quoteId && JSON.stringify(y)!==JSON.stringify(x))
          for (const plan of t.plans) for (const cost of plan.costs)
            if (cost.quoteId===x.quoteId && cost.status!=="Booked") cost.review="Source quote edited. Select an updated quote.";
      }
      if (i < 0) a.push(y);
      else a[i] = y;
      if (k === "items") a.sort((a, b) => a.start.localeCompare(b.start));
    },
    i >= 0 ? () => a.splice(i, 1) : null,
  );
}
function addTrip(x) {
  state.trips.push(x);
  state.current = state.trips.length - 1;
}
function editTrip(fresh) {
  modal(
    fresh ? "New trip" : "Trip settings",
    fresh
      ? { start: today(), end: day(today(), 7), people: 2, currency: "USD" }
      : t,
    [
      name,
      field("origin", "Home airport"),
      field("cap", "Group budget", "number"),
      ...(fresh
        ? [field("currency", "Currency code", "text", true), start, end, people]
        : []),
    ],
    (x) => {
      if (fresh)
        addTrip(
          blank(
            x.name,
            x.start,
            x.end,
            x.people,
            x.currency.toUpperCase(),
            x.origin,
            x.cap,
          ),
        );
      else {
        updateHomeAirport(t,x.origin);
        Object.assign(t,{...x,origin:t.origin});
      }
      view = 0;
    },
  );
}
function editPlan() {
  modal(
    "Plan · date or party changes create a copy",
    p,
    [name, start, end, people, notes],
    (x) => {
      if (x.start === p.start && x.end === p.end && x.people === p.people) {
        Object.assign(p, x);
        return;
      }
      const q = variantPlan(t, p, x);
      if (!confirm("Create a separate plan? Nightly and per-person estimates recalculate; previous quotes and ambiguous group amounts remain visible but excluded until reviewed.")) throw Error("No changes saved.");
      t.active = t.plans.push(q) - 1;
    },
  );
}
function query(k) {
  let flight = k === "flights";
  modal(
    "Provider search",
    p[k + "Query"] || (flight ? defaultFlightQuery(t, p) : null) || {
      name: flight
        ? [t.origin, t.dest[0]?.airport].filter(Boolean).join(" ↔ ")
        : t.dest[0]?.name || "",
      start: flight && t.sample ? day(p.start, -1) : p.start,
      end: p.end,
      rooms: 1,
      people: p.people,
      cabin: "Economy",
    },
    [
      field(
        "name",
        flight
          ? "Route • use → for one-way or ↔ for return"
          : "City or property",
        "text",
        true,
      ),
      start,
      flight ? field("end", "Return departure (optional)", "date") : end,
      people,
      ...(flight
        ? [
            field("cabin", "Cabin"),
            field("legs", "Extra legs, dates & airports", "textarea"),
            field("bags","Checked bags per passenger","number"),field("preferences", "Bags, stops, time limits"),
          ]
        : [rooms,field("roomType","Room type")]),
    ],
    (x) => {
      if (x.end && x.end <= x.start) throw Error("Check the date range");
      if (flight && x.autoRoute && (x.name!==p.flightsQuery.name || x.legs!==p.flightsQuery.legs)) x.autoRoute=false;
      if (p.scenarios && (x.people!==p.people || (flight && x.end!==p.end))) throw Error("Edit plan dates or travelers first.");
      p[k + "Query"] = flight ? explicitFlightQuery(t,x) : x;
      if (flight) for (const cost of p.costs.filter(y => y.type === "Flight" && known(y.amount))) {
        const match = quoteMatch(cost, t, p);
        if (match.state !== "match") cost.review = "Search changed: " + [...match.mismatch, ...match.unknown].join(", ");
      }
    },
  );
}
function selectQuote(k, i) {
  let x = t[k][i],
    hotel = k === "hotels";
  if (x.status === "Unavailable") throw Error("Update availability first.");
  if (!known(x.amount) || !x.start) return editor(k, i);
  const match = quoteMatch(x, t, p, hotel);
  if (match.state !== "match") throw Error((match.state === "mismatch" ? "Quote does not fit this plan: " : "Quote needs more information: ") + [...match.mismatch, ...match.unknown].join(", ") + ". Edit the quote or search. It remains saved for reference.");
  if (hotel && p.costs.some(y => isCoveredStay(y) && y.start < x.end && y.end > x.start))
    throw Error("Stay overlaps another selection. Remove or edit the existing stay in Budget first.");
  const isDomestic = x.scope === "Domestic" || x.scope === "Other";
  const old = p.costs.find(y=>x.quoteId && y.quoteId===x.quoteId && y.review) ||
    (!hotel && (p.costs.find(y => (y.name === x.name || y.route === x.name) && y.type !== "Hotel" && (!isDomestic || y.start===x.start)) ||
    (!isDomestic && p.costs.find(y => y.name === "International flights" || (p.scenarios && y.type==="Flight" && !["Domestic","Other"].includes(y.scope) && !y.review)))));
  if (!confirm((p.scenarios && x.inclusive!=="All included"?"Fees unconfirmed. Use only as a partial estimate? ":"")+(["Historical","Observed"].includes(x.status) ? "Saved observation, not guaranteed live availability. " : "") + "Use " + amount(x) + " for " + x.people + " travelers? " + (old ? "Replaces " + old.name + ". " : "") + "Verify fees and inclusions.")) return;
  change(() => {
    if (old) p.costs.splice(p.costs.indexOf(old), 1);
    if (hotel) {
      const allowance = p.costs.find(y => y.name === "Accommodation" && !y.review);
      if (allowance && allowance.basis !== "Uncovered night") {
        const remaining = nights(p.start, p.end) - coveredNights(p);
        if (allowance.basis === "Group" && remaining > 0) {
          for (const key of ["amount", "high"]) if (known(allowance[key])) allowance[key] /= remaining;
        }
        if (["Group", "Trip night"].includes(allowance.basis)) {
          allowance.basis = "Uncovered night";
          allowance.notes = "Nightly estimate for uncovered nights only; updates when stays change.";
        }
      }
    }
    p.costs.push({...x, type: hotel ? "Hotel" : "Flight", route: x.name, currency: x.currency || t.currency});
  });
  nav(6);
}
function download(filename, content) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function csv() {
  const rows = [
    ["Name", "Status", "Date", "Currency", "Low", "High", "Unit", "Original amount", "Review reason"],
    ...b.rows.map((x) => [
      x.name,
      x.status,
      x.start,
      t.currency,
      price(x, p),
      price(x, p, true),
      x.basis || "Group", x.amount, x.review || "",
    ]),
  ];
  download(
    "budget.csv",
    rows
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/^[\s]*[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n"),
  );
}
function addIdea(i,d,{slot="",targetIndex=null,after=false,append=false,allowAway=false}={}) {
  const x=t.places[i];
  change(()=>addItineraryIdea(p,x,d,{slot,targetIndex,after,append,allowAway}));
  toast("Added to "+weekday(d)+", "+date(d),fillDay?"":d,true);
}
function move(i, d, targetIndex=null, after=false) {
  const draft={...p,items:structuredClone(p.items)};
  const moved=draft.items[i];
  if(!moveItineraryItem(draft,i,d,targetIndex,after)) return false;
  change(() => { p.items=draft.items; });
  app.querySelector('[data-grip="'+p.items.indexOf(moved)+'"]')?.focus({preventScroll:true});
  return true;
}
function eventDrop(x,y) {
  const hit=document.elementFromPoint(x,y);
  if (!hit) return null;
  const date=hit.closest("[data-drop-day]");
  if (date) return {el:date,date:date.dataset.dropDay,index:null,after:false};
  const card=hit.closest("[data-day]");
  if (!card) return null;
  const event=hit.closest("[data-index]");
  if (!event) return {el:card,date:card.dataset.day,index:null,after:false};
  const box=event.getBoundingClientRect();
  return {el:event,date:card.dataset.day,index:+event.dataset.index,after:y>box.top+box.height/2};
}
function paintDrag() {
  if (!drag?.active) return;
  drag.drop?.el.classList.remove("drop-before","drop-after","drop-day");
  drag.drop=eventDrop(drag.x,drag.y);
  if (drag.drop && (drag.idea || drag.drop.index!==drag.index))
    drag.drop.el.classList.add(drag.drop.index===null?"drop-day":drag.drop.after?"drop-after":"drop-before");
  drag.label.style.left=Math.max(8,Math.min(drag.x+12,innerWidth-drag.label.offsetWidth-8))+"px";
  drag.label.style.top=Math.max(8,Math.min(drag.y+14,innerHeight-drag.label.offsetHeight-8))+"px";
}
function dragFrame() {
  if (!drag?.active) return;
  // Scroll only while holding the dedicated grip near the viewport edge.
  const edge=70, speed=drag.y<edge?-Math.ceil((edge-drag.y)/5):drag.y>innerHeight-edge?Math.ceil((drag.y-innerHeight+edge)/5):0;
  if(speed) { window.scrollBy(0,speed); paintDrag(); }
  drag.frame=requestAnimationFrame(dragFrame);
}
function endDrag(event,cancel=false) {
  if (!drag || (event && event.pointerId!==drag.id)) return;
  const current=drag;
  if(current.active && event && !cancel) {
    current.x=event.clientX; current.y=event.clientY; paintDrag();
  }
  drag=null;
  cancelAnimationFrame(current.frame);
  current.drop?.el.classList.remove("drop-before","drop-after","drop-day");
  current.el.closest(".event,.shelfIdea")?.classList.remove("dragging");
  current.label?.remove();
  if(current.el.hasPointerCapture(current.id)) current.el.releasePointerCapture(current.id);
  if(!current.active) {
    // A normal click opens the sheet. Capture can suppress click for a touch
    // on the saved shelf, so use a fallback after the native click has settled.
    if(current.idea && !cancel && event?.pointerType==="touch")
      setTimeout(()=>{if(!dialog.open && current.el.isConnected && current.plan===p) sheet(current.index,false);},60);
    return;
  }
  suppressGripClick=true;
  setTimeout(()=>suppressGripClick=false,300);
  if(cancel || !current.drop || (!current.idea && current.drop.index===current.index) || current.plan!==p ||
      current.item!==(current.idea?t.places[current.index]:p.items[current.index]) || !current.el.isConnected) return;
  try {
    if(current.idea) {
      addIdea(current.index,current.drop.date,{targetIndex:current.drop.index,after:current.drop.after,append:true});
      return;
    }
    const oldDate=p.items[current.index].start;
    if (move(current.index,current.drop.date,current.drop.index,current.drop.after))
      toast(oldDate===current.drop.date?"Order updated":"Moved to "+weekday(current.drop.date)+", "+date(current.drop.date),oldDate===current.drop.date?"":current.drop.date,true);
  } catch(err) { toast(err.message); }
}
app.addEventListener("pointerdown",e=>{
  // A fresh deliberate press is not the synthesized click from an earlier drag.
  if(!drag && e.isPrimary) suppressGripClick=false;
  const grip=e.target.closest("[data-grip],[data-idea-grip]");
  if(!grip || !e.isPrimary || e.button!==0 || drag) return;
  const idea=grip.hasAttribute("data-idea-grip"), index=+(idea?grip.dataset.ideaGrip:grip.dataset.grip);
  drag={id:e.pointerId,index,idea,plan:p,item:idea?t.places[index]:p.items[index],el:grip,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,active:false};
  grip.setPointerCapture(e.pointerId);
  if (e.pointerType==="mouse") { e.preventDefault(); grip.focus({preventScroll:true}); }
});
app.addEventListener("dragstart",e=>{if(drag)e.preventDefault();});
app.addEventListener("pointermove",e=>{
  if(!drag || e.pointerId!==drag.id) return;
  drag.x=e.clientX; drag.y=e.clientY;
  if(!drag.active && Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<8) return;
  if(!drag.active) {
    drag.active=true;
    drag.el.closest(".event,.shelfIdea").classList.add("dragging");
    drag.label=document.createElement("span");
    drag.label.className="dragPreview";
    drag.label.textContent=drag.item.name;
    drag.label.setAttribute("aria-hidden","true");
    app.append(drag.label);
    drag.frame=requestAnimationFrame(dragFrame);
  }
  e.preventDefault();
  paintDrag();
},{passive:false});
app.addEventListener("pointerup",e=>endDrag(e));
app.addEventListener("pointercancel",e=>endDrag(e,true));
app.addEventListener("lostpointercapture",e=>endDrag(e,true));
document.addEventListener("keydown",e=>{if(e.key==="Escape" && drag)endDrag(null,true);});
app.addEventListener("click",e=>{
  if(suppressGripClick && (e.target.closest("[data-grip],[data-idea-grip]") || e.target===app)) {
    e.preventDefault();e.stopPropagation();suppressGripClick=false;
  }
},true);
document.addEventListener("click", (e) => {
  if (!e.target.closest("nav")) $("nav details")?.removeAttribute("open");
  const target = e.target.closest("[data-act]");
  if (!target) return;
  const [action, k, j] = target.dataset.act.split(":"),
    i = +k;
  try {
    switch (action) {
      case "showDay":
        nav(2);
        return document
          .querySelector('[data-day="' + k + '"]')
          .scrollIntoView();
      case "jump":
        return document
          .querySelector('[data-day="' + k + '"]')
          .scrollIntoView();
      case "nav":
        return nav(i);
      case "close":
        return dialog.close();
      case "undo": {
        let u = undo;
        const inToast = !!target.closest(".toast");
        change(() => (state = u));
        undo = null;
        return inToast ? render() : nav(0);
      }
      case "place":
        return sheet(i, true);
      case "slot":
        slotPick = k;
        for (const el of target.parentNode.children) el.setAttribute("aria-pressed", el === target);
        return;
      case "kind":
        kind = k === "" ? "" : categories()[i];
        if (k === "") saved = false;
        return render();
      case "town":
        city = k === "" ? "" : towns_()[i];
        return render();
      case "fill":
        nav(1);
        fillDay = k;
        return render();
      case "moveItem":
        return moveSheet(i);
      case "moveTo":
        move(i, j);
        dialog.close();
        return toast("Moved to " + weekday(j) + ", " + date(j), j, true);
      case "unplan": {
        const name = p.items[i].name;
        change(() => p.items.splice(i, 1));
        return toast("Removed " + name, "", true);
      }
      case "addDay": {
        const x=t.places[i], away=ideaCityMismatch(p,x,j);
        if(away && !confirm("This day is in "+away+", not "+x.city+". Add as an intentional day trip?")) return;
        const slot=dialog.open?slotPick:"";
        addIdea(i,j,{slot,allowAway:!!away});
        if(dialog.open) dialog.close();
        return;
      }
      case "new":
        return editTrip(true);
      case "settings":
        return editTrip(false);
      case "plan":
        return editPlan();
      case "query":
        return query(k);
      case "rate": {
        const s = stays(p)[+j];
        return editor("hotels",-1,{...t.hotels[i],start:s.start,end:s.end,rooms:p.hotelsQuery?.rooms||1,people:p.people});
      }
      case "legquote": {
        const leg = journeyLegs().find(x => x.index === i);
        if (!leg) throw Error("Transfer no longer exists.");
        const {index, ...fields} = leg;
        return editor("flights", -1, {...fields, end:"", legs:"", preferences:""});
      }
      case "use":
        return change(() => (t.active = i));
      case "open":
        change(() => (state.current = i));
        return nav(0);
      case "clone":
        return change(() => {
          let q = structuredClone(t.plans[i]);
          q.name += " copy";
          t.active = t.plans.push(q) - 1;
        });
      case "drop":
        if (confirm("Delete plan?"))
          change(() => {
            t.plans.splice(i, 1);
            if (t.active >= i) t.active = Math.max(0, t.active - 1);
          });
        break;
      case "duplicate":
        return change(() => {
          let q = structuredClone(state.trips[i]);
          q.name += " copy";
          addTrip(q);
        });
      case "delete":
        if (state.trips.length === 1)
          throw Error("Create another trip before removing the last one.");
        if (confirm("Delete this trip and all its plans?"))
          change(() => {
            state.trips.splice(i, 1);
            state.current = 0;
          });
        break;
      case "vietnam": {
        const index = state.trips.findIndex(x=>x.template==="city-dates-2027");
        change(()=>index<0 ? addTrip(vietnamTrip(seed)) : state.current=index);
        return nav(0);
      }
      case "islandOption":
        return change(()=>addIslandOption(t,p,seed));
      case "coastOption":
        return change(()=>addCoastOption(t,p,seed));
      case "early":
        change(()=>{ t.active=t.plans.push(variantPlan(t,p,{end:"2027-03-07",name:"Return Mar 7"}))-1; });
        return nav(5);
      case "segments": return editSegments();
      case "print": {
        let old = view;
        view = 2;
        render();
        $("main").insertAdjacentHTML(
          "afterbegin",
          "<h1>" + esc(t.name) + "</h1><h3>" + esc(p.name) + "</h3>",
        );
        $("main").insertAdjacentHTML("beforeend", budget() + checklist());
        window.print();
        view = old;
        return render();
      }
      case "export":
        return download(
          "trip.json",
          JSON.stringify({ version: 1, trip: t }, null, 2),
        );
      case "csv":
        return csv();
      case "star":
        change(() => (list(k)[j].star = !list(k)[j].star));
        if (dialog.open) target.textContent = list(k)[j].star ? "♥ Saved" : "♡ Save";
        return;
      case "done":
        return change(() => (p.tasks[i].done = !p.tasks[i].done));
      case "favorites":
        nav(1);
        saved = t.places.some((x) => x.star);
        render();
        return $("#places").scrollIntoView();
      case "saved":
        saved = !saved;
        return render();
      case "focus":
        city = t.dest[i].name;
        filter = kind = "";
        saved = false;
        render();
        return $("#places").scrollIntoView();
      case "add":
        return editor(k);
      case "edit":
        if (dialog.open) dialog.close();
        return editor(k, +j);
      case "copy":
        if (dialog.open) dialog.close();
        return editor(k, -1, { ...list(k)[j] });
      case "event":
        return editor("items", -1, { start: k });
      case "schedule":
        return sheet(i, false);
      case "select":
        return selectQuote(k, +j);
      case "up":
      case "down": {
        const item=p.items[i], siblings=orderedDayItems(p,item.start).filter(x=>!x.routeTransfer);
        const next=siblings[siblings.indexOf(item)+(action==="up"?-1:1)];
        if (next) {
          if (dialog.open) dialog.close();
          if(move(i,item.start,p.items.indexOf(next),action==="down")) toast("Order updated","",true);
        }
        break;
      }
    }
  } catch (e) {
    alert(e.message);
  }
});
function refresh() {
  $("#results").innerHTML = results(
    view === 1 ? "places" : view === 3 ? "flights" : "hotels",
  );
}
app.oninput = (e) => {
  if (e.target.id === "search") {
    filter = e.target.value;
    refresh();
  }
};
app.onchange = async (e) => {
  const { id, value, files } = e.target;
  try {
    if (id === "trip") {
      change(() => (state.current = +value));
      nav(0);
    }
    if (id === "plan") change(() => (t.active = +value));
    if (id === "city") {
      city = value;
      refresh();
    }
    if (id === "kind") {
      kind = value;
      refresh();
    }
    if (id==="tag") { tag=value; refresh(); }
    if (id==="area") { area=value; refresh(); }
    if (id==="timeLimit") { timeLimit=value; refresh(); }
    if (id==="spend") { spend=value; refresh(); }
    if (id==="scenario") change(()=>p.scenarios=value);
    if (id === "sort") {
      sort = value;
      refresh();
    }
    if (id === "csvfile" && files.length) {
      const k = $("#collection").value,
        rows = parseCSV(await files[0].text(), k);
      validate({ ...t, [k]: [...t[k], ...rows] });
      if (
        confirm(
          "Append " +
            rows.length +
            " records to " +
            k +
            "?\n" +
            rows
              .slice(0, 5)
              .map((x) => x.name + " · " + amount(x))
              .join("\n"),
        )
      )
        change(() => t[k].push(...rows));
    }
    if (id === "file" && files.length) {
      const data = JSON.parse(await files[0].text());
      if (data.version !== 1) throw Error("Unsupported backup version");
      const trip = validate(migrateTrip(validate(data.trip), seed));
      if (
        confirm(
          "Import " +
            trip.name +
            " with " +
            trip.plans.length +
            " plans as a separate trip?",
        )
      )
        change(() => addTrip(trip));
    }
  } catch (e) {
    alert(e.message);
  }
};
try {
  raw = localStorage.getItem(key);
} catch {
  volatile = true;
}
try {
  state =
    raw == null
      ? { version: 1, current: 0, trips: [vietnamTrip(seed)] }
      : JSON.parse(raw);
  if (state.version !== 1) throw Error();
  state.trips.forEach(trip => migrateTrip(validate(trip), seed));
  state.trips.forEach(validate);
  // Superseded templates remain available by explicit selection in My trips.
  if (!state.cityDates && legacySample(state.trips[state.current])) {
    const index=state.trips.findIndex(x=>x.template==="city-dates-2027");
    if(index<0) addTrip(vietnamTrip(seed));
    else state.current=index;
  }
  state.cityDates=true;
  if (location.hash === "#cities") view = 5;
  render();
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.register("sw.js").catch(() => {});
} catch (e) {
  console.error(e);
  app.textContent =
    "Could not open planner data. Saved data was left untouched.";
}

function editSegments() {
  const initial = routeStops(p);
  const fields = [];
  function add(s) {
    const i=fields.length;
    fields.push({key:"stop"+i,label:"City",type:"text"},{key:"count"+i,label:"Nights",type:"count"});
    return {["stop"+i]:s.city==="Open"?"":s.city,["count"+i]:s.count};
  }
  const values = Object.assign({},...initial.map(add));
  modal("Route · save as a new plan",values,fields,x=>{
    const segments=[];
    for(let i=0;i<fields.length;i+=2) {
      const city=x["stop"+i],count=x["count"+i];
      if(!city && !count) continue;
      if(!city || !count) throw Error("Enter a city and nights or clear both fields.");
      if (segments.at(-1)?.city===city) segments.at(-1).count+=count;
      else segments.push({city,count});
    }
    const length=segments.reduce((sum,s)=>sum+s.count,0);
    if(!length || length>730) throw Error("Choose 1–730 nights.");
    const endDate=day(p.start,length);
    const q = endDate===p.end ? structuredClone(p) : variantPlan(t,p,{end:endDate});
    q.name=segments.map(s=>s.city+" "+s.count).join(" · ");
    q.segments=segments;
    // Dropped city ideas remain in Explore and in the original plan.
    q.items=q.items.filter(y=>!y.place || !initial.some(s=>s.city===y.city) || segments.some(s=>s.city===y.city));
    t.active=t.plans.push(q)-1;
  });
  const grid=form.querySelector(".fields");
  grid.classList.add("stops");
  const help=document.createElement("p");
  help.textContent="Nights set the return date. Remove a stop by clearing both fields. The original plan stays saved.";
  grid.before(help);
  const more=document.createElement("button");
  more.type="button";
  more.textContent="+ Add stop";
  more.onclick=()=>{
    const i=fields.length;
    add({});
    grid.insertAdjacentHTML("beforeend",'<label>City<input list="cities" name="stop'+i+'"></label><label>Nights<input type="number" min="1" max="730" name="count'+i+'"></label>');
    grid.querySelectorAll("input")[i].focus();
  };
  grid.after(more);
  grid.querySelectorAll('[name^="stop"]').forEach(el=>el.setAttribute("list","cities"));
}
function photoOf(x) {
  if (Object.hasOwn(photos, x.photo)) return x.photo;
  const k = t.template === "city-dates-2027" && !x.custom ? photoIds[x.id] : "";
  return k && Object.hasOwn(photos, k) ? k : "";
}
function picture(x) {
  const k = photoOf(x);
  return k ? '<img loading="lazy" class="snapshot" src="photos/'+esc(k)+'.jpg" alt="'+esc(["pho","rice","banh","coffee","egg","bun"].includes(k)?"Example of the dish or drink":x.name)+'">'
    : '<span class="snapshot tile" data-kind="'+esc(x.category||x.type||"")+'" aria-hidden="true">'+icon(x)+"</span>";
}
function placeFacts(x) {
  const rows = [
    ["📍", [x.city === "Saigon" ? "Ho Chi Minh City" : x.city, x.area].filter(Boolean).join(" · ")],
    ["🕒", x.hours || "Hours not listed"],
    ["🎟️", x.booking || "Check availability with the venue"],
    ["💵", known(x.amount) ? ticketPrice(x,x.basis==="Group" ? cash(x)+" group total"+(known(x.vnd)?" · "+x.vnd.toLocaleString()+" ₫ total":"") : fmt(price(x,p)/p.people) + " each" + (known(x.vnd) ? " · " + x.vnd.toLocaleString() + " ₫ each" : "")) : "Price not listed"],
  ].filter((r) => r[1]);
  const checked = t.template === "city-dates-2027" && !x.custom && Number.isInteger(x.id) ? (x.observed ? "Checked " + x.observed + ". Reconfirm for your dates." : "Planning idea · timing and prices unverified") : "";
  let credit="";
  if(photoOf(x)) {
    const [file,author,license]=photos[photoOf(x)];
    credit=link("https://commons.wikimedia.org/wiki/File:"+file,"Photo by "+author)+" "+
      (license==="public"?"Public domain":license==="zero"?"CC0":link("https://creativecommons.org/licenses/"+license+"/","CC "+license.replace("/"," ").toUpperCase()));
  }
  return '<ul class="factList">'+rows.map(([g,v])=>'<li><span aria-hidden="true">'+g+"</span>"+esc(v)+"</li>").join("")+"</ul><small>"+esc(checked)+" "+credit+"</small>";
}
function fx() {
  return link("https://apac.bnpparibas/app/uploads/sites/11/2026/12/dailyfxrate-25dec2026.pdf","Dec 25, 2026 · BNP central rate")+" · 25,701 ₫ per USD. Card and cash rates vary.";
}
function practical() {
  return `<details class="guides"><summary>Before you go · Vietnam</summary>
  <p>In the south, February–March is generally drier and May begins the rainy season. Plan indoor afternoons and use short rides between shops. Hanoi can be cooler in winter; the central coast is generally favorable February–May. Check local conditions. ${link("https://vietnam.travel/things-to-do/weather-and-climate-vietnam/","Climate")}</p>
  <p>Check each traveler’s nationality and passport type separately. For a US tourist passport, allow at least six months’ validity from entry and obtain a visa in advance. The listed single-entry e-visa fee is $25 per applicant. No nationality assumed. ${link("https://mofa.gov.vn/vi/tin-chi-tiet/chi-tiet/viet-nam-39-s-visa-exemption-list-57163-596.html","Exemptions")} ${link("https://evisa.gov.vn/","Immigration")} ${link("https://vn.usembassy.gov/vietnamese-visas-and-entry-exit/","US Embassy")} ${link("https://travel.state.gov/en/international-travel/travel-advisories/vietnam.html","Passport guidance")}</p>
  <p>Check that your phone is unlocked for a local SIM or eSIM. Install Grab before landing and follow pickup signs for your terminal. Carry small đồng notes for markets and ask about card fees at hotels. ${link("https://www.grab.com/vn/blog/huong-dan-don-tra-grabcar-tai-ga-quoc-noi-nha-ga-t3-san-bay-tan-son-nhat/","SGN T3 pickup")} ${link("https://vietnam.travel/things-to-do/currency-and-payments-vietnam/","Payments")}</p>
  <small>Checked Dec 27, 2026 · confirm before travel. ${fx()}</small></details>`;
}
function routeGuide() {
  const stops=routeStops(p);
  const last=stops.at(-1);
  if(!last) return "";
  const url="https://www.google.com/maps/dir/?api=1&"+new URLSearchParams({origin:stops[0].city,destination:last.city,waypoints:stops.slice(1,-1).map(s=>s.city).join("|")});
  return '<div class="routeNote">'+row("<b>"+esc(stops.map(s=>s.city).join(" → "))+"</b>",stops.length>1?link(url,"Route map"):maps({name:last.city}),btn("Print","print"))+
    (p.scenarios ? '<div class="facts">' + fact("🕒", "Local time ICT · UTC+7") + "</div>" : "")+"</div>";
}
function hotelLinks(x,i) {
  return stays(p).map((s,j)=>s.city===x.city ? row("<b>"+range(s)+"</b>",searchLink({...x,...s,people:p.people,rooms:p.hotelsQuery?.rooms||1},"hotels"),btn("Save stay","rate:"+i+":"+j)):"").join("") || "<small>Outside route</small>";
}
function travelPanel(flight,q) {
  if(!flight) return `<article><h3>Compare stays</h3><p>${p.people} travelers · ${p.hotelsQuery?.rooms||1} room(s). Property leads checked Dec 27, 2026. All-in rates, room availability, cancellation and included breakfast unknown. Use Save stay to keep each dated offer.</p>
</article>`;
  if (!q) return '<article><h3>Flight search</h3><p>Set route & dates to compare flights.</p></article>';
  // Search dates and airports are independent of the itinerary and home airport.
  // Only interpret the same simple route shape used by the provider links.
  const route = !q.legs && q.name?.match(/^([A-Z]{3})\s*(→|↔)\s*([A-Z]{3})$/);
  const issue = flightQueryIssue(t,q);
  const simple = route && !issue && ((route[2]==="↔") === Boolean(q.end));
  const chosen = simple && q.people===p.people && p.costs.find(x=>
    x.type==="Flight" && !["Domestic","Other"].includes(x.scope) &&
    price(x,p)!==null && quoteMatch(x,t,p).state==="match");
  const arriving = (airport,d,time) => esc(airport) + " " +
    (d ? date(d) + (time ? " " + esc(time) : "") + " local" : "arrival unknown");
  const narrative = simple
    ? "Depart "+esc(route[1])+" "+date(q.start)+" local → "+arriving(route[3],chosen?.arrival,chosen?.arrivalTime)+
      (q.end ? "<br>Return "+esc(route[3])+" "+date(q.end)+" local → "+arriving(route[1],chosen?.homeArrival,chosen?.homeTime) : "")+
      (chosen ? " · selected quote" : "")
    : issue ? "Saved search needs review. Check route and dates before comparing quotes."
      : "See the exact route and leg dates in Search providers & dates.";
  const dates = simple ? Array.from(new Set([q.start,day(q.start,-1)])) : [];
  const sample = simple && q.name==="ATL ↔ SGN" && q.start==="2027-02-23" &&
    q.end==="2027-03-08" && p.start==="2027-02-24" && p.end==="2027-03-08" &&
    q.people===2 && p.people===2 && q.cabin==="Economy";
  return `<article><h3>${esc(q.name)} · ${esc(q.people||p.people)} travelers</h3>
    <p>${narrative}</p>
    ${chosen ? "<p>"+esc(chosen.details)+"</p>":""}
    ${dates.map(start=>row("<b>"+(q.end?range({start,end:q.end}):date(start))+"</b>",searchLink({...q,start},"flights"))).join("")}
    ${sample ? '<details><summary>One night shorter · Mar 7 return</summary><p>Feb 23 – Mar 7 · Korean Air advertised from $1,637 each ($3,274 for two by multiplication). Observed Dec 27, 2026. Seats, fare rules, schedule and fees unverified. Excluded from totals.</p>'+row(link("https://www.koreanair.com/flights/en-us/flights-from-atlanta-to-ho-chi-minh","Korean Air"),btn("Compare Mar 7","early"))+"</details>":""}
    ${journeyLegs().filter(x=>x.scope==="Domestic").map(x=>row("<b>"+esc(x.name)+" · "+date(x.start)+"</b>",searchLink(x,"flights"),btn("Save leg quote","legquote:"+x.index))).join("")}
    <details><summary>Compare connections &amp; fares</summary>
    <p>Compare through tickets and connections in both directions, total hotel-to-home time, layovers, seat fees, bags per traveler and change/refund terms. No connection protection assumed.</p>
    ${sample ? '<p>Original ATL–SGN Vietnam sample search checked Dec 27, 2026. No exact all-in party fare confirmed in that snapshot. Compare a through ticket via Seoul on Delta / Korean Air with two-stop options via a US hub and Taipei.</p>'+row(link("https://www.koreanair.com/flights/en-us/flights-from-atlanta-to-ho-chi-minh","Korean Air")) : ""}
    </details>
    <details><summary>Vietnam itinerary advice (reference)</summary>
    <p>Allow 45–90 min between District 1 and SGN plus airline check-in time. Platinum Medallion corresponds to SkyTeam Elite Plus. Verify partner, operating carrier, fare exclusions and companion eligibility separately. No savings applied.</p>
    ${row(link("https://www.delta.com/us/en/skymiles/medallion-program/international-partner-skyteam-benefits","Delta benefits"),link("https://www.vietnamairlines.com/","Vietnam Airlines"))}</details></article>`;
}
function scenarioPanel() {
  const days=nights(p.start,p.end)+1;
  return `<article><label>Spending style <select id="scenario">${Object.keys(scenarios).map(s=>"<option "+(s===p.scenarios?"selected":"")+">"+s+"</option>").join("")}</select></label>
    <p>Illustrative spending limits. Subtotal from ${fmt(b.low/days)}/day for ${p.people} · ${fmt(b.low/days/p.people)} each daily. About ${Math.round(b.low*dong).toLocaleString()} ₫ party · ${Math.round(b.low*dong/p.people).toLocaleString()} ₫ each before unknowns.</p>
    <small>${fx()}</small><p>${b.gaps} nights use lodging allowances. ${b.missing} unpriced entries. Airfare is included only after selection.</p></article>`;
}
