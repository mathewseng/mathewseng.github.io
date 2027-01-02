import { blank, day, quoteMatch, preset } from "./model.mjs";
import { applySaigonActivityAudit, applyPhotoIdea, applyCreativeIdeas } from "./vietnam.mjs";

const indoorNote = "Indoor days and evenings out. Use short rides between venues and check opening times before visiting.";
const setting = name => /after dark|evening|jazz/i.test(name) ? "Evening" : "Indoors";
const indoorPlaces = c => c.ideas.map((name, i) => ({
  id: c.code + "-inside-" + i,
  name, city: c.name,
  category: setting(name),
}));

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
      "Vietnamese coffee workshop",
      "Fine Arts Museum galleries",
      "Bánh xèo cooking class",
      "Saigon Opera House evening show",
      "Spa & indoor afternoon tea",
      "Bến Thành Market under cover",
      "War Remnants Museum indoor exhibits",
      "Saigon Centre shopping & dinner",
      "City Museum galleries",
      "Indoor pottery workshop",
      "Live jazz after dark",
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
      "Tokyo National Museum galleries",
      "Sushi-making class",
      "Akihabara arcades",
      "Ginza department stores & food halls",
      "Shibuya after dark",
      "National Museum of Nature and Science",
      "Indoor tea ceremony",
      "Tokyo Station Character Street",
      "Ramen class",
      "Karaoke evening",
      "Indoor spa day",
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
      "National Museum of Korea",
      "Korean cooking class",
      "COEX Mall & Starfield Library",
      "Hongdae dessert cafés",
      "Myeongdong after dark",
      "Indoor Korean spa",
      "Leeum Museum of Art",
      "Gwangjang Market under cover",
      "Insadong tea house",
      "Indoor ceramics workshop",
      "Karaoke evening",
    ],
  },
];
export function cityTrip(c, n, seed) {
  const start = "2027-02-24",
    end = day(start, n);
  const trip = blank(c.name, start, end, 2, "USD", "ATL", 5000);
  const p = trip.plans[0];
  trip.indoorFirst = true;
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
      "Shared daily allowance of $" + c.outings + " for indoor activities and evening outings",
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
    indoorNote + " Outings are budgeted together. Reduce the allowance when pricing individual activities.";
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
    setting: i === 0 || i === n ? "" : setting(name),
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
  trip.places = indoorPlaces(c);
  if (c.code === "SGN") {
    trip.hotels = seed.hotels
      .filter((x) => x.city === "Saigon")
      .map((x) => ({ ...x, city: c.name }));
  }
  return trip;
}

