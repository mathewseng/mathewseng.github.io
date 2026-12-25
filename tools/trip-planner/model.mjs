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
      name: "ATL ↔ SGN",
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
  if (!known(v) || x.status === "Unavailable") return null;
  let multiplier = {
    Person: x.people || p.people,
    Night: nights(x.start, x.end) * x.rooms,
    Daily: nights(p.start, p.end) + 1,
    Group: 1,
  }[x.basis || "Group"];
  return Math.round(v * multiplier * (+x.rate || 1) * 100) / 100;
}
export function summary(p) {
  const rows = [
    ...p.costs,
    ...p.items.filter(
      (x) => (x.type !== "Rest" && !x.included) || known(x.amount),
    ),
  ];
  const total = (high) =>
    rows.reduce((s, x) => s + Math.round(100 * price(x, p, high)), 0) / 100;
  const stays = p.costs.filter((x) => x.type === "Hotel");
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
      for (let k of ["amount", "high", "minutes", "rate", "buffer", "stops"])
        if (x[k] !== undefined && x[k] !== "") check(known(x[k]) && +x[k] >= 0);
      if (known(x.rate)) check(+x.rate > 0);
      if (known(x.high)) check(known(x.amount) && +x.high >= +x.amount);
      if (x.basis)
        check(["Group", "Person", "Night", "Daily"].includes(x.basis));
      if (x.people !== undefined) check(count(x.people));
      if (x.url)
        check(typeof x.url === "string" && /^https?:\/\//i.test(x.url));
      if (x.checked) check(date(x.checked));
      if (x.start) check(date(x.start));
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
    records(p.items);
    records(p.costs);
    records(p.tasks);
    check(p.items.every((x) => x.start >= p.start && x.start <= p.end));
  }
  return t;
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
    "name city category minutes notes url start end checked details people rooms amount basis cabin status stops".split(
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
