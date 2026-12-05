/* city.za — The {city} Chronicle, the city's daily paper (front page).
 *
 * The city is fictional, so is its news: each day's issue is written from a seed of the date, using the real
 * places of the map (spots, the toll ring and its interchanges, the gated neighbourhoods, districts), the
 * people of people.js (quoted citizens link to their profile) and the real progress of the drawings
 * (spot stages and logs become development news). Stories the user writes are saved in city.news.
 * The cover photo is city.cover (an uploaded image), or the satellite view until one is set.
 */
"use strict";

const FOUNDED = 2008;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
let issueDate = null; // Date of the issue on screen

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const longDate = (d) => `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
const dayOfYear = (d) => Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);

/* ---------------- pieces of a story ---------------- */
function findSpot(...words) {
  return (city.spots || []).find((s) => words.some((w) => s.name.toLowerCase().includes(w.toLowerCase()))) || null;
}
// "the Reservoir", "the Seaport" but "Central Park": places named by a common noun take "the" in a sentence
const THE = /^(reservoir|lighthouse|seaport|theme park|race circuit|golf course|international airport|harbour bridge|bay bridge|marina|twin towers)/i;
const the = (name) => (THE.test(name) ? "the " : "") + name;
function placeLink(s, label) {
  if (!s) return esc(label || "");
  return `<a href="#" class="pl" data-map="${s.x},${s.y}">${esc(label || the(s.name))}</a>`;
}
function who(c, long = true) {
  if (!c) return "a passer-by";
  const link = `<a href="#citizen-${encodeURIComponent(c.id)}" class="cit">${esc(c.name)}</a>`;
  return long ? `${link}, ${c.age}, ${esc(c.job.title)} from ${esc(c.district.name)}` : link;
}
function quote(c, text) { return `“${text}${/[?!.]$/.test(text) ? "" : ","}” said ${who(c)}.`; }
function someone(r, filter) {
  const seed = Math.floor(r() * 1e9);
  return randomCitizen(seed, filter) || randomCitizen(seed + 1);
}
const n0 = (n) => Math.round(n).toLocaleString("en-US");

function context(d) {
  const m = popModel();
  const toll = (city.features || []).find((f) => f.junctions);
  return {
    m, d, toll,
    T: toll ? toll.junctions : [],
    gated: (city.features || []).filter((f) => f.gated),
    S: {
      marina: findSpot("Marina", "Finance"), towers: findSpot("Twin", "mall"), light: findSpot("Lighthouse"), port: findSpot("Seaport", "Port"),
      air: findSpot("Airport"), theme: findSpot("Theme"), central: findSpot("Central Park"), res: findSpot("Reservoir"), race: findSpot("Race"),
      golf: findSpot("Golf"), south: findSpot("South Park"), nat: findSpot("National Park"), hb: findSpot("Harbour Bridge"), bb: findSpot("Bay Bridge"),
    },
  };
}

/* ---------------- photos ----------------
 * Renders Riza made of the city's places (web/assets/news). A story about a spot shows its photo: a render saved on
 * the spot itself (views[].render) first, otherwise one of these matched by the spot's name. */
const PHOTOS = [
  { of: ["Marina", "Finance"], src: "assets/news/wfc-monument-dusk.webp", dusk: true, caption: "The Monumen Perkembangan on the marina at dusk, with the World Finance Center towers behind." },
  { of: ["Marina", "Finance"], src: "assets/news/wfc-plaza-dusk.webp", dusk: true, caption: "The World Finance Center plaza and its canal as the office lights come on." },
  { of: ["Marina", "Finance"], src: "assets/news/wfc-plaza-day.webp", caption: "The World Finance Center plaza: sunken gardens, the long canal and the glass dome of the station." },
  { of: ["Twin", "skywalk"], src: "assets/news/twin-towers-dusk.webp", dusk: true, caption: "The twin towers over the mall and its glass wedge entrance, with the skywalk to the elevated railway." },
  { of: ["Twin", "skywalk"], src: "assets/news/twin-towers-aerial.webp", dusk: true, caption: "From above: the office and apartment towers, the roof garden, both malls and the skywalk over the avenue." },
  { of: ["Twin", "skywalk"], src: "assets/news/twin-towers-waterfront.webp", caption: "The twin towers mall on the waterfront: the curved roof garden, the glass wedge entrance, the bay promenade and the marina berths." },
  { of: ["Twin", "skywalk"], src: "assets/news/waterfront-promenade.webp", caption: "Shade, benches and café tables on the bay promenade below the twin towers mall." },
  { of: ["Twin", "skywalk"], src: "assets/news/promenade-dusk.webp", dusk: true, caption: "Dinner on the terraces as the lights come on along the bay promenade, below the twin towers mall." },
  { of: ["Marina", "Finance"], src: "assets/news/wfc-from-water.webp", caption: "The World Finance Center from the ferry: the Monumen Perkembangan, the braced tower and the round towers on the waterfront." },
  { of: ["Twin", "skywalk"], src: "assets/news/station-rain.webp", caption: "After the morning rain: coffee at the kiosk, the bike lane and the elevated railway outside the twin towers station." },
  { of: ["Twin", "skywalk"], src: "assets/news/promenade-picnic.webp", caption: "Picnics under the trees on the bay promenade, with the twin towers mall across the avenue." },
  { of: [], src: "assets/news/hawker-lunch.webp", caption: "Lunch at a hawker centre: three generations at one table, noodles from the stall, office workers queueing behind." },
  { of: [], src: "assets/news/neighbourhood-rain.webp", dusk: true, caption: "After the rain: a café counter, the corner grocery and the evening walk home on a neighbourhood street." },
  { of: ["Central Park"], src: "assets/news/central-park-chess.webp", caption: "Chess under the lakeside pavilion in Central Park, the skyline across the water." },
  { of: ["Central Park"], src: "assets/news/central-park-lake.webp", caption: "Morning on the lake in Central Park: stretching on the lawn, cyclists on the lake path and the skyline beyond the trees." },
  { of: ["Marina", "Finance"], src: "assets/news/cbd-skytrain-dusk.webp", dusk: true, caption: "Going home on the avenue below the World Finance Center: the skytrain over the station, the express bus, the green bike lane and coffee on the terraces." },
  { of: [], src: "assets/news/railway-canyon-day.webp", caption: "The railway canyon downtown: the braced skywalk to the station, the lattice tower, the stepped spire and the elevated line on its viaduct." },
  { of: [], src: "assets/news/ribbon-hotel.webp", caption: "The Ribbon, the new hotel tower: a steel wave climbs its spine from the sweeping lobby to the top floor." },
  { of: ["National Park"], src: "assets/news/mangrove-birdwatch.webp", caption: "A ranger shows egrets on the mangrove creek in the National Park, with the city's towers on the horizon." },
];
const photoOf = (key) => PHOTOS.find((p) => p.src.includes(key));
function photoFor(s, seed) {
  if (!s) return null;
  if (s.pic) return s.pic;
  const sp = s.at;
  if (!sp) return null;
  const own = (sp.views || []).filter((v) => v.render);
  if (own.length) { const v = own[hashStr(seed || s.id) % own.length]; return { src: v.render, caption: esc(String(v.caption || sp.name).split(" → ").pop()) }; }
  const lib = PHOTOS.filter((p) => p.of.some((w) => sp.name.toLowerCase().includes(w.toLowerCase())));
  if (!lib.length) return null;
  const pool = s.dusk ? lib.filter((p) => p.dusk) : lib;
  return (pool.length ? pool : lib)[hashStr(seed || s.id) % (pool.length || lib.length)];
}

/* ---------------- story templates ----------------
 * Each returns {sec, kicker, head, dek, body:[html paragraphs], at?:spot} or null when the city lacks the place.
 * hot: true marks stories exciting enough to lead the paper. */
/* the paper's sections in the nav (Riza, 2026-12-04): each groups story templates by key (notables as "nb-<key>",
 * spot logs as "log-…"); a user's own story goes by its sec. Stories outside these still run on the front page. */
const NAV = {
  development: ["City Development", ["skyline", "ribbonHotel", "nb-arini", "log-"], ["dev"]],
  innovation: ["Innovation", ["robotics", "mangroves", "natPark", "dolphins", "nb-hendra", "nb-ratna", "nb-yohana"], []],
  fashion: ["Fashion", ["mallSale", "nb-dimas", "nb-amara"], []],
  companies: ["Companies", ["airport", "megaShip", "canalLunch", "newCafe", "nb-mei", "nb-yusuf", "nb-arif", "nb-sekar", "arus", "nb-damar"], ["business"]],
  infrastructure: ["Infrastructure", ["tollRecord", "skywalk", "ferry", "morningRush", "rushHour", "railCanyon", "storm", "bridgeRun", "nb-laksmana", "nb-kenji", "nb-citra"], ["city"]],
  entertainment: ["Entertainment", ["themePark", "raceWeekend", "monument", "lanterns", "futsal", "golf", "nb-putri", "nb-kirana", "nb-rahul", "nb-sophie", "nb-bima", "nb-rangga", "nb-nadia", "nb-wayan", "nb-maya", "nb-omar"], ["culture", "sport"]],
  hoods: ["Neighbourhoods", ["gates", "spotlight", "nightMarket", "hawker", "promenade", "parkMornings", "chess", "centenarian", "wedding", "nb-teguh"], ["hoods", "society"]],
};
const storyKey = (s) => String(s.id).slice(11);
const inNav = (k, s) => { const n = NAV[k]; if (!n) return s.sec === k; const key = storyKey(s); return s.own ? n[2].includes(s.sec) : n[1].some((t) => (t.endsWith("-") ? key.startsWith(t) : key === t)); };
const SEC = { city: "City", society: "Society", business: "Business", sport: "Sport", culture: "Culture & leisure", hoods: "Neighbourhoods", dev: "Building the city", nature: "Nature" };
const STORIES = {
  tollRecord(r, x) {
    if (!x.T.length) return null;
    const t = r.pick(x.T), cars = r.int(182, 236) * 1000, c = someone(r, (p) => p.commute && p.commute.ja);
    return { dusk: true, hot: true, sec: "city", kicker: "Traffic", head: `Record ${n0(cars)} cars on the Inner Toll Ring as the city heads home early`,
      dek: `Queues backed up at ${t.id} ${esc(t.name)} before sunset; the ring’s operators opened every lane.`,
      body: [`The Inner Toll Ring carried ${n0(cars)} vehicles yesterday, its busiest day since the loop opened. The six interchanges are the only way on or off, and ${t.id} ${esc(t.name)} took the heaviest load as offices let out ahead of the long weekend.`,
        c ? quote(c, `I join at ${c.commute.ja.id} ${c.commute.ja.name} every day. Yesterday it felt like the whole city had the same idea`) : "",
        `Operators say the ring did what it was built to do: the district streets inside stayed quiet while the loop took the through traffic.`] };
  },
  themePark(r, x) {
    const s = x.S.theme; if (!s) return null;
    const ride = r.pick(["Tidebreaker", "Monsoon Drop", "Lighthouse Loop", "Typhoon Twister", "Coral Comet"]), m = r.int(52, 78), c = someone(r, (p) => p.age >= 9 && p.age <= 16);
    return { hot: true, sec: "culture", kicker: "Thrills", head: `${ride}: the ${m}-metre coaster that has the whole city screaming`, at: s,
      dek: `${placeLink(s, cap(the(s.name)))} says queues reached three hours on the first weekend of its new ride.`,
      body: [`The new ${ride} at ${placeLink(s)} climbs ${m} metres above the lagoon before a drop that riders can see from the toll ring. Park staff counted ${n0(r.int(31, 48) * 1000)} visitors on Saturday alone.`,
        c ? quote(c, `I closed my eyes on the drop and opened them over the water. Going again tomorrow`) : "",
        `The park asks visitors to come by bus or bike: its car parks filled by ten in the morning.`] };
  },
  raceWeekend(r, x) {
    const s = x.S.race; if (!s) return null;
    const c = someone(r, (p) => p.age >= 19 && p.age <= 34), laps = r.int(48, 62);
    return { hot: true, sec: "sport", kicker: "Motorsport", head: `Home win at the Race Circuit: ${c ? esc(c.given) : "local driver"} takes the Coastal Grand Prix`, at: s,
      dek: `A last-lap move at the harbour hairpin, in front of ${n0(r.int(60, 95) * 1000)} fans.`,
      body: [`After ${laps} laps at ${placeLink(s)}, the city has its first home winner of the Grand Prix. ${c ? who(c) + "," : "The driver"} passed the leader on the final lap at the hairpin and held on by four tenths.`,
        c ? quote(c, `I grew up hearing these engines from my bedroom. Winning here, in front of my own district, I can’t describe it`) : "",
        `Organisers ran extra express buses from every interchange of the toll ring, and say it was the smoothest race day yet.`] };
  },
  airport(r, x) {
    const s = x.S.air; if (!s) return null;
    const dest = r.pick(["Tokyo", "Sydney", "Dubai", "Istanbul", "Seoul", "Cape Town", "Vancouver", "Bali"]), pax = r.int(118, 164) * 1000, c = someone(r, (p) => p.job.sector === "air");
    return { hot: true, sec: "business", kicker: "Aviation", head: `Island airport opens a direct route to ${dest} as passengers top ${n0(pax)} a day`, at: s,
      dek: `The runway built out on reclaimed land in the bay is now the busiest in the region.`,
      body: [`${placeLink(s, cap(the(s.name)))} sits on its own island in the bay, joined to downtown by a long low bridge, and this week it opened a daily non-stop service to ${dest}. Over the holidays the terminal is handling ${n0(pax)} passengers a day.`,
        c ? quote(c, `From the tower you see the whole city: the towers, the lake, the port cranes. Now ${dest} is a morning flight away`) : "",
        `The airport bridge will get a fourth lane for the busy season, its operators said.`] };
  },
  megaShip(r, x) {
    const s = x.S.port; if (!s) return null;
    const teu = r.int(18, 24) * 1000, name = r.pick(["Ever Horizon", "Monsoon Star", "Pacific Grace", "Java Dawn", "Coral Majesty"]), c = someone(r, (p) => p.job.sector === "port");
    const lh = x.S.light;
    return { hot: true, sec: "business", kicker: "The port", head: `Biggest ship ever to dock here: the ${name} slips past the lighthouse`, at: s,
      dek: `${n0(teu)} containers, and a crowd on the breakwater to watch her come in.`,
      body: [`The ${name}, carrying ${n0(teu)} containers, passed ${lh ? placeLink(lh, "the lighthouse") : "the lighthouse"} at the tip of the curved breakwater at dawn and berthed at ${placeLink(s)} by mid-morning. Hundreds walked out along the breakwater to see her.`,
        c ? quote(c, `We have been getting ready for weeks. When she turned past the lighthouse the whole quay went quiet`) : "",
        `The port says the new deep berths will bring two more ships of her size each month.`] };
  },
  bridgeRun(r, x) {
    const s = x.S.hb || x.S.bb; if (!s) return null;
    const runners = r.int(12, 26) * 1000, c = someone(r, (p) => p.age >= 25 && p.age <= 60);
    return { sec: "sport", kicker: "Fun run", head: `${n0(runners)} runners take over ${esc(the(s.name))} at sunrise`, at: s,
      dek: `The bridge closed to cars for three hours; the fastest crossed the bay in under 14 minutes.`,
      body: [`Runners in orange shirts filled ${placeLink(s)} as the sun came up over the bay. The route crossed the water, looped the downtown waterfront and finished in ${x.S.central ? placeLink(x.S.central) : "the park"}.`,
        c ? quote(c, `Running over the water with the whole skyline in front of you, I forgot I was tired`) : ""] };
  },
  skyline(r, x) {
    const s = x.S.marina || x.S.towers; if (!s) return null;
    const fl = r.int(68, 92);
    return { hot: true, pic: s === x.S.marina ? photoOf("wfc-plaza-dusk") : null, sec: "dev", kicker: "Skyline", head: `Topping out: the ${fl}th floor goes on at ${esc(the(s.name))}`, at: s,
      dek: `The tallest tower on the downtown peninsula now sees past the airport island to open sea.`,
      body: [`Builders lifted the last steel beam into place at ${placeLink(s)} yesterday, ${fl} floors above the marina. From the top, the downtown peninsula looks like a ship: towers packed to its tip and water on three sides.`,
        `${s.status === "visualised" ? "The finished renders were shown to the public in the tower’s lobby." : s.status === "sketched" ? "The design is still being refined on the drawing board." : "The design is still an idea on paper."} ${s.desc ? esc(s.desc) : ""}`] };
  },
  monument(r, x) {
    const s = x.S.marina; if (!s) return null;
    const n = r.int(18, 34) * 1000, c = someone(r, (p) => p.age >= 55), c2 = someone(r, (p) => p.age >= 8 && p.age <= 14);
    return { hot: true, dusk: true, pic: photoOf("wfc-monument"), sec: "culture", kicker: "Landmark", at: s,
      head: `The Monumen Perkembangan lights up for the first time, and ${n0(n)} people come to watch`,
      dek: `The twisting, petal-topped Monument of Development glowed over the marina as the sun went down.`,
      body: [`At six o’clock the floodlights came on at the foot of the Monumen Perkembangan, the Monument of Development, on the marina in front of the World Finance Center. ${n0(n)} people filled the waterfront and the jetties to see its pale petals turn gold, then white, against the towers behind.`,
        c ? quote(c, `It stands for how this city grew. I watched it grow too, so tonight felt like it was for us`) : "",
        c2 ? `${who(c2)}, said it looked like “a flower made of a wave”.` : "",
        `The monument will be lit every evening from dusk until midnight; the waterfront promenade stays open late.`] };
  },
  canalLunch(r, x) {
    const s = x.S.marina; if (!s) return null;
    const c = someone(r, (p) => p.job.sector === "finance") || someone(r, (p) => p.age >= 24 && p.age < 60);
    return { pic: photoOf("wfc-plaza-day"), sec: "business", kicker: "Office life", at: s,
      head: `Lunch on the canal: the Finance Center plaza is the city’s favourite office garden`,
      dek: `Sunken gardens, a long still canal and the glass dome of the station: ${r.int(9, 16)},000 office workers eat here every day.`,
      body: [`Between the zig-zag braced tower and the round glass towers of the World Finance Center, the plaza steps down into sunken gardens and cafés, and a long canal runs to the domed station.`,
        c ? quote(c, `I used to eat at my desk. Now I walk the canal every lunchtime and the afternoons go better`) : "",
        `Café owners on the plaza report their busiest year, and a lunchtime concert series starts next month.`] };
  },
  skywalk(r, x) {
    const s = x.S.towers; if (!s) return null;
    const n = r.int(48, 75) * 1000, c = someone(r, (p) => p.commute && /bus|foot/.test(p.commute.how)), c2 = someone(r, (p) => /shop|mall|barista|fashion/.test(p.job.title));
    return { hot: true, dusk: true, pic: photoOf("twin-towers-dusk"), sec: "city", kicker: "Getting around", at: s,
      head: `The skywalk opens: from the train to both malls without crossing the avenue`,
      dek: `${n0(n)} people walked the glass bridges on day one, between the elevated railway, the twin towers and the malls.`,
      body: [`The skywalk hub at the ${placeLink(s, "twin towers")} opened yesterday, joining the elevated railway station to the 5-floor mall with its glass wedge entrance and to the 12-floor mall across the avenue. The 50-floor office tower and the 52-floor apartment tower share the podium, with a roof garden between them.`,
        c ? quote(c, `I live on the 40th floor and work across the road. Now I never touch the street, and I never wait at the lights`) : "",
        c2 ? quote(c2, `Footfall doubled before lunch. People come off the train straight into the shop`) : ""] };
  },
  promenade(r, x) {
    const s = x.S.towers; if (!s) return null;
    const trees = r.int(120, 260), c = someone(r, (p) => p.age >= 20 && p.age <= 45), c2 = someone(r, (p) => p.age >= 60);
    return { pic: photoOf(r.pick(["waterfront-promenade", "twin-towers-waterfront", "promenade-dusk", "promenade-picnic"])), sec: "society", kicker: "Waterfront", at: s,
      head: `The bay promenade is the city’s favourite living room`,
      dek: `Joggers at dawn, families after school, friends on the benches until dark: the shaded walk below the twin towers mall is busier than ever.`,
      body: [`The promenade runs along the sea wall from the marina berths to the park below the ${placeLink(s, "twin towers")}, under ${trees} shade trees, with café umbrellas on one side and the bay on the other. Across the avenue, the mall’s glass wedge entrance and curved roof garden fill the view.`,
        c ? quote(c, `We meet here every week. Same bench, same coffee, and we still never run out of things to say`) : "",
        c2 ? quote(c2, `I walk it every morning before the heat. The young ones run past me, I wave, they wave back`) : "",
        `The city plans more benches and drinking fountains along the walk next year, and the café tables stay out until ten at night.`] };
  },
  mallSale(r, x) {
    const s = x.S.towers; if (!s) return null;
    const off = r.pick([30, 40, 50, 70]), c = someone(r, (p) => p.age >= 16 && p.age <= 40);
    return { pic: photoOf("twin-towers-aerial"), sec: "business", kicker: "Shopping", at: s,
      head: `Midnight sale at the twin towers malls: queues reach the railway`,
      dek: `Up to ${off}% off across both malls; the skywalk was one-way for the night.`,
      body: [`Shoppers packed both malls at the ${placeLink(s, "twin towers")} for the year-end midnight sale. The queue for the glass wedge entrance stretched along the plaza and up the stairs to the elevated railway.`,
        c ? quote(c, `I came for one pair of shoes. I am leaving with three bags and no regrets`) : ""] };
  },
  gates(r, x) {
    if (!x.gated.length) return null;
    const g = r.pick(x.gated), c = someone(r, (p) => p.district.id === g.id) || someone(r), c2 = someone(r, (p) => p.district.id !== g.id);
    return { sec: "hoods", kicker: "Gated estates", head: `${esc(g.name)} residents vote to open their gates to cyclists on Sundays`,
      dek: `A trial lets the public ride the estate’s quiet loop roads from dawn to noon.`,
      body: [`The walled neighbourhood of ${esc(g.name)}, entered only through its ${(g.gates || []).length || "few"} gates, will let cyclists through on Sunday mornings for a three-month trial. Its streets join each other and the gate roads, and no public street runs through it, which makes its loops some of the quietest in the city.`,
        c ? quote(c, `We have lovely streets and nobody sees them. Let people ride`) : "",
        c2 ? quote(c2, `I have cycled around that wall for years. I’m curious what’s inside`) : ""] };
  },
  parkMornings(r, x) {
    const s = x.S.central; if (!s) return null;
    const n = r.int(9, 16) * 1000, c = someone(r, (p) => p.age >= 20 && p.age <= 40), c2 = someone(r, (p) => p.age >= 65);
    return { pic: photoOf("central-park-lake"), sec: "society", kicker: "Mornings", at: s,
      head: `Before work, the city goes to the lake`,
      dek: `${n0(n)} people a day now start the morning in ${esc(s.name)}: stretching on the lawn, cycling the lake path, reading in the shade.`,
      body: [`By half past six the lawns along the lake in ${placeLink(s)} are full. Running clubs stretch under the trees, cyclists circle the lake path, and the towers of downtown catch the first sun on the far shore.`,
        c ? quote(c, `We stretch, we run one loop, we talk too much, then we all go to work happy`) : "",
        c2 ? quote(c2, `This bench is mine from six to eight. I read, I watch the young ones, I know all the dogs by name`) : "",
        `The park will add drinking fountains and more shade along the east path before the dry season.`] };
  },
  ferry(r, x) {
    const s = x.S.marina; if (!s) return null;
    const n = r.int(9, 18) * 1000, c = someone(r, (p) => p.age >= 22 && p.age < 60 && p.job.at), c2 = someone(r, (p) => p.age >= 60);
    return { pic: photoOf("wfc-from-water"), sec: "city", kicker: "On the water", at: s,
      head: `The ferry beats the toll ring: ${n0(n)} commuters a day now cross by boat`,
      dek: `The bay ferry lands at the World Finance Center steps, under the monument, in twenty minutes flat.`,
      body: [`The morning ferry rounds the breakwater and runs straight for ${placeLink(s, "the World Finance Center")}, where the braced tower and the round towers stand over the landing steps and the Monumen Perkembangan. Ridership has doubled since the toll ring roadworks began.`,
        c ? quote(c, `I used to sit on the toll ring for forty minutes. Now I have a coffee on deck and watch the towers come closer`) : "",
        c2 ? quote(c2, `When I was young this was all mud and fishing boats. Look at it now`) : "",
        `Two more boats join the route in the new year, with a stop at the Seaport.`] };
  },
  morningRush(r, x) {
    const s = x.S.towers; if (!s) return null;
    const c = someone(r, (p) => p.commute && /bike|foot|bus/.test(p.commute.how)), bikes = r.int(1800, 3600);
    return { pic: photoOf("station-rain"), sec: "city", kicker: "Getting around", at: s,
      head: `Rain, coffee, train: the eight o’clock rush at the twin towers station`,
      dek: `${n0(bikes)} bikes a day are now parked under the elevated railway, and the kiosk sells out of iced coffee by nine.`,
      body: [`When the morning shower stops, the pavement outside the ${placeLink(s, "twin towers")} station fills at once: office workers at the crossing, cyclists in the green bike lane, the express bus pulling in under the elevated track.`,
        c ? quote(c, `I come ${esc(c.commute.how)}. Wet shoes, hot coffee, train on time. That is a good morning`) : "",
        `The city will double the bike racks at the station before the monsoon.`] };
  },
  hawker(r, x) {
    const d = r.pick(x.m.districts.filter((k) => k.kind === "downtown")), c = someone(r, (p) => p.age >= 60), c2 = someone(r, (p) => /chef|market|food/.test(p.job.title + p.hobby));
    if (!d) return null;
    const stalls = r.int(28, 64);
    return { pic: photoOf("hawker-lunch"), sec: "society", kicker: "Food", head: `${esc(d.name)} hawker centre is the city’s busiest lunch table`,
      dek: `${stalls} stalls under one roof: office lanyards, motorbike couriers and three-generation families on the same steel tables.`,
      body: [`At half past twelve there is no free seat in the ${esc(d.name)} hawker centre. Noodles come out of the steam in seconds, couriers queue in their helmets, and families who live upstairs eat beside the office crowd.`,
        c ? quote(c, `My grandchildren eat the same noodles I ate at their age, from the same stall. Only the price changed`) : "",
        c2 ? quote(c2, `Fast, cheap and nobody leaves hungry. That is the whole secret`) : ""] };
  },
  chess(r, x) {
    const s = x.S.central; if (!s) return null;
    const c = someone(r, (p) => p.age >= 65), c2 = someone(r, (p) => p.age >= 18 && p.age < 35), boards = r.int(12, 24);
    return { pic: photoOf("central-park-chess"), sec: "society", kicker: "Park life", at: s,
      head: `The lakeside chess pavilion gets a waiting list`,
      dek: `${boards} boards, one roof, and players who have met at the same table for twenty years.`,
      body: [`Every morning from seven, the timber pavilion on the lake in ${placeLink(s)} fills with the click of chess clocks. The regulars bring their own pieces and their own flasks of coffee; newcomers wait at the rail and watch.`,
        c ? quote(c, `I have lost to the same man four thousand times. I keep a list. Tomorrow I win`) : "",
        c2 ? quote(c2, `I come to sketch the lake and stay to watch the games. Nobody talks, and somehow it’s the friendliest place in the city`) : "",
        `The park will add a second pavilion on the east shore next year, with ${boards} more tables.`] };
  },
  lanterns(r, x) {
    const s = x.S.res || x.S.central; if (!s) return null;
    const n = r.int(8, 15) * 1000, c = someone(r, (p) => p.age < 14), c2 = someone(r, (p) => p.age >= 60);
    return { dusk: true, hot: true, sec: "society", kicker: "Tonight", head: `${n0(n)} lanterns on the water: the city’s biggest night of the year`, at: s,
      dek: `Families walk down from every district to set their wishes afloat on ${esc(the(s.name))}.`,
      body: [`As the sun sets tonight, ${n0(n)} paper lanterns will be set afloat on ${placeLink(s)}. The lake, ringed by the green park slopes in the middle of the city, glows until midnight.`,
        c2 ? quote(c2, `I have come every year since the city was young. This is when you see everyone`) : "",
        c ? `${who(c)} has been folding lanterns for a week. “Mine has a coaster on it,” ${c.sex === "f" ? "she" : "he"} said.` : "",
        `Food stalls open at five along the lake path; extra buses run from all six toll ring interchanges.`] };
  },
  nightMarket(r, x) {
    const d = r.pick(x.m.districts.filter((k) => k.kind === "downtown" || k.kind === "residential")), c = someone(r, (p) => /food|chef|baker|market|shop/.test(p.job.title + p.hobby));
    if (!d) return null;
    return { dusk: true, sec: "society", kicker: "Food", head: `The night market everyone in ${esc(d.name)} is queueing for`,
      dek: `${r.int(60, 140)} stalls, one street, and a satay that sells out by nine.`,
      body: [`Every Friday a street in ${esc(d.name)} closes to traffic and fills with stalls: grilled fish from the port, durian pancakes, iced coffee and vinyl.`,
        c ? quote(c, `People come from across the bay now. I make twice as much as last year and still sell out`) : "",
        `${esc(d.name)} is home to ${n0(d.pop)} people in ${n0(d.hh)} households, and on Friday nights it seems they are all out.`] };
  },
  storm(r) {
    const mm = r.int(90, 180), c = someone(r, (p) => /firefighter|police|paramedic|nurse/.test(p.job.title));
    return { sec: "city", kicker: "Weather", head: `${mm} mm in a night: rivers rise, but the city stays dry`,
      dek: `The mangroves and park lakes soaked up the worst of the monsoon storm.`,
      body: [`A monsoon storm dropped ${mm} mm of rain overnight. The rivers that wind down from the hills to the bay rose almost to their banks, but the mangroves and the parks along the water held the flood back.`,
        c ? quote(c, `We were out all night. A few fallen trees, a lot of wet shoes, nobody hurt`) : ""] };
  },
  dolphins(r, x) {
    const s = x.S.hb || x.S.bb || x.S.light, c = someone(r);
    return { sec: "nature", kicker: "Wildlife", head: `A pod of ${r.int(6, 14)} dolphins spotted in the bay${s ? " beside " + esc(the(s.name)) : ""}`, at: s,
      dek: `Ferry passengers had the best seats; the port slowed ships to let them pass.`,
      body: [`Dolphins swam into the bay at dawn and stayed most of the morning${s ? ", close to " + placeLink(s) : ""}. Marine rangers say the cleaner water since the new sewage works has brought them back.`,
        c ? quote(c, `I was late for work and didn’t care at all`) : ""] };
  },
  centenarian(r) {
    const c = someone(r, (p) => p.age >= 88) ; if (!c) return null;
    const h = household(c.block.id, +c.id.split("~")[1]);
    return { sec: "society", kicker: "Birthday", head: `${esc(c.name)} turns ${c.age} and remembers the city when it was fields`,
      dek: `Four generations and a cake shaped like the lighthouse.`,
      body: [`${who(c)} celebrated ${c.sex === "f" ? "her" : "his"} ${c.age}th birthday with ${h ? h.members.length - 1 : "the"} family members at home and a street full of neighbours.`,
        quote(c, `When I was young there was no toll ring, no towers, just fishing boats. Now look at it. I like it better now`)] };
  },
  wedding(r) {
    const a = someone(r, (p) => p.age >= 24 && p.age <= 36 && p.sex === "f"), b = someone(r, (p) => p.age >= 24 && p.age <= 38 && p.sex === "m");
    if (!a || !b) return null;
    const where = r.pick(["on the lighthouse breakwater", "at the top of the coaster", "on a ferry in the middle of the bay", "under the banyan in Central Park"]);
    return { sec: "society", kicker: "Weddings", head: `They said yes ${where}`,
      dek: `${esc(a.given)} from ${esc(a.district.name)} and ${esc(b.given)} from ${esc(b.district.name)} met on the 6:40 express bus.`,
      body: [`${who(a)} and ${who(b)} married ${where} yesterday, in front of ${r.int(80, 400)} guests.`, quote(b, `Same bus, same seat, every morning for a year. I finally said hello`)] };
  },
  futsal(r, x) {
    const ds = r.shuffle(x.m.districts).slice(0, 2); if (ds.length < 2) return null;
    const a = r.int(2, 7), b = r.int(0, a - 1), c = someone(r, (p) => p.district.id === ds[0].id && p.age >= 15 && p.age <= 30);
    return { sec: "sport", kicker: "Futsal", head: `${esc(ds[0].name)} beat ${esc(ds[1].name)} ${a}–${b} in the district league final`,
      dek: `A hat-trick in the last ten minutes, and the party went on past midnight.`,
      body: [`${esc(ds[0].name)} won the city’s district futsal league, beating ${esc(ds[1].name)} ${a}–${b}.`, c ? quote(c, `Our district has never won anything. Tonight we won everything`) : ""] };
  },
  newCafe(r, x) {
    const c = someone(r, (p) => /shop owner|barista|chef|baker/.test(p.job.title)); if (!c) return null;
    const name = r.pick(["Tide & Bean", "The Ninth Floor", "Kopi Lighthouse", "Breakwater Bakery", "Second Bridge", "Mangrove Room"]);
    return { pic: photoOf("neighbourhood-rain"), sec: "business", kicker: "Opening", head: `${name} opens in ${esc(c.district.name)} and sells out before noon`,
      dek: `A ${esc(c.job.title)} with a plan, a borrowed oven and a queue round the block.`,
      body: [`${who(c)} opened ${name} this week. ${c.sex === "f" ? "She" : "He"} ${esc(c.hobby)} when not at work, and says the menu follows the same mood.`, quote(c, `Everyone said this street was too quiet. It isn’t any more`)] };
  },
  robotics(r) {
    const c = someone(r, (p) => p.age >= 13 && p.age <= 17); if (!c) return null;
    return { sec: "society", kicker: "Schools", head: `${esc(c.district.name)} School robot wins the national cup`,
      dek: `A robot that sorts the port’s containers, built by five teenagers in a classroom.`,
      body: [`Students from ${esc(c.district.name)} School won the national robotics cup with a crane that sorts toy containers faster than the judges could count them.`, quote(c, `We watched the real cranes at the port for a month. Then we copied them`)] };
  },
  spotlight(r, x) {
    const d = r.pick(x.m.districts.slice(0, 12)); if (!d) return null;
    const c = someone(r, (p) => p.district.id === d.id);
    const kind = KINDS[d.kind].label.toLowerCase();
    return { sec: "hoods", kicker: "Neighbourhood of the week", head: `Life in ${esc(d.name)}: ${n0(d.pop)} people, ${d.blocks.length} blocks, one big family`,
      dek: `A ${kind} district where the median age is ${d.median}.`,
      body: [`${esc(d.name)} is a ${kind} district of ${n0(d.pop)} people in ${n0(d.hh)} households. Half its residents are under ${d.median}.`, c ? quote(c, `You know the people at the end of the street here. You don’t get that everywhere`) : ""] };
  },
  golf(r, x) {
    const s = x.S.golf; if (!s) return null;
    const c = someone(r, (p) => p.age >= 30);
    return { sec: "sport", kicker: "Golf", head: `Hole in one at the 17th, over the water, for the second time this year`, at: s,
      dek: `The lake hole at ${esc(the(s.name))} is becoming famous.`,
      body: [`${c ? who(c) : "A club member"} landed a hole in one over the lake on the 17th at ${placeLink(s)}.`, c ? quote(c, `I was aiming for the green. I’ll take it`) : ""] };
  },
  rushHour(r, x) {
    const s = x.S.marina; if (!s) return null;
    const c = someone(r, (p) => p.age >= 22 && p.age < 45 && p.commute && /train|bus|bike/.test(p.commute.how)), riders = r.int(180, 260);
    return { pic: photoOf("cbd-skytrain-dusk"), sec: "city", kicker: "Getting around", at: s,
      head: `Six o’clock on the avenue: the skytrain carries ${riders} thousand home`,
      dek: `New trains every three minutes, a bus lane that never jams and a bike lane wider than the car lanes beside it.`,
      body: [`At six the office towers around ${placeLink(s, "the World Finance Center")} empty onto the avenue. The skytrain glides in over the station roof, the blue express bus pulls in below it, and the green bike lane fills from end to end.`,
        `Up on the terraces the after-work coffees run long. The city says ${riders} thousand people now ride the line on a weekday, double the number five years ago.`,
        c ? quote(c, `I leave the office at six and I am home by half past. In this city that used to be a dream`) : ""] };
  },
  railCanyon(r, x) {
    const c = someone(r, (p) => p.age >= 20 && p.age < 60 && p.commute && /train/.test(p.commute.how)), mins = r.int(3, 5);
    return { pic: photoOf("railway-canyon-day"), sec: "city", kicker: "Getting around",
      head: `The railway canyon: a train every ${mins} minutes between the towers`,
      dek: `Downtown's elevated line runs straight down the avenue, above the traffic and below the spires.`,
      body: [`Seen from the skywalk, the avenue downtown looks like a canyon: the lattice tower and the stepped spire on either side, and the elevated railway running dead straight between them on its concrete viaduct.`,
        `The braced skywalk on the left carries office workers from the towers to the station without crossing a road. On a weekday morning a train passes every ${mins} minutes, and the street below stays quiet enough to hear it coming.`,
        c ? quote(c, `I take the same seat every morning, on the left, so I can watch the towers go by`) : ""] };
  },
  ribbonHotel(r, x) {
    const rooms = r.int(320, 480), fl = r.int(58, 66);
    const c = someone(r, (p) => p.age >= 24 && p.age < 55);
    return { hot: true, pic: photoOf("ribbon-hotel"), sec: "dev", kicker: "Hotels",
      head: `The Ribbon opens: a hotel with a wave up its spine`,
      dek: `${rooms} rooms over ${fl} floors, and a steel ribbon that climbs the whole height of the tower.`,
      body: [`The city's newest hotel took its first guests this week. Its steel ribbon twists up the glass spine from the lobby to the roof, and the base sweeps out like a skirt to hold the ballroom and the drop-off.`,
        `The design goes back to a pencil drawing of 2008. The ribbon is more than decoration: it carries the window-cleaning cradle on its way up and shades the west face from the afternoon sun.`,
        c ? quote(c, `From the bay it looks like it is moving. I had to stop the car the first time I saw it`) : ""] };
  },
  mangroves(r, x) {
    const s = x.S.nat; if (!s) return null;
    const birds = r.int(140, 260), y = typeof notableOf === "function" ? notableOf("yohana") : null;
    return { pic: photoOf("mangrove-birdwatch"), sec: "nature", kicker: "Rangers", at: s,
      head: `Egrets are back on the mangrove creek`,
      dek: `Rangers counted ${birds} wading birds on the morning walk, the most since the park's river was opened to the bay.`,
      body: [`The boardwalk in ${placeLink(s)} is busiest at seven, when the tide goes out and the egrets step onto the mud. Rangers lead a free walk every Saturday, binoculars included.`,
        `Since the park's river was opened through the city to the bay, the creek floods and drains twice a day again, and the mangroves have spread along both banks.`,
        y ? `“Clean water in, fish follow, birds follow the fish,” said ${esc(y.name)}, the marine biologist whose reef survey began at the river mouth. “It is that simple, and it took us twenty years.”` : ""] };
  },
  natPark(r, x) {
    const s = x.S.nat; if (!s) return null;
    return { sec: "nature", kicker: "Rangers", head: `Rare hornbill nest found in ${esc(the(s.name))}`, at: s,
      dek: `Rangers close one trail to give the chicks some peace.`,
      body: [`Rangers in ${placeLink(s)} found a hornbill nest high in a fig tree, the first in the park for a decade. The ridge trail is closed until the chicks fly.`] };
  },
};