// Upgrade old generated budgets without overwriting customized costs or saved data.
export function migrateTrip(t, seed) {
  applySaigonActivityAudit(t);
  applyPhotoIdea(t);
  applyCreativeIdeas(t);
  if (t.template === "tokyo-vietnam") addCheckedQuotes(t);
  if (t.budgetSchema === 2) {
    for (const p of t.plans) for (const x of p.costs) if (["Flight","Hotel"].includes(x.type) && x.amount !== "" && !x.review) {
      const m=quoteMatch(x,t,p,x.type==="Hotel");
      if(m.state!=="match") x.review="Previous quote: "+[...m.mismatch,...m.unknown].join(", ");
    }
    return t;
  }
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
  t.indoorFirst = true;
  p.name = "Tokyo & Ho Chi Minh City";
  p.notes = indoorNote + " Allow time between separate tickets. Recheck fares and hotel rates.";
  t.dest = [{name:"Tokyo",airport:"TYO",notes:"Ueno / Okachimachi",url:cities[1].guide},
    ...seed.dest.filter(x => x.name === "Saigon")];
  t.places = [...indoorPlaces(cities[1]), ...indoorPlaces(cities[0]).map(x => ({...x,city:"Saigon"}))];
  t.hotels = [
    {name:"Hotel Resol Ueno",city:"Tokyo",notes:"Compact rooms; verify window and cancellation",url:"https://www.resol-hotel.jp/en/ueno/"},
    {name:"Nohga Hotel Ueno",city:"Tokyo",notes:"Comfort option; verify room and price",url:"https://nohgahotel.com/ueno/en/"},
    ...seed.hotels.filter(x=>x.city === "Saigon")
  ];
  const rows = [
    ["Tokyo","Arrive & check in"],
    ...cities[1].ideas.slice(0,4).map(name => ["Tokyo",name]),
    ["Saigon","TYO → SGN"],
    ...cities[0].ideas.slice(0,6).map(name => ["Saigon",name]),
    ["Saigon","SGN → ATL"],
  ];
  p.items = rows.map(([city,name],i)=>({city,name,start:day(p.start,i),type:i===0||name.includes("→")?"Transfer":"Activity",status:"Idea",setting:i===0||name.includes("→")?"":setting(name),basis:"Group",included:true,amount:""}));
  p.flightsQuery = {name:"ATL → TYO / SGN → ATL",start:"2027-02-23",end:p.end,legs:"ATL → TYO 2027-02-23; SGN → ATL 2027-03-08",people:2,cabin:"Economy"};
  const cost=(name,amount,basis="Group",high="",notes="")=>({name,amount,basis,high,status:"Estimate",notes});
  p.costs = [
    cost("Accommodation",90,"Trip night",130,"Average room/night across destinations; replace with selected stays"),
    cost("Meals & coffee",37,"Person-night",55,"Blended daily estimate per traveler"),
    cost("Local transport",12,"Person-night",20,"Blended daily estimate per traveler"),
    cost("Activities & excursions",30,"Trip night",70,"Shared allowance; adjust as you price outings"),
    cost("Insurance",60,"Person"),cost("Entry paperwork",25,"Person","","Verify passports and visa rules"),
    cost("Bags & seats",100,"Person"),cost("Shopping & extras",100,"Person"),
  ];
  addCheckedQuotes(t);
  p.costs.unshift(...t.flights.filter(x=>x.snapshotId!=="united-economy-20261225").map(x=>({...x,type:"Flight",route:x.name})));
  const hotelAllowance=p.costs.find(x=>x.name==="Accommodation");
  hotelAllowance.basis="Uncovered night";
  hotelAllowance.notes="Estimate for uncovered nights. Check one continuous Saigon stay for March 1–8 before booking.";
  p.costs.push(...t.hotels.filter(x=>x.snapshotId && x.status==="Observed").map(x=>({...x})));
  p.costs.push(cost("Tokyo accommodation tax","","Group","","Property says separate local tax payable on site; verify amount"));
  return t;
}

