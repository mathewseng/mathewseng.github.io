export const day = (s, n = 0) =>
  new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10);
export const nights = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
export const tasks = [
  "Check passport and entry rules for each traveler",
  "Review insurance and transit requirements",
  "Confirm baggage and connection protection",
  "Arrange airport transfers and late check-in",
  "Check cancellation deadlines",
  "Pack documents, adapters and eSIM",
  "Check local weather and backup activities",
];
export function blank(name, start, end, people, currency, origin, cap) {
  return {
    name,
    currency,
    origin,
    cap,
    active: 0,
    budgetSchema: 2,
    dest: [],
    places: [],
    hotels: [],
    flights: [],
    plans: [
      {
        name: "First draft",
        start,
        end,
        people,
        items: [],
        costs: [],
        tasks: tasks.map((name) => ({ name })),
      },
    ],
  };
}
export function preset(data) {
  const t = {
    ...blank("Vietnam", "2027-02-24", "2027-03-08", 2, "USD", "ATL", 5000),
    ...data,
    sample: true,
  };
  t.plans = [7, 5, 3].map((n, i) => {
    let p = structuredClone(t.plans[0]);
    p.name = ["Island escape", "Return via Saigon", "Short beach break"][i];
    p.flightsQuery = {
      name: i ? "ATL ↔ SGN" : "ATL → SGN / PQC → ATL",
      ...(i ? {} : { legs: "ATL → SGN 2027-02-23; PQC → ATL 2027-03-08" }),
      start: "2027-02-23",
      end: p.end,
      people: 2,
      cabin: "Economy",
    };
    p.costs = [
      [
        "International flights",
        i ? 2651 : "",
        "",
        "Group",
        i ? "Historical" : "Estimate",
      ],
      ["Accommodation", 1000, 1500],
      ["Meals & coffee", 350, 550],
      ["Local rides", 80, 150],
      ["Shopping", 150, 350],
      ["Entry paperwork if needed", 25, 25, "Person"],
      ["SGN → PQC", ""],
      ...(i ? [["PQC → SGN", ""]] : []),
    ].map(
      ([name, amount, high = "", basis = "Group", status = "Estimate"]) => ({
        name,
        amount,
        high,
        basis,
        status,
        notes:
          status === "Historical"
            ? "Axel · Dec 13, 2026 · fees unverified"
            : "Sample allowance • verify before travel",
      }),
    );
    for (const x of p.costs) {
      if (x.name === "International flights") {
        x.type = "Flight";
        x.route = p.flightsQuery.name;
        x.start = p.flightsQuery.start;
        x.end = p.flightsQuery.end;
        x.people = p.people;
        x.cabin = "Economy";
        x.currency = t.currency;
      } else if (["Accommodation", "Meals & coffee", "Local rides"].includes(x.name)) {
        const basis = x.name === "Accommodation" ? "Trip night" : "Person-night";
        const divisor = nights(p.start, p.end) * (basis === "Person-night" ? p.people : 1);
        x.amount /= divisor;
        x.high /= divisor;
        x.basis = basis;
        x.notes = "Sample nightly allowance • verify before travel";
      }
    }
    p.tasks.push(
      { name: "Verify entry and exit gates", url: "https://evisa.gov.vn/" },
      {
        name: "Review arrival declarations",
        url: "https://prearrival.immigration.gov.vn/",
      },
      {
        name: "Check travel guidance",
        url: "https://travel.state.gov/en/international-travel/travel-advisories/vietnam.html",
      },
    );
    const schedule = [
      ["ATL → SGN · late arrival"],
      [3, 4],
      [1, 2, i ? 12 : 13],
      i ? [10] : [6, 7],
      i ? [5, 14] : [10],
      ["SGN → PQC · check in"],
      [26, 29],
      [32],
      ["Pool & downtime"],
      [34],
      [26],
      ["Beach day"],
      ["PQC → ATL · verify protection"],
    ];
    if (i)
      schedule.splice(
        5 + n,
        8 - n,
        ...[["PQC → SGN"], [5], ...[[14], [4]].slice(0, 5 - n), ["SGN → ATL"]],
      );
    p.items = schedule.flatMap((list, k) =>
      list.map((x) => {
        let a = t.places[x - 1];
        return {
          name: a?.name || x,
          place: a?.id || 0,
          city: t.dest[k >= 5 && (i === 0 || k < 5 + n) ? 2 : 0].name,
          start: day(p.start, k),
          time: k === 0 ? "21:55" : "",
          minutes: a?.minutes || "",
          status: "Idea",
          type: a ? "Activity" : x.includes("→") ? "Transfer" : "Rest",
          amount: "",
          basis: "Group",
        };
      }),
    );
    return p;
  });
  return t;
}
export const known = (v) =>
  v !== undefined && v !== null && v !== "" && Number.isFinite(+v);