/* ---------------- the city's famous faces ----------------
 * Each issue picks four of the prominent citizens (notables.js) and runs a story about each: what they did this
 * week, in their own words, with their portrait. Names link to their profile on the People page (#notable-<key>),
 * and a fan or a neighbour from the citizen model gets a line too ("%fan"). */
const nbLink = (n) => `<a href="#notable-${n.key}" class="cit">${esc(n.name)}</a>`;
const nbWho = (n) => `${nbLink(n)}, ${n.age}, ${esc(n.role.toLowerCase())}`;
const nbSays = (n, text) => `“${text}${/[?!.]$/.test(text) ? "" : ","}” said ${nbLink(n)}.`;
const nbPic = (n) => ({ src: `assets/people/${n.key}.webp`, caption: `${esc(n.name)}, ${esc(n.role.toLowerCase())}. ${esc(n.known)}` });
const NB_STORIES = {
  arini: (r, x, n) => ({ hot: true, sec: "dev", kicker: "Architecture", at: x.S.marina,
    head: `${esc(n.name)} unveils her next tower: “the last one I draw by hand”`,
    dek: `The architect of the twin towers shows a timber-and-glass tower for the marina, and says it will be her final building.`,
    body: [`${nbWho(n)}, showed the model of her newest tower to a packed room at ${placeLink(x.S.marina, "the World Finance Center")} yesterday: ${r.int(48, 70)} floors of glass over a timber frame, with gardens every tenth floor.`,
      nbSays(n, "I took the ferry three times to see where it would stand against the others. It has to look right from the water first"), "%fan"] }),
  kirana: (r, x, n) => ({ hot: true, sec: "culture", kicker: "Film", at: x.S.port,
    head: `${esc(n.name)} returns to the docks: ${r.pick(["Tide Line 2", "Harbour Lights", "The Pilot’s Daughter"])} starts shooting at the Seaport`,
    dek: `Fans lined the port fence at dawn to catch the city’s favourite actress on set.`,
    body: [`The cranes of ${placeLink(x.S.port)} became a film set this week as ${nbWho(n)}, began shooting her new film on the quays where Tide Line was made.`,
      nbSays(n, "The port is the best actor in the film. I only have to keep up with it"), "%fan"] }),
  dimas: (r, x, n) => ({ sec: "society", kicker: "Fashion", at: x.S.towers,
    head: `${esc(n.name)} swaps the runway for the coffee bar, for one morning only`,
    dek: `The model went back to the counter where he was discovered, and the queue reached the skywalk.`,
    body: [`${nbWho(n)}, put his old apron on at the ${placeLink(x.S.towers, "twin towers mall")} on Saturday to raise money for the city’s youth music programme. ${n0(r.int(600, 1400))} coffees later, the café had raised ${r.int(120, 380)} million rupiah.`,
      nbSays(n, "My latte art is still bad. Nobody complained, so either it got better or they are being kind"), "%fan"] }),
  bima: (r, x, n) => { const a = r.int(2, 4), b = r.int(0, a - 1);
    return { hot: true, sec: "sport", kicker: "Football", at: x.S.south,
      head: `${esc(n.name)} scores twice as Coastal City FC win ${a}–${b}`,
      dek: `The captain’s second came from thirty metres, and the stadium is still talking about it.`,
      body: [`${nbWho(n)}, captained Coastal City FC to a ${a}–${b} win last night, scoring the opener from the spot and a second from thirty metres that left the keeper standing.`,
        nbSays(n, "I saw the keeper two steps off his line and thought, why not. My coach thinks I should have passed"), "%fan"] }; },
  sekar: (r, x, n) => ({ sec: "society", kicker: "Food", at: x.S.towers,
    head: `${esc(n.name)} cooks for ${r.int(300, 600)} at the night market, at the old price`,
    dek: `The chef of the city’s most booked terrace went back to her first wok for one night.`,
    body: [`Once a week ${nbWho(n)}, cooks at the night market stall where she started. This week the queue passed ${r.int(300, 600)} people before the charcoal was hot.`,
      nbSays(n, "Grilled fish, sambal matah, rice. Same as twenty years ago. If I change it my mother will find out"), "%fan"] }),
  rangga: (r, x, n) => ({ hot: true, sec: "sport", kicker: "Motorsport", at: x.S.race,
    head: `${esc(n.name)} breaks the lap record at the Race Circuit`,
    dek: `A 1:${r.int(31, 39)}.${r.int(100, 999)} lap in testing, a week before the Coastal Grand Prix.`,
    body: [`${nbWho(n)}, lapped ${placeLink(x.S.race)} faster than anyone before in a test session yesterday, a week before he defends his home Grand Prix.`,
      nbSays(n, "The car felt light, the track was cool after the rain. And yes, I drove to the circuit at the speed limit"), "%fan"] }),
  maya: (r, x, n) => ({ sec: "city", kicker: "Television", at: x.S.marina,
    head: `${esc(n.name)} marks ${r.int(20, 22)} years of the eight o’clock news`,
    dek: `The city’s favourite anchor began as a traffic reporter in a helicopter over the toll ring.`,
    body: [`For two decades half the city has heard the day’s news from ${nbWho(n)}. Last night the Coastal One studio at ${placeLink(x.S.marina, "the World Finance Center")} surprised her with a cake shaped like the old traffic helicopter.`,
      nbSays(n, "I used to read the jams from the sky. Now I read everything else. The jams are still the most popular part"), "%fan"] }),
  laksmana: (r, x, n) => ({ hot: true, sec: "city", kicker: "City Hall",
    head: `Mayor ${esc(n.name.split(" ").pop())} rides the first bus on the new express line`,
    dek: `The line runs from the suburbs to downtown on the toll ring every six minutes; the mayor has taken the bus to work ${n0(r.int(2400, 3200))} times.`,
    body: [`${nbWho(n)}, rode the first bus on the new express line this morning, as he has ridden to City Hall every working day since he was elected.`,
      nbSays(n, "If the bus is late, I am late, and everybody knows it. That is the best quality control there is"), "%fan"] }),
  putri: (r, x, n) => ({ hot: true, dusk: true, sec: "culture", kicker: "Music", at: x.S.theme,
    head: `${esc(n.name)} sells out the Theme Park amphitheatre in ${r.int(3, 9)} minutes`,
    dek: `${n0(r.int(14, 22) * 1000)} tickets for the singer’s homecoming show, and a new song written on the bus.`,
    body: [`Tickets for ${nbWho(n)}, at ${placeLink(x.S.theme)} went in minutes. She will play Lampu Pelabuhan last, as always, and a new song she says she wrote on the number ${r.int(4, 19)} bus.`,
      nbSays(n, "Every song I like, I wrote on the bus home. I should buy the bus company a present"), "%fan"] }),
  hendra: (r, x, n) => ({ sec: "business", kicker: "Tech", at: x.S.marina,
    head: `Tumpang passes ${r.int(5, 8) * 100},000 daily trips; ${esc(n.name)} adds the ferry`,
    dek: `One tap now covers the buses, the bikes and the bay ferry.`,
    body: [`${nbWho(n)}, says his app Tumpang now carries more than half a million trips a day, and from Monday it pays for the bay ferry to ${placeLink(x.S.marina, "the World Finance Center")} too.`,
      nbSays(n, "I wrote the first version because I missed my bus three nights running. I still check the app before I leave the office"), "%fan"] }),
  ratna: (r, x, n) => ({ sec: "society", kicker: "Health",
    head: `${esc(n.name)} opens the city’s first children’s heart unit`,
    dek: `${r.int(18, 32)} beds, two theatres, and a playroom with a view of the bay.`,
    body: [`${nbWho(n)}, opened a children’s heart unit at Coastal General Hospital yesterday. Until now, families had to fly out of the city for the surgery.`,
      nbSays(n, "No family should have to pack a suitcase to save their child’s heart. Now they can take the bus"), "%fan"] }),
  yusuf: (r, x, n) => ({ sec: "business", kicker: "The port", at: x.S.port,
    head: `${esc(n.name)} brings in his ${n0(r.int(3000, 4200))}th ship past the lighthouse`,
    dek: `The harbour pilot climbs a rope ladder at sea, in any weather, to steer the giants into port.`,
    body: [`At four this morning ${nbWho(n)}, climbed aboard a container ship outside the breakwater and steered her past ${placeLink(x.S.light, "the lighthouse")} into ${placeLink(x.S.port)}.`,
      nbSays(n, "My father fished where the container quay is now. He would laugh to see the size of the boats I drive"), "%fan"] }),
  nadia: (r, x, n) => ({ hot: true, sec: "sport", kicker: "Swimming", at: x.S.res,
    head: `${esc(n.name)} breaks the national record at the Reservoir pool`,
    dek: `The Olympic silver medallist went ${r.int(1, 3)} tenths faster than her best, on a Tuesday morning.`,
    body: [`${nbWho(n)}, swam the 200 m butterfly in a national record time at the aquatic centre by ${placeLink(x.S.res)}, in an ordinary training session.`,
      nbSays(n, "Four hundredths. I think about those four hundredths every morning. Today I found a few more"), "%fan"] }),
  teguh: (r, x, n) => ({ sec: "society", kicker: "Food",
    head: `Pak Teguh’s satay: ${r.int(45, 46)} years, same corner, same price for students`,
    dek: `The night market’s most famous grill has never taken a day off for rain.`,
    body: [`${nbWho(n)}, lit his charcoal at five, as he has for more than four decades. By seven the queue for his satay was longer than the market.`,
      nbSays(n, "People ask for the recipe. I tell them: peanuts, patience and forty-five years. They don’t like that answer"), "%fan"] }),
  citra: (r, x, n) => ({ sec: "culture", kicker: "Art",
    head: `${esc(n.name)} paints the last mangrove on the toll ring pillars`,
    dek: `${n0(r.int(380, 460))} pillars, four thousand litres of paint, two years: the grey columns are a forest now.`,
    body: [`${nbWho(n)}, finished the final pillar of her mangrove mural under the Inner Toll Ring yesterday, watched by a crowd on the footpath below.`,
      nbSays(n, "Drivers up top never see it. It is for the people walking underneath. They deserve the forest more"), "%fan"] }),
  arif: (r, x, n) => ({ sec: "business", kicker: "Aviation", at: x.S.air,
    head: `Captain ${esc(n.name.split(" ").pop())} flies Coastal Air’s new long-haul jet home`,
    dek: `The chief pilot waved to the crowd on the airport bridge on the way in.`,
    body: [`${nbWho(n)}, landed Coastal Air’s first long-haul jet at ${placeLink(x.S.air)} this morning after a ${r.int(11, 14)}-hour delivery flight.`,
      nbSays(n, "From up there the city looks like a model. Then you smell the satay at the gate and you know you are home"), "%fan"] }),
  mei: (r, x, n) => ({ dusk: true, sec: "business", kicker: "Hotels", at: x.S.marina,
    head: `${esc(n.name)}’s Grand Harbour hosts ${r.int(9, 16)} weddings in one weekend`,
    dek: `The marble lobby at the foot of the World Finance Center is the city’s favourite place to say yes.`,
    body: [`${nbWho(n)}, says the Grand Harbour hosted more weddings between Friday and Sunday than ever before, at the hotel on ${placeLink(x.S.marina, "the marina")}.`,
      nbSays(n, "Every couple wants the photo on the staircase. We now schedule the staircase like a runway"), "%fan"] }),
  rahul: (r, x, n) => ({ sec: "culture", kicker: "Comedy", at: x.S.theme,
    head: `${esc(n.name)} adds a fourth night of Mixed Rice; it sells out by lunch`,
    dek: `The comedian’s show about growing up between three kitchens is the most quoted hour in the city.`,
    body: [`${nbWho(n)}, added a fourth night at ${placeLink(x.S.theme, "the Theme Park amphitheatre")} after three sold out. The fourth went before noon.`,
      nbSays(n, "My mother asked if the fourth night pays more. I said no, Mum, it is the same show. She said then why do it"), "%fan"] }),
  yohana: (r, x, n) => ({ sec: "nature", kicker: "The bay", at: x.S.light,
    head: `${esc(n.name)} finds ${r.int(14, 30)} new coral colonies on the breakwater`,
    dek: `The marine park in the outer bay is working, her survey says.`,
    body: [`Diving off the breakwater past ${placeLink(x.S.light, "the lighthouse")}, ${nbWho(n)}, counted young coral colonies that were not there last year.`,
      nbSays(n, "The city looks at the water and sees a view. I see neighbours moving in"), "%fan"] }),
  omar: (r, x, n) => ({ sec: "culture", kicker: "Books",
    head: `Assegaf Books turns ${r.int(88, 96)}, and ${esc(n.name)} still lets anyone read anything`,
    dek: `The city’s oldest bookshop marks its birthday with a reading that ran past midnight.`,
    body: [`${nbWho(n)}, opened his grandfather’s bookshop at nine as usual, and closed it after midnight when the last reader finished the last poem of the birthday reading.`,
      nbSays(n, "I do not sell books. I lend people a chair, and the books do the selling"), "%fan"] }),
  sophie: (r, x, n) => ({ dusk: true, sec: "culture", kicker: "Music", at: x.S.central,
    head: `${n0(r.int(12, 24) * 1000)} on the lawns as ${esc(n.name)} pairs Sibelius with gamelan`,
    dek: `The Coastal Philharmonic’s free open-air night filled the park.`,
    body: [`${nbWho(n)}, conducted the Coastal Philharmonic and a gamelan ensemble side by side in ${placeLink(x.S.central, "the park")} last night, in front of thousands on blankets.`,
      nbSays(n, "An orchestra is a hundred people agreeing to listen to each other. Tonight the whole park did"), "%fan"] }),
  kenji: (r, x, n) => ({ sec: "city", kicker: "Bridges", at: x.S.bb || x.S.hb,
    head: `${esc(n.name)} climbs the Bay Bridge towers for their birthday inspection`,
    dek: `The retired engineer still keeps his white helmet by the door.`,
    body: [`${nbWho(n)}, joined the inspection team on ${placeLink(x.S.bb || x.S.hb, "the Bay Bridge")} this week, ${r.int(10, 15)} years after his towers first carried traffic.`,
      nbSays(n, "A bridge is a promise that two sides will keep talking. I like to check the promise is still being kept"), "%fan"] }),
  amara: (r, x, n) => ({ sec: "business", kicker: "Fashion", at: x.S.towers,
    head: `${esc(n.name)} shows her batik-and-Ankara collection on the skywalk`,
    dek: `The runway ran between the twin towers, high above the avenue.`,
    body: [`${nbWho(n)}, turned the glass skywalk at the ${placeLink(x.S.towers, "twin towers")} into a runway for her new Okafor & Sons collection, mixing Lagos wax prints with hand-drawn batik.`,
      nbSays(n, "Lagos taught me colour. This city taught me patience. Batik needs both"), "%fan"] }),
  damar: (r, x, n) => ({ sec: "business", kicker: "Arus Motors", at: x.S.port,
    head: `${esc(n.name)}: from his father’s repair shop to the city’s own car brand`,
    dek: `The founder of Arus Motors was born by the Seaport. Now he builds cars four streets from where he grew up.`,
    body: [`${nbWho(n)}, still keeps the spanner his father gave him on his desk at the Arus plant by ${placeLink(x.S.port)}. He sketched cars in his school books, worked abroad for fifteen years, then came home to build the Teluk, the Ombak and the Tanjung.`,
      nbSays(n, "I drew these cars at a school desk in this city. It felt wrong to build them anywhere else"), "%fan"] }),
  wayan: (r, x, n) => ({ sec: "sport", kicker: "Surfing", at: x.S.light,
    head: `${esc(n.name)} wins at home on the reef break past the lighthouse`,
    dek: `A ${r.int(2, 3)}-metre swell, a perfect ten, and a beach full of his swimming students.`,
    body: [`${nbWho(n)}, won the Coastal Open on the reef break past ${placeLink(x.S.light, "the lighthouse")}, with a perfect ten in the final.`,
      nbSays(n, "The sea is the same for everybody. Today it was kind to me. Tomorrow I am back on the lifeguard tower"), "%fan"] }),
};
// a fan, a neighbour or a colleague who saw it
function nbFan(r, n) {
  const c = someone(r, (p) => p.age >= 14);
  if (!c) return "";
  const first = n.name.replace(/^(Dr|Captain|Pak) /, "").split(" ")[0];
  const lines = [`I have followed ${first} for years. Seeing it in person, I had goosebumps`, `My whole street was talking about it this morning`,
    `${first} is one of us. That is why the city loves them`, `I took my kids. They will remember it longer than I will`, `We waited two hours. Worth every minute`];
  return quote(c, r.pick(lines));
}
function notableStories(key, x) {
  if (typeof NOTABLES === "undefined") return [];
  const order = rngOf("faces " + key).shuffle(NOTABLES), featured = new Set(order.slice(0, 4).map((n) => n.key));
  return order.map((n) => {
    const fn = NB_STORIES[n.key]; if (!fn) return null;
    const sr = rngOf(key + " nb " + n.key);
    let s = null;
    try { s = fn(sr, x, n); } catch (e) { console.warn("notable story", n.key, e); }
    if (!s) return null;
    return { id: `${key}-nb-${n.key}`, nb: n, featured: featured.has(n.key), pic: nbPic(n), ...s, body: s.body.map((p) => (p === "%fan" ? nbFan(sr, n) : p)).filter(Boolean) };
  }).filter(Boolean);
}

