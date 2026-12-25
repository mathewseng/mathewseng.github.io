import { blank, day, quoteMatch, preset } from "./model.mjs";

export const cities = [
  {
    name: "Ho Chi Minh City",
    country: "Vietnam",
    code: "SGN",
    area: "District 1",
    fare: 1636,
    airline: "Korean Air",
    observedReturn: "2027-03-08",
    source:
      "https://www.koreanair.com/flights/en-us/flights-from-atlanta-to-ho-chi-minh",
    guide: "https://www.budgetyourtrip.com/vietnam/ho-chi-minh-city",
    hotel: 96,
    food: 23,
    transit: 15,
    outings: 20,
    ideas: [
      "Book Street & Central Post Office",
      "Independence Palace & War Remnants Museum",
      "Chợ Lớn food walk",
      "Mekong Delta day tour",
      "Nguyễn Huệ & rooftop cafés",
      "Bến Thành Market",
      "Củ Chi excursion",
      "Saigon River sunset",
      "Cooking class",
      "Spa & local coffee",
      "Jazz evening",
    ],
  },
  {
    name: "Tokyo",
    country: "Japan",
    code: "TYO",
    area: "Ueno",
    fare: 891,
    airline: "American Airlines",
    observedReturn: "2027-03-02",
    source: "https://www.aa.com/en-us/flights-from-atlanta-to-japan",
    guide: "https://www.budgetyourtrip.com/Japan/tokyo",
    hotel: 146,
    food: 61,
    transit: 17,
    outings: 35,
    ideas: [
      "Asakusa & Sensō-ji",
      "Meiji Shrine & Harajuku",
      "Tsukiji Outer Market & Ginza",
      "Kamakura day trip",
      "Shibuya at sunset",
      "Ueno Park & Tokyo National Museum",
      "Shimokitazawa vintage shops",
      "Shinjuku Gyoen",
      "Odaiba waterfront",
      "Kichijōji & Inokashira Park",
      "Akihabara arcades",
    ],
  },
  {
    name: "Seoul",
    country: "South Korea",
    code: "ICN",
    area: "Myeongdong",
    fare: 1219,
    airline: "American Airlines",
    observedReturn: "2027-03-02",
    source: "https://www.aa.com/en-us/flights-from-atlanta-to-seoul",
    guide: "https://www.budgetyourtrip.com/south-korea/seoul",
    hotel: 114,
    food: 54,
    transit: 16,
    outings: 25,
    ideas: [
      "Gyeongbokgung & Bukchon",
      "Gwangjang Market & Cheonggyecheon",
      "Hongdae cafés",
      "Suwon day trip",
      "Namsan & Myeongdong",
      "National Museum of Korea",
      "Seongsu shops",
      "Changdeokgung & Insadong",
      "Han River walk",
      "Gangnam & Bongeunsa",
      "Korean spa day",
    ],
  },
];
export function cityTrip(c, n, seed) {
  const start = "2027-02-24",
    end = day(start, n);
  const trip = blank(c.name, start, end, 2, "USD", "ATL", 5000);
  const p = trip.plans[0];
  trip.cityOption = c.code + "-" + n;
  p.name = c.name + " · " + n + " nights";
  const query = {
    name: "ATL ↔ " + c.code,
    start: "2027-02-23",
    end,
    people: 2,
    cabin: "Economy",
  };
  p.flightsQuery = query;
  p.hotelsQuery = {
    name: c.area + ", " + c.name,
    start,
    end,
    people: 2,
    rooms: 1,
  };
  const checked = "2026-12-24";
  const fareNote =
    c.airline +
    " • advertised from $" +
    c.fare +
    " each for Feb 23 to " +
    (c.observedReturn.endsWith("08") ? "Mar 8" : "Mar 2") +
    ", 2027. " +
    (end === c.observedReturn ? "" : "Different return date. ") +
    "Check two seats and fees.";
  trip.flights = [
    {
      ...query,
      end: c.observedReturn,
      amount: c.fare,
      basis: "Person",
      status: "Historical",
      details: fareNote,
      url: c.source,
      checked,
    },
  ];
  const allowance = (name, amount, notes, url = "", basis = "Group", flat = false) => ({
    name,
    amount,
    basis,
    flat,
    status: "Estimate",
    notes,
    url,
    checked,
  });
  p.costs = [
    {...allowance("International flights", 2 * c.fare, fareNote, c.source), type: "Flight", route: query.name,
      start: query.start, end: c.observedReturn, people: 2, cabin: query.cabin, currency: "USD",
      status: "Historical", ...(end !== c.observedReturn ? {review: "Fare for different return dates"} : {})},
    allowance(
      "Accommodation",
      c.hotel,
      "One shared room per night at $" +
        c.hotel +
        ". City average, no reservation.",
      c.guide,
      "Trip night",
    ),
    allowance(
      "Food & coffee",
      c.food,
      "$" + c.food + " per person per day",
      c.guide,
      "Person-night",
    ),
    allowance(
      "Local transport",
      c.transit,
      "$" + c.transit + " per person per day",
      c.guide,
      "Person-night",
    ),
    allowance(
      "Activities & day trips",
      c.outings,
      "Shared daily allowance of $" + c.outings + " including excursions",
      "", "Trip night",
    ),
    allowance("Airport transfers", 100, "Round trips at both ends", "", "Group", true),
    allowance("Bags & seats", 75, "Optional airline fees per traveler", "", "Person"),
    allowance("Insurance", 60, "Planning allowance per traveler", "", "Person"),
    allowance("Entry paperwork", 25, "Verify requirements for each passport", "", "Person"),
    allowance("Mobile data", 20, "One eSIM per traveler", "", "Person"),
    allowance("Shopping & tips", 75, "Personal spending allowance", "", "Person"),
    allowance("Extra costs", 150, "Taxes, extra meals and unexpected expenses", "", "Group", true),
  ];
  p.notes =
    "Sample schedule. Check opening days, local arrival and departure times. Outings are budgeted together. Reduce the allowance when pricing individual activities.";
  p.items = [
    "Arrive & check in",
    ...c.ideas.slice(0, n - 1),
    "Check out & fly home",
  ].map((name, i) => ({
    name,
    start: day(start, i),
    city: c.name,
    type: i === 0 || i === n ? "Transfer" : "Activity",
    status: "Idea",
    basis: "Group",
    included: true,
    amount: "",
  }));
  trip.dest = [
    {
      name: c.name,
      airport: c.code,
      notes: c.country + " · " + c.area,
      url: c.guide,
    },
  ];
  trip.places = c.ideas.map((name, i) => ({
    id: "idea-" + i,
    name,
    city: c.name,
    category: "Day out",
  }));
  if (c.code === "SGN") {
    trip.places = seed.places
      .filter((x) => x.city === "Saigon")
      .map((x) => ({ ...x, city: c.name }));
    trip.hotels = seed.hotels
      .filter((x) => x.city === "Saigon")
      .map((x) => ({ ...x, city: c.name }));
  }
  return trip;
}

