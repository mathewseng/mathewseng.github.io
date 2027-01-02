import { blank, day, nights, syncRoute } from "./model.mjs";

export const photos = {
  "pho": [
    "Bowl_of_Meatball_pho.jpg",
    "SerraKnightz",
    "by/4.0"
  ],
  "palace": [
    "20190923_Independence_Palace-10.jpg",
    "Balon Greyjoy",
    "zero"
  ],
  "museum": [
    "War_Remnants_Museum%2C_HCMC%2C_front.JPG",
    "Prenn",
    "by-sa/3.0"
  ],
  "post": [
    "Saigon_Central_Post_Office_%2852681461470%29.jpg",
    "Kevin Rutherford",
    "by-sa/2.0"
  ],
  "market": [
    "Ben_Thanh%2C_Ciudad_Ho_Chi_Minh%2C_Vietnam%2C_2013-08-14%2C_DD_01.JPG",
    "Diego Delso",
    "by-sa/3.0"
  ],
  "sao": [
    "Bai-sao-phu-quoc-tuonglamphotos.jpg",
    "Trantuonglam",
    "by-sa/4.0"
  ],
  "coffee": [
    "Viet-coffee.jpg",
    "Mike Verdone",
    "public"
  ],
  "banh": [
    "Banh_mi_and_cuon.jpg",
    "stu_spivack",
    "by-sa/2.0"
  ],
  "rice": [
    "C%C6%A1m_T%E1%BA%A5m%2C_Da_Nang%2C_Vietnam.jpg",
    "Christopher Crouzet",
    "by-sa/4.0"
  ],
  "egg": [
    "C%C3%A0_ph%C3%AA_tr%E1%BB%A9ng.jpg",
    "travel oriented",
    "by-sa/2.0"
  ],
  "silk": [
    "Hang_Gai_Street_%289753903136%29.jpg",
    "Gary Todd",
    "zero"
  ],
  "puppet": [
    "Hanoi_Vietnam_Thang-Long-Water-Puppet-Theatre-01.jpg",
    "CEphoto, Uwe Aranas",
    "by-sa/3.0"
  ],
  "pottery": [
    "Ceramics_shop_in_B%C3%A1t_Tr%C3%A0ng%2C_Hanoi_%281_March_2018%29_12.jpg",
    "Donald Trung",
    "by-sa/4.0"
  ],
  "bun": [
    "Bun_thit_nuong.jpg",
    "Lưu Ly",
    "public"
  ],
  "opera": [
    "%C3%93pera%2C_Ciudad_Ho_Chi_Minh%2C_Vietnam%2C_2013-08-14%2C_DD_01.JPG",
    "Diego Delso",
    "by-sa/3.0"
  ]
};
// Photos for sample ideas saved before these files were added.
export const photoIds = {17:"egg",69:"silk",21:"puppet",68:"pottery",49:"bun",12:"opera"};
export const dong = 25701; // BNP Paribas Vietnam, central rate 25 Dec 2026
const sg = "Saigon", hn = "Hanoi";
const tourism = "https://vietnam.travel/place-to-go/southeastern-vietnam/ho-chi-minh-city/";
const food = "https://saigonadventure.com/ho-chi-minh-city-street-food-prices";