/* ---------------- Arus Motors, the city's own car brand ----------------
 * Founded by Damar Wicaksono (notables.js), plant by the Seaport. Three cars from Riza's sketches, each photographed
 * from the front, side and back (web/assets/news/arus-*.webp). The brand launched in the paper of ARUS_LAUNCH and
 * runs a story every day from then: the launch first, then one car, the plant or the sales race in turn. A story's
 * `gallery` shows under its photo on the article page. */
const ARUS_LAUNCH = "2026-12-04";
const ARUS_CARS = {
  teluk: { name: "Teluk", kind: "sedan", word: "bay", views: ["front", "side", "rear"], price: [389, 459] },
  ombak: { name: "Ombak", kind: "coupé", word: "wave", views: ["front", "side", "rear"], price: [729, 849] },
  tanjung: { name: "Tanjung", kind: "electric SUV", word: "cape", views: ["front", "side", "rear"], price: [529, 619] },
};
const arusSrc = (k, v) => `assets/news/arus-${k === "teluk" ? "sedan" : k === "ombak" ? "coupe" : "suv"}-${v}.webp`;
const arusGallery = (k) => ARUS_CARS[k].views.map((v) => ({ src: arusSrc(k, v), caption: `The Arus ${ARUS_CARS[k].name}, ${v === "rear" ? "from behind" : v === "side" ? "in profile" : "from the front"}.` }));
function arusStory(key, x, r) {
  if (key < ARUS_LAUNCH) return null;
  const d = typeof notableOf === "function" ? notableOf("damar") : null;
  const D = d ? nbLink(d) : "Damar Wicaksono", Dw = d ? nbWho(d) : "Damar Wicaksono, the founder";
  const port = x.S.port, plant = port ? placeLink(port, "the plant by the Seaport") : "the plant by the port";
  const day = Math.round((new Date(key + "T12:00:00") - new Date(ARUS_LAUNCH + "T12:00:00")) / 864e5);
  const fan = () => { const c = someone(r, (p) => p.age >= 20 && p.age < 70); return c ? quote(c, r.pick(["I have waited my whole life to buy a car made in my own city", "My father fixed motorbikes for Damar’s father. Now look", "I test drove it twice. My wife says the third time I have to buy it", "It looks like nothing else on the toll ring"])) : ""; };
  const base = { sec: "business", kicker: "Arus Motors", at: port, arus: true };
  if (day === 0) return { ...base, hot: true, kicker: "Made here",
    pic: { src: arusSrc("ombak", "front"), caption: "The Arus Ombak coupé, one of the three cars Arus Motors showed at its plant by the Seaport." },
    head: "Arus Motors: the city builds its own cars",
    dek: "A local brand unveils three models at once, a sedan, a coupé and an electric SUV, all built at the port.",
    gallery: [["assets/news/arus-lineup.webp", "The first three: Teluk, Ombak and Tanjung."], [arusSrc("teluk", "front"), "The Teluk sedan."], [arusSrc("tanjung", "front"), "The electric Tanjung SUV."]].map(([src, caption]) => ({ src, caption })),
    body: [`The city has its own car brand. Arus Motors, founded by ${Dw}, born and raised by the Seaport, showed its first three cars yesterday to a crowd that filled the plant yard: the Teluk sedan, the low Ombak coupé and the electric Tanjung SUV.`,
      `Every model is named after the coast: teluk is the bay, ombak the wave, tanjung the cape. All three are built at ${plant}, where ${n0(r.int(1800, 2600))} people will work by next year.`,
      d ? nbSays(d, "I drew these cars at a school desk in this city. It felt wrong to build them anywhere else") : "", fan(),
      `Orders open on Monday. The Teluk starts at ${r.int(389, 429)} million rupiah, the Tanjung at ${r.int(529, 569)} million and the Ombak at ${r.int(729, 779)} million.`] };
  const turn = ["teluk", "ombak", "tanjung", "plant", "sales"][(day - 1) % 5];
  if (ARUS_CARS[turn]) {
    const c = ARUS_CARS[turn], view = r.pick(["front", "side", "rear"]);
    const head = { teluk: `Road test: the Arus Teluk, a family sedan that drives like it was made for these streets`,
      ombak: `The Arus Ombak coupé: ${r.int(0, 1) ? "first drive on the coast road" : "the wave you can drive"}`,
      tanjung: `The electric Tanjung SUV goes on sale, and ${n0(r.int(4, 9) * 1000)} people have already ordered one` }[turn];
    const dek = { teluk: "Quiet on the toll ring, easy in the lanes, and room for three generations.",
      ombak: "Long bonnet, short tail, the city’s skyline in every reflection.",
      tanjung: `Two-tone, high and silent; ${r.int(480, 560)} km on a charge.` }[turn];
    const lines = { teluk: `We drove the Teluk from the suburbs to the World Finance Center in the morning rush. It is soft over the speed bumps, quiet at toll ring speed, and its rear seats fit three adults and a grandmother’s shopping.`,
      ombak: `The Ombak is the car Arus wants you to look at: a long bonnet, a body that swells over the rear wheels and a tail cut off clean. On the coast road at dawn it is loud enough to make you smile and quiet enough to keep the neighbours friendly.`,
      tanjung: `The Tanjung is the one the city is buying: an electric SUV with a black roof, wheels like turbine blades and a charging map that already covers every toll ring interchange.` }[turn];
    return { ...base, hot: turn !== "teluk", kicker: `Arus ${c.name}`, pic: { src: arusSrc(turn, view), caption: `The Arus ${c.name} ${c.kind}.` },
      head, dek, gallery: arusGallery(turn),
      body: [lines, `The ${c.name}, named after the ${c.word}, costs from ${r.int(c.price[0], c.price[1])} million rupiah and is built at ${plant}.`,
        d ? nbSays(d, r.pick(["We test every car on these roads first. If it works in the evening rush here, it works anywhere", "I wanted a car that looks like it belongs on our coast", "My father taught me to listen to an engine. I still drive every car before it leaves the plant"])) : "", fan()] };
  }
  if (turn === "plant") return { ...base, kicker: "Industry", pic: { src: "assets/news/arus-lineup.webp", caption: "The Teluk, Ombak and Tanjung, built at the Arus plant by the Seaport." },
    head: `Arus Motors adds a night shift: ${n0(r.int(140, 260))} cars a day leave the plant by the port`,
    dek: `${n0(r.int(600, 900))} new jobs, most of them for people from the port districts.`,
    body: [`The Arus plant by the Seaport will run around the clock from next month. ${Dw}, says demand for the Tanjung SUV is twice what the brand planned for.`,
      d ? nbSays(d, "My father’s shop was four streets from here. Half the people on the night shift grew up on those streets") : "", fan()] };
  return { ...base, kicker: "Car sales", pic: { src: arusSrc("tanjung", "rear"), caption: "The Arus Tanjung, the city’s best-selling new car this month." },
    head: `The city’s best-selling car this month is made in the city`,
    dek: `The Arus Tanjung outsold every imported SUV; the Teluk is third among sedans.`,
    body: [`Registration figures show the electric Tanjung was the most registered new car in the city last month, ${n0(r.int(1100, 1900))} in all, ahead of every import.`,
      d ? nbSays(d, "People here want to drive something that was made here. I understand them, because I am one of them") : "", fan()] };
}