// Upgrade old generated budgets without overwriting customized costs or saved data.
export function migrateTrip(t, seed) {
  if (t.budgetSchema === 2) return t;
  const city = cities.find(c => t.cityOption?.startsWith(c.code + "-"));
  if (city) {
    const n = Number(t.cityOption.split("-").at(-1));
    const fresh = cityTrip(city, n, seed).plans[0];
    const baseline = fresh.costs;
    for (const p of t.plans) {
      for (const y of p.costs) {
        const next = baseline.find(x => x.name === y.name);
        if (!next || y.type || y.basis !== "Group" || y.status !== "Estimate") continue;
        const old = next.basis === "Trip night" ? next.amount * n : next.basis === "Person-night" ? next.amount * n * 2 : next.basis === "Person" ? next.amount * 2 : next.amount;
        if (y.amount === old && y.checked === "2026-12-24") {
          Object.assign(y, next);
          if (y.type === "Flight" && (p.start !== fresh.start || p.end !== fresh.end || p.people !== 2)) y.review = "Previous plan dates or travelers";
        }
      }
      if (!p.flightsQuery && p.start && p.end) p.flightsQuery = {name: "ATL ↔ " + city.code, start: day(p.start,-1), end:p.end, people:p.people,cabin:"Economy"};
    }
  }
  if (t.sample) for (const p of t.plans) {
    const baseline = preset(structuredClone(seed)).plans.find(x => x.name === p.name);
    if (baseline) for (const y of p.costs) {
      const next = baseline.costs.find(x => x.name === y.name);
      if (!next || y.type || y.basis !== "Group") continue;
      const divisor = next.basis === "Trip night" ? 12 : next.basis === "Person-night" ? 24 : 1;
      if (y.amount === next.amount * divisor && (y.high === next.high * divisor || y.high === next.high) && (y.notes || "").startsWith("Sample allowance")) {
        Object.assign(y, next);
      } else if (y.name === "International flights" && y.amount === 2651 && y.status === "Historical") {
        Object.assign(y, {type:"Flight",route:"ATL ↔ SGN",start:"2027-02-23",end:"2027-03-08",people:2,cabin:"Economy",currency:"USD"});
      }
    }
    // Correct only the original, unedited round-trip query for the island route.
    if (p.items.some(x => x.name.startsWith("PQC → ATL")) && p.flightsQuery?.name === "ATL ↔ SGN" && !p.flightsQuery.legs) {
      p.flightsQuery.name = "ATL → SGN / PQC → ATL";
      p.flightsQuery.legs = "ATL → SGN " + p.flightsQuery.start + "; PQC → ATL " + p.flightsQuery.end;
    }
  }
  // A selected flight with mismatched dates or route is never silently counted.
  for (const p of t.plans) for (const x of p.costs) if (x.type === "Flight" && x.amount !== "" && !x.review) {
    const m = quoteMatch(x, t, p);
    if (m.state !== "match") x.review = "Previous quote: " + [...m.mismatch, ...m.unknown].join(", ");
  }
  t.budgetSchema = 2;
  return t;
}