// Duration and travel are planning blocks. No venue schedule implies future availability.
function ideas(seed) {
  const list = [];
  function add(id,name,area,tags,minutes,notes,url,photo="",vnd="",hours="",city=sg) {
    const old = seed.places.find(x=>x.id===id);
    const x = {id,name:name||old.name,city,area,tags,category:tags.split(" ")[0],minutes,
      notes,url:url||old?.url||tourism,photo,hours,vnd};
    if (vnd !== "") Object.assign(x,{amount:Math.round(vnd*100/dong)/100,basis:"Person"});
    if (id===57) x.booking="Walk-in queue per studio";
    if (id===2) x.booking="Gate or online tickets";
    if (id===58) x.booking="Prepayment required";
    if ([9,10,11,12,13,14,32,33,53].includes(id)) x.booking="Advance reservation recommended. Check availability.";
    if (vnd===0) x.booking="Public area only. Purchases optional.";
    if (x.hours || vnd || [56,57,65].includes(id)) x.observed="2026-12-27";
    list.push(x);
  }
  add(1,"Independence Palace","District 1","Culture Indoor History",90,"Include the exhibition house. Check for state closures.",null,"palace",80000,"Daily 07:00–18:00 per contact FAQ. Check last admission.");
  add(2,null,"District 3","History Indoor Culture",120,"Tickets at the gate or online. The exhibits are intense. Leave the afternoon open.",null,"museum",60000,"Daily 07:30–17:30, entry until 17:00");
  add(3,"Central Post Office","District 1","Culture Indoor",30,"Send a postcard, then wander over to Book Street.",null,"post");
  add(47,"Café Apartment","42 Nguyễn Huệ","Food Indoor Romantic",60,"Look up at the balconies, then choose a café for cà phê sữa đá. Check lift fees.",tourism,"coffee");
  add(5,"Bến Thành Market","District 1","Shopping Indoor Food",75,"Browse fabric and fruit stalls. Agree on prices first.",null,"market");
  add(6,null,"Lê Thị Riêng","Food",30,"Pick up a bánh mì to share. Allow for a queue. Street food guide range 25–80k ₫ each, not a menu price.",food,"banh");
  add(8,"Cơm Tấm Ba Ghiền","Phú Nhuận","Food",60,"Grilled pork over broken rice. Allow 50–100k ₫ each for a plate as a planning range.",food,"rice");
  add(48,"Phở Lệ","413–415 Nguyễn Trãi","Food Indoor",45,"Southern beef phở. Pair with Chợ Lớn. Allow 50–100k ₫ each as a planning range.","https://guide.michelin.com/gb/en/ho-chi-minh/ho-chi-minh_2978179/restaurant/pho-le-district-5","pho");
  add(49,"Bún Thịt Nướng Hoàng Văn","137 Chấn Hưng","Food",45,"Pork, spring rolls and vermicelli. Allow 40–80k ₫ each as a planning range.","https://guide.michelin.com/vn/en/ho-chi-minh/ho-chi-minh_2978179/restaurant/bun-thit-nuong-hoang-van");
  add(50,"The Workshop Coffee","Đồng Khởi","Food Indoor",60,"Compare a specialty filter brew with Vietnamese iced coffee. Leave time to sit.",tourism,"coffee");
  add(53,"Hoa Túc cooking class","District 1","Food Culture Indoor",240,"Reserve a hands-on lesson. Ask about the optional market visit, menu and allergies.","https://hoatuc.com/class/hands-on-cooking-class/");
  add(12,null,"Opera House","Culture Romantic Indoor",90,"Check the Saigon performance calendar before buying seats. No confirmed show for this trip.");
  add(13,"Legato jazz","126 Phạm Viết Chánh","Nightlife Romantic Indoor",120,"Music cover only. Drinks extra. Confirm lineup and reserve ahead.","https://www.barlegato.com/about","",90000,"Jazz from 21:00 nightly per venue, recheck March");
  add(14,null,"Central Saigon","Wellness Romantic Indoor",90,"Book a quiet afternoon massage. Confirm service fees and preferred pressure.");
  add(54,"CUR8 · vinyl & live music","49 Phó Đức Chính","Nightlife Indoor Romantic",100,"Check for jazz or a vinyl listening night. March lineup and admission unconfirmed.","https://www.cur8sgn.com/");
  add(56,"DAWN / 1998beforethedawn","42 Tôn Thất Thiệp · District 1","Shopping Indoor Romantic",50,"Try vintage-inspired coquette pieces. Check sizes and stock first.","https://www.1998beforethedawn.com/");
  add(57,"NGHỆ – The Local Studio","57 Bis Lê Thị Riêng · District 1","Photos Indoor Romantic",60,"Retro Vietnamese photobooth. Walk in, take a number and wait for your room.","https://nghe-home.the-local-studio.com/");
  add(58,"LLab · 6×9 cm Polaroid-style prints","8B Hồ Hảo Hớn · District 1","Photos Indoor",30,"One print each, before VAT. Pay first. Site allows 72 h processing. Wait for pickup confirmation.","https://llab.vn/en/printing/","",4000);
  add(59,"LIBÉ Lý Tự Trọng","26 Lý Tự Trọng · first floor","Shopping Indoor",45,"Browse local womenswear. A second shop is at 52 Nguyễn Trãi.","https://libeworkshop.com/pages/stores","", "", "Daily 09:30–21:30");
  add(60,"PHOTO TIME","39 Nguyễn Gia Trí · Bình Thạnh","Photos Indoor Romantic",40,"Korean-style self portraits. Confirm branch and frame options before going.","https://phototimevn.com/");
  add(61,"Saigon Kitsch","Đồng Khởi","Shopping Indoor Culture",40,"Look for Vietnamese graphic design on prints and small souvenirs. Confirm location on Maps.");
  add(65,"Levents Nguyễn Trãi","139E Nguyễn Trãi · District 1","Shopping Indoor",45,"Try relaxed streetwear along the same shopping stretch as LIBÉ.","https://www.levents.asia/");
  add(66,"Dear José","49A Nguyễn Trãi · District 1","Shopping Indoor",45,"Romantic local fashion. Older brand directory, verify address before going.","https://v1.dearjose.com/ho-chi-minh/");
  add(67,"Bosgaurus Coffee Roasters","12 Nguyễn Siêu · District 1","Food Indoor",60,"Stop for a specialty coffee near the Opera House. Confirm the entrance first.","https://www.vinaspot.com/en/v/bosgaurus/visit");
  add(68,"Authentic Bát Tràng · paint a keepsake","115 Hàng Gai","Photos Indoor Romantic",90,"Paint matching cups. Ask about firing and pickup before booking, especially on a short stay.","https://www.authenticbattrang.vn/ceramic-painting.html","","","",hn);
  add(17,"Egg coffee date","Old Quarter","Food Indoor Romantic",45,"Share a dessert and try a warm egg coffee.",null,"coffee","","",hn);
  add(21,null,"Hoàn Kiếm","Show Indoor Culture",60,"Check the evening show and reserve seats before heading out.",null,"","","",hn);
  add(69,"Silk shopping on Hàng Gai","Old Quarter","Shopping Indoor",45,"Pick one shop near the pottery studio and compare scarves indoors. Skip the long market walk.",seed.dest[1].url,"","","",hn);
  add(70,"Saigon Centre · Takashimaya","District 1","Shopping Indoor Food",100,"Try on outfits together, then pick a cake to split without leaving the building.","https://www.takashimaya-vn.com/");
  const favorites=[56,57,59,47,60,70,58,66,14,65,61,67];
  const rank=x=>favorites.includes(x.id)?favorites.indexOf(x.id):favorites.length;
  return list.sort((a,b)=>rank(a)-rank(b));
}

