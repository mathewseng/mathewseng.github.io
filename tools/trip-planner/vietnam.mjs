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
  return t;
}
