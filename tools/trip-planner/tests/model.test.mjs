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
  orderedDayItems, moveItineraryItem, addItineraryIdea, variantPlan, quoteMatch, defaultFlightQuery, updateHomeAirport, explicitFlightQuery, flightOriginIssue, flightQueryIssue,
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
import { cities, cityTrip, migrateTrip, tokyoVietnamTrip } from "../cities.mjs";
test("city budgets include both passengers and one room without counting bundled outings twice", () => {
  for (const [i, c] of cities.entries())
    for (const n of [6, 12]) {
      const t = validate(cityTrip(c, n, sample())),
        p = t.plans[0];
      assert.equal(
        summary(p).low,
        (p.end === c.observedReturn ? 2 * c.fare : 0) +
          n * (c.hotel + 2 * c.food + 2 * c.transit + c.outings) +
          760,
      );
      assert.equal(summary(p).missing, p.end === c.observedReturn ? 0 : 1);
      assert.equal(p.items.length, n + 1);
      assert.equal(t.flights[0].end, c.observedReturn);
      assert.equal(p.flightsQuery.end, p.end);
      assert.ok(!JSON.stringify(t).includes("PQC"));
    }
});
test("Tokyo edit recalculates unit rates and keeps historical fare excluded", () => {
  const t = cityTrip(cities[1],6,sample()), p=t.plans[0];
  const q = variantPlan(t,p,{end:"2027-02-27",people:1});
  assert.equal(summary(p).low,4564);
  assert.equal(summary(q).low,1282);
  assert.equal(summary(q).missing,1);
  assert.equal(price(q.costs.find(x=>x.name==="Accommodation"),q),438);
  assert.equal(price(q.costs.find(x=>x.name==="Food & coffee"),q),183);
  assert.equal(price(q.costs.find(x=>x.name==="Local transport"),q),51);
  assert.equal(q.items.at(-1).start,q.end);
  assert.equal(q.items.at(-1).name,"Check out & fly home");
  assert.equal(quoteMatch(t.flights[0],t,q).state,"mismatch");
  validate({...t,plans:[q]});
});
test("open jaw, historical fare mismatch and exact-date matching control",()=>{
  const t=sample(), [island, saigon]=t.plans;
  assert.equal(island.flightsQuery.name,"ATL → SGN / PQC → ATL");
  assert.equal(defaultFlightQuery(t,island).name,island.flightsQuery.name);
  assert.equal(quoteMatch(t.flights[0],t,island).state,"mismatch");
  assert.equal(quoteMatch(t.flights[2],t,island).state,"mismatch");
  assert.equal(quoteMatch(t.flights[2],t,saigon).state,"match");
  assert.equal(quoteMatch({...t.flights[2],currency:"EUR"},t,saigon).state,"mismatch");
  assert.equal(quoteMatch({...t.flights[2],people:1},t,saigon).state,"mismatch");
  assert.equal(quoteMatch({...t.flights[2],end:""},t,saigon).state,"unknown");
  assert.equal(summary(saigon).low,4281);
  assert.equal(quoteMatch({...t.flights[2],name:"SGN → PQC",scope:"Domestic",start:"2027-03-01",end:""},t,saigon).state,"match");
  assert.equal(quoteMatch({...t.flights[2],name:"SGN → PQC",scope:"Domestic",start:"2027-03-02",end:""},t,saigon).state,"mismatch");
});
test("uncovered lodging allowance adjusts when a stay is removed",()=>{
  const p=sample().plans[0];
  p.costs=[{name:"Accommodation",amount:100,basis:"Uncovered night"},{name:"Hotel",type:"Hotel",rooms:1,start:p.start,end:day(p.start,5),amount:400,basis:"Group"}];
  assert.equal(summary(p).low,1100);
  p.costs.pop(); assert.equal(summary(p).low,1200);
});
test("legacy city state migrates only generated amounts and preserves custom rows",()=>{
  const t=cityTrip(cities[1],6,sample());delete t.budgetSchema;
  const p=t.plans[0];
  p.costs=[{name:"Accommodation",amount:876,basis:"Group",status:"Estimate",checked:"2026-12-24"},
    {name:"Food & coffee",amount:777,basis:"Group",status:"Estimate",checked:"2026-12-24"}];
  migrateTrip(t,sample());
  assert.equal(p.costs[0].basis,"Trip night");
  assert.equal(p.costs[0].amount,146);
  assert.equal(p.costs[1].amount,777);
  const q=variantPlan(t,p,{end:"2027-02-27",people:1});
  assert.equal(price(q.costs[1],q),null);
  assert.equal(p.costs[1].amount,777);
  validate(t);
});
test("generic multi-city preset includes dated observed quotes but leaves unverified costs unknown",()=>{
  const t=validate(tokyoVietnamTrip(sample())),p=t.plans[0];
  assert.equal(p.items.length,13);
  assert.equal(defaultFlightQuery(t,p).name,p.flightsQuery.name);
  assert.equal(summary(p).missing,1); // local accommodation tax
  assert.equal(t.flights.length,3);
  assert.equal(t.flights.filter(x=>x.snapshotId!=="united-economy-20261225").reduce((sum,x)=>sum+price(x,p),0),2489);
  assert.equal(summary(p).low,6102.5);
  assert.equal(summary(p).gaps,3);
  assert.equal(price(t.hotels.find(x=>x.snapshotId==="resol-20261225"),p),845.9);
  assert.equal(price(t.flights[0],p),1940);
});
test("actual application renders matching warnings and rejects stale quote without mutating plan", async()=>{
  const seed=sample(), t=sample();
  let saved=JSON.stringify({cityDates:true,version:1,current:0,trips:[t,tokyoVietnamTrip(seed)]});
  const noop=()=>{},app={innerHTML:"",addEventListener:noop};
  const values={fetch:async()=>({json:async()=>seed}),document:{querySelector:s=>s==="#app"?app:{},addEventListener:noop},
    location:{hash:""},localStorage:{getItem:()=>saved,setItem:(_,v)=>saved=v},confirm:()=>true,matchMedia:()=>({matches:true}),window:{scrollTo:noop}};
  const descriptors = Object.fromEntries(Object.keys(values).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  try {
    for(const [k,v] of Object.entries(values)) Object.defineProperty(globalThis,k,{value:v,writable:true,configurable:true});
    const src=readFileSync(new URL("../app.js",import.meta.url),"utf8").replace(/"\.\/(cities|model)\.mjs"/g,(_,name)=>JSON.stringify(new URL("../"+name+".mjs",import.meta.url).href))+"\nexport {state,nav,selectQuote,change};";
    const mod=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
    mod.nav(3);
    assert.match(app.innerHTML,/PQC → ATL/);
    assert.match(app.innerHTML,/Does not match/);
    assert.throws(()=>mod.selectQuote("flights",0),/does not fit/);
    assert.equal(summary(mod.state.trips[0].plans[0]).low,1630);
    mod.change(()=>mod.state.trips[0].active=1);
    mod.selectQuote("flights",2);
    assert.equal(summary(mod.state.trips[0].plans[1]).low,4281);
    mod.change(()=>mod.state.current=1);mod.nav(3);
    assert.match(app.innerHTML,/Save leg quote/);
    mod.nav(4);assert.match(app.innerHTML,/Find hotels for each city/);
    assert.match(app.innerHTML,/Tokyo/);
  } finally {
    for(const [k,d] of Object.entries(descriptors)) if(d) Object.defineProperty(globalThis,k,d); else delete globalThis[k];
  }
});
test("selected stays cannot span different itinerary cities or hide fallback when unavailable",()=>{
  const t=tokyoVietnamTrip(sample()),p=t.plans[0];
  const hotel={name:"Tokyo hotel",city:"Tokyo",start:p.start,end:"2027-03-04",rooms:1,people:2,amount:400,type:"Hotel",basis:"Group",status:"Historical"};
  assert.equal(quoteMatch(hotel,t,p,true).state,"mismatch");
  hotel.end="2027-03-01";
  assert.equal(quoteMatch(hotel,t,p,true).state,"match");
  p.costs=[{name:"Accommodation",basis:"Uncovered night",amount:90,high:130},hotel];
  assert.equal(summary(p).gaps,7);
  hotel.status="Unavailable";
  assert.equal(summary(p).gaps,12);assert.equal(summary(p).low,1080);assert.equal(summary(p).high,1560);
});
test("explicit flight search overrides and extension do not duplicate homeward departure",()=>{
  const t=cityTrip(cities[1],6,sample()),p=t.plans[0];
  p.flightsQuery.start="2027-02-22";
  assert.equal(quoteMatch({...t.flights[0],start:"2027-02-22"},t,p).state,"match");
  const q=variantPlan(t,p,{end:"2027-03-04",people:2});
  assert.equal(q.items.filter(x=>x.name==="Check out & fly home").length,1);
  assert.equal(q.items.at(-1).start,"2027-03-04");
});

test("city ideas and combined itinerary favor indoor stops without island bookings",()=>{
  const trips = [...cities.map(c=>cityTrip(c,12,sample())),tokyoVietnamTrip(sample())];
  for (const t of trips) {
    migrateTrip(validate(t),sample());
    assert.doesNotMatch(JSON.stringify(t),/PQC|Phú Quốc|beach|waterfront|Mekong/i);
    assert.ok(t.places.every(x=>["Indoors","Evening"].includes(x.category)));
  }
  const p=trips.at(-1).plans[0];
  assert.equal(p.items.filter(x=>x.city==="Saigon" && x.start<p.end).length,7);
  assert.equal(price(p.costs.find(x=>x.name==="Accommodation"),p),270);
});

test("changing the home airport retargets a derived open-jaw search without rewriting quotes", () => {
  const t=tokyoVietnamTrip(sample()), p=t.plans[0], original=structuredClone(t.flights);
  updateHomeAirport(t,"jfk");
  assert.equal(t.origin,"JFK");
  assert.equal(p.flightsQuery.name,"JFK → TYO / SGN → JFK");
  assert.equal(p.flightsQuery.legs,"JFK → TYO 2027-02-23; SGN → JFK 2027-03-08");
  assert.equal(p.items.at(-1).name,"SGN → JFK");
  assert.equal(quoteMatch(t.flights[0],t,p).state,"mismatch");
  assert.equal(quoteMatch(t.flights[2],t,p).state,"match");
  assert.equal(summary(p).low,4162.5);
  assert.deepEqual(t.flights,original);
  updateHomeAirport(t,"ATL");
  assert.equal(p.flightsQuery.name,original[0].name);
  assert.equal(quoteMatch(t.flights[0],t,p).state,"match");
  assert.equal(summary(p).low,4162.5); // explicit reselection is required
  assert.deepEqual(t.flights,original);
  validate(t);
});
test("legacy inconsistent home/query needs review while explicitly custom positioning survives", () => {
  const t=tokyoVietnamTrip(sample()), p=t.plans[0];
  t.origin="JFK"; // saved before the fix
  assert.equal(flightOriginIssue(t,p.flightsQuery),"home airport (review route)");
  assert.equal(quoteMatch(t.flights[0],t,p).state,"unknown");
  migrateTrip(t,sample());
  assert.equal(summary(p).low,4162.5);
  p.flightsQuery=explicitFlightQuery(t,p.flightsQuery);
  assert.equal(p.flightsQuery.originMode,"custom");
  assert.equal(quoteMatch(t.flights[0],t,p).state,"match");
  const original=structuredClone(p.flightsQuery);
  updateHomeAirport(t,"LAX");
  assert.deepEqual(p.flightsQuery,original);
  assert.equal(quoteMatch(t.flights[0],t,p).state,"match");
  const q=variantPlan(t,p,{end:"2027-03-09"});
  assert.equal(q.flightsQuery.name,original.name);
  assert.equal(p.flightsQuery.end,original.end);
  assert.equal(q.flightsQuery.end,"2027-03-09");
  assert.equal(q.flightsQuery.legs,"ATL → TYO 2027-02-23; SGN → ATL 2027-03-09");
  assert.equal(quoteMatch({...t.flights[0],end:q.flightsQuery.end,legs:q.flightsQuery.legs},t,q).state,"match");
  assert.deepEqual(p.flightsQuery,original);
});
test("explicit one-way search stays one-way when stay length changes; round trips still update", () => {
  const t=blank("Example","2027-02-23","2027-02-28",2,"USD","ATL","");
  t.dest=[{name:"Tokyo",airport:"HND"}];
  const p=t.plans[0];
  p.flightsQuery={name:"ATL → HND",start:p.start,end:"",people:2,cabin:"Economy"};
  const original=structuredClone(p);
  const quote={...p.flightsQuery,amount:650,basis:"Group"};
  const q=variantPlan(t,p,{end:"2027-03-01"});
  assert.equal(q.flightsQuery.end,"");
  assert.equal(quoteMatch(quote,t,q).state,"match");
  assert.deepEqual(p,original);
  updateHomeAirport(t,"JFK");
  assert.equal(p.flightsQuery.name,"JFK → HND");
  assert.equal(p.flightsQuery.end,"");
  p.flightsQuery={...p.flightsQuery,name:"JFK ↔ HND",end:p.end};
  const round=variantPlan(t,p,{end:"2027-03-01"});
  assert.equal(round.flightsQuery.end,"2027-03-01");
  assert.equal(quoteMatch({...p.flightsQuery},t,round).state,"mismatch");
  assert.equal(quoteMatch({...round.flightsQuery},t,round).state,"match");
  const city=cityTrip(cities[1],6,sample()), cp=city.plans[0];
  cp.flightsQuery={name:"ATL → HND",start:"2027-02-23",end:"",people:2,cabin:"Economy"};
  const cv=variantPlan(city,cp,{end:"2027-03-01"});
  assert.equal(cv.flightsQuery.name,"ATL → HND");
  assert.equal(cv.flightsQuery.end,"");
});
test("freeform legs and booked transfers are not rewritten as if tickets had changed", () => {
  const t=tokyoVietnamTrip(sample()), p=t.plans[0];
  p.flightsQuery.legs="ATL to Tokyo via SFO; confirm return";
  const original=structuredClone(p.flightsQuery);
  updateHomeAirport(t,"JFK");
  assert.equal(p.flightsQuery.name,original.name);
  assert.equal(p.flightsQuery.legs,original.legs);
  assert.equal(p.flightsQuery.originMode,"review");
  assert.ok(flightOriginIssue(t,p.flightsQuery));
  const booked=tokyoVietnamTrip(sample()), item=booked.plans[0].items.at(-1);
  item.status="Booked";item.amount=200;
  updateHomeAirport(booked,"JFK");
  assert.equal(item.name,"SGN → ATL");
  assert.equal(item.review,"Home airport changed; check this transfer");
});

test("custom multi-city leg dates follow variants or require explicit review",()=>{
  const t=tokyoVietnamTrip(sample()), p=t.plans[0];
  p.flightsQuery=explicitFlightQuery(t,{name:"SFO → TYO / SGN → SFO",start:"2027-02-23",end:"2027-03-08",people:2,cabin:"Economy",
    legs:"SFO → TYO 2027-02-23; TYO → SGN 2027-03-01; SGN → SFO 2027-03-08"});
  const original=structuredClone(p.flightsQuery);
  const q=variantPlan(t,p,{start:"2027-02-25",end:"2027-03-10"});
  assert.equal(q.flightsQuery.name,original.name);
  assert.equal(q.flightsQuery.legs,"SFO → TYO 2027-02-24; TYO → SGN 2027-03-02; SGN → SFO 2027-03-10");
  assert.equal(flightQueryIssue(t,q.flightsQuery),"");
  assert.equal(quoteMatch({...q.flightsQuery,amount:123},t,q).state,"match");
  assert.deepEqual(p.flightsQuery,original);
  p.flightsQuery.legs="SFO first, Tokyo to Saigon, then SFO";
  const free=variantPlan(t,p,{end:"2027-03-09"});
  assert.equal(free.flightsQuery.legs,p.flightsQuery.legs);
  assert.equal(flightQueryIssue(t,free.flightsQuery),"leg dates (review route)");
  assert.equal(quoteMatch({...free.flightsQuery,amount:123},t,free).state,"unknown");
  const inconsistent={...original,end:"2027-03-09"};
  assert.equal(flightQueryIssue(t,explicitFlightQuery(t,inconsistent)),"leg dates (review route)");
});

import {vietnamTrip} from "../cities.mjs";
import {stays,syncRoute} from "../model.mjs";
const vietnam = () => validate(vietnamTrip(JSON.parse(readFileSync(new URL("../vietnam.json",import.meta.url)))));
test("Vietnam is isolated from old quotes, generic trips and other variants",()=>{
  const t=vietnam(), [city,p]=t.plans;
  assert.doesNotMatch(JSON.stringify(t),/TYO|NRT|Tokyo|Japan|Phú Quốc|PQC|beach|Outdoor/i);
  assert.deepEqual(t.flights,[]);
  assert.deepEqual(stays(p).map(s=>[s.start,s.count]),[["2027-02-24",4],["2027-02-28",3],["2027-03-03",5]]);
  assert.deepEqual(stays(city).map(s=>s.count),[12]);
  assert.equal(summary(p).low,2516);
  assert.equal(summary(p).gaps,12);
  assert.equal(summary(p).rows.filter(x=>x.computed && !x.amount).length,3);
  assert.equal(summary(city).rows.some(x=>x.name.includes("PQC")),false);
  p.segments[0].city="New";
  assert.equal(city.segments[0].city,"Saigon");
  const other=validate(blank("Test","2027-01-01","2027-01-02",1,"EUR","CDG",""));
  assert.equal(summary(other.plans[0]).rows.length,0);
  assert.equal(other.dest.length,0);
});
test("a delayed arrival keeps the Hanoi dates and return buffer",()=>{
  const t=vietnam(),p=t.plans[1];
  const q=variantPlan(t,p,{start:"2027-02-25"});
  assert.deepEqual(stays(q).map(s=>s.count),[3,3,5]);
  assert.equal(q.flightsQuery.start,"2027-02-23");
  assert.deepEqual(q.items.filter(x=>x.routeTransfer).map(x=>x.start),["2027-02-28","2027-03-03"]);
  assert.deepEqual(stays(variantPlan(t,p,{end:"2027-03-07"})).map(x=>x.count),[4,3,4]);
  assert.deepEqual(stays(variantPlan(t,p,{end:"2027-02-26"})).map(x=>x.count),[2]);
  assert.equal(nights(p.start,p.end),12);
  assert.equal(nights("2027-03-13","2027-03-15"),2);
  const solo=variantPlan(t,p,{people:1});
  assert.ok(summary(solo).low<summary(p).low);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(t))),t);
});
test("arrival, baggage, origin, airport, cabin, route removal and return affect eligibility",()=>{
  const t=vietnam(),p=t.plans[1];
  p.flightsQuery.bags=1;
  const x={...p.flightsQuery,arrival:p.start,homeArrival:"2027-03-09",amount:3000};
  assert.equal(quoteMatch(x,t,p).state,"match");
  for(const change of [{bags:0},{cabin:"First"},{homeArrival:"2027-03-07"},{arrival:"2027-02-25"},{people:1},{end:"2027-03-07"}])
    assert.equal(quoteMatch({...x,...change},t,p).state,"mismatch");
  const leg={name:"SGN → HAN",start:"2027-02-28",people:2,cabin:"Economy",bags:1,scope:"Domestic"};
  assert.equal(quoteMatch(leg,t,p).state,"match");
  assert.equal(quoteMatch({...leg,start:"2027-03-04"},t,p).state,"mismatch");
  t.dest.push({name:"Hội An",airport:"DAD"}); p.segments[1].city="Hội An"; syncRoute(t,p);
  assert.equal(quoteMatch(leg,t,p).state,"mismatch");
  assert.equal(p.items.find(x=>x.routeTransfer).name,"SGN → DAD");
  p.segments=[{city:"Saigon",count:12}]; syncRoute(t,p);
  assert.equal(p.items.filter(x=>x.routeTransfer).length,0);
  assert.ok(!summary(p).rows.some(x=>x.name.includes("PQC")));
  t.dest[0].airport="HAN"; syncRoute(t,p);
  assert.equal(quoteMatch(x,t,p).state,"mismatch");
  updateHomeAirport(t,"JFK");
  assert.equal(p.flightsQuery.name,"JFK ↔ HAN");
});
test("lodging covers only matching rooms and nights, independent of day outings",()=>{
  const t=vietnam(),p=t.plans[1];
  const hotel={name:"Test",city:"Saigon",people:2,rooms:1,start:p.start,end:"2027-02-28",type:"Hotel",basis:"Night",amount:50};
  p.items.unshift({name:"Excursion",city:"Bến Tre",start:p.start});
  assert.equal(quoteMatch(hotel,t,p,true).state,"match");
  assert.equal(quoteMatch({...hotel,end:"2027-03-01"},t,p,true).state,"mismatch");
  p.costs.push(hotel);
  assert.equal(summary(p).gaps,8);
  assert.equal(summary(p).low,2476);
  p.hotelsQuery={name:"Saigon",start:p.start,end:hotel.end,rooms:2,people:2};
  assert.equal(quoteMatch(hotel,t,p,true).state,"mismatch");
  migrateTrip(t,{});
  assert.equal(summary(p).gaps,12);
  assert.equal(summary(p).low,3236);
  p.scenarios="Value";
  assert.ok(summary(p).low<3517);
});