// Refresh only the current Vietnam template, not archived island/Tokyo plans.
// Keep the previous generated values so local edits and booked events survive.
const auditDate = "2026-12-28";
const toUSD = vnd => Math.round(vnd * 100 / dong) / 100;
const ticketUpdates = [
  {id:1, vnd:80000, oldVnd:80000, oldNotes:"Include the exhibition house. Check for state closures.",
    oldURL:"https://dinhdoclap.gov.vn/en/contact/", url:"https://dinhdoclap.gov.vn/en/visiting-hours",
    notes:"Palace + exhibition admission: 80,000 ₫ each, effective May 1, 2026. Palace-only tickets are 40,000 ₫. Check for state closures.",
    hours:"Daily 07:00–18:00; second entrance 08:00–16:00."},
  {id:2, vnd:60000, oldVnd:60000, oldNotes:"Tickets at the gate or online. The exhibits are intense. Leave the afternoon open.",
    oldURL:"https://ticket.baotangchungtichchientranh.vn/terms-and-conditions-en.html", url:"https://ticket.baotangchungtichchientranh.vn/terms-and-conditions.html",
    notes:"Standard adult admission: 60,000 ₫ each, effective Oct 1, 2026. Buy at the gate or online within 30 days. The exhibits are intense; leave the afternoon open."},
  {id:12, vnd:800000, oldVnd:"", oldNotes:"Check the Saigon performance calendar before buying seats. No confirmed show for this trip.",
    oldURL:"https://www.luneproduction.com/ao-show", url:"https://v2.luneproduction.com/ao-show?location_id=1",
    notes:"Vietnamese bamboo circus at the Opera House. Published tickets start at 800,000 ₫ each; seat tier, date and availability vary. Check the performance calendar before booking.", priceQualifier:"From"},
  {id:13, vnd:150000, oldVnd:90000, oldNotes:"Music cover only. Drinks extra. Confirm lineup and reserve ahead.",
    oldURL:"https://www.barlegato.com/about", url:"https://www.barlegato.com/",
    notes:"From Jan 1, 2027: 150,000 ₫ music cover per person, plus VAT and drinks. The earlier 90,000 ₫ rate ends Dec 31; confirm the lineup, tax and any early-bird offer before booking.", priceQualifier:"+ VAT"},
];
const waterbus = {
  id:71, name:"Saigon Waterbus · Thảo Điền date", city:sg, area:"Bạch Đằng → Thảo Điền",
  category:"Culture", tags:"Culture Romantic Riverside Shopping", minutes:180,
  notes:"Ride from central Bạch Đằng pier to Thảo Điền (20 min each way), browse boutiques, stop for coffee or take photos, then ride back. 15,000 ₫ per person per direction; round trip is 30,000 ₫ each. Food and other transport extra. Choose a fair-weather day.",
  url:"https://saigonwaterbus.com/dat-ve-truc-tuyen", priceSource:"https://saigonwaterbus.com/cau-hoi-thuong-gap",
  hours:"Check departure times both ways. Arrive 15 min early.", booking:"Book each direction separately; tickets cannot be refunded.",
  amount:toUSD(30000), vnd:30000, basis:"Person", observed:auditDate,
};
// New optional catalog suggestion, added once without altering any saved plans.
const aoDaiMuse = {
  id:72, name:"Áo dài rental + DIY photo walk", city:sg, area:"65/27 Cách Mạng Tháng Tám · Bến Thành",
  category:"Photos", tags:"Photos Culture Romantic", minutes:120,
  notes:"Two basic outfits: women's 400,000 ₫ + men's 350,000 ₫ for 24 hours. Allow around 2 h for fitting and a DIY photo walk near the Central Post Office and Book Street; transport, styling and any deposit extra. For a professional two-hour couple shoot with outfits and makeup, the published package is 4,390,000 ₫ (not an additional charge to this rental). Confirm sizes, tax, return and deposit before booking.",
  url:"https://aodaimuse.com/en/our-service", priceSource:"https://aodaimuse.com/en/our-service",
  hours:"Daily 08:00–18:00. In-store fitting depends on stock.",
  booking:"For booked services, published policy requires a 50% deposit, non-refundable on cancellation. Confirm rental-only terms.",
  amount:toUSD(750000), vnd:750000, basis:"Group", observed:"2026-12-29",
};
export function applyPhotoIdea(t) {
  if(t.template!=="city-dates-2027" || t.currency!=="USD" || t.aoDaiMuseIdea) return t;
  if(!t.places.some(x=>x.id===aoDaiMuse.id || x.name===aoDaiMuse.name)) t.places.splice(5,0,{...aoDaiMuse});
  t.aoDaiMuseIdea=true;
  return t;
}
// Optional indoor activities; the catalog estimates are not reservations.
const creativeIdeas = [
  {name:"9base / NOTE · make your own perfume",area:"26 Lý Tự Trọng · third floor",
    category:"Culture",tags:"Culture Indoor Romantic Shopping",minutes:120,
    notes:"Create a personal fragrance together and take the bottles home the same day. Published 10 ml price is $25.92 per person including VAT ($51.84 for two); larger 20/30/50 ml bottles cost $47.52/$58.32/$69.12 each. LIBÉ is on the first floor of the same building. Shop first, allow time for check-in, then have dinner nearby. English sessions are offered; confirm language, opening times and price before travel.",
    url:"https://workshop.thescentnote.com/perfume-workshop-at-saigon-scent-lab/",
    priceSource:"https://workshop.thescentnote.com/pricing/",
    hours:"Published sessions 10:00, 14:00, 16:30 and 19:00; arrive 15 min early.",
    booking:"Advance full payment; published refund is 80% if cancelled at least 48 h before, otherwise no refund. Reconfirm terms.",
    amount:25.92,basis:"Person",observed:"2027-01-02"},
  {name:"Ceramic4You · paint ceramics",area:"4 Lê Văn Miến · Thảo Điền",
    category:"Culture",tags:"Culture Indoor Romantic Photos",minutes:150,
    notes:"Paint matching keepsakes. Small pieces are 400,000–475,000 ₫ each before listed 8% VAT, or 432,000–513,000 ₫ each including VAT (864,000–1,026,000 ₫ for two). Firing and pickup take 72 h: choose an early day and leave time to collect the finished pieces. A limited Thursday promotion may apply to a second matching S+ piece; budget without the discount and reconfirm availability.",
    url:"https://www.ceramic4you.art/en",priceSource:"https://www.ceramic4you.art/en/pricing",
    hours:"Tue–Thu 12:00–20:00; Fri–Sun 09:00–20:00; Mon closed.",
    booking:"Check session and pickup dates before committing; confirm current VAT and prices.",
    vnd:432000,amount:toUSD(432000),high:toUSD(513000),basis:"Person",priceQualifier:"From",observed:"2027-01-02"},
];
export function applyCreativeIdeas(t) {
  if(t.template!=="city-dates-2027" || t.currency!=="USD" || t.saigonCreativeIdeas ||
      !t.dest.some(d=>d.name===sg && d.airport==="SGN")) return t;
  for(const idea of creativeIdeas) {
    if(t.places.some(x=>x.city===sg && x.name===idea.name)) continue;
    // Earlier island/coast alternatives and custom imports may already use
    // catalog IDs. Allocate a new one without altering any existing records.
    let id=Math.max(78,...t.places.map(x=>Number.isSafeInteger(x.id)?x.id:0))+1;
    while(t.places.some(x=>String(x.id)===String(id))) id++;
    t.places.push({...idea,id,city:sg});
  }
  t.saigonCreativeIdeas=true;
  return t;
}
export function applySaigonActivityAudit(t) {
  if (t.template !== "city-dates-2027" || t.currency !== "USD" || t.saigonActivityAudit === auditDate) return t;
  for (const u of ticketUpdates) {
    const x=t.places.find(y=>y.id===u.id);
    const oldAmount=u.oldVnd==="" ? undefined : toUSD(u.oldVnd);
    const oldBasis=u.oldVnd==="" ? undefined : "Person";
    if (!x || x.custom || x.vnd!==u.oldVnd || x.amount!==oldAmount || x.basis!==oldBasis) continue;
    const oldName=x.name;
    Object.assign(x,{vnd:u.vnd,amount:toUSD(u.vnd),basis:"Person",observed:auditDate});
    if (x.notes===u.oldNotes) x.notes=u.notes;
    if (x.url===u.oldURL) x.url=u.url;
    if (u.hours && x.hours==="Daily 07:00–18:00 per contact FAQ. Check last admission.") x.hours=u.hours;
    if (u.priceQualifier) x.priceQualifier=u.priceQualifier;
    // Update unbooked estimates that still match the old catalog price.
    // Changes to dates, slots, custom notes, and paid/overridden prices stay intact.
    for (const p of t.plans) for (const item of p.items) {
      if (item.place!==u.id || item.name!==oldName || !["Idea","Planned"].includes(item.status) ||
          (oldAmount===undefined ? ![undefined,""].includes(item.amount) : item.amount!==oldAmount) ||
          (oldBasis===undefined ? ![undefined,"Group"].includes(item.basis) : item.basis!==oldBasis)) continue;
      Object.assign(item,{amount:x.amount,basis:x.basis});
      if (u.priceQualifier) item.priceQualifier=u.priceQualifier;
      if (item.notes===u.oldNotes) item.notes=u.notes;
      if (item.url===u.oldURL) item.url=u.url;
    }
  }
  if (!t.places.some(x=>x.id===waterbus.id || x.name===waterbus.name)) t.places.splice(4,0,{...waterbus});
  t.saigonActivityAudit=auditDate;
  return t;
}