/* development news from the real drawings */
function devStories(x) {
  const out = [];
  for (const s of city.spots || []) {
    const last = (s.log || []).slice(-1)[0];
    if (last) out.push({ key: "log-" + s.id, date: last.date, story: { sec: "dev", kicker: CAT_NAME[s.cat] || "Development", at: s,
      head: `${esc(s.name)}: ${esc(last.text.length > 70 ? last.text.slice(0, 68) + "…" : last.text)}`,
      dek: `${STAGE_NAME[s.status] || ""} · latest from the planning office.`,
      body: [`${placeLink(s, cap(the(s.name)))}: ${esc(last.text)}`, s.desc ? esc(s.desc) : "", s.year ? `The project dates back to ${esc(s.year)}.` : ""] } });
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

/* ---------------- the issue ---------------- */
function issue(d) {
  const key = iso(d), r = rngOf("issue " + key), x = context(d);
  const made = [];
  // each day's paper runs the city's stories in a different order (and leaves a few out)
  for (const [k, fn] of r.shuffle(Object.entries(STORIES)).slice(0, 22)) {
    const sr = rngOf(key + " " + k);
    let s = null;
    try { s = fn(sr, x); } catch (e) { console.warn("story", k, e); }
    if (s) made.push({ id: `${key}-${k}`, ...s, body: s.body.filter(Boolean) });
  }
  // the famous faces of the day, spread through the paper (one of them near the top)
  const faces = notableStories(key, x), extra = faces.filter((s) => !s.featured);
  faces.filter((s) => s.featured).forEach((s, i) => made.splice(i === 0 ? r.int(0, 2) : r.int(0, made.length), 0, s));
  // Arus Motors, the city's car brand: in every paper from its launch, the launch day as the lead
  let ar = null;
  try { ar = arusStory(key, x, rngOf(key + " arus")); } catch (e) { console.warn("arus", e); }
  if (ar) made.splice(key === ARUS_LAUNCH ? 0 : r.int(1, 3), 0, { id: `${key}-arus`, ...ar, body: ar.body.filter(Boolean) });
  const own = (city.news || []).filter((n) => n.date === key).map((n) => ({ id: `${key}-u${n.id}`, own: n, sec: n.sec || "city", kicker: "Our reporter", head: esc(n.head), dek: "", body: esc(n.body).split(/\n{2,}/).map((p) => p.replace(/\n/g, "<br>")) }));
  const dev = devStories(x).map((s) => ({ id: `${key}-${s.key}`, ...s.story, body: s.story.body.filter(Boolean) }));
  const hot = made.filter((s) => s.hot);
  const lead = own[0] || (key === ARUS_LAUNCH && made.find((s) => s.arus)) || hot[0] || made[0];
  const rest = made.filter((s) => s !== lead);
  const seconds = rest.filter((s) => s.hot).slice(0, 2);
  const others = rest.filter((s) => !seconds.includes(s));
  return { key, x, lead, seconds, others, own: own.slice(1), dev, all: [...own, ...made, ...dev, ...extra], weather: weather(d) };
}

/* ---------------- weather ----------------
 * Each day's weather is seeded by its date (so the forecast for tomorrow is what tomorrow's paper will say), and each
 * hour follows a tropical day: coolest at six, hottest at two, rain most likely in the afternoon. The live traffic
 * (traffic.js) asks weatherAt(hour) whether it is raining now. */
function weather(d) {
  const r = rngOf("weather " + iso(d)), wet = [10, 11, 0, 1, 2].includes(d.getMonth());
  const kind = r.weighted(wet ? [["Showers", 4], ["Thunderstorms", 3], ["Cloudy", 2], ["Sunny spells", 2]] : [["Sunny", 5], ["Hazy sun", 3], ["Cloudy", 2], ["Showers", 1]]);
  return { kind, hi: r.int(30, 34), lo: r.int(24, 27), sea: r.pick(["calm", "slight", "moderate"]), wind: r.int(6, 22) };
}
const RAIN_BASE = { Sunny: 0.04, "Hazy sun": 0.06, Cloudy: 0.16, "Sunny spells": 0.2, Showers: 0.42, Thunderstorms: 0.48 };
function hourWeather(d, h) {
  const w = weather(d);
  const prof = h >= 13 && h <= 19 ? 1.55 : h >= 20 || h <= 2 ? 0.75 : 0.55;
  const chance = Math.min(0.92, RAIN_BASE[w.kind] * prof);
  const rain = rngOf(`rain ${iso(d)} ${h}`)() < chance * 0.85;
  const storm = rain && w.kind === "Thunderstorms" && h >= 13 && h <= 20;
  const shape = h >= 6 && h <= 14 ? (1 - Math.cos((Math.PI * (h - 6)) / 8)) / 2 : Math.pow((1 + Math.cos((Math.PI * (((h + 24 - 14) % 24))) / 16)) / 2, 1.6); // evenings cool fast
  const temp = w.lo + (w.hi - w.lo) * shape - (rain ? 2 : 0);
  const night = h < 6 || h >= 18;
  const sky = storm ? "Thunderstorm" : rain ? "Rain" : w.kind === "Cloudy" ? "Cloudy" : night ? (w.kind === "Sunny" ? "Clear" : "Partly cloudy") : w.kind === "Showers" || w.kind === "Thunderstorms" ? "Sunny spells" : w.kind;
  return { h, temp, chance, rain, storm, sky, night };
}
const wibDate = () => { const n = new Date(Date.now() + 7 * 3600e3); return { d: new Date(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), 12), h: n.getUTCHours(), m: n.getUTCMinutes() }; };
function weatherAt(h) { return hourWeather(wibDate().d, h); }
const WX_ICON = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  cloud: '<path d="M7 18.5h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.2A3.4 3.4 0 0 0 7 18.5z"/>',
  part: '<path d="M8.5 3.5v1.6M3.6 8.4h1.6M5 5l1.1 1.1M12 5l-1.1 1.1"/><path d="M5.6 11a3.3 3.3 0 1 1 6-2.6"/><path d="M9 19.5h8.5a3.5 3.5 0 0 0 .3-7 4.7 4.7 0 0 0-9 1A3 3 0 0 0 9 19.5z"/>',
  rain: '<path d="M7 14.5h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.2A3.4 3.4 0 0 0 7 14.5z"/><path d="M8 17.5l-1 3M12 17.5l-1 3M16 17.5l-1 3"/>',
  storm: '<path d="M7 14.5h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.2A3.4 3.4 0 0 0 7 14.5z"/><path d="M12.5 15l-2 3.5h3l-2 3.5"/>',
  haze: '<circle cx="12" cy="10" r="3.6"/><path d="M4 16h16M6 19.5h12M12 2.5v2M4.5 10h2M17.5 10h2"/>',
};
const wxIcon = (sky, night) => {
  const k = { Thunderstorm: "storm", Thunderstorms: "storm", Rain: "rain", Showers: "rain", Cloudy: "cloud", "Sunny spells": "part", "Partly cloudy": "part", "Hazy sun": "haze", Clear: "moon", Sunny: night ? "moon" : "sun" }[sky] || "sun";
  return `<svg class="wx-ic" viewBox="0 0 24 24" aria-hidden="true">${WX_ICON[k]}</svg>`;
};
/* the forecast: now, the next hours, the next five days (today's paper only) */
function forecastBox(P) {
  const { d, h, m } = wibDate();
  const now = hourWeather(d, h), nxt = hourWeather(d, (h + 1) % 24), w = weather(d);
  const temp = now.temp + (nxt.temp - now.temp) * (m / 60);
  const hours = Array.from({ length: 8 }, (_, k) => { const t = h + 1 + k; const dd = new Date(d.getTime() + Math.floor(t / 24) * 864e5); return hourWeather(dd, t % 24); });
  // when is it going to rain?
  const wet = hours.find((x) => x.rain);
  const line = now.rain ? `${now.storm ? "Thunderstorm" : "Rain"} over the city now${hours[0].rain ? ", easing later" : ", clearing within the hour"}.`
    : wet ? `${wet.storm ? "Thunderstorms" : "Rain"} likely from ${String(wet.h).padStart(2, "0")}:00. Take an umbrella.` : `Dry for the next eight hours.`;
  const days = Array.from({ length: 5 }, (_, k) => { const dd = new Date(d.getTime() + (k + 1) * 864e5), x = weather(dd);
    return { dd, x, ch: Math.round(Math.max(...[9, 12, 15, 18].map((hh) => hourWeather(dd, hh).chance)) * 100) }; });
  const lo = Math.min(w.lo, ...days.map((x) => x.x.lo)) - 1, hi = Math.max(w.hi, ...days.map((x) => x.x.hi)) + 1;
  const pc = (v) => (((v - lo) / (hi - lo)) * 100).toFixed(1);
  return `<div class="np-wx">
    <div class="np-label">Weather</div>
    <div class="np-wx-now">${wxIcon(now.sky, now.night)}<b>${Math.round(temp)}°</b><span><strong>${esc(now.sky)}</strong>${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} WIB · today ${w.lo}° to ${w.hi}°<br>Wind ${w.wind} km/h · sea ${w.sea}</span></div>
    <p class="np-wx-line">${line}</p>
    <div class="np-wx-hours">${hours.map((x) => `<div><small>${String(x.h).padStart(2, "0")}</small>${wxIcon(x.sky, x.night)}<b>${Math.round(x.temp)}°</b><i class="bar"><em style="height:${Math.round(x.chance * 100)}%"></em></i><small>${Math.round(x.chance * 100)}%</small></div>`).join("")}</div>
    <div class="np-wx-days">${days.map(({ dd, x, ch }) => `<div><span>${DAYS[dd.getDay()].slice(0, 3)}</span>${wxIcon(x.kind)}<span class="np-wx-k">${esc(x.kind === "Thunderstorms" ? "Storms" : x.kind)}</span><small>${x.lo}°</small><i class="rng"><em style="left:${pc(x.lo)}%;right:${(100 - pc(x.hi)).toFixed(1)}%"></em></i><small>${x.hi}°</small><small class="np-wx-ch">${ch}%</small></div>`).join("")}</div>
  </div>`;
}

