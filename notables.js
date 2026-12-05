/* city.za — prominent citizens: the faces everyone in the city knows.
 *
 * Fictional people (not real celebrities). Each one lives in a real block of the city model and works at a real spot, so
 * the People page can show their week and commute on the street network like any other citizen.
 * Portraits: web/assets/people/<key>.webp (3:4), made with ChatGPT; a monogram stands in when one is missing.
 */
"use strict";

const NOTABLES = [
  { key: "arini", name: "Arini Wiradinata", sex: "f", age: 58, born: [3, 14], role: "Architect",
    known: "Designed the twin towers and the zig-zag braced tower of the World Finance Center.",
    bio: ["Arini Wiradinata opened her studio in a shophouse by the old port with two drafting tables and one client. Thirty years later her buildings are the skyline: the twin towers with their roof garden and glass wedge entrance, and the braced tower that zig-zags up beside the World Finance Center plaza.",
      "She still draws every building by hand first, and still takes the ferry to look at the city from the water before she signs off a design."],
    quote: "A city is a promise to the people who will walk in it. I only design the shade.",
    home: { gated: 0 }, work: { spot: ["Marina", "Finance"], as: "Studio Wiradinata, World Finance Center" }, hobby: "sketching the skyline from the Harbour Bridge", vehicle: "car" },
  { key: "kirana", name: "Kirana Larasati", sex: "f", age: 34, born: [8, 2], role: "Actress",
    known: "Star of the harbour film Tide Line and the TV drama Monsoon Street.",
    bio: ["Kirana Larasati grew up above her mother's tailoring shop and was spotted in a school play at fifteen. Her role as a dock inspector in Tide Line, shot on the Seaport quays, made her the most recognised face in the city.",
      "Between films she runs a free acting workshop for teenagers in the old port sheds, now the city's film studios."],
    quote: "Everyone in this city has a story. I just get paid to borrow one for a while.",
    home: { gated: 1 }, work: { spot: ["Seaport", "Port"], as: "Coastal Studios, Seaport" }, hobby: "swims in the bay every morning", vehicle: "car" },
  { key: "dimas", name: "Dimas Prakoso", sex: "m", age: 27, born: [11, 19], role: "Model",
    known: "The face of the twin towers mall, and of shows in Paris and Milan.",
    bio: ["Dimas Prakoso was a barista in the twin towers mall when a photographer asked to take his picture on his break. Two years later his face hangs four storeys high over the glass wedge entrance.",
      "He still lives in the apartment tower above the mall, and spends his evenings spinning old vinyl at the night market."],
    quote: "I used to serve coffee under that poster. Now I am the poster. I still make better coffee.",
    home: { near: ["Twin", "mall"] }, work: { spot: ["Twin", "mall"], as: "Twin towers mall" }, hobby: "spinning old vinyl at the night market", vehicle: "moto" },
  { key: "bima", name: "Bima Hartanto", sex: "m", age: 29, born: [5, 7], role: "Footballer",
    known: "Captain of Coastal City FC, top scorer three seasons running.",
    bio: ["Bima Hartanto learned the game on the futsal courts of his suburb and made his debut for Coastal City FC at seventeen. He has captained the club through its best years.",
      "He trains in South Park every morning, and on rest days he is on the golf course, where he is much less good."],
    quote: "On the pitch I know exactly what to do. On the golf course, nobody knows what I am doing.",
    home: { kind: "suburb" }, work: { spot: ["South Park"], as: "Coastal City FC training ground, South Park" }, hobby: "golf on rest days", vehicle: "car" },
  { key: "sekar", name: "Sekar Ayuningtyas", sex: "f", age: 41, born: [1, 23], role: "Chef",
    known: "Her terrace restaurant on the bay promenade has the longest waiting list in the city.",
    bio: ["Sekar Ayuningtyas started with one wok at a night market stall. Her grilled fish with sambal matah drew queues around the block, and her terrace on the bay promenade below the twin towers now books up a month ahead.",
      "She still cooks one night a week at the market, at the same stall, at the same prices."],
    quote: "The promenade pays the rent. The night market keeps me honest.",
    home: { kind: "residential" }, work: { spot: ["Twin", "mall"], as: "Sekar, on the bay promenade" }, hobby: "cooking at her old night market food stall", vehicle: "moto" },
  { key: "rangga", name: "Rangga Aditya", sex: "m", age: 31, born: [9, 30], role: "Racing driver",
    known: "Won the Coastal Grand Prix at home, from last on the grid.",
    bio: ["Rangga Aditya sold his motorbike at nineteen to pay for a season of karting. Last year he won the Coastal Grand Prix from the back of the grid in the rain, and the city's toll ring was jammed with fans driving to the circuit.",
      "He says he never speeds anywhere but the track. Nobody believes him."],
    quote: "The fastest way round the city is the toll ring at five in the morning. Legally, of course.",
    home: { gated: 2 }, work: { spot: ["Race"], as: "Race Circuit" }, hobby: "driving the toll ring at dawn when it is empty", vehicle: "car" },
  { key: "maya", name: "Maya Kusuma", sex: "f", age: 45, born: [6, 11], role: "News anchor",
    known: "Reads the eight o'clock news on Coastal One, the city's most watched programme.",
    bio: ["Maya Kusuma started as a radio traffic reporter, reading the toll ring jams from a helicopter. Twenty years on, half the city hears the day's news from her at eight o'clock.",
      "On Sunday mornings she reads, slowly and with the phone off, under the banyan in Central Park."],
    quote: "Good news travels slower. I make sure it still arrives.",
    home: { kind: "residential" }, work: { spot: ["Marina", "Finance"], as: "Coastal One studios, World Finance Center" }, hobby: "reading under the banyan in Central Park", vehicle: "car" },
  { key: "laksmana", name: "Laksmana Hadi", sex: "m", age: 63, born: [12, 2], role: "Mayor",
    known: "Third-term mayor who promised to take the bus to work, and does.",
    bio: ["Laksmana Hadi was a bus driver, then a union leader, then a councillor for his suburb. As mayor he built the skywalk, the bay promenade and the express buses on the toll ring.",
      "He rides the bus to City Hall every day, and on weekends he flies kites from the lighthouse breakwater with his grandchildren."],
    quote: "If the bus is not good enough for the mayor, it is not good enough for the city.",
    home: { kind: "suburb" }, work: { downtown: 0, as: "City Hall" }, hobby: "flying kites at the Lighthouse", vehicle: "transit" },
  { key: "putri", name: "Putri Anjani", sex: "f", age: 24, born: [2, 28], role: "Singer",
    known: "Pop star whose song Lampu Pelabuhan played in every taxi in the city all year.",
    bio: ["Putri Anjani posted her first song from her bedroom in a residential block at sixteen. Lampu Pelabuhan, about the harbour lights seen from a rooftop, went to number one and stayed there for eleven weeks.",
      "Her summer shows at the Theme Park amphitheatre sell out in minutes. Between sets, she rides the coaster."],
    quote: "I wrote it on the bus home. Every song I like, I wrote on the bus home.",
    home: { kind: "downtown" }, work: { spot: ["Theme"], as: "Theme Park amphitheatre" }, hobby: "riding the coaster at the Theme Park", vehicle: "car" },
  { key: "hendra", name: "Hendra Wijaya", sex: "m", age: 38, born: [10, 4], role: "Tech founder",
    known: "Built Tumpang, the app that puts the city's buses, bikes and ferries on one ticket.",
    bio: ["Hendra Wijaya wrote the first version of Tumpang on a laptop at the night market after missing his last bus three nights in a row. Today half the city taps it to ride the buses, rent bikes and board the ferry.",
      "He takes the express bus from his gated estate to the World Finance Center every morning, paying with his own app, and lets everyone know it."],
    quote: "The city already has everything you need to get around. It just never told you.",
    home: { gated: 0 }, work: { spot: ["Marina", "Finance"], as: "Tumpang HQ, World Finance Center" }, hobby: "cycling the park paths in Central Park", vehicle: "transit" },
  { key: "ratna", name: "Dr Ratna Sari", sex: "f", age: 52, born: [7, 17], role: "Surgeon",
    known: "Director of Coastal General Hospital and the city's leading heart surgeon.",
    bio: ["Dr Ratna Sari trained abroad and came home to a hospital with two operating theatres. As director she has built eleven more, a children's ward and the city's first air ambulance pad.",
      "She plays golf on Sunday mornings, badly, and says it is the only place no one asks her about their heart."],
    quote: "The best operation is the one nobody needs. Walk more, all of you.",
    home: { kind: "residential" }, work: { downtown: 1, as: "Coastal General Hospital" }, hobby: "golf on Sunday mornings", vehicle: "car" },
  { key: "yusuf", name: "Yusuf Ramadhan", sex: "m", age: 50, born: [4, 9], role: "Harbour pilot",
    known: "Guides the mega container ships through the breakwater into the Seaport.",
    bio: ["Yusuf Ramadhan's father fished from a wooden boat where the container quays now stand. Yusuf climbs a rope ladder onto ships the length of four football pitches and steers them past the lighthouse into the port.",
      "On his days off he fishes off the lighthouse breakwater, where his father used to."],
    quote: "The ships got bigger. The breakwater didn't. That's why they need me.",
    home: { kind: "suburb" }, work: { spot: ["Seaport", "Port"], as: "Harbour pilots' station, Seaport" }, hobby: "fishing off the Lighthouse breakwater", vehicle: "moto" },
  { key: "nadia", name: "Nadia Rahma", sex: "f", age: 22, born: [3, 3], role: "Swimmer",
    known: "Olympic silver medallist in the 200 m butterfly, the city's first Olympic medal.",
    bio: ["Nadia Rahma learned to swim in the bay off the public steps and trained before school in an outdoor pool with no lane ropes. At the last Olympics she won silver by four hundredths of a second.",
      "She still trains at the aquatic centre by the Reservoir, and runs the South Park trails on rest days."],
    quote: "Silver is fine. Four hundredths is nothing. Next time.",
    home: { kind: "residential" }, work: { spot: ["Reservoir"], as: "Aquatic centre, Reservoir" }, hobby: "running the South Park trails", vehicle: "bike" },
  { key: "teguh", name: "Teguh Santoso", sex: "m", age: 71, born: [8, 17], role: "Street food legend",
    known: "Has grilled satay at the same night market corner for forty-five years.",
    bio: ["Pak Teguh lit his first charcoal grill at the night market when the city was still mostly kampung. His peanut sauce recipe is a secret he says he will take to the grave, and the queue at his corner starts before the grill is hot.",
      "Mornings belong to chess in Central Park, where he is said to be unbeatable."],
    quote: "Same sauce, same corner, same price for students. Why would I change anything?",
    home: { kind: "residential" }, work: { downtown: 0, as: "Pak Teguh's satay, night market" }, hobby: "playing chess in Central Park", vehicle: "transit" },
  { key: "citra", name: "Citra Dewi", sex: "f", age: 36, born: [9, 21], role: "Muralist",
    known: "Painted the giant mangrove murals on the toll ring pillars.",
    bio: ["Citra Dewi started painting on the backs of shop shutters in her neighbourhood. The city then asked her to paint the concrete pillars of the toll ring: two years and four thousand litres of paint later, the grey columns are a forest of mangroves and herons.",
      "She sketches the real ones in the National Park every weekend."],
    quote: "Concrete is just a canvas that hasn't been asked yet.",
    home: { kind: "downtown" }, work: { downtown: 2, as: "Studio Citra" }, hobby: "sketching in the National Park", vehicle: "bike" },
  { key: "arif", name: "Captain Arif Gunawan", sex: "m", age: 44, born: [1, 30], role: "Airline captain",
    known: "Chief pilot of Coastal Air, who landed the first flight on the new runway.",
    bio: ["Captain Arif Gunawan watched planes from the airport fence as a boy, on a borrowed bicycle. Today he is chief pilot of Coastal Air and flew the first landing on the island airport's new runway, waving to the crowds on the bridge.",
      "At weekends he trades the cockpit for a small sailing boat on the bay."],
    quote: "From up there the city looks like a model. Down here it smells of satay. I prefer down here.",
    home: { gated: 2 }, work: { spot: ["Airport"], as: "Coastal Air, International Airport" }, hobby: "sailing the bay every weekend", vehicle: "car" },
  { key: "mei", name: "Mei Lien Halim", sex: "f", age: 52, born: [6, 11], role: "Hotelier",
    known: "Runs the Grand Harbour, the hotel at the foot of the World Finance Center.",
    bio: ["Mei Lien Halim started on the night desk of a twelve-room guesthouse by the old port. Today she runs the Grand Harbour, whose marble lobby is where half the city's deals are signed and most of its weddings are photographed.",
      "She learns the name of every doorman, and at dawn she is in Central Park, doing tai chi with the same group of retirees she has joined for twenty years."],
    quote: "A hotel is a city in miniature. Somebody always needs a room, and somebody always needs to be heard.",
    home: { gated: 3 }, work: { spot: ["Marina", "Finance"], as: "Grand Harbour hotel, World Finance Center" }, hobby: "tai chi at dawn in Central Park", vehicle: "car" },
  { key: "rahul", name: "Rahul Varma", sex: "m", age: 36, born: [10, 4], role: "Comedian",
    known: "Sold out the Theme Park amphitheatre three nights in a row with his show Mixed Rice.",
    bio: ["Rahul Varma grew up behind the counter of his family's textile shop, where Indian, Javanese and Chinese aunties argued over the price of batik. He turned those arguments into his first set at an open-mic night in a downtown basement.",
      "His show Mixed Rice, about growing up between three kitchens, is now the city's most-quoted hour of comedy. He still tries new jokes on Tuesdays at the same basement club."],
    quote: "My mother still asks when I will get a real job. I tell her: Mum, I talk about you for a living.",
    home: { kind: "residential" }, work: { downtown: 2, as: "The Basement comedy club" }, hobby: "eating his way through the night market", vehicle: "moto" },
  { key: "yohana", name: "Dr Yohana Wenda", sex: "f", age: 33, born: [2, 17], role: "Marine biologist",
    known: "Led the reef survey that made the outer bay a protected marine park.",
    bio: ["Yohana Wenda grew up on the coast of Papua, diving for shells before she could swim properly. She came to Coastal City to study, and stayed when she found coral growing on the breakwater past the Lighthouse.",
      "Her survey of those reefs persuaded the council to protect the outer bay. She spends most days on the institute's boat, clipboard on her knee."],
    quote: "The city looks at the water and sees a view. I look at it and see neighbours.",
    home: { kind: "residential" }, work: { spot: ["Lighthouse"], as: "Coastal Marine Institute, Lighthouse point" }, hobby: "snorkelling under the Harbour Bridge", vehicle: "bike" },
  { key: "omar", name: "Omar Assegaf", sex: "m", age: 63, born: [4, 28], role: "Bookseller",
    known: "Owner of Assegaf Books, the oldest bookshop in the city, open since his grandfather's day.",
    bio: ["Omar Assegaf took over the family bookshop at twenty-four, when the shelves held more Arabic poetry than paying customers. He added a reading room, a ladder, and a rule that anyone may read anything as long as they like.",
      "Writers launch their books in his shop, students do their homework there, and every afternoon he feeds the birds by the Reservoir."],
    quote: "I do not sell books. I lend people a chair and let the books do the selling.",
    home: { kind: "residential" }, work: { downtown: 2, as: "Assegaf Books" }, hobby: "feeding the birds at the Reservoir", vehicle: "transit" },
  { key: "sophie", name: "Sophie Lindqvist", sex: "f", age: 47, born: [12, 9], role: "Conductor",
    known: "Music director of the Coastal Philharmonic, who brought gamelan into the concert hall.",
    bio: ["Sophie Lindqvist came from Gothenburg to conduct a single season and never left. She joined the Coastal Philharmonic when it played in a school hall, and moved it into the new concert hall on the marina.",
      "Her concerts pair Sibelius with gamelan, and her free open-air nights fill the lawns. On days off she cycles the National Park trails."],
    quote: "An orchestra is a hundred people agreeing to listen to each other. The city could learn from that.",
    home: { kind: "downtown" }, work: { spot: ["Marina", "Finance"], as: "Coastal Concert Hall, Marina" }, hobby: "cycling the National Park trails", vehicle: "bike" },
  { key: "kenji", name: "Kenji Morimoto", sex: "m", age: 66, born: [7, 21], role: "Bridge engineer",
    known: "Chief engineer of the Bay Bridge, whose towers took eleven years to rise.",
    bio: ["Kenji Morimoto was born in Osaka to a Japanese father and a Manadonese mother, and came to Coastal City to work on a ferry pier. He stayed to build the Bay Bridge, the longest span in the country.",
      "Retired now, he still keeps his white helmet by the door and sits on the same bench every evening to watch the ships pass under his towers."],
    quote: "A bridge is just a promise that two sides will keep talking.",
    home: { kind: "suburb" }, work: { spot: ["Bay Bridge"], as: "Bay Bridge authority" }, hobby: "watching the ships from the Harbour Bridge", vehicle: "car" },
  { key: "amara", name: "Amara Okafor", sex: "f", age: 38, born: [9, 2], role: "Fashion designer",
    known: "Her label Okafor & Sons dresses the city's stars in Ankara prints and Javanese batik.",
    bio: ["Amara Okafor came from Lagos as a textile buyer and fell for the batik workshops in the old town. Her label mixes Ankara wax prints with hand-drawn batik, and is now worn on every red carpet in the city.",
      "Her studio above the twin towers mall is open to anyone who brings their own cloth on Saturday mornings."],
    quote: "Lagos taught me colour. This city taught me patience. Batik takes both.",
    home: { near: ["Twin", "mall"] }, work: { downtown: 2, as: "Okafor & Sons studio" }, hobby: "dancing on summer nights at the Theme Park", vehicle: "transit" },
  { key: "wayan", name: "Wayan Sudarma", sex: "m", age: 25, born: [3, 3], role: "Surfer & lifeguard",
    known: "National surfing champion, and head lifeguard at Lighthouse beach.",
    bio: ["Wayan Sudarma learned to surf in Bali on a board his uncle cut down from a broken one. He moved to Coastal City for the reef break past the Lighthouse and won the national title there two years later.",
      "He still works the lifeguard tower every summer, and on calm days teaches children from the suburbs to swim."],
    quote: "The sea is the same for everybody. Rich kid, poor kid, it knocks you down the same way.",
    home: { kind: "suburb" }, work: { spot: ["Lighthouse"], as: "Lighthouse beach lifeguard tower" }, hobby: "teaching kids to swim at the Reservoir", vehicle: "moto" },
  { key: "damar", name: "Damar Wicaksono", sex: "m", age: 46, born: [5, 21], role: "Car maker",
    known: "Founder of Arus Motors, the city's own car brand: the Teluk sedan, the Ombak coupé and the Tanjung SUV.",
    bio: ["Damar Wicaksono was born in the old harbour hospital and grew up above his father's motorbike repair shop near the Seaport, sketching cars in the margins of his school books. He studied engineering, worked for carmakers abroad for fifteen years, then came home to build his own.",
      "Arus Motors started in a rented shed in the industrial area with eleven engineers. Today its plant by the port builds the Teluk sedan, the Ombak coupé and the electric Tanjung SUV, and every one is named after a piece of the coast he grew up on."],
    quote: "I drew these cars at a school desk in this city. It felt wrong to build them anywhere else.",
    home: { kind: "residential" }, work: { spot: ["Seaport", "Port"], as: "Arus Motors plant, Seaport industrial area" }, hobby: "driving the coast road at dawn in the first Ombak", vehicle: "car" },
];

