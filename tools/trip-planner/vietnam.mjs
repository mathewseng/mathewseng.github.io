import { blank, day, syncRoute } from "./model.mjs";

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
  ]
};
export const dong = 25701; // BNP Paribas Vietnam, central rate 25 Dec 2026
const sg = "Saigon", pq = "Phú Quốc";
const tourism = "https://vietnam.travel/place-to-go/southeastern-vietnam/ho-chi-minh-city/";
const island = "https://vietnam.travel/place-to-go/mekong-delta/phu-quoc/";
const food = "https://saigonadventure.com/ho-chi-minh-city-street-food-prices";

// Duration and travel are planning blocks. No venue schedule implies future availability.
function ideas(seed) {
  const list = [];
  function add(id,name,area,tags,minutes,notes,url,photo="",vnd="",hours="",city=sg) {
    const old = seed.places.find(x=>x.id===id);
    const x = {id,name:name||old.name,city,area,tags,category:tags.split(" ")[0],minutes,
      notes,url:url||old?.url||(city===pq?island:tourism),photo,hours,vnd};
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
  add(45,"Nguyễn Văn Bình Book Street","District 1","Shopping Outdoor Culture Free",35,"Browse illustrated books and stationery. Spending optional.",tourism,"",0);
  add(46,"Notre-Dame Cathedral · exterior","District 1","Culture Outdoor Free",15,"Restoration reported into 2027. Plan only a view from the public street and respect barriers.","https://visit.pencil.vn/stories/urban-architecture/140-years-notre-dame-cathedral-saigon","",0);
  add(4,"Nguyễn Huệ evening walk","District 1","Nightlife Outdoor Romantic Free",45,"Walk toward the river after the heat eases. Skip street crossings in heavy traffic.",null,"",0);
  add(47,"Café Apartment","42 Nguyễn Huệ","Food Indoor Romantic",60,"Look up at the balconies, then choose a café for cà phê sữa đá. Check lift fees.",tourism,"coffee");
  add(5,"Bến Thành Market","District 1","Shopping Indoor Food",75,"Browse fabric and fruit stalls. Agree on prices first.",null,"market");
  add(6,null,"Lê Thị Riêng","Food",30,"Pick up a bánh mì to share. Allow for a queue. Street food guide range 25–80k ₫ each, not a menu price.",food,"banh");
  add(7,"Chợ Lớn walk & Bình Tây Market","District 6","Culture Shopping Outdoor",210,"Browse the wholesale market and nearby streets. Allow 30–50 min each way from District 1.",null);
  add(8,"Cơm Tấm Ba Ghiền","Phú Nhuận","Food",60,"Grilled pork over broken rice. Allow 50–100k ₫ each for a plate as a planning range.",food,"rice");
  add(48,"Phở Lệ","413–415 Nguyễn Trãi","Food Indoor",45,"Southern beef phở. Pair with Chợ Lớn. Allow 50–100k ₫ each as a planning range.","https://guide.michelin.com/gb/en/ho-chi-minh/ho-chi-minh_2978179/restaurant/pho-le-district-5","pho");
  add(49,"Bún Thịt Nướng Hoàng Văn","137 Chấn Hưng","Food",45,"Pork, spring rolls and vermicelli. Allow 40–80k ₫ each as a planning range.","https://guide.michelin.com/vn/en/ho-chi-minh/ho-chi-minh_2978179/restaurant/bun-thit-nuong-hoang-van");
  add(50,"The Workshop Coffee","Đồng Khởi","Food Indoor",60,"Compare a specialty filter brew with Vietnamese iced coffee. Leave time to sit.",tourism,"coffee");
  add(51,"Saigon Saigon Rooftop Bar","Caravelle · District 1","Nightlife Romantic Outdoor",90,"Sunset drinks overlooking the centre. Check dress code and reserve a table.","https://www.caravellehotel.com/");
  add(52,"Hồ Thị Kỷ food street","District 10","Food Outdoor Nightlife",90,"Share small plates around the night market. Allow 25–80k ₫ per snack.",food);
  add(9,null,"Central pickup","Food Nightlife",240,"Request pickup details and dietary accommodations before booking. Ask about a walking alternative.");
  add(10,null,"Bến Tre","Nature Outdoor",600,"Full day including roughly 2–3 h each way. Ask for fewer stops and confirm pickup before reserving.");
  add(11,"Củ Chi tunnels","Củ Chi","History Outdoor",390,"Choose a half-day instead of a combined delta tour. Allow 1½–2½ h each way. Confirm pickup.","https://saigonadventure.com/");
  add(53,"Hoa Túc cooking class","District 1","Food Culture Indoor",240,"Reserve a hands-on lesson. Ask about the optional market visit, menu and allergies.","https://hoatuc.com/class/hands-on-cooking-class/");
  add(12,null,"Opera House","Culture Romantic Indoor",90,"Check the Saigon performance calendar before buying seats. No confirmed show for this trip.");
  add(13,"Legato jazz","126 Phạm Viết Chánh","Nightlife Romantic Indoor",120,"Music cover only. Drinks extra. Confirm lineup and reserve ahead.","https://www.barlegato.com/about","",90000,"Jazz from 21:00 nightly per venue, recheck March");
  add(14,null,"Central Saigon","Wellness Romantic Indoor",90,"Book a quiet afternoon massage. Confirm service fees and preferred pressure.");
  add(54,"CUR8 · vinyl & live music","49 Phó Đức Chính","Nightlife Indoor Romantic",100,"Check for jazz or a vinyl listening night. March lineup and admission unconfirmed.","https://www.cur8sgn.com/");
  add(55,"Áo dài festival · provisional","City centre","Culture Outdoor",75,"Possible early March outing only. Official 2027 dates, locations and programme unconfirmed.","https://visithcmc.vn/");
  add(56,"DAWN / 1998beforethedawn","42 Tôn Thất Thiệp · District 1","Shopping Indoor Romantic",50,"Try vintage-inspired coquette pieces. Check sizes and stock first.","https://www.1998beforethedawn.com/");
  add(57,"NGHỆ – The Local Studio","57 Bis Lê Thị Riêng · District 1","Photos Indoor Romantic",60,"Retro Vietnamese photobooth. Walk in, take a number and wait for your room.","https://nghe-home.the-local-studio.com/");
  add(58,"LLab · 6×9 cm Polaroid-style prints","8B Hồ Hảo Hớn · District 1","Photos Indoor",30,"One print each, before VAT. Pay first. Site allows 72 h processing. Wait for pickup confirmation.","https://llab.vn/en/printing/","",4000);
  add(59,"LIBÉ Lý Tự Trọng","26 Lý Tự Trọng · first floor","Shopping Indoor",45,"Browse local womenswear. A second shop is at 52 Nguyễn Trãi.","https://libeworkshop.com/pages/stores","", "", "Daily 09:30–21:30");
  add(60,"PHOTO TIME","39 Nguyễn Gia Trí · Bình Thạnh","Photos Indoor Romantic",40,"Korean-style self portraits. Confirm branch and frame options before going.","https://phototimevn.com/");
  add(61,"Saigon Kitsch","Đồng Khởi","Shopping Indoor Culture",40,"Look for Vietnamese graphic design on prints and small souvenirs. Confirm location on Maps.");
  add(65,"Levents Nguyễn Trãi","139E Nguyễn Trãi · District 1","Shopping Indoor",45,"Try relaxed streetwear along the same shopping stretch as LIBÉ.","https://www.levents.asia/");
  add(66,"Dear José","49A Nguyễn Trãi · District 1","Shopping Indoor",45,"Romantic local fashion. Older brand directory, verify address before going.","https://v1.dearjose.com/ho-chi-minh/");
  add(67,"Bosgaurus Coffee Roasters","12 Nguyễn Siêu · District 1","Food Indoor",60,"Stop for a specialty coffee near the Opera House. Confirm the entrance first.","https://www.vinaspot.com/en/v/bosgaurus/visit");
  const beach = (id,name,area,tags,min,tip,url,photo,vnd) => add(id,name,area,tags,min,tip,url,photo,vnd,"",pq);
  beach(26,"Long Beach sunset","Long Beach","Nature Romantic Outdoor Free",75,"Use a public access path. Stay for sunset only if the sky clears.",island,"",0);
  beach(27,"Ông Lang beach","Ông Lang","Nature Outdoor Free",150,"Quiet coves. Confirm access before the ride and follow swimming flags.",island,"",0);
  beach(28,"Sao Beach","South island","Nature Outdoor",180,"An optional change of coast. Check conditions and chair charges.",island,"sao");
  beach(29,"Dương Đông night market","Dương Đông","Food Nightlife Outdoor",90,"Choose seafood by weight and agree on the cooking charge first.");
  beach(32,"Hòn Thơm cable car & Aquatopia","An Thới","Nature Outdoor",360,"Check the return cable, maintenance, water park hours and wind closures before buying.","https://sunworld.vn/hon-thom/");
  beach(33,"Snorkeling & island boat trip","An Thới","Nature Outdoor",420,"Reserve only with weather cancellation. Confirm life jackets and operator safety. Skip rough seas or poor visibility.","https://travel.gc.ca/destinations/vietnam");
  beach(62,"Pool & resort spa","At your stay","Wellness Romantic Indoor",150,"Leave the morning blank. On rainy days ask for an indoor treatment. Check pool access and spa rates.");
  beach(63,"Sunset Town","An Thới","Romantic Outdoor Photos",90,"Combine with the cable car only if you have energy. Ticketed attractions optional.");
  beach(64,"Chuồn Chuồn Bistro","Dương Đông","Food Romantic Indoor",75,"A slow café stop in place of a boat day. Check indoor seating and road conditions.",island,"coffee");
  return list.concat(seed.places.filter(x=>![pq,sg].includes(x.city)).map(x=>({...x,tags:x.category,area:x.city})));
}

export function vietnamTrip(seed) {
  const t = blank("Vietnam", "2027-02-24", "2027-03-08", 2, "USD", "ATL", "");
  t.template="vietnam-2027";
  t.dest=structuredClone(seed.dest);
  t.places=ideas(seed);
  t.hotels=[
    [0,"District 1 · Value. Ask for a window. Booking reviews around 8.8/10, breakfast offered."],
    [3,"District 1 · Compare Thi Sách with a stay near Bến Thành."],
    [1,"District 1 · Boutique upgrade with a rooftop pool and spa. Confirm included access."],
    [5,"District 1 · Upgrade near shops and restaurants."],
    [9,"Long Beach · Beachfront, three pools, breakfast offered. Booking reviews around 9.2/10.","https://www.booking.com/hotel/vn/cassia-cottage.html"],
    [10,"Ông Lang · Beach option. Superior Seaview Veranda twins and Evening Breeze bed cooling. Confirm pool access.","https://mangobayphuquoc.com/en/accommodation/"],
    [14,"Ông Lang · Check distance from room to beach and shuttle."],
    [13,"Long Beach · Compare a resort upgrade with Cassia Cottage."],
  ].map(([i,notes,url])=>({name:seed.hotels[i].name,city:seed.hotels[i].city,notes,url:url||seed.hotels[i].url}));
  t.hotels.push({city:pq,name:"Phu Quoc Kim 2 Beach Front Resort",notes:"Gành Dầu · Beach and pool. Confirm this is the intended Kim property. Farther north than Ông Lang.",url:"https://www.booking.com/hotel/vn/phu-quoc-kim-beach-front-resort.html"});
  t.plans=[4,2,0].map((n,i)=>{
    const p=structuredClone(t.plans[0]);
    p.name=["City & island","Short island stay","Saigon only"][i];
    p.scenarios="Balanced";
    p.segments=n?[{city:sg,count:3},{city:pq,count:n},{city:sg,count:9-n}]:[{city:sg,count:12}];
    p.flightsQuery={name:"ATL ↔ SGN",start:"2027-02-23",end:p.end,cabin:"Economy",people:2,autoRoute:true};
    p.costs=[{name:"Visa fees",basis:"Person",amount:"",notes:"Confirm each passport separately. Use individual group charges for different fees."}];
    const plan=(offset,id,slot)=>{
      const x=t.places.find(y=>y.id===id);
      p.items.push({start:day(p.start,offset),name:x.name,city:x.city,place:id,type:"Activity",status:"Idea",slot,
        url:x.url,minutes:x.minutes,buffer:20,notes:x.notes,...(x.amount!==undefined?{amount:x.amount,basis:x.basis}:{included:["Food","Shopping"].includes(x.category)})});
    };
    plan(1,1,"Morning"); plan(1,47,"Afternoon"); plan(2,57,"Afternoon");
    if(n) plan(4,26,"Evening");
    else plan(4,53,"Morning");
    if(n===4) plan(5,29,"Evening");
    else plan(6,7,"Morning");
    plan(8,56,"Afternoon"); plan(9,3,"Morning"); plan(9,13,"Evening"); plan(10,5,"Morning");
    syncRoute(t,p);
    return p;
  });
  return t;
}