export function price(x, p, high = false) {
  let v = high && known(x.high) ? x.high : x.amount;
  if (!known(v) || x.status === "Unavailable" || x.review) return null;
  let multiplier = {
    Person: x.people || p.people,
    Night: nights(x.start, x.end) * x.rooms,
    Daily: nights(p.start, p.end) + 1,
    "Trip night": nights(p.start, p.end),
    "Person-night": nights(p.start, p.end) * p.people,
    "Uncovered night": Math.max(0, nights(p.start, p.end) - coveredNights(p)),
    Group: 1,
  }[x.basis || "Group"];
  if (!Number.isFinite(multiplier) || multiplier < 0) return null;
  return Math.round(v * multiplier * (+x.rate || 1) * (1 + (+x.taxPercent || 0)/100) * 100) / 100;
}
export function summary(p) {
  const rows = [
    ...p.costs,
    ...allowances(p),
    ...p.items.filter(
      (x) => (x.type !== "Rest" && !x.included) || known(x.amount),
    ),
  ];
  const total = (high) =>
    rows.reduce((s, x) => s + Math.round(100 * price(x, p, high)), 0) / 100;
  const stays = p.costs.filter(isCoveredStay);
  const coverage = Array.from(
    { length: nights(p.start, p.end) },
    (_, i) =>
      stays.filter((x) => x.start <= day(p.start, i) && x.end > day(p.start, i))
        .length,
  );
  return {
    rows,
    low: total(false),
    high: total(true),
    missing: rows.filter((x) => price(x, p) === null).length,
    gaps: coverage.filter((x) => !x).length,
    overlap: coverage.filter((x) => x > 1).length,
  };
}
export function validate(t) {
  function check(ok) {
    if (!ok)
      throw Error(
        "Invalid trip data. Check dates, amounts and required fields.",
      );
  }
  function date(x) {
    return typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && day(x) === x;
  }
  function count(x) {
    return Number.isInteger(x) && x > 0 && x <= 999;
  }
  check(
    typeof t.name === "string" &&
      /^[A-Z]{3}$/.test(t.currency) &&
      Number.isInteger(t.active) &&
      Array.isArray(t.plans) &&
      t.plans[t.active],
  );
  function records(xs) {
    check(Array.isArray(xs));
    for (let x of xs) {
      check(
        x &&
          typeof x.name === "string" &&
          x.name.trim() &&
          Object.values(x).every((v) =>
            ["number", "string", "boolean"].includes(typeof v),
          ),
      );
      for (let k of ["amount", "high", "minutes", "rate", "buffer", "stops", "taxPercent"])
        if (x[k] !== undefined && x[k] !== "") check(known(x[k]) && +x[k] >= 0);
      if (known(x.rate)) check(+x.rate > 0);
      if (known(x.taxPercent)) check(+x.taxPercent <= 100);
      if (known(x.high)) check(known(x.amount) && +x.high >= +x.amount);
      if (x.basis)
        check(["Group", "Person", "Night", "Daily", "Trip night", "Person-night", "Uncovered night"].includes(x.basis));
      if (x.people !== undefined) check(count(x.people));
      if (x.url)
        check(typeof x.url === "string" && /^https?:\/\//i.test(x.url));
      if (x.currency) check(/^[A-Z]{3}$/.test(x.currency));
      if (x.checked) check(date(x.checked));
      if (x.start) check(date(x.start));
      if (x.arrival) check(date(x.arrival));
      if (x.homeArrival) check(date(x.homeArrival));
      if (known(x.bags)) check(Number.isInteger(x.bags) && x.bags>=0);
      if (x.end) check(date(x.end) && x.end >= x.start);
      if (x.type === "Hotel" || x.basis === "Night")
        check(count(x.rooms) && nights(x.start, x.end) > 0);
    }
  }
  check(
    typeof t.currency === "string" &&
      typeof t.origin === "string" &&
      t.name.trim(),
  );
  check(t.cap === "" || t.cap == null || (known(t.cap) && +t.cap >= 0));
  records(t.dest);
  records(t.places);
  records(t.hotels);
  records(t.flights);
  check(t.flights.every((x) => count(x.people) && date(x.start)));
  check(t.hotels.every((x) => !known(x.amount) || x.type === "Hotel"));
  for (let p of t.plans) {
    for (let q of [p.flightsQuery, p.hotelsQuery])
      if (q !== undefined) {
        records([q]);
        check(count(q.people) && date(q.start));
      }

    check(
      typeof p.name === "string" &&
        date(p.start) &&
        date(p.end) &&
        nights(p.start, p.end) >= 0 &&
        nights(p.start, p.end) <= 730 &&
        count(p.people),
    );
    if (p.segments !== undefined) {
      check(Array.isArray(p.segments) && p.segments.length && p.segments.every(s =>
        typeof s.city==="string" && s.city.trim() && count(s.count)));
      check(p.segments.reduce((sum,s)=>sum+s.count,0)===nights(p.start,p.end));
    }
    if (p.scenarios) check(p.segments && Object.hasOwn(scenarios,p.scenarios) && t.currency==="USD");
    if (p.hotelsQuery?.rooms !== undefined) check(count(p.hotelsQuery.rooms));
    records(p.items);
    records(p.costs);
    records(p.tasks);
    check(p.items.every((x) => x.start >= p.start && x.start <= p.end));
  }
  return t;
}

// Estimates use plan inputs; observations retain the original search context.
export const isCoveredStay = x => x.type === "Hotel" && !x.review && x.status !== "Unavailable" && known(x.amount);
export function coveredNights(p) {
  return Array.from({ length: nights(p.start, p.end) }, (_, i) => day(p.start, i))
    .filter(d => p.costs.some(x => isCoveredStay(x) && x.start <= d && x.end > d)).length;
}
const cityKey = s => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]/g, "").replace(/^hochiminhcity$/, "saigon");
const routeKey = s => String(s || "").toUpperCase().replace(/\s+/g, "").replace(/⇄|↔/g, "↔").replace(/->|→/g, "→");
const cabinKey = x => String(x.cabin || (/\beconomy\b/i.test(x.details || "") ? "Economy" : "")).trim().toLowerCase();
export function defaultFlightQuery(t, p) {
  const airports=p.segments?.map(s=>t.dest.find(d=>d.name===s.city)?.airport);
  const first = airports ? airports[0] : t.dest[0]?.airport;
  const lastTransfer = [...p.items].reverse().find(x => x.type === "Transfer" && /→\s*[A-Z]{3}\b/.test(x.name));
  const match = lastTransfer?.name.match(/\b([A-Z]{3})\s*→\s*([A-Z]{3})/);
  const last = airports ? airports.at(-1) : match?.[2] === t.origin ? match[1] : first;
  const from = t.origin;
  const start = p.scenarios || t.sample || t.cityOption || t.template === "tokyo-vietnam" ? day(p.start, -1) : p.start;
  if (!from || !first) return undefined;
  return {name: last && last !== first ? from + " → " + first + " / " + last + " → " + from : from + " ↔ " + first,
    start, end: p.end, people: p.people, cabin: "Economy", currency: t.currency,
    ...(last && last !== first ? {legs: from + " → " + first + " " + start + "; " + last + " → " + from + " " + p.end} : {})};
}
// Saved provider searches may intentionally use a positioning airport. A route
// entered explicitly with another origin is independent of the trip's home airport.
const airportCode = value => String(value || "").trim().toUpperCase();
const queryOrigin = q => routeKey(q?.name).match(/^([A-Z]{3})(?:→|↔)/)?.[1];
export function flightOriginIssue(t, q) {
  if (!q || q.originMode === "custom") return "";
  const home = airportCode(t.origin), origin = queryOrigin(q);
  return q.originMode === "review" || (home && origin && origin !== home)
    ? "home airport (review route)" : "";
}
const datedLegs = value => {
  if (!value) return null;
  const legs=String(value).split(";").map(part=>part.trim().match(/^([A-Z]{3})\s*→\s*([A-Z]{3})\s+(\d{4}-\d{2}-\d{2})$/));
  return legs.every(leg=>leg && Number.isFinite(Date.parse(leg[3])) && day(leg[3])===leg[3])
    ? legs.map(leg=>({from:leg[1],to:leg[2],date:leg[3]})) : null;
};
const legDatesMatch = (legs,q) => legs[0].date===q.start &&
  (!q.end || legs.at(-1).date===q.end) &&
  legs.every((leg,i)=>!i || leg.date>=legs[i-1].date);