const notableOf = (key) => NOTABLES.find((n) => n.key === key) || null;

/* the notable as a citizen of the model: a home block, a place of work, the same week and routes as anyone */
let NBkey = "", NB = {};
function notableCitizen(n) {
  const m = popModel();
  if (NBkey !== m.blocks.length + ":" + (city.spots || []).length) { NB = {}; NBkey = m.blocks.length + ":" + (city.spots || []).length; }
  if (NB[n.key]) return NB[n.key];
  const r = rngOf("notable " + n.key);
  const spot = (words) => (city.spots || []).find((s) => words.some((w) => s.name.toLowerCase().includes(w.toLowerCase()))) || null;
  let pool = [];
  if (n.home.gated != null) { const g = m.districts.filter((d) => d.kind === "gated" && d.blocks.length); pool = g.length ? g[n.home.gated % g.length].blocks : []; }
  else if (n.home.near) { const s = spot(n.home.near); if (s) pool = [...m.blocks].sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y)).slice(0, 3); }
  else if (n.home.kind) pool = m.blocks.filter((b) => b.d.kind === n.home.kind && b.pop > 0);
  if (!pool.length) pool = m.blocks.filter((b) => b.pop > 0);
  const b = r.pick(pool);
  let at = null;
  if (n.work.spot) { const s = spot(n.work.spot); if (s) at = { name: n.work.as, x: s.x, y: s.y, spot: s.id }; }
  if (!at && n.work.downtown != null) { const ds = m.districts.filter((x) => x.kind === "downtown").sort((a, c) => c.pop - a.pop), d = ds[n.work.downtown % (ds.length || 1)]; if (d) at = { name: `${n.work.as}, ${d.name}`, x: d.cx, y: d.cy }; }
  const c = { id: "notable~" + n.key, notable: n.key, name: n.name, given: n.name.split(" ")[0], sex: n.sex, age: n.age, born: 2026 - n.age, birthday: n.born,
    block: b, district: b.d, job: { title: n.role.toLowerCase(), at }, hobby: n.hobby, vehicle: n.vehicle };
  let cm;
  Object.defineProperty(c, "commute", { enumerable: true, get: () => (cm === undefined ? (cm = commute(c)) : cm) });
  return (NB[n.key] = c);
}