/* ---------------- render ----------------
 * Layout after the newspaper sites Riza likes: masthead between two dark boxes, a dateline, a row of sections,
 * a big lead (headline, pull quote, byline) beside its picture and a dark photo feature, a strip of five,
 * then "Right now" (numbered), photo stories, a carousel of the renders, a sidebar of top news, and the market. */
const STAFF = (() => { const r = rngOf("chronicle staff"); return Array.from({ length: 9 }, () => `${r.pick(r() < 0.5 ? GIVEN.f : GIVEN.m)} ${r.pick(FAMILY)}`); })();
const byline = (s) => (s.own ? "Our reporter" : STAFF[hashStr(String(s.id).slice(11) || s.sec) % STAFF.length]);
const initials = (n) => n.split(" ").map((w) => w[0]).join("").slice(0, 2);
const shortDate = (d) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
// where a story happens: its place, else the home of the first citizen it quotes
function locOf(s) {
  if (s.at) return { x: s.at.x, y: s.at.y };
  if (s.loc) return s.loc;
  const m = s.body.join(" ").match(/#citizen-([^"]+)"/);
  const c = m && citizen(decodeURIComponent(m[1]));
  return c ? { x: c.block.x, y: c.block.y } : null;
}
// a picture for any story: its own photo, else the satellite view cropped around where it happens
function pic(s, aspect = 0.75, k = 6) {
  const ph = photoFor(s);
  if (ph) return `<img src="${esc(ph.src)}" alt="" loading="lazy" style="aspect-ratio:${1 / aspect}">`;
  const l = locOf(s) || { x: 0.5 + ((hashStr(s.id) % 40) - 20) / 100, y: 0.5 };
  const iw = 0.75; // satellite.webp is 4:3
  const clamp = (v) => Math.max(0, Math.min(100, v * 100));
  const px = clamp((l.x * k - 0.5) / (k - 1)), py = clamp((l.y * k * iw - aspect / 2) / (k * iw - aspect));
  return `<span class="np-sat" style="aspect-ratio:${1 / aspect};background-size:${k * 100}% auto;background-position:${px.toFixed(1)}% ${py.toFixed(1)}%"></span>`;
}
const pullQuote = (s) => { const m = s.body.join(" ").replace(/<[^>]+>/g, "").match(/“([^”]{20,140}?)[,.]?”/); return m ? m[1] : ""; };
const by = (s, P, avatar) => `<div class="np-by">${avatar ? `<i class="np-av">${initials(byline(s))}</i>` : ""}<span><b>${esc(byline(s))}</b><small>${shortDate(issueDate)}</small></span></div>`;
const kick = (s) => `<div class="np-kicker">${esc(SEC[s.sec] || "")}${s.kicker && s.kicker !== SEC[s.sec] ? ` <span>|</span> ${esc(s.kicker)}` : ""}</div>`;
const plain = (h) => String(h).replace(/<[^>]+>/g, "");
const link = (s, inner) => `<a href="#story-${s.id}">${inner}</a>`;

/* the Coastal Exchange: indices follow a seeded random walk from 1 January, so each day continues the last */
const INDICES = [["CCX 100", 11780, 0.009], ["Port & Logistics", 2140, 0.012], ["Property", 865, 0.014], ["Finance", 4310, 0.010], ["Leisure", 1525, 0.016]];
function market(d) {
  const start = new Date(d.getFullYear(), 0, 1), days = Math.round((d - start) / 864e5);
  return INDICES.map(([name, base, vol]) => {
    let v = base; const series = [];
    for (let i = 0; i <= days; i++) {
      const r = rngOf(`mkt ${name} ${d.getFullYear()} ${i}`);
      v *= 1 + (r() + r() + r() - 1.5) * vol + 0.0004;
      if (i > days - 30) series.push(v);
    }
    const prev = series[series.length - 2] || v;
    return { name, v, ch: v - prev, pct: ((v - prev) / prev) * 100, series, hi: v * 1.004, lo: Math.min(v, prev) * 0.997, open: prev };
  });
}
const num = (v, dp = 2) => v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });

function renderFront(h) {
  const root = $("#front");
  if (!root) return;
  setTimeout(() => { if (typeof trafficMount === "function") trafficMount(); }, 0); // start or stop the live traffic panel
  let story = null, section = null;
  if (h && h.startsWith("story-")) {
    const id = h.slice(6), d = new Date(id.slice(0, 10) + "T12:00:00");
    if (!isNaN(d)) issueDate = d;
    story = id;
  }
  if (h && h.startsWith("section-")) section = h.slice(8);
  if (!issueDate) issueDate = new Date();
  const d = issueDate, P = issue(d), name = city.name || "Coastal City";
  const isToday = iso(d) === iso(new Date());
  const mk = market(d), ccx = mk[0];
  const ft = P.all.find((s) => s.id.endsWith("-futsal"));
  const score = ft ? plain(ft.head).replace(/ in the district league final/, "") : "";
  const up = (v) => (v >= 0 ? "up" : "down");
  const head = `<header class="np-mast">
      <div class="np-box"><small>Weather</small><b>${P.weather.hi}°</b><span>${P.weather.kind} · low ${P.weather.lo}°</span></div>
      <div class="np-center">
        <h1 class="np-title"><a href="#front">The ${esc(name)} Chronicle</a></h1>
        <div class="np-dateline">
          <span>${longDate(d)}</span>
          <span class="np-days"><button data-np="prev" title="Previous issue">‹</button>${isToday ? `Today’s paper · No. ${dayOfYear(d)}` : `<button class="linkish" data-np="today">Back to today</button>`}<button data-np="next" ${isToday ? "disabled" : ""} title="Next issue">›</button></span>
          ${score ? `<span>${score}</span>` : ""}
          <span>Sea ${P.weather.sea}</span>
          <span>CCX <em class="${up(ccx.pct)}">${ccx.pct >= 0 ? "+" : ""}${ccx.pct.toFixed(2)}%</em></span>
        </div>
      </div>
      <div class="np-box"><small>Coastal Exchange</small><b>${num(ccx.v, 0)}</b><span class="${up(ccx.pct)}">${ccx.ch >= 0 ? "▲" : "▼"} ${num(Math.abs(ccx.ch))} today</span></div>
    </header>
    <nav class="np-nav">${Object.entries(NAV).map(([k, v]) => `<a href="#section-${k}" class="${section === k ? "on" : ""}">${v[0]}</a>`).join("")}</nav>`;
  if (story) {
    const s = P.all.find((k) => k.id === story);
    root.innerHTML = head + (s ? articleView(s, P) : `<p class="np-empty">That story is not in this issue. <a href="#front">Back to the headlines</a></p>`);
    return;
  }
  if (section) { root.innerHTML = head + sectionView(section, P); return; }

  // place the stories: the lead, a dark photo feature, then the rest in order
  const pool = [...P.own.slice(0, 0), ...P.seconds, ...P.others];
  const take = (n, f) => { const out = []; for (let i = 0; i < pool.length && out.length < n; i++) if (!f || f(pool[i])) out.push(...pool.splice(i--, 1)); return out; };
  const lead = P.lead;
  const [feature] = take(1, (s) => s.hot && photoFor(s)).concat(take(1, (s) => s.hot)).concat(take(1));
  const strip = take(5);
  const now = take(5);
  const grid = take(4);
  const rest = pool;
  const ph = photo(lead, P), q = pullQuote(lead);
  const fph = feature ? photo(feature, P) : null;
  root.innerHTML = head + `
    <section class="np-hero">
      <article class="np-lead">
        <figure class="np-lead-pic np-cover" title="Paste or drop a photo here to change the cover">${link(lead, `<img src="${esc(ph.src)}" alt="">`)}</figure>
        <div class="np-lead-text">
          ${kick(lead)}
          <h2 class="np-lead-head">${link(lead, lead.head)}</h2>
          <div class="np-lead-cols">
            <p class="np-lead-dek">${lead.dek || plain(lead.body[0] || "")}</p>
            ${q ? `<blockquote class="np-pq">${esc(q)}</blockquote>` : ""}
          </div>
          ${by(lead, P, true)}
        </div>
      </article>
      ${feature ? `<article class="np-feature" style="background-image:url('${esc(fph.src)}')">
        <div class="np-feature-in">${kick(feature)}<h2>${link(feature, feature.head)}</h2><p>${feature.dek || ""}</p>${by(feature, P, true)}</div>
      </article>` : ""}
    </section>
    <section class="np-strip5">${strip.map((s) => `<article>${link(s, pic(s, 0.75, 7))}<div><div class="np-kicker">${esc(SEC[s.sec] || "")}</div><h3>${link(s, s.head)}</h3></div></article>`).join("")}</section>
    ${typeof trafficPanel === "function" && isToday ? trafficPanel() : ""}
    <section class="np-body">
      <div class="np-now">
        <div class="np-label">Right now</div>
        ${now.map((s, i) => `<article class="np-now-item">${link(s, pic(s, 0.62, 7))}<h4>${link(s, plain(s.head))}</h4></article>`).join("")}
      </div>
      <div class="np-main">
        <div class="np-grid2">${grid.slice(0, 2).map(gridCard).join("")}</div>
        ${carousel()}
        <div class="np-grid2">${grid.slice(2, 4).map(gridCard).join("")}</div>
        ${marketBox(mk)}
      </div>
      <aside class="np-aside">
        ${facesToday(P)}
        ${isToday ? forecastBox(P) : ""}
        <div class="np-label">Top news</div>
        ${[...P.dev.slice(0, 1), ...rest.slice(0, 4)].map((s, i) => `<article class="np-top-item">${i === 0 ? link(s, pic(s, 0.62, 6)) : ""}<div class="np-ti"><h4>${link(s, plain(s.head))}</h4>${by(s, P)}</div>${i ? link(s, pic(s, 1, 8)) : ""}</article>`).join("")}
        <a class="np-origins" href="#origins"><img src="assets/sketches2008/first-map.webp" alt="The first pencil map of the city, 2008"><span><small>From the sketchbook · 2008</small><b>Why I built ${esc(name)}</b><em>The pencil drawings the city grew from, by Nuriza Saputra.</em></span></a>
      </aside>
    </section>
    <section class="np-band">
      ${rest.length > 4 ? `<div><div class="np-label">Around town</div>${rest.slice(4, 10).map((s) => `<article class="np-top-item"><div class="np-ti"><h4>${link(s, plain(s.head))}</h4>${by(s, P)}</div></article>`).join("")}</div>` : ""}
      <div>${facesBox(P)}</div>
      <div>${notices(P)}</div>
      <div>${advert(P)}</div>
    </section>
    <section class="np-write">
      <details><summary>Write a story for this issue</summary>
        <form id="np-form"><input name="head" placeholder="Headline" required maxlength="140">
          <select name="sec">${Object.entries(SEC).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
          <textarea name="body" rows="5" placeholder="What happened in the city?" required></textarea>
          <button class="pill dark sm">Print it</button></form>
      </details>
      <button class="linkish" data-np="cover">${city.cover ? "Change the cover photo" : "Use my own cover photo"}</button>
    </section>
    <input type="file" id="np-cover-file" accept="image/*" hidden>`;
}
function gridCard(s) {
  return `<article class="np-gc">${link(s, pic(s, 0.62, 6))}<h3>${link(s, s.head)}</h3><p>${s.dek || ""}</p>${by(s)}</article>`;
}
/* the renders of the city's places, one at a time */
let carIdx = 0;
function carousel() {
  const items = (city.spots || []).flatMap((s) => (s.views || []).filter((v) => v.render).map((v) => ({ s, v })));
  if (!items.length) return "";
  const it = items[((carIdx % items.length) + items.length) % items.length];
  const cap = String(it.v.caption || "").split(" → ").pop();
  return `<article class="np-car">
    <button class="np-car-arrow l" data-np="car-prev" aria-label="Previous">‹</button>
    <img src="${esc(it.v.render)}" alt="">
    <button class="np-car-arrow r" data-np="car-next" aria-label="Next">›</button>
    <div class="np-car-cap"><div class="np-kicker">${SEC.dev} <span>|</span> ${esc(STAGE_NAME[it.s.status] || "")}</div>
      <h3><a href="#" class="pl" data-map="${it.s.x},${it.s.y}">${esc(it.s.name)}</a></h3><p>${esc(cap)}</p>
      <small>${items.indexOf(it) + 1} of ${items.length}</small></div>
  </article>`;
}
function marketBox(mk) {
  const sel = mk[0], s = sel.series, lo = Math.min(...s), hi = Math.max(...s);
  const pts = s.map((v, i) => `${((i / (s.length - 1)) * 100).toFixed(2)},${(36 - ((v - lo) / (hi - lo || 1)) * 32).toFixed(2)}`).join(" ");
  const closed = [0, 6].includes(issueDate.getDay());
  return `<section class="np-market">
    <table>${mk.map((m) => `<tr><td>${m.name}</td><td>${num(m.v)}</td><td><em class="${m.pct >= 0 ? "up" : "down"}">${m.pct >= 0 ? "+" : ""}${num(m.ch)}</em></td></tr>`).join("")}</table>
    <div class="np-mk-chart">
      <div class="np-mk-head"><div><small>Coastal Exchange · ${sel.name}</small><b>${num(sel.v)}</b><span class="${sel.pct >= 0 ? "up" : "down"}">${sel.pct >= 0 ? "+" : ""}${sel.pct.toFixed(2)}%</span></div>
        <dl><dt>Open</dt><dd>${num(sel.open)}</dd><dt>High</dt><dd>${num(sel.hi)}</dd><dt>Low</dt><dd>${num(sel.lo)}</dd></dl><small>${closed ? "Market closed" : "Last 30 days"}</small></div>
      <svg viewBox="0 0 100 38" preserveAspectRatio="none"><polyline points="0,38 ${pts} 100,38" class="fill"/><polyline points="${pts}" class="line"/></svg>
    </div>
  </section>`;
}
function advert(P) {
  const s = findSpot("Twin", "mall");
  const v = s && (s.views || []).find((x) => x.render);
  const src = v ? v.render : "assets/news/twin-towers-aerial.webp";
  return `<a class="np-ad" href="#" data-map="${s ? s.x + "," + s.y : "0.5,0.5"}" style="background-image:url('${esc(src)}')">
    <small>Advertisement</small><b>Twin Towers Malls</b><span>Two malls, one skywalk. Open till midnight all December.</span></a>`;
}
function sectionView(k, P) {
  const list = P.all.filter((s) => inNav(k, s)), name = NAV[k] ? NAV[k][0] : SEC[k] || k;
  return `<section class="np-section"><h2 class="np-sec-h">${esc(name)}</h2>
    ${list.length ? list.map((s) => `<article class="np-sec-item">${link(s, pic(s, 0.62, 6))}<div>${kick(s)}<h3>${link(s, s.head)}</h3><p>${s.dek || ""}</p>${by(s)}</div></article>`).join("") : `<p class="np-empty">No ${esc(name)} stories in this issue.</p>`}
  </section>`;
}
// the city from the air: the evening view for evening stories, otherwise day and dusk on alternate days.
// A photo the user set (city.cover) replaces both.
function photo(s, P) {
  const name = esc(city.name || "Coastal City");
  const own = photoFor(s);
  if (own) return own;
  if (city.cover) return { src: city.cover, caption: `${name} from the air.` };
  const dusk = s && s.dusk ? true : dayOfYear(issueDate) % 2 === 1;
  return dusk
    ? { src: "assets/cityview-dusk.webp", caption: `Golden hour over ${name}: the airport island and its bridge, the downtown peninsula, the Reservoir and the port breakwater with its lighthouse.` }
    : { src: "assets/cityview-day.webp", caption: `${name} from the air: the airport island and its bridge, the downtown peninsula, the Reservoir and the port breakwater with its lighthouse.` };
}
function articleView(s, P) {
  const ph = photoFor(s);
  const nk = Object.keys(NAV).find((k) => inNav(k, s));
  const more = P.all.filter((k) => k.id !== s.id && (nk ? inNav(nk, k) : k.sec === s.sec)).slice(0, 4);
  const l = locOf(s);
  return `<article class="np-article">
    <a href="#front" class="np-back">← Headlines</a>
    ${kick(s)}
    <h2 class="np-a-head">${s.head}</h2>
    ${s.dek ? `<p class="np-a-dek">${s.dek}</p>` : ""}
    <div class="np-a-by">${by(s, P, true)}${l ? `<a href="#" class="pl" data-map="${l.x},${l.y}">Show on map</a>` : ""}</div>
    <figure class="np-a-pic">${ph ? `<img src="${esc(ph.src)}" alt="">` : pic(s, 0.5, 5)}<figcaption>${ph ? ph.caption : "From above: where it happened."}</figcaption></figure>
    ${s.gallery ? `<div class="np-gallery">${s.gallery.map((g) => `<figure><img src="${esc(g.src)}" alt="" loading="lazy"><figcaption>${g.caption}</figcaption></figure>`).join("")}</div>` : ""}
    ${s.body.map((p) => `<p>${p}</p>`).join("")}
    ${s.own ? `<button class="linkish danger" data-np="del" data-id="${s.own.id}">Remove this story</button>` : ""}
    ${more.length ? `<div class="np-more"><div class="np-label">More ${esc(nk ? NAV[nk][0] : SEC[s.sec] || "")}</div><div class="np-strip5">${more.map((k) => `<article>${link(k, pic(k, 0.75, 7))}<div><h3>${link(k, k.head)}</h3></div></article>`).join("")}</div></div>` : ""}
  </article>`;
}
/* the famous faces in today's paper: portrait, name, and a link to their story */
function facesToday(P) {
  const list = P.all.filter((s) => s.nb && s.featured);
  if (!list.length || typeof portrait !== "function") return "";
  return `<div class="np-label">In the news today</div>
    <div class="np-celebs">${list.map((s) => `<a href="#story-${s.id}">${portrait(s.nb)}<b>${esc(s.nb.name)}</b><small>${esc(s.nb.role)}</small></a>`).join("")}</div>`;
}
function facesBox(P) {
  const r = rngOf("faces " + P.key), c = someone(r, (p) => p.age >= 18);
  if (!c) return "";
  const lines = [`I moved here for one year. That was ${r.int(4, 15)} years ago.`, "The best view in the city is from the bus over the bridge at six.",
    "Everybody complains about the toll ring and everybody uses it.", "My grandchildren think the towers were always here.", "Sunday is for the park and nobody can tell me otherwise."];
  return `<div class="np-faces"><div class="np-label">Faces of the city</div>
    <p class="np-pull">“${r.pick(lines)}”</p>
    <p class="np-faces-who">${who(c)}. ${c.commute ? `Gets to work ${esc(c.commute.how)}, ${c.commute.min} minutes.` : ""} ${cap(esc(c.hobby))}.</p></div>`;
}
function notices(P) {
  const r = rngOf("notices " + P.key), mmdd = [P.x.d.getMonth() + 1, P.x.d.getDate()];
  const fol = (city.followed || []).map((id) => citizen(id)).filter(Boolean);
  const bdays = fol.filter((c) => c.birthday[0] === mmdd[0] && c.birthday[1] === mmdd[1]);
  const baby = someone(r, (p) => p.role === "parent" && p.age < 36);
  const lost = r.pick(["Ginger cat, answers to Mango, last seen near the bus stop.", "Blue kite with a lighthouse on it, flown away over the bay.", "Grey parrot that says “toll ring”. Reward.", "Child’s red bicycle, left at the Theme Park gates."]);
  return `<div class="np-label">Notices</div>
    <div class="np-notices">
      ${bdays.map((c) => `<p><b>Happy birthday</b> to ${who(c, false)}, ${c.age} today.</p>`).join("")}
      ${baby ? `<p><b>Born</b> to ${who(baby, false)} of ${esc(baby.district.name)}: a ${r() < 0.5 ? "girl" : "boy"}, ${r.int(28, 39) / 10} kg.</p>` : ""}
      <p><b>Lost.</b> ${lost}</p>
      <p><b>Tides.</b> High ${r.int(5, 7)}:${String(r.int(0, 59)).padStart(2, "0")} and ${r.int(17, 19)}:${String(r.int(0, 59)).padStart(2, "0")}. Sea ${P.weather.sea}, wind ${P.weather.wind} km/h.</p>
      ${fol.length ? `<p><b>People you follow.</b> ${fol.slice(0, 4).map((c) => `${who(c, false)} ${esc(c.hobby)}.`).join(" ")}</p>` : `<p><b>Follow a citizen</b> on the <a href="#people">People</a> page to see them here.</p>`}
    </div>`;
}