export function flightQueryIssue(t,q) {
  const legs=datedLegs(q?.legs);
  return flightOriginIssue(t,q) || (q?.dateReview || (legs && !legDatesMatch(legs,q))
    ? "leg dates (review route)" : "");
}
export function explicitFlightQuery(t, q) {
  const next={...q, originMode: queryOrigin(q) === airportCode(t.origin) ? "home" : "custom"};
  delete next.dateReview; // Explicitly saved route; inconsistent structured dates still fail matching.
  return next;
}
function retimeVariantLegs(source,target) {
  if (!target.legs || (source.start===target.start && source.end===target.end)) return;
  const legs=datedLegs(target.legs);
  if (!legs || !legDatesMatch(legs,source)) { target.dateReview=true; return; }
  const offset=nights(source.start,target.start);
  const moved=legs.map((leg,i)=>({...leg,date:i===legs.length-1 && source.end && target.end ? target.end : day(leg.date,offset)}));
  if (!legDatesMatch(moved,target)) { target.dateReview=true; return; }
  target.legs=moved.map(leg=>leg.from+" → "+leg.to+" "+leg.date).join("; ");
}
// Only rewrite structured airport endpoints, not prices, descriptions or free-form
// search text. A more complicated query remains visible but requires confirmation.
function retargetRoute(value, separator, oldHome, newHome, dated = false) {
  const pattern = dated
    ? /^([A-Z]{3})\s*→\s*([A-Z]{3})\s+(\d{4}-\d{2}-\d{2})$/
    : /^([A-Z]{3})\s*(→|↔)\s*([A-Z]{3})$/;
  const legs = String(value).split(separator).map(part => part.trim().match(pattern));
  if (legs.some(leg => !leg) || legs[0][1] !== oldHome) return null;
  return legs.map((leg,i) => {
    const [from,to,arrow] = dated ? [leg[1],leg[2],"→"] : [leg[1],leg[3],leg[2]];
    return (i === 0 ? newHome : from) + " " + arrow + " " +
      (i === legs.length-1 && arrow === "→" && to === oldHome ? newHome : to) +
      (dated ? " " + leg[3] : "");
  }).join(separator === "/" ? " / " : "; ");
}
export function updateHomeAirport(t, value) {
  const oldHome = airportCode(t.origin), newHome = airportCode(value);
  if (oldHome !== newHome) {
    for (const p of t.plans) {
      const q = p.flightsQuery || defaultFlightQuery(t,p);
      if (!q || q.originMode === "custom") continue;
      const codes = /^[A-Z]{3}$/.test(oldHome) && /^[A-Z]{3}$/.test(newHome);
      const name = codes && retargetRoute(q.name,"/",oldHome,newHome);
      const legs = q.legs && codes && retargetRoute(q.legs,";",oldHome,newHome,true);
      if (q.originMode === "review" || !name || (q.legs && !legs)) {
        p.flightsQuery = {...q, originMode:"review"};
        continue;
      }
      p.flightsQuery = {...q,name,originMode:"home",...(q.legs ? {legs} : {})};
      // Keep planned boundary transfer labels consistent, but never rewrite a
      // booked or priced itinerary item as though its ticket had changed.
      for (const item of p.items) {
        if (item.type !== "Transfer") continue;
        const m = item.name.match(/^([A-Z]{3})\s*→\s*([A-Z]{3})(?=\b)/);
        if (!m) continue;
        const outbound = item.start === p.start && m[1] === oldHome;
        const inbound = item.start === p.end && m[2] === oldHome;
        if (!outbound && !inbound) continue;
        if (item.status === "Booked" || known(item.amount)) {
          item.review = "Home airport changed; check this transfer";
          continue;
        }
        item.name = (outbound ? newHome : m[1]) + " → " + (inbound ? newHome : m[2]) + item.name.slice(m[0].length);
      }
    }
  }
  t.origin = newHome;
  // Preserve quote history and selections, but exclude mismatched amounts.
  for (const p of t.plans) for (const cost of p.costs) {
    if (cost.type === "Flight" && known(cost.amount) && !cost.review) {
      const m = quoteMatch(cost,t,p);
      if (m.state !== "match") cost.review = "Plan no longer matches: " + [...m.mismatch,...m.unknown].join(", ");
    }
  }
}
export function quoteMatch(x, t, p, hotel = false) {
  const mismatch = [], unknown = [];
  const compare = (label, actual, expected) => {
    if (actual === undefined || actual === null || actual === "" || expected === undefined || expected === null || expected === "") unknown.push(label);
    else if (String(actual) !== String(expected)) mismatch.push(label);
  };
  compare("travelers", x.people, p.people);
  if (x.currency) compare("currency", x.currency, t.currency);
  // Legacy observations were entered in the trip's currency.
  if (hotel) {
    if (!x.start || !x.end) unknown.push("stay dates");
    else if (x.start < p.start || x.end > p.end || x.start >= x.end) mismatch.push("stay dates");
    if (p.hotelsQuery?.rooms || p.scenarios) compare("rooms", x.rooms, p.hotelsQuery?.rooms || 1);
    if (p.hotelsQuery?.roomType) compare("room type",x.roomType,p.hotelsQuery.roomType);
    if (p.segments) {
      if (!x.city) unknown.push("city");
      else if (!stays(p).some(s=>cityKey(s.city)===cityKey(x.city) && s.start<=x.start && s.end>=x.end)) mismatch.push("overnight city or dates");
    } else if (x.city && x.start && x.end && p.items.length && x.start >= p.start && x.end <= p.end) {
      for (let d=x.start; d<x.end; d=day(d,1)) {
        const cities=[...new Set(p.items.filter(y=>y.start===d && y.city).map(y=>cityKey(y.city)))];
        if (cities.length && !cities.includes(cityKey(x.city))) { mismatch.push("city on "+d); break; }
        if (cities.length > 1) { unknown.push("overnight city on "+d); break; }
      }
    }
  } else {
    const intended = defaultFlightQuery(t, p);
    let q = p.flightsQuery || intended;
    if (x.scope === "Domestic" || x.scope === "Other") {
      const item = p.items.find(y => y.type === "Transfer" && routeKey(y.name.split("·")[0].trim()) === routeKey(x.route || x.name) && y.start === x.start);
      if (item) q = {name: x.route || x.name, start: item.start, people: p.people, cabin: q?.cabin || "Economy", bags:q?.bags};
      else mismatch.push("no matching transfer in itinerary");
    }
    if (!q) unknown.push("route and dates");
    else {
      if (x.scope !== "Domestic" && x.scope !== "Other" && flightQueryIssue(t,q))
        unknown.push(flightQueryIssue(t,q));
      compare("route", routeKey(x.route || x.name), routeKey(q.name));
      compare("departure", x.start, q.start);
      if (q.end && (q.start < day(p.start,-3) || q.start > p.start || q.end < day(p.end,-2) || q.end > day(p.end,1))) mismatch.push("search dates outside plan");
      if (q.end || x.end) compare("return", x.end, q.end);
      if (q.legs || x.legs) compare("legs", routeKey(x.legs), routeKey(q.legs));
      compare("cabin", cabinKey(x), cabinKey(q));
      if (known(q.bags)) compare("bags per passenger",x.bags,q.bags);
      if (p.scenarios && !["Domestic","Other"].includes(x.scope)) {
        compare("arrival in destination",x.arrival,p.start);
        compare("return departure",x.end,p.end);
        if (!x.homeArrival) unknown.push("arrival home");
        if (x.arrival < x.start || x.homeArrival < x.end) mismatch.push("local arrival dates");
        const expected = stays(p).map(s=>t.dest.find(d=>d.name===s.city)?.airport?.toUpperCase());
        if (!expected[0] || !expected.at(-1) || !routeKey(q.name).includes(expected[0]) || !routeKey(q.name).includes(expected.at(-1))) mismatch.push("destination airports");
      }
      if (q.preferences && !x.fees) unknown.push("fee/inclusion preferences");
    }
  }
  return {state: mismatch.length ? "mismatch" : unknown.length ? "unknown" : "match", mismatch, unknown};
}
export function variantPlan(t, original, edits) {
  const q = structuredClone({...original, ...edits});
  if (q.name === original.name) q.name += " (variant)";
  const offset = nights(original.start, q.start);
  q.items = q.items.map(y => ({...y, start: day(y.start, offset)})).filter(y => y.start <= q.end);
  // If shortening a sample city trip, maintain the scheduled departure event.
  const departure = original.items.find(y => y.start === original.end && y.type === "Transfer");
  if (departure) {
    q.items = q.items.filter(y => !(y.name === departure.name && y.start === day(original.end,offset)));
    q.items.push({...departure, start: q.end, ...(!departure.included && known(departure.amount) ? {review: "Check transfer on new date"} : {})});
  }
  q.items.sort((a,b) => a.start.localeCompare(b.start));
  for (const y of q.items) if (known(y.amount) && (y.status === "Booked" || y.basis === "Group"))
    y.review = "Check date and traveler count";
  const oldQuery = original.flightsQuery || defaultFlightQuery(t, original);
  const nextQuery = defaultFlightQuery(t, q);
  const derive = oldQuery && nextQuery && !!oldQuery.end && !oldQuery.originMode && !oldQuery.dateReview &&
      (t.sample || t.cityOption || t.template === "tokyo-vietnam");
  if (oldQuery && nextQuery) {
    q.flightsQuery = {...oldQuery, ...(derive ? nextQuery : {}), start: day(oldQuery.start, offset), end: oldQuery.end ? q.end : "", people: q.people};
    if (oldQuery.legs && !nextQuery.legs && derive) {
      delete q.flightsQuery.legs;
      q.flightsQuery = {...nextQuery, start: day(oldQuery.start, offset)};
    }
  } else if (oldQuery) q.flightsQuery = {...oldQuery, start: day(oldQuery.start, offset), end: oldQuery.end ? q.end : "", people:q.people};
  else if (nextQuery) q.flightsQuery = nextQuery;
  else delete q.flightsQuery;
  if (oldQuery && q.flightsQuery?.legs)
    retimeVariantLegs(derive && nextQuery.legs ? nextQuery : oldQuery,q.flightsQuery);
  if (original.hotelsQuery) q.hotelsQuery = {...original.hotelsQuery, start: q.start, end: q.end, people: q.people};
  for (const y of q.costs) {
    if (y.type || y.status === "Historical" || y.status === "Booked" || /flight|→/i.test(y.name)) {
      y.review = "Previous plan dates or travelers; recheck quote";
    } else if (y.basis === "Group" && !y.flat) {
      y.review = "Original group allowance; review for new plan";
    }
  }
  q.tasks = q.tasks.map(y => ({...y, done: false}));
  if (original.segments) {
    q.segments = fitSegments(original,q.start,q.end);
    if (q.flightsQuery?.autoRoute && q.start>=original.start && q.start<=day(original.start,1))
      q.flightsQuery.start = original.flightsQuery.start;
    // Keep optional outings on the same local date for a delayed arrival.
    if (q.start===day(original.start,1) && q.end===original.end && original.scenarios) {
      q.items=q.items.map(x=>x.routeTransfer || x.start===q.start ? x : {...x,start:day(x.start,-1)});
    }
    syncRoute(t,q);
  }
  return q;
}