test("Saigon ticket audit has sourced minimum party prices without scheduling optional activities",()=>{
  const t=vietnam(), p=t.plans[0];
  const tickets=[1,2,71,12].map(id=>t.places.find(x=>x.id===id));
  assert.deepEqual(tickets.map(x=>x.vnd),[80000,60000,30000,800000]);
  assert.ok(tickets.every(x=>x.basis==="Person" && x.observed==="2026-12-28"));
  assert.equal(tickets.reduce((n,x)=>n+Math.round(price(x,p)*100),0),7548);
  assert.equal(tickets[3].priceQualifier,"From");
  assert.match(tickets[2].notes,/20 min each way/);
  assert.match(tickets[2].priceSource,/cau-hoi-thuong-gap/);
  assert.ok(!p.items.some(x=>[1,2,71,12].includes(x.place)));
  const legato=t.places.find(x=>x.id===13);
  assert.equal(legato.vnd,150000);
  assert.equal(legato.priceQualifier,"+ VAT");
  assert.equal(price(legato,p),11.68);
  assert.match(legato.notes,/Jan 1, 2027/);
  assert.equal(p.items.find(x=>x.place===13).amount,legato.amount);
});
test("Saigon audit migrates saved catalog and unbooked estimates once, not custom or booked events",()=>{
  const t=vietnam(), p=t.plans[0], legato=t.places.find(x=>x.id===13);
  delete t.saigonActivityAudit;
  t.places=t.places.filter(x=>x.id!==71);
  const old={vnd:90000,amount:3.5,basis:"Person",url:"https://www.barlegato.com/about",notes:"Music cover only. Drinks extra. Confirm lineup and reserve ahead.",observed:"2026-12-27"};
  Object.assign(legato,old,{star:true});
  delete legato.priceQualifier;
  const event=p.items.find(x=>x.place===13);
  Object.assign(event,{amount:3.5,notes:"Meet by the door",url:old.url});
  const booked={...event,status:"Booked",start:"2027-03-04",amount:3.5};
  const custom={...event,status:"Planned",start:"2027-03-05",amount:9};
  p.items.push(booked,custom);
  migrateTrip(t,{});
  assert.equal(legato.vnd,150000);
  assert.ok(legato.star);
  assert.equal(event.amount,5.84);
  assert.equal(event.notes,"Meet by the door");
  assert.equal(booked.amount,3.5);
  assert.equal(custom.amount,9);
  assert.equal(t.places.filter(x=>x.id===71).length,1);
  t.places=t.places.filter(x=>x.id!==71);
  migrateTrip(t,{});
  assert.ok(!t.places.some(x=>x.id===71));
  const other=vietnam(); delete other.saigonActivityAudit;
  Object.assign(other.places.find(x=>x.id===13),old,{custom:true,amount:10});
  migrateTrip(other,{});
  assert.equal(other.places.find(x=>x.id===13).amount,10);
  validate(t);
});