/* ---------------- interaction ---------------- */
async function setCover(file) {
  if (!file || !/^image\//.test(file.type)) return;
  try { const url = await uploadImage(file); if (url) { city.cover = url; save(); renderFront(); toast("Cover photo set"); } }
  catch (e) { toast("Couldn’t save the photo"); }
}
document.addEventListener("click", (e) => {
  const root = $("#front");
  if (!root || !root.contains(e.target)) return;
  const t = e.target.closest("[data-np],[data-map]");
  if (!t) return;
  if (t.dataset.map) { e.preventDefault(); const [x, y] = t.dataset.map.split(",").map(Number); showOnMap(x, y); return; }
  const a = t.dataset.np;
  if (a === "prev" || a === "next") { issueDate = new Date(issueDate.getTime() + (a === "prev" ? -1 : 1) * 864e5); if (location.hash.startsWith("#story")) location.hash = "#front"; else renderFront(location.hash.slice(1)); window.scrollTo(0, 0); }
  if (a === "today") { issueDate = new Date(); renderFront(); }
  if (a === "car-prev" || a === "car-next") { carIdx += a === "car-prev" ? -1 : 1; const c = $(".np-car"); if (c) c.outerHTML = carousel(); }
  if (a === "cover") $("#np-cover-file").click();
  if (a === "del") { city.news = (city.news || []).filter((n) => n.id !== t.dataset.id); save(); location.hash = "#front"; }
});
document.addEventListener("change", (e) => { if (e.target.id === "np-cover-file") setCover(e.target.files[0]); });
document.addEventListener("submit", (e) => {
  if (e.target.id !== "np-form") return;
  e.preventDefault();
  const f = new FormData(e.target);
  city.news = city.news || [];
  city.news.unshift({ id: uid(), date: iso(issueDate || new Date()), sec: f.get("sec"), head: String(f.get("head")).trim(), body: String(f.get("body")).trim() });
  save(); renderFront(); toast("Printed in today’s paper");
});
// paste or drop a photo onto the front page to make it the cover
document.addEventListener("paste", (e) => {
  if (document.body.dataset.page !== "front" || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
  if (item) { e.preventDefault(); setCover(item.getAsFile()); }
});
document.addEventListener("dragover", (e) => { if (e.target.closest?.(".np-cover")) e.preventDefault(); });
document.addEventListener("drop", (e) => {
  const fig = e.target.closest?.(".np-cover"); if (!fig) return;
  e.preventDefault(); setCover(e.dataTransfer.files[0]);
});