export function parseCSV(text, kind) {
  const lines = [],
    row = [];
  let value = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n")) {
      row.push(value.trim());
      value = "";
      if (c === "\n") lines.push(row.splice(0));
    } else value += c;
  }
  if (quoted) throw Error("Unclosed quote");
  if (value || row.length) lines.push([...row, value.trim()]);
  const keys = lines.shift() || [];
  const accepted =
    "name city category minutes notes url start end checked details people rooms amount basis cabin status stops currency scope legs fees protection".split(
      " ",
    );
  if (
    !keys.includes("name") ||
    !lines.length ||
    keys.some((k) => !accepted.includes(k)) ||
    new Set(keys).size !== keys.length
  )
    throw Error("Check CSV headings and rows");
  return lines.map((values) => {
    if (values.length !== keys.length)
      throw Error("Inconsistent CSV row length");
    const x = Object.fromEntries(keys.map((k, i) => [k, values[i]]));
    if (x.url && !/^https?:\/\//i.test(x.url))
      throw Error("Invalid source URL");
    if (kind === "places") x.id = crypto.randomUUID();
    else {
      x.people = Number(x.people);
      if (
        !x.start ||
        !x.people ||
        !["Group", kind === "hotels" ? "Night" : "Person"].includes(x.basis)
      )
        throw Error("Enter start, people and basis for each quote");
      if (kind === "hotels") {
        x.type = "Hotel";
        x.rooms = Number(x.rooms);
      }
      x.status ||= "Manual";
    }
    return x;
  });
}

