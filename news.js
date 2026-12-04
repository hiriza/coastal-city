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
  const own = (city.news || []).filter((n) => n.date === key).map((n) => ({ id: `${key}-u${n.id}`, own: n, sec: n.sec || "city", kicker: "Our reporter", head: esc(n.head), dek: "", body: esc(n.body).split(/\n{2,}/).map((p) => p.replace(/\n/g, "<br>")) }));
  const dev = devStories(x).map((s) => ({ id: `${key}-${s.key}`, ...s.story, body: s.story.body.filter(Boolean) }));
  const hot = made.filter((s) => s.hot);
  const lead = own[0] || hot[0] || made[0];
  const rest = made.filter((s) => s !== lead);
  const seconds = rest.filter((s) => s.hot).slice(0, 2);
  const others = rest.filter((s) => !seconds.includes(s));
  return { key, x, lead, seconds, others, own: own.slice(1), dev, all: [...own, ...made, ...dev], weather: weather(r, d) };
}
function weather(r, d) {
  const wet = [10, 11, 0, 1, 2].includes(d.getMonth());
  const kind = r.weighted(wet ? [["Showers", 4], ["Thunderstorms", 3], ["Cloudy", 2], ["Sunny spells", 2]] : [["Sunny", 5], ["Hazy sun", 3], ["Cloudy", 2], ["Showers", 1]]);
  return { kind, hi: r.int(30, 34), lo: r.int(24, 27), sea: r.pick(["calm", "slight", "moderate"]), wind: r.int(6, 22) };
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
    <nav class="np-nav"><a href="#front" class="${!section && !story ? "on" : ""}">Headlines</a>${Object.entries(SEC).map(([k, v]) => `<a href="#section-${k}" class="${section === k ? "on" : ""}">${v}</a>`).join("")}<a href="#people">People</a><a href="#map">Map</a><a href="#origins">Origins</a></nav>`;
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
        <div class="np-lead-text">
          ${kick(lead)}
          <h2 class="np-lead-head">${link(lead, lead.head)}</h2>
          <div class="np-lead-cols">
            <p class="np-lead-dek">${lead.dek || plain(lead.body[0] || "")}</p>
            ${q ? `<blockquote class="np-pq">${esc(q)}</blockquote>` : ""}
          </div>
          ${by(lead, P, true)}
        </div>
        <figure class="np-lead-pic np-cover" title="Paste or drop a photo here to change the cover">${link(lead, `<img src="${esc(ph.src)}" alt="">`)}<figcaption>${ph.caption}</figcaption></figure>
      </article>
      ${feature ? `<article class="np-feature" style="background-image:url('${esc(fph.src)}')">
        <div class="np-feature-in">${kick(feature)}<h2>${link(feature, feature.head)}</h2><p>${feature.dek || ""}</p>${by(feature, P, true)}</div>
      </article>` : ""}
    </section>
    <section class="np-strip5">${strip.map((s) => `<article>${link(s, pic(s, 0.75, 7))}<div>${kick(s)}<h3>${link(s, s.head)}</h3></div></article>`).join("")}</section>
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
        <a class="np-origins" href="#origins"><img src="assets/sketches2008/first-map.webp" alt="The first pencil map of the city, 2008"><span><small>From the sketchbook · 2008</small><b>Why I built ${esc(name)}</b><em>The pencil drawings the city grew from, by Nuriza Saputra.</em></span></a>
        <div class="np-label">Top news</div>
        ${[...P.dev.slice(0, 1), ...rest.slice(0, 4)].map((s, i) => `<article class="np-top-item">${i === 0 ? link(s, pic(s, 0.62, 6)) : ""}<div class="np-ti"><h4>${link(s, plain(s.head))}</h4>${by(s, P)}</div>${i ? link(s, pic(s, 1, 8)) : ""}</article>`).join("")}
        ${rest.length > 4 ? `<div class="np-label">Around town</div>` : ""}
        ${rest.slice(4).map((s) => `<article class="np-top-item"><div class="np-ti"><h4>${link(s, plain(s.head))}</h4>${by(s, P)}</div></article>`).join("")}
        ${advert(P)}
        ${facesBox(P)}
        ${notices(P)}
      </aside>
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
  const list = P.all.filter((s) => s.sec === k);
  return `<section class="np-section"><h2 class="np-sec-h">${esc(SEC[k] || k)}</h2>
    ${list.length ? list.map((s) => `<article class="np-sec-item">${link(s, pic(s, 0.62, 6))}<div>${kick(s)}<h3>${link(s, s.head)}</h3><p>${s.dek || ""}</p>${by(s)}</div></article>`).join("") : `<p class="np-empty">No ${esc(SEC[k] || "")} stories in this issue.</p>`}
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
  const more = P.all.filter((k) => k.id !== s.id && k.sec === s.sec).slice(0, 4);
  const l = locOf(s);
  return `<article class="np-article">
    <a href="#front" class="np-back">← Headlines</a>
    ${kick(s)}
    <h2 class="np-a-head">${s.head}</h2>
    ${s.dek ? `<p class="np-a-dek">${s.dek}</p>` : ""}
    <div class="np-a-by">${by(s, P, true)}${l ? `<a href="#" class="pl" data-map="${l.x},${l.y}">Show on map</a>` : ""}</div>
    <figure class="np-a-pic">${ph ? `<img src="${esc(ph.src)}" alt="">` : pic(s, 0.5, 5)}<figcaption>${ph ? ph.caption : "From above: where it happened."}</figcaption></figure>
    ${s.body.map((p) => `<p>${p}</p>`).join("")}
    ${s.own ? `<button class="linkish danger" data-np="del" data-id="${s.own.id}">Remove this story</button>` : ""}
    ${more.length ? `<div class="np-more"><div class="np-label">More ${esc(SEC[s.sec] || "")}</div><div class="np-strip5">${more.map((k) => `<article>${link(k, pic(k, 0.75, 7))}<div><h3>${link(k, k.head)}</h3></div></article>`).join("")}</div></div>` : ""}
  </article>`;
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