test("manual itinerary order preserves slots, price, route transfer and saved plan data",()=>{
  const t=validate(blank("Trip","2027-02-24","2027-02-27",2,"USD","ATL","")),p=t.plans[0];
  t.dest=[{name:"Saigon",airport:"SGN"},{name:"Hanoi",airport:"HAN"}];
  p.segments=[{city:"Saigon",count:1},{city:"Hanoi",count:2}];
  const a={name:"Café",start:"2027-02-25",city:"Hanoi",place:1,slot:"Evening",amount:10,basis:"Person"};
  const b={name:"Gallery",start:"2027-02-25",city:"Hanoi",place:2,slot:"Morning",amount:15,basis:"Group"};
  const c={...a,start:"2027-02-26"};
  const transfer={name:"SGN → HAN",start:a.start,type:"Transfer",routeTransfer:true};
  p.items=[a,b,c,transfer];p.costs=[{name:"Hotel estimate",amount:120,basis:"Group"}];
  assert.deepEqual(orderedDayItems(p,a.start).map(x=>x.name),["SGN → HAN","Gallery","Café"]);
  const summaryBefore=summary(p).low;
  assert(moveItineraryItem(p,0,a.start,1,false));
  assert.deepEqual(orderedDayItems(p,a.start).map(x=>x.name),["SGN → HAN","Café","Gallery"]);
  assert.equal(a.slot,"Evening");assert.equal(a.amount,10);
  assert.equal(summary(p).low,summaryBefore);
  const snapshot=JSON.stringify(p);
  assert.throws(()=>moveItineraryItem(p,p.items.indexOf(a),c.start),/Already scheduled/);
  assert.throws(()=>moveItineraryItem(p,p.items.indexOf(transfer),c.start),/valid event/);
  assert.equal(JSON.stringify(p),snapshot);
  assert.equal(moveItineraryItem(p,p.items.indexOf(a),a.start,p.items.indexOf(a)),false);
  assert.equal(JSON.stringify(p),snapshot);
  const q=validate(JSON.parse(JSON.stringify(t))).plans[0];
  assert.deepEqual(orderedDayItems(q,a.start).map(x=>x.name),["SGN → HAN","Café","Gallery"]);
  // Move relative to a card on another day, leaving the source record intact.
  assert(moveItineraryItem(p,p.items.indexOf(b),c.start,p.items.indexOf(c),true));
  assert.deepEqual(orderedDayItems(p,c.start).map(x=>x.name),["Café","Gallery"]);
  assert.equal(b.slot,"Morning");
});

