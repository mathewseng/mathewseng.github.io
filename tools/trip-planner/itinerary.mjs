import { tokyoVietnamTrip } from "./cities.mjs";
import { day, price, summary } from "./model.mjs";

// The guide is independent of the visitor's private planner state.
const trip = tokyoVietnamTrip(
  await fetch("vietnam.json").then((r) => r.json()),
);
const plan = trip.plans[0];
const [basic, economy, regional] = trip.flights;
const link = (url, text) =>
  `<a href="${url}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`;
const map = (q, city, label = "Find on map") =>
  link(
    "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(q + ", " + city),
    label,
  );
const money = (x) =>
  x.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(x) ? 0 : 2,
  });
const rows = [
  [
    "Fly from Atlanta",
    "Overnight via San Francisco",
    "The United option leaves Atlanta at 6:30 am and connects in San Francisco. You arrive in Japan the next afternoon.",
    link(basic.url, "Check flights"),
  ],
  [
    "Arrive in Tokyo",
    "Check in, eat ramen and get some rest.",
    "Land at Haneda around 2:50 pm. Head to Ueno, leave the bags and keep dinner close to the hotel.",
    "Hotel Resol Ueno",
    "Pick up dinner at Ueno Station and have a quiet night in.",
  ],
  [
    "Tokyo National Museum",
    "Browse Japanese art and samurai armor.",
    "Start with the Honkan galleries. Pick a few rooms you both like, then take a café break.",
    "Tokyo National Museum",
    "Try the National Museum of Nature and Science nearby instead.",
  ],
  [
    "Make sushi together",
    "A hands-on lunch in Asakusa.",
    "Choose a small-group class near Asakusa Station. Confirm the menu and class language before reserving.",
    "Sushi making class Asakusa",
    "Book an indoor tea ceremony with sweets.",
  ],
  [
    "Akihabara arcades",
    "Claw machines, rhythm games and photo booths.",
    "Start near the station and give each other a small prize budget. Finish with curry or a parfait.",
    "GiGO Akihabara",
    "Try a private karaoke room and order snacks instead.",
  ],
  [
    "Ginza food halls",
    "Share a few small bites and pick out dessert.",
    "Start downstairs at Ginza Mitsukoshi. Pick up bento and pastries, then pack for tomorrow’s flight.",
    "Ginza Mitsukoshi",
    "Browse stationery at Ginza Itoya and stop for tea.",
  ],
  [
    "Fly to Ho Chi Minh City",
    "Narita to Saigon · 10 am – 3:05 pm",
    "The nonstop option leaves from Narita, a different airport from your arrival. Allow time for the airport transfer. After check-in, keep dinner near the hotel.",
    link(regional.url, "Check the separate ticket"),
  ],
  [
    "Vietnamese coffee workshop",
    "Learn to brew with a phin filter.",
    "Look for an indoor class in District 1 and try making iced milk coffee together.",
    "Vietnamese coffee workshop District 1",
    "Try a café tasting of coconut coffee and egg coffee.",
  ],
  [
    "Fine Arts Museum",
    "A slow afternoon in the galleries.",
    "Take a short ride to the museum, focus on the indoor collections, then get lunch nearby.",
    "Ho Chi Minh City Museum of Fine Arts",
    "Visit the indoor exhibits at the War Remnants Museum for a history-focused day.",
  ],
  [
    "Cook bánh xèo",
    "Make crispy Vietnamese pancakes.",
    "Choose a kitchen-only class and skip the outdoor market tour. Ask whether the meal is included.",
    "Vietnamese cooking class District 1",
    "Try an indoor pottery workshop, then order bánh xèo for dinner.",
  ],
  [
    "A night at the opera house",
    "An evening performance in District 1.",
    "Look for À Ố Show tickets. The performance date is unconfirmed, so swap evenings if needed.",
    link("https://www.luneproduction.com/ao-show", "Show calendar"),
    "Try a live jazz set at Bar Legato instead.",
  ],
  [
    "Spa and afternoon tea",
    "Keep the morning free.",
    "Book a massage for two, then settle into a hotel lounge for tea and pastries.",
    "Miu Miu Spa District 1",
    "Try a Vietnamese chocolate tasting and a quiet café.",
  ],
  [
    "Bến Thành Market",
    "Shop under cover and pack for home.",
    "Go inside the covered market for coffee and gifts. Leave the evening free for packing and arrange an early airport ride.",
    "Ben Thanh Market",
    "Choose the air-conditioned shops at Saigon Centre.",
  ],
  [
    "Fly home to Atlanta",
    "Via Hong Kong and San Francisco",
    "The United option leaves Saigon at 6 am and reaches Atlanta at 4:20 pm local time on March 8. Confirm baggage and connections before booking.",
    link(basic.url, "Check flights"),
  ],
];
function entry([name, short, notes, where, other], i) {
  const d = day(plan.start, i - 1);
  const label = new Date(d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const weekday = new Date(d).toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
  const destination = i < 6 ? "Tokyo" : "Ho Chi Minh City";
  return `<details class="day"><summary><time datetime="${d}">${label}<span>${weekday}</span></time><span><b>${name}</b><span>${short}</span></span></summary>
 <div class="more"><p>${notes}</p>${other ? `<p><b>Another option</b> · ${other}</p>` : ""}${where.startsWith("<a ") ? where : map(where, destination)}</div></details>`;
}
const entries = rows.map(entry);
document.querySelector("#japan").innerHTML = entries.slice(0, 6).join("");
document.querySelector("#vietnam").innerHTML = entries.slice(6).join("");

const totals = summary(plan);
function range(low, high) {
  return money(low) + (high === low ? "" : " – " + money(high));
}
function cost(label, items) {
  const sum = (high) => items.reduce((s, x) => s + price(x, plan, high), 0);
  return `<div class="cost"><span>${label}</span><b>${range(sum(false), sum(true))}</b></div>`;
}
const named = (...names) => plan.costs.filter((x) => names.includes(x.name));
const stays = plan.costs.filter((x) => x.type === "Hotel");
const extras = named(
  "Insurance",
  "Entry paperwork",
  "Bags & seats",
  "Shopping & extras",
);
const continuous = new URL(stays[1].url);
continuous.searchParams.set("checkout", plan.end);
document.querySelector("#budget").innerHTML = `
<h3>${range(totals.low, totals.high)}</h3>
<p>USD for both travelers, including flights. Tokyo’s local hotel tax is extra.</p>
${cost(
  "All three flights",
  plan.costs.filter((x) => x.type === "Flight"),
)}
${cost("Hotels · 12 nights", [...stays, ...named("Accommodation")])}
${cost("Food & coffee", named("Meals & coffee"))}
${cost("Local transport", named("Local transport"))}
${cost("Activities", named("Activities & excursions"))}
${cost("Other expenses", extras)}
<details><summary>Flight options</summary>
<p>United Basic Economy covers Atlanta to Tokyo and Saigon to Atlanta for ${money(basic.amount)}. Regular Economy adds ${money(economy.amount - basic.amount)} for two, with seat selection and an extra checked bag each.</p>
<p>The separate nonstop from Tokyo to Saigon adds ${money(regional.amount)} and is included above.</p>
${link(basic.url, "United options")} · ${link(regional.url, "Tokyo to Saigon")}</details>
<details><summary>Hotel options</summary>
<p>Tokyo · ${link(stays[0].url, "Hotel Resol Ueno")} costs ${money(price(stays[0], plan))} for five nights including estimated VAT. For another option, check ${link(trip.hotels[1].url, "Nohga Hotel Ueno")}.</p>
<p>Saigon · ${link(continuous.href, "Sanouva Saigon")} is the suggested base. Four nights were priced separately at ${money(price(stays[1], plan) + price(stays[2], plan))} including estimated VAT. The other three nights allow $90–130 each. Check all seven nights together.</p></details>
<details><summary>Other expenses</summary>${extras.map((x) => cost(x.name, [x])).join("")}</details>
<p class="note">Sample itinerary. Prices checked Dec 25, 2026, plus planning allowances. Confirm current rates, hours and tickets before booking.</p>`;
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("sw.js").catch(() => {});
