import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  preset,
  blank,
  day,
  nights,
  price,
  summary,
  validate,
  parseCSV,
} from "../model.mjs";
const sample = () =>
  preset(JSON.parse(readFileSync(new URL("../vietnam.json", import.meta.url))));
test("local calendar dates, independent alternatives and anonymous sample", () => {
  const t = validate(sample());
  assert.equal(t.places.length, 44);
  assert.equal(t.hotels.length, 17);
  assert.equal(day("2027-03-13", 2), "2027-03-15");
  for (const [i, p] of t.plans.entries()) {
    assert.equal(nights(p.start, p.end), 12);
    assert.equal(p.items.at(-1).city, i === 0 ? "Phú Quốc" : "Saigon");
    assert.equal(p.items[0].time, "21:55");
    assert.equal(new Set(p.items.map((x) => x.start)).size, 13);
    assert.equal(
      new Set(
        p.items
          .filter((x) => x.start < p.end && x.city === "Phú Quốc")
          .map((x) => x.start),
      ).size,
      7 - i * 2,
    );
  }
  t.plans[0].items[0].name = "Changed";
  assert.notEqual(t.plans[1].items[0].name, "Changed");
  assert.equal(price(t.flights[2], t.plans[0]) / 2, 1325.5);
  assert.equal(price(t.hotels[0], t.plans[0]), null);
});
test("selected stay, missing coverage, overlapping nights and party amounts", () => {
  const p = blank("Example", "2027-02-24", "2027-03-08", 2, "USD", "", 0)
    .plans[0];
  const stay = {
    type: "Hotel",
    start: p.start,
    end: p.end,
    rooms: 1,
    amount: 1200,
    basis: "Group",
  };
  p.costs.push(
    stay,
    { basis: "Person", amount: 10, high: 20 },
    { amount: 25000, rate: 0.00004 },
    { amount: "" },
  );
  assert.deepEqual(summary(p), {
    rows: p.costs,
    low: 1221,
    high: 1241,
    missing: 1,
    gaps: 0,
    overlap: 0,
  });
  p.people = 3;
  assert.equal(summary(p).low, 1231);
  p.costs.push({ ...stay, basis: "Night", amount: 50, rooms: 2 });
  assert.equal(summary(p).overlap, 12);
  assert.equal(summary(p).low, 2431);
});
test("roundtrip backup and invalid data", () => {
  const t = sample();
  assert.deepEqual(validate(JSON.parse(JSON.stringify(t))), t);
  assert.throws(() => validate({ ...t, plans: [] }));
  assert.throws(() =>
    validate({ ...t, hotels: [{ name: "Broken", type: "Hotel" }] }),
  );
  assert.throws(() => validate({ ...t, places: [{ name: "x", amount: -5 }] }));
  const rows = parseCSV(
    'name,notes,amount,start,people,basis\n"Air, Inc",test,123,2027-02-01,2,Group',
    "flights",
  );
  assert.equal(rows[0].name, "Air, Inc");
  assert.equal(price(rows[0], t.plans[0]), 123);
  assert.throws(() => parseCSV("name,people\nBad", "flights"));
  assert.throws(() => parseCSV("name,url\nBad,javascript:bad", "places"));
});
import { cities, cityTrip } from "../cities.mjs";
test("city budgets include both passengers and one room without counting bundled outings twice", () => {
  for (const [i, c] of cities.entries())
    for (const n of [6, 12]) {
      const t = validate(cityTrip(c, n, sample())),
        p = t.plans[0];
      assert.equal(
        summary(p).low,
        2 * c.fare +
          n * (c.hotel + 2 * c.food + 2 * c.transit + c.outings) +
          760,
      );
      assert.equal(summary(p).missing, 0);
      assert.equal(p.items.length, n + 1);
      assert.equal(t.flights[0].end, c.observedReturn);
      assert.equal(p.flightsQuery.end, p.end);
      assert.ok(!JSON.stringify(t).includes("PQC"));
    }
});