// Local calendar dates, independent of the browser's UTC offset. Stays are
// separate from activities so a day excursion cannot move a hotel night.
export function stays(p) {
  let start = p.start;
  return (p.segments || []).map(({city,count}) => {
    const end = day(start,count);
    const stay = {city,count,start,end};
    start = end;
    return stay;
  });
}

export function fitSegments(original,start,end) {
  const result = structuredClone(original.segments);
  let count = nights(start,end);
  if (count < 1) throw Error("Choose at least one night for a route.");
  // Keep intermediate check-ins fixed where possible. Reserve a final night.
  if (result.length > 1) {
    result[0].count = Math.max(1,result[0].count - nights(original.start,start));
  }
  const fitted = [];
  for (const s of result.slice(0,-1)) {
    if (count <= 1) break;
    s.count = Math.min(s.count,count-1);
    fitted.push(s);
    count -= s.count;
  }
  const city = result.at(-1).city;
  if (fitted.at(-1)?.city === city) fitted.at(-1).count += count;
  else fitted.push({city,count});
  return fitted;
}

// A day initially follows its time/slot order. Once explicitly arranged,
// preserve that order without changing the event's scheduled time or price.
export function orderedDayItems(p, date) {
  const items=p.items.filter(x=>x.start===date);
  const manual=items.some(x=>!x.routeTransfer && Number.isInteger(x.itineraryOrder));
  const clock=x=>x.time ? +x.time.replace(":","") : ({Morning:900,Afternoon:1400,Evening:1900}[x.slot]??2400);
  return items.sort((a,b)=>{
    const pinned=Number(!!b.routeTransfer)-Number(!!a.routeTransfer);
    if (pinned) return pinned;
    if (manual) return (Number.isInteger(a.itineraryOrder)?a.itineraryOrder:Infinity)-
      (Number.isInteger(b.itineraryOrder)?b.itineraryOrder:Infinity);
    return p.segments ? clock(a)-clock(b) : 0;
  });
}
export function moveItineraryItem(p, index, date, targetIndex=null, after=false) {
  const item=p.items[index], target=targetIndex===null?null:p.items[targetIndex];
  if (!item || item.routeTransfer || date<p.start || date>p.end ||
      (targetIndex!==null && (!target || target.routeTransfer || target.start!==date)))
    throw Error("Choose a valid event and day.");
  if (item===target) return false;
  if (item.place && p.items.some(x=>x!==item && x.place===item.place && x.start===date))
    throw Error("Already scheduled on this day.");
  const original=orderedDayItems(p,date).filter(x=>!x.routeTransfer);
  const destination=original.filter(x=>x!==item);
  const at=target ? destination.indexOf(target)+(after?1:0) : destination.length;
  destination.splice(at,0,item);
  if (item.start===date && original.every((x,i)=>x===destination[i])) return false;
  item.start=date;
  destination.forEach((x,i)=>x.itineraryOrder=i);
  // Day order is presentation-only; don't change the first same-day
  // record used to infer legacy route cities, or the order of transfer legs.
  p.items.sort((a,b)=>a.start.localeCompare(b.start) ||
    Number(!!b.routeTransfer)-Number(!!a.routeTransfer));
  return true;
}
// Catalog ideas are copied, never removed from the saved collection.
export function ideaCityMismatch(p, place, date) {
  if (!p.segments || !place.city) return "";
  const stop=stays(p).find(s=>s.start<=date && date<s.end);
  return stop && stop.city!==place.city ? stop.city : "";
}
export function addItineraryIdea(p, place, date, {slot="", targetIndex=null, after=false, append=false, allowAway=false}={}) {
  const target=targetIndex===null ? null : p.items[targetIndex];
  if (!place || date<p.start || date>p.end ||
      (targetIndex!==null && (!target || target.routeTransfer || target.start!==date)))
    throw Error("Choose a valid activity and day.");
  const away=ideaCityMismatch(p,place,date);
  if (away && !allowAway) throw Error("This day is in "+away+". Choose a "+place.city+" day, or use Add to confirm a day trip.");
  if (p.items.some(x=>x.place===place.id && x.start===date)) throw Error("Already planned for this day.");
  const existing=orderedDayItems(p,date).filter(x=>!x.routeTransfer);
  const used=existing.map(x=>x.slot);
  const chosen=slot || (["Nightlife","Show"].includes(place.category) ? "Evening" :
    ["Afternoon","Morning","Evening"].find(s=>!used.includes(s)) || "Flexible");
  const item={start:date,name:place.name,city:place.city||"",place:place.id,type:"Activity",status:"Planned",slot:chosen,
    url:place.url||"",minutes:place.minutes??"",notes:place.notes||"",basis:place.basis||"Group",amount:place.amount??""};
  for (const key of ["priceQualifier","high","currency","rate","local","taxPercent"]) if (place[key]!==undefined) item[key]=place[key];
  if (target || append) {
    existing.splice(target ? existing.indexOf(target)+(after?1:0) : existing.length,0,item);
    existing.forEach((x,i)=>x.itineraryOrder=i);
  }
  p.items.push(item);
  p.items.sort((a,b)=>a.start.localeCompare(b.start)||Number(!!b.routeTransfer)-Number(!!a.routeTransfer));
  return item;
}
export function syncRoute(t,p) {
  if (!p.segments) return;
  const legs = stays(p);
  const code = s => t.dest.find(d=>d.name===s.city)?.airport?.trim().toUpperCase();
  const first = code(legs[0]), last = code(legs.at(-1));
  const q = p.flightsQuery;
  if (q?.autoRoute) {
    const home = t.origin.trim().toUpperCase();
    q.name = first && last && home ? first===last ? home+" ↔ "+first : home+" → "+first+" / "+last+" → "+home : "Set airports";
    q.legs = first && last && first!==last ? home+" → "+first+" "+q.start+"; "+last+" → "+home+" "+p.end : "";
    q.end = p.end;
    q.people = p.people;
  }
  p.items = p.items.filter(x=>!x.routeTransfer);
  for (const [i,s] of legs.entries()) {
    if (!i) continue;
    const from = code(legs[i-1]), to = code(s);
    const flight = !!(p.scenarios && from && to && from!==to && [from,to].every(v=>["SGN","DAD","PQC","HAN"].includes(v)));
    const hanoi = flight && [from,to].sort().join() === "HAN,SGN";
    const island = flight && [from,to].sort().join() === "PQC,SGN";
    const coast = flight && [from,to].sort().join() === "DAD,SGN";
    p.items.push({name:flight ? from+" → "+to : legs[i-1].city+" → "+s.city,
      city:s.city, start:s.start, type:"Transfer", status:"Idea", routeTransfer:true,
      included:flight, minutes:hanoi ? 360 : island || coast ? 300 : "", notes:hanoi ?
      "Set aside about 6 hours door to door for rides, airport time and the flight. Keep the rest of the day open." : island ?
      "Allow 4–6 h hotel to hotel including rides, bag drop, security and baggage claim. Confirm terminal and check-in deadline." : coast ?
      "Allow around 4–6 h door to door, including ground rides (Hội An is outside Đà Nẵng), airport time and baggage. Verify terminals and the actual flight." :
      "Confirm travel time, transport and luggage."});
  }
  p.items.sort((a,b)=>a.start.localeCompare(b.start)||Number(!!b.routeTransfer)-Number(!!a.routeTransfer));
}