const portrait = (n, cls = "") => `<div class="np-portrait ${cls}" data-mono="${esc(n.name.split(" ").map((w) => w[0]).join(""))}">
  <img src="assets/people/${n.key}.webp" alt="${esc(n.name)}" onerror="this.remove()"></div>`;

function notablesStrip(on) {
  return `<section class="ppl-notables">
    <div class="card-head"><h2>Prominent citizens</h2><span class="sub">${NOTABLES.length} faces everyone knows</span></div>
    <div class="nb-row">${NOTABLES.map((n) => `<button class="nb-card${n.key === on ? " on" : ""}" data-notable="${n.key}" aria-pressed="${n.key === on}">
      ${portrait(n)}<span class="nb-text"><span class="nb-role">${esc(n.role)}</span><b class="nb-name">${esc(n.name)}</b><span class="nb-known">${esc(n.known)}</span></span></button>`).join("")}</div>
  </section>`;
}

function notableCard(n) {
  const c = notableCitizen(n);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const at = c.job.at;
  return `<div class="cit-wrap"><div class="cit-info">
    <div class="card-head"><div class="cit-kicker">Prominent citizen · ${esc(n.role)}</div><button class="icon nb-close" data-act="close-notable" aria-label="Close" title="Close">×</button></div>
    <div class="nb-hero">${portrait(n, "big")}<div>
      <h2 class="cit-name">${esc(n.name)}</h2>
      <p class="cit-line">${n.age} · born ${months[n.born[0] - 1]} ${n.born[1]}, ${c.born}</p>
      <p class="nb-dek">${esc(n.known)}</p></div></div>
    ${n.bio.map((p) => `<p class="nb-bio">${esc(p)}</p>`).join("")}
    <blockquote class="nb-quote">“${esc(n.quote)}”</blockquote>
    <dl class="cit-facts">
      ${at ? `<dt>Work</dt><dd><a href="#" data-map="${at.x},${at.y}">${esc(at.name)}</a></dd>` : ""}
      ${c.commute ? `<dt>Commute</dt><dd>${esc(cap(c.commute.how))} · ${c.commute.km.toFixed(1)} km, about ${c.commute.min} min${c.commute.via ? `<small class="cit-via">${esc(cap(c.commute.via))}</small>` : ""}</dd>` : ""}
      <dt>Home</dt><dd><a href="#" data-map="${c.block.x},${c.block.y}">${esc(c.district.name)}</a> · ${KINDS[c.district.kind].label.toLowerCase()}</dd>
      <dt>Gets about</dt><dd>${cap(VEHICLE[vehicleOf(c)])}</dd>
      <dt>Spare time</dt><dd>${esc(cap(c.hobby))}</dd>
    </dl></div>${dayView(c)}</div>`;
}