export function vietnamTrip(seed) {
  const t = blank("Vietnam", "2027-02-24", "2027-03-08", 2, "USD", "ATL", "");
  t.template="city-dates-2027";
  t.dest=structuredClone(seed.dest.filter(x=>[sg,hn].includes(x.name)));
  t.places=ideas(seed);
  t.hotels=[
    [0,"District 1 · Value. Ask for a window. Booking reviews around 8.8/10, breakfast offered."],
    [3,"District 1 · Compare Thi Sách with a stay near Bến Thành."],
    [1,"District 1 · Boutique upgrade with a rooftop pool and spa. Confirm included access."],
    [5,"District 1 · Upgrade near shops and restaurants."],
    [7,"Hanoi · Old Quarter. Ask about quiet rooms and lift access."],
    [8,"Hanoi · Compare a boutique stay near Hàng Gai."],
  ].map(([i,notes,url])=>({name:seed.hotels[i].name,city:seed.hotels[i].city,notes,url:url||seed.hotels[i].url}));
  t.plans=[0,3].map((n,i)=>{
    const p=structuredClone(t.plans[0]);
    p.name=["Ho Chi Minh City only","Add 3 nights in Hanoi"][i];
    p.scenarios="Balanced";
    p.segments=n?[{city:sg,count:4},{city:hn,count:n},{city:sg,count:8-n}]:[{city:sg,count:12}];
    p.notes="Take a Grab between stops. Sleep in, choose one or two indoor dates and leave room for a nap.";
    p.flightsQuery={name:"ATL ↔ SGN",start:"2027-02-23",end:p.end,cabin:"Economy",people:2,autoRoute:true};
    p.costs=[{name:"Visa fees",basis:"Person",amount:"",notes:"Confirm each passport separately. Use individual group charges for different fees."}];
    p.costs.push({name:"Shopping & gifts",basis:"Group",amount:"",notes:"Set a shared limit for outfits, accessories and keepsakes."});
    const plan=(offset,id,slot)=>{
      const x=t.places.find(y=>y.id===id);
      p.items.push({start:day(p.start,offset),name:x.name,city:x.city,place:id,type:"Activity",status:"Idea",slot,
        url:x.url,minutes:x.minutes,buffer:20,notes:x.notes,...(x.amount!==undefined?{amount:x.amount,basis:x.basis}:{included:["Food","Shopping"].includes(x.category)})});
    };
    plan(1,56,"Afternoon"); plan(1,47,"Evening");
    plan(2,57,"Afternoon");
    plan(3,59,"Afternoon"); plan(3,67,"Evening");
    if(n) {
      plan(5,68,"Morning"); plan(5,69,"Afternoon");
      plan(6,17,"Afternoon"); plan(6,21,"Evening");
    } else {
      plan(4,70,"Afternoon");
      plan(6,66,"Afternoon"); plan(6,65,"Afternoon");
    }
    plan(8,58,"Morning"); plan(8,14,"Afternoon");
    plan(9,61,"Afternoon"); plan(9,13,"Evening");
    plan(10,60,"Afternoon");
    syncRoute(t,p);
    return p;
  });
  return applyCreativeIdeas(applyPhotoIdea(applySaigonActivityAudit(t)));
}