test("saved idea copy adds one group price, exact position, and keeps route and alternatives",()=>{
  const t=vietnam(), p=t.plans[1], x=t.places.find(x=>x.id===72);
  assert.equal(x.vnd,750000);
  assert.equal(x.basis,"Group");
  assert.equal(price(x,p),29.18);
  assert.equal(x.observed,"2026-12-29");
  assert(!t.plans.some(q=>q.items.some(y=>y.place===x.id)));
  x.star=true;
  const original=structuredClone(t), baseline=summary(p).low;
  assert.throws(()=>addItineraryIdea(p,x,"2027-03-01"),/Hanoi/);
  assert.deepEqual(t,original);
  const target=orderedDayItems(p,"2027-03-04").find(y=>!y.routeTransfer);
  assert(target);
  const item=addItineraryIdea(p,x,"2027-03-04",{targetIndex:p.items.indexOf(target),after:false});
  assert.equal(orderedDayItems(p,item.start).indexOf(item)+1,orderedDayItems(p,item.start).indexOf(target));
  assert.equal(Math.round((summary(p).low-baseline)*100),2918);
  assert.equal(item.place,x.id);
  assert.equal(x.star,true);
  assert.deepEqual(t.plans[0],original.plans[0]);
  assert.deepEqual(p.costs,original.plans[1].costs);
  assert.deepEqual(p.flightsQuery,original.plans[1].flightsQuery);
  assert.throws(()=>addItineraryIdea(p,x,item.start),/Already planned/);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(t))),t);
  // Existing presets get one new optional record; deleting it remains respected.
  const legacy=vietnam(); delete legacy.aoDaiMuseIdea; legacy.places=legacy.places.filter(y=>y.id!==72);
  const plans=structuredClone(legacy.plans); migrateTrip(legacy,{});
  assert.equal(legacy.places.filter(y=>y.id===72).length,1);
  assert.deepEqual(legacy.plans,plans);
  legacy.places=legacy.places.filter(y=>y.id!==72); migrateTrip(legacy,{});
  assert(!legacy.places.some(y=>y.id===72));
});