export function tokyoVietnamTrip(seed) {
  const t = blank("Tokyo + Vietnam", "2027-02-24", "2027-03-08", 2, "USD", "ATL", "");
  t.template = "tokyo-vietnam";
  const p = t.plans[0];
  p.name = "Tokyo, Saigon & island";
  p.notes = "Sample route. Separate tickets need a buffer; check baggage, entry requirements and local dates. Rates below are estimates rather than live availability.";
  t.dest = [{name:"Tokyo",airport:"TYO",notes:"Ueno / Okachimachi",url:cities[1].guide},
    ...seed.dest.filter(x => ["Saigon","Phú Quốc"].includes(x.name))];
  t.places = [...cities[1].ideas.map((name,i)=>({id:"tokyo-"+i,name,city:"Tokyo",category:"Day out"})), ...seed.places.filter(x=>["Saigon","Phú Quốc"].includes(x.city))];
  t.hotels = [
    {name:"Hotel Resol Ueno",city:"Tokyo",notes:"Compact rooms; verify window and cancellation",url:"https://www.resol-hotel.jp/en/ueno/"},
    {name:"Nohga Hotel Ueno",city:"Tokyo",notes:"Comfort option; verify room and price",url:"https://nohgahotel.com/ueno/en/"},
    ...seed.hotels.filter(x=>["Saigon","Phú Quốc"].includes(x.city))
  ];
  const rows = [
    ["Tokyo","Arrive & check in"], ["Tokyo","Asakusa & Sensō-ji"], ["Tokyo","Ueno & Akihabara"],
    ["Tokyo","Harajuku & Shibuya"], ["Tokyo","Tsukiji & Ginza"], ["Saigon","TYO → SGN"],
    ["Saigon","Independence Palace & War Remnants Museum"], ["Saigon","Mekong Delta day tour"],
    ["Phú Quốc","SGN → PQC"], ["Phú Quốc","Hon Thom cable car & beach"],
    ["Phú Quốc","Beach & downtime"], ["Saigon","PQC → SGN"], ["Saigon","SGN → ATL"]
  ];
  p.items = rows.map(([city,name],i)=>({city,name,start:day(p.start,i),type:i===0||name.includes("→")?"Transfer":"Activity",status:"Idea",basis:"Group",included:true,amount:""}));
  p.flightsQuery = {name:"ATL → TYO / SGN → ATL",start:"2027-02-23",end:p.end,legs:"ATL → TYO 2027-02-23; SGN → ATL 2027-03-08",people:2,cabin:"Economy"};
  const cost=(name,amount,basis="Group",high="",notes="")=>({name,amount,basis,high,status:"Estimate",notes});
  p.costs = [
    cost("International flights","","Group","","Open-jaw airfare: search ATL → Tokyo and SGN → ATL for the exact dates"),
    cost("TYO → SGN","","Group","","Separate ticket; confirm airports, timing and bags"),
    cost("SGN → PQC","","Group","","Island flight"),cost("PQC → SGN","","Group","","Buffer night in Saigon"),
    cost("Accommodation",90,"Trip night",130,"Average room/night across destinations; replace with selected stays"),
    cost("Meals & coffee",37,"Person-night",55,"Blended daily estimate per traveler"),
    cost("Local transport",12,"Person-night",20,"Blended daily estimate per traveler"),
    cost("Activities & excursions",30,"Trip night",70,"Shared allowance; adjust as you price outings"),
    cost("Insurance",60,"Person"),cost("Entry paperwork",25,"Person","","Verify passports and visa rules"),
    cost("Bags & seats",100,"Person"),cost("Shopping & extras",100,"Person"),
  ];
  return t;
}