// An explicit alternative, not a migration. Build it from the current
// window and party size without cloning reservations, quotes or activities.
const pq = "Phú Quốc";
const islandIdeas = [
  {name:"Dinh Cậu sunset & night market",area:"Dương Đông harbor",category:"Photos",tags:"Photos Romantic Food Culture",
    minutes:120,notes:"Arrive before sunset for harbor photos outside the shrine, then walk about 600 m to the evening market. Dinner and rides extra; check sunset and opening times for your date.",
    url:"https://www.vietnamairlines.com/us/en/plan-book/travel/travel-guide/duong-dong-night-market",hours:"Late afternoon • market stalls from around 17:00",observed:"2026-12-31"},
  {name:"Long Beach sunset",area:"West coast",category:"Beach",tags:"Beach Photos Romantic",minutes:90,
    notes:"Choose a west-facing spot near your hotel for golden-hour photos. Check weather and beach access; meals and rides extra.",
    url:"https://vietnam.travel/things-to-do/sunset-in-phu-quoc/",observed:"2026-12-31"},
  {name:"Ông Lang beach",area:"North of Dương Đông",category:"Beach",tags:"Beach Nature Romantic",minutes:180,
    notes:"A quieter stretch of coastline. Allow time for a swim only if conditions are safe; check access and transport.",
    url:"https://vietnam.travel/things-to-do/sunset-in-phu-quoc/",observed:"2026-12-31"},
];
export function islandOption(t,p) {
  if(t.template!=="city-dates-2027" || t.currency!=="USD" || nights(p.start,p.end)<9 ||
     t.plans.some(q=>q.islandVariant || q.segments?.some(s=>s.city===pq)) ||
     t.dest.find(d=>d.name===sg)?.airport!=="SGN" ||
     t.dest.some(d=>d.name===pq && d.airport!=="PQC")) return null;
  return [{city:sg,count:3},{city:pq,count:4},{city:sg,count:nights(p.start,p.end)-7}];
}
export function addIslandOption(t,p,seed) {
  const segments=islandOption(t,p);
  if(!segments) throw Error("Island alternative is not available for this trip.");
  const island=seed.dest.find(d=>d.name===pq && d.airport==="PQC");
  if(!island) throw Error("Island destination missing.");
  if(!t.dest.some(d=>d.name===pq)) t.dest.push(structuredClone(island));
  for(const idea of islandIdeas) {
    if(t.places.some(x=>x.city===pq && x.name===idea.name)) continue;
    let id=Math.max(72,...t.places.map(x=>Number.isSafeInteger(x.id)?x.id:0))+1;
    // Never reuse an existing catalog ID, including imported string IDs.
    while(t.places.some(x=>String(x.id)===String(id))) id++;
    t.places.push({...idea,id,city:pq});
  }
  const q=blank(t.name,p.start,p.end,p.people,t.currency,t.origin,t.cap).plans[0];
  Object.assign(q,{name:"Saigon + Phú Quốc",islandVariant:true,scenarios:p.scenarios||"Balanced",segments,
    notes:"Optional route. Keep the last stay on the mainland before the international return. Check both domestic flights, baggage and terminal transfers.",
    flightsQuery:{name:"",start:day(p.start,-1),end:p.end,cabin:"Economy",people:p.people,autoRoute:true},
    costs:[{name:"Visa fees",basis:"Person",amount:"",notes:"Confirm passport and entry requirements."},
           {name:"Shopping & gifts",basis:"Group",amount:"",notes:"Set your allowance."}]});
  syncRoute(t,q);
  t.plans.push(q);
  return q;
}