import {islandOption,addIslandOption} from "../vietnam.mjs";
test("optional island alternative preserves saved plans, quotes and active selection",()=>{
  const t=vietnam(), p=t.plans[1], seed=JSON.parse(readFileSync(new URL("../vietnam.json",import.meta.url)));
  t.active=1;
  p.flightsQuery={name:"BOS → SGN",start:"2027-02-23",end:"",people:2,cabin:"Economy",originMode:"custom"};
  p.costs.push({name:"Old fare",amount:900,status:"Booked"});
  t.places[0].star=true;
  t.places.push({id:73,name:"My custom idea",city:"Saigon"});
  const before=structuredClone(t);
  assert.deepEqual(islandOption(t,p).map(s=>s.count),[3,4,5]);
  assert.deepEqual(t,before);
  const q=addIslandOption(t,p,seed);
  assert.equal(t.active,1);
  assert.deepEqual(t.plans.slice(0,2),before.plans);
  assert.deepEqual(t.places.slice(0,before.places.length),before.places);
  assert.equal(new Set(t.places.map(x=>x.id)).size,t.places.length);
  assert.deepEqual(stays(q).map(s=>[s.city,s.start,s.count]),[
    ["Saigon","2027-02-24",3],["Phú Quốc","2027-02-27",4],["Saigon","2027-03-03",5]]);
  assert.deepEqual(q.items.map(x=>[x.name,x.start,x.routeTransfer]),[
    ["SGN → PQC","2027-02-27",true],["PQC → SGN","2027-03-03",true]]);
  assert.equal(q.flightsQuery.name,"ATL ↔ SGN");
  assert.ok(q.costs.every(x=>x.amount===""));
  assert.equal(summary(q).gaps,12);
  assert.equal(summary(q).rows.filter(x=>x.computed && x.amount==="").length,3);
  assert.ok(!summary(q).rows.some(x=>x.name==="Old fare"));
  const idea=t.places.find(x=>x.name==="Dinh Cậu sunset & night market");
  assert.throws(()=>addItineraryIdea(q,idea,"2027-03-04"),/This day is in Saigon/);
  addItineraryIdea(q,idea,"2027-03-01");
  assert.equal(q.items.filter(x=>x.place===idea.id).length,1);
  assert.equal(islandOption(t,p),null);
  assert.throws(()=>addIslandOption(t,p,seed),/not available/);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(t))),t);
  const other=vietnam(), changed=other.plans[0]; changed.start="2027-02-25"; changed.segments[0].count=11;
  assert.deepEqual(islandOption(other,changed).map(x=>x.count),[3,4,4]);
  assert.equal(islandOption(other,{...changed,end:"2027-03-01"}),null);
  assert.equal(islandOption({...other,template:"custom"},changed),null);
});

