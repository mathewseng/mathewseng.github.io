import { blank, day } from "./model.mjs";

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
  const allowance = (name, amount, notes, url = "") => ({
    name,
    amount,
    basis: "Group",
    status: "Estimate",
    notes,
    url,
    checked,
  });
  p.costs = [
    allowance("International flights", 2 * c.fare, fareNote, c.source),
    allowance(
      "Accommodation",
      n * c.hotel,
      "One shared room × " +
        n +
        " nights at $" +
        c.hotel +
        ". City average, no reservation.",
      c.guide,
    ),
    allowance(
      "Food & coffee",
      2 * n * c.food,
      "$" + c.food + " per person per day",
      c.guide,
    ),
    allowance(
      "Local transport",
      2 * n * c.transit,
      "$" + c.transit + " per person per day",
      c.guide,
    ),
    allowance(
      "Activities & day trips",
      n * c.outings,
      "Shared daily allowance of $" + c.outings + " including excursions",
    ),
    allowance("Airport transfers", 100, "Round trips at both ends"),
    allowance("Bags & seats", 150, "Optional airline fees"),
    allowance("Insurance", 120, "Planning allowance for two"),
    allowance("Entry paperwork", 50, "Verify requirements for both passports"),
    allowance("Mobile data", 40, "Two eSIMs"),
    allowance("Shopping & tips", 150, "Personal spending allowance"),
    allowance("Extra costs", 150, "Taxes, extra meals and unexpected expenses"),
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