// These are chosen spending limits in USD, never provider quotes. Derive
// them at read time so changing rooms, covered dates or stops cannot leave
// old amounts in a cloned plan.
export const scenarios = {
  Value:[35,55,18,6,8,12,6],
  Balanced:[60,95,30,12,16,20,12],
  Comfort:[110,180,55,22,32,35,22],
};
export function allowances(p) {
  if (!p.scenarios) return [];
  const [city,resort,food,rides,fun,transfer,reserve] = scenarios[p.scenarios];
  const rooms = p.hotelsQuery?.rooms || 1;
  const legs = stays(p);
  const rows = [];
  function add(name,amount,notes="") {
    rows.push({name,amount,status:known(amount)?"Allowance":"Unknown",computed:true,notes});
  }
  const flights = p.costs.filter(x=>x.type==="Flight" && price(x,p)!==null);
  if (!flights.some(x=>!["Domestic","Other"].includes(x.scope))) add("International flights","");
  for (const x of p.items.filter(x=>x.routeTransfer && x.included)) {
    if (!flights.some(y=>y.start===x.start && routeKey(y.route||y.name)===routeKey(x.name)))
      add(x.name+" · "+x.start,"");
  }
  for (const s of legs) {
    let open = 0;
    for(let d=s.start;d<s.end;d=day(d,1))
      if (!p.costs.some(x=>isCoveredStay(x) && x.start<=d && d<x.end)) open++;
    const unit = s.city==="Phú Quốc" ? resort : city;
    if(open) add("Lodging · "+s.city+" · "+s.start,open*rooms*unit,open+" uncovered nights × "+rooms+" room(s) × $"+unit);
  }
  const days = nights(p.start,p.end)+1;
  add("Meals & coffee",food*days*p.people,"$"+food+" per person daily");
  add("Local rides",rides*days,"Group per day $"+rides);
  add("Airport rides",transfer*legs.length*2,"Two rides per stay, group allowance");
  add("Other activities",fun*days*p.people,"Unscheduled extras only. Paid events are additional.");
  add("Contingency",reserve*days*p.people);
  return rows;
}