import {coastOption,addCoastOption,lanternNight} from "../vietnam.mjs";
test("optional Hội An route is date-aware, preserves originals, and prices catalog per traveler",()=>{
  const t=vietnam(), p=t.plans[0], seed=JSON.parse(readFileSync(new URL("../vietnam.json",import.meta.url)));
  // generic sample and a public festival-aligned travel window
  assert.deepEqual(coastOption(t,p).map(s=>s.count),[3,4,5]);
  p.start="2027-05-10";p.end="2027-05-22";p.people=3;
  p.segments=[{city:"Saigon",count:12}];p.items=[];p.flightsQuery={name:"ATL ↔ SGN",start:"2027-05-09",end:p.end,people:3,cabin:"Economy",autoRoute:true};p.costs.push({name:"Old fare",amount:900,status:"Booked"});
  t.places.push({id:73,name:"My own idea",city:"Saigon"});
  const before=structuredClone(t);
  assert.deepEqual(coastOption(t,p).map(s=>s.count),[6,4,2]);
  assert.deepEqual(coastOption(t,{...p,end:"2027-05-21"}).map(s=>s.count),[6,4,1]);
  assert.deepEqual(coastOption(t,{...p,end:"2027-05-20"}).map(s=>s.count),[3,4,3]);
  assert.equal(coastOption(t,{...p,end:"2027-05-18"}),null);
  assert.equal(coastOption({...t,template:"custom"},p),null);
  assert.deepEqual(t,before);
  const q=addCoastOption(t,p,seed);
  assert.equal(t.active,before.active);
  assert.deepEqual(t.plans.slice(0,2),before.plans);
  assert.deepEqual(t.places.slice(0,before.places.length),before.places);
  assert.equal(new Set(t.places.map(x=>String(x.id))).size,t.places.length);
  assert.deepEqual(stays(q).map(s=>[s.city,s.start,s.count]),[
    ["Saigon","2027-05-10",6],["Hội An","2027-05-16",4],["Saigon","2027-05-20",2]]);
  assert.deepEqual(q.items.map(x=>[x.name,x.start,x.routeTransfer]),[
    ["SGN → DAD","2027-05-16",true],["DAD → SGN","2027-05-20",true]]);
  assert.equal(q.flightsQuery.name,"ATL ↔ SGN");
  assert.equal(q.people,3);
  assert.equal(summary(q).gaps,12);
  assert.ok(q.costs.every(x=>x.amount===""));
  assert.ok(!summary(q).rows.some(x=>x.name==="Old fare"));
  const idea=t.places.find(x=>x.name==="Workshop With Lynn · silk lanterns");
  assert.equal(idea.vnd,250000);
  assert.equal(idea.basis,"Person");
  assert.throws(()=>addItineraryIdea(q,idea,"2027-05-20"),/This day is in Saigon/);
  const item=addItineraryIdea(q,idea,lanternNight);
  assert.ok(Math.abs(price(item,q)-idea.amount*3)<0.001);
  assert.equal(coastOption(t,p),null);
  assert.throws(()=>addCoastOption(t,p,seed),/not available/);
  assert.ok(islandOption(t,p)); // independent alternatives remain available
  assert.deepEqual(validate(JSON.parse(JSON.stringify(t))),t);
});