// A separate mainland alternative, never a default or a modification to an
 // existing island route. The known lunar-calendar evening is provisional.
const ha = "Hội An";
export const lanternNight = "2027-05-19";
const coastIdeas = [
  {name:"Workshop With Lynn · silk lanterns",area:"57 Đào Duy Từ",category:"Culture",tags:"Culture Indoor Romantic Photos",
    minutes:60,notes:"Decorate a prepared bamboo frame with silk; 250,000 ₫ per person includes materials and a fold-flat lantern to take home. Full 90-minute build-your-frame option is 350,000 ₫ each. Air-conditioned studio; confirm session and price before travel.",
    url:"https://lanternmakingclasswithlynn.com/",priceSource:"https://lanternmakingclasswithlynn.com/",
    hours:"Daily 09:00–22:30; session availability varies.",booking:"Advance enquiry recommended; walk-ins subject to space.",
    vnd:250000,amount:toUSD(250000),basis:"Person",observed:"2027-01-01"},
  {name:"Hội An Old Town · heritage visits",area:"Ancient Town",category:"Culture",tags:"Culture History Photos",
    minutes:120,notes:"Published sightseeing tiers are 80,000 and 120,000 ₫ per person with different included heritage sites. Budget the higher tier; this is not a universal street-walking fee. Confirm ticket category, prices and access. The updated cultural performance venue is Hoài River Square, 1 Cao Hồng Lãnh, second floor; published late slot 16:15.",
    url:"https://hoianworldheritage.org.vn/vi/news/Du-lich-Hoi-An/cap-nhat-ve-tham-quan-khu-pho-co-hoi-an-hanh-trinh-cham-ve-nguyen-ban-giua-long-di-san-3033.hwh",
    vnd:120000,amount:toUSD(120000),basis:"Person",observed:"2027-01-01"},
  {name:"Old Town lantern evening & photo walk",area:"Hoài River · Ancient Town",category:"Photos",tags:"Photos Culture Romantic",
    minutes:120,notes:"Explore lantern-lit lanes at dusk. The monthly lantern evening is held on lunar day 14; May 19, 2027 is a provisional calendar date, not a confirmed municipal program. Ordinary lantern streets are an alternative. Heritage tickets, souvenirs, food and boat rides, if chosen, have separate costs.",
    url:"https://hoianworldheritage.org.vn/en/news/New-notice/hoi-an-legendary-night-preserving-and-spreading-traditional-values-880.hwh",
    hours:"Around dusk; confirm event hours and weather.",observed:"2027-01-01"}
];
export function coastOption(t,p) {
  const n=nights(p.start,p.end);
  if(t.template!=="city-dates-2027" || t.currency!=="USD" || !Number.isInteger(n) || n<9 ||
     t.plans.some(q=>q.coastVariant || q.segments?.some(s=>s.city===ha || s.city==="Đà Nẵng")) ||
     t.dest.find(d=>d.name===sg)?.airport!=="SGN" ||
     t.dest.some(d=>d.name===ha && d.airport!=="DAD")) return null;
  // A four-night coast stay can align with the provisional festival only
  // when the trip leaves enough time on both sides, including mainland buffer.
  const before=nights(p.start,day(lanternNight,-3));
  const after=nights(day(lanternNight,1),p.end);
  const first=before>=3 && after>=1 ? before : 3;
  return [{city:sg,count:first},{city:ha,count:4},{city:sg,count:n-first-4}];
}
export function addCoastOption(t,p,seed) {
  const segments=coastOption(t,p);
  if(!segments) throw Error("Coast alternative is not available for this trip.");
  const dest=seed.dest.find(d=>d.name===ha && d.airport==="DAD");
  if(!dest) throw Error("Coast destination missing.");
  if(!t.dest.some(d=>d.name===ha)) t.dest.push(structuredClone(dest));
  for(const idea of coastIdeas) {
    if(t.places.some(x=>x.city===ha && x.name===idea.name)) continue;
    let id=Math.max(72,...t.places.map(x=>Number.isSafeInteger(x.id)?x.id:0))+1;
    while(t.places.some(x=>String(x.id)===String(id))) id++;
    t.places.push({...idea,id,city:ha});
  }
  const q=blank(t.name,p.start,p.end,p.people,t.currency,t.origin,t.cap).plans[0];
  Object.assign(q,{name:"Saigon + Hội An",coastVariant:true,scenarios:p.scenarios||"Balanced",segments,
    notes:"Optional mainland route instead of an island stay. Fly via Đà Nẵng (DAD) and allow for the ride to Hội An. Keep at least one night in Saigon before the long-haul departure, preferably two. Verify actual departure dates and baggage before buying separate flights.",
    flightsQuery:{name:"",start:day(p.start,-1),end:p.end,cabin:"Economy",people:p.people,autoRoute:true},
    costs:[{name:"Visa fees",basis:"Person",amount:"",notes:"Confirm passport and entry requirements."},
           {name:"Shopping & gifts",basis:"Group",amount:"",notes:"Set your allowance."}]});
  syncRoute(t,q);
  t.plans.push(q);
  return q;
}