// Dated public-provider observations. Deliberately not a live feed or reservation.
const flightSearch = "https://www.google.com/travel/flights/search?tfs=CBwQAhojEgoyMDI3LTAyLTIzagcIARIDQVRMcgwIAxIIL20vMDdkZmsaHhIKMjAyNy0wMy0wOGoHCAESA1NHTnIHCAESA0FUTEABQAFIAXABggELCP___________wGYAQM&tfu=EgYIABAAGAA&hl=en&curr=USD";
const commonFlight = {name:"ATL → TYO / SGN → ATL",start:"2027-02-23",end:"2027-03-08",legs:"ATL → TYO 2027-02-23; SGN → ATL 2027-03-08",people:2,basis:"Group",cabin:"Economy",scope:"International",currency:"USD",status:"Observed",checked:"2026-12-25",url:flightSearch,details:"United UA571/875 outbound ATL 06:30 via SFO to HND 14:50 Feb 24; SGN 06:00 via HKG/SFO to ATL 16:20 Mar 8. 1 stop out / 2 back. Required taxes included; verify connection and fare before payment."};
const regionalQuote=(snapshotId,name,scope,start,amount,description,query)=>({
  snapshotId,name,scope,start,end:"",people:2,basis:"Group",cabin:"Economy",currency:"USD",status:"Observed",checked:"2026-12-25",
  amount,details:description,fees:"Airline-direct option displayed by Google Flights; 1 carry-on and first checked bag each shown free; verify weight limits and fare rules.",protection:"Separate tickets",
  url:"https://www.google.com/travel/flights?q="+encodeURIComponent(query)+"&curr=USD"
});
const flightObservations = [
  {...commonFlight,snapshotId:"united-basic-20261225",amount:1940,fees:"Basic Economy: one carry-on and one checked bag each; seat selection and changes for a fee, no refund."},
  {...commonFlight,snapshotId:"united-economy-20261225",amount:2290,fees:"Regular Economy: seat selection, one carry-on and two checked bags each; free changes plus fare difference, no refund."},
  regionalQuote("sun-tyosgn-20261225","TYO → SGN","Other","2027-03-01",549,"Sun PhuQuoc Airways nonstop NRT 10:00 → SGN 15:05 (7h05). Airline-direct price for two; OTA $519 not selected.","One-way flights from Tokyo to Ho Chi Minh City on March 1 2027 for 2 adults economy"),
  regionalQuote("vn-sgnpqc-20261225","SGN → PQC","Domestic","2027-03-04",112,"Vietnam Airlines nonstop SGN 14:10 → PQC 15:00. Airline-direct price for two; OTA $103 not selected.","One-way flights from Ho Chi Minh City to Phu Quoc on March 4 2027 for 2 adults economy"),
  regionalQuote("sun-pqcsgn-20261225","PQC → SGN","Domestic","2027-03-07",135,"Sun PhuQuoc Airways nonstop PQC 13:55 → SGN 15:00. Airline-direct price for two; buffer night before long-haul departure.","One-way flights from Phu Quoc to Ho Chi Minh City on March 7 2027 for 2 adults economy")
];
const hotelQuote=(snapshotId,name,city,start,end,amount,path,details,status="Observed")=>({
  snapshotId,name,city,start,end,amount,rooms:1,people:2,type:"Hotel",basis:"Group",currency:"USD",checked:"2026-12-25",status,
  ...(status==="Observed"?{taxPercent:10}:{}),details,
  url:"https://www.booking.com/hotel/"+path+".html?"+new URLSearchParams({checkin:start,checkout:end,group_adults:2,no_rooms:1,group_children:0,selected_currency:"USD"})
});
const hotelObservations = [
  hotelQuote("resol-20261225","Hotel Resol Ueno","Tokyo","2027-02-24","2027-03-01",769,"jp/hotel-resol-ueno","Flexible small double for two, 5 nights, free cancellation before Feb 23. USD 769 displayed total, excludes 10% VAT and local accommodation tax; budget includes calculated VAT, local tax still unknown. Window and breakfast unconfirmed."),
  hotelQuote("sanouva-3n-20261225","Sanouva Saigon Hotel","Saigon","2027-03-01","2027-03-04",295,"vn/sanouva","Deluxe double city view with breakfast, free cancellation before Feb 28. USD 295 for 3 nights including service charge; 10% VAT excluded, calculated in budget."),
  hotelQuote("kim-beach-20261225","Phu Quoc Kim 2 Beach Front Resort","Phú Quốc","2027-03-04","2027-03-07",210,"vn/phu-quoc-kim-beach-front-resort","Sea-view double, king bed, breakfast, flexible cancellation before Feb 18. USD 210 for 3 nights incl service; 10% VAT excluded, calculated in budget. Ganh Dau north coast, 21 miles from airport; allow extra transfer time."),
  hotelQuote("sanouva-1n-20261225","Sanouva Saigon Hotel","Saigon","2027-03-07","2027-03-08",61,"vn/sanouva","Deluxe double with breakfast, free cancellation before Mar 6. USD 61 one night incl service; 10% VAT excluded, calculated in budget."),
  hotelQuote("cassia-unavailable-20261225","Cassia Cottage Resort and Spa","Phú Quốc","2027-03-04","2027-03-07","","vn/cassia-cottage","Booking.com reported unavailable for selected dates on Dec 25. Other channels may differ.","Unavailable")
];
export function addCheckedQuotes(t) {
  if (t.template !== "tokyo-vietnam" || t.currency !== "USD" || t.priceSnapshotVersion === "2026-12-25-v2") return;
  for (const [kind,rows] of [["flights",flightObservations],["hotels",hotelObservations]])
    for (const x of rows) if ((!t.indoorFirst || (x.city !== "Phú Quốc" && !x.name.includes("PQC"))) && !t[kind].some(y=>y.snapshotId===x.snapshotId)) t[kind].push({...x});
  t.priceSnapshotVersion="2026-12-25-v2";
}
export { vietnamTrip, photos, photoIds, dong, islandOption, addIslandOption, coastOption, addCoastOption, lanternNight } from "./vietnam.mjs";