import {applyCreativeIdeas} from "../vietnam.mjs";
test("optional creative Saigon ideas retain existing plans and estimate per traveler",()=>{
  const t=vietnam(), p=t.plans[1];
  const perfume="9base / NOTE · make your own perfume", ceramics="Ceramic4You · paint ceramics";
  const fresh=t.places.filter(x=>[perfume,ceramics].includes(x.name));
  assert.equal(fresh.length,2);
  const [a,b]=[t.places.find(x=>x.name===perfume),t.places.find(x=>x.name===ceramics)];
  assert.equal(a.minutes,120); assert.equal(b.minutes,150);
  for (const x of [a,b]) {
    assert.equal(x.city,"Saigon"); assert.equal(x.basis,"Person");
    assert.equal(x.observed,"2027-01-02");
    assert(!t.plans.some(q=>q.items.some(y=>y.place===x.id)));
  }
  assert.equal(price(a,p),51.84);
  assert.equal(price(b,p),33.62);
  assert.equal(price(b,p,true),39.92);
  assert.match(b.notes,/72 h/);
  const before=structuredClone(t), baseline=summary(p);
  assert.throws(()=>addItineraryIdea(p,a,"2027-03-01"),/Hanoi/);
  assert.deepEqual(t,before);
  const date="2027-03-04";
  addItineraryIdea(p,a,date); addItineraryIdea(p,b,date);
  assert.equal(Math.round((summary(p).low-baseline.low)*100),8546);
  assert.equal(Math.round((summary(p).high-baseline.high)*100),9176);
  assert.throws(()=>addItineraryIdea(p,b,date),/Already planned/);
  assert.deepEqual(t.plans[0],before.plans[0]);
  assert.deepEqual(validate(JSON.parse(JSON.stringify(t))),t);

  // Older templates with custom and alternative catalog IDs get the ideas once.
  const legacy=vietnam(); delete legacy.saigonCreativeIdeas;
  legacy.places=legacy.places.filter(x=>![perfume,ceramics].includes(x.name));
  legacy.places.push({id:79,name:"My own workshop",city:"Saigon",custom:true},{id:"80",name:"My custom idea",city:"Hanoi",custom:true});
  legacy.active=1;
  const original=structuredClone(legacy), sums=legacy.plans.map(summary);
  migrateTrip(legacy,{});
  assert.equal(legacy.places.length,original.places.length+2);
  assert.deepEqual(legacy.places.slice(0,original.places.length),original.places);
  assert.equal(new Set(legacy.places.map(x=>String(x.id))).size,legacy.places.length);
  assert.deepEqual(legacy.plans,original.plans); assert.deepEqual(legacy.plans.map(summary),sums);
  assert.deepEqual(legacy.flights,original.flights); assert.equal(legacy.active,1);
  const migrated=structuredClone(legacy); migrateTrip(legacy,{});
  assert.deepEqual(legacy,migrated);
  legacy.places=legacy.places.filter(x=>x.name!==perfume); migrateTrip(legacy,{});
  assert(!legacy.places.some(x=>x.name===perfume));
  const custom=structuredClone(original); custom.template="custom";
  const unchanged=structuredClone(custom); applyCreativeIdeas(custom); assert.deepEqual(custom,unchanged);
});
