/* city.za — Origins: why Nuriza built a city that does not exist, told with the 2008 sketchbook.
 *
 * The sketches are photos of the pencil drawings (taken April 2020), in web/assets/sketches2008/.
 * The text is a first draft in Nuriza's own voice: edit ORIGINS_TEXT freely.
 */
"use strict";

const ORIGINS_TEXT = {
  kicker: "Origins · from the sketchbook",
  head: "Why I built a city that doesn’t exist",
  dek: "Coastal City began in a sketchbook in 2008, when I was sixteen. Everything on this site grows out of those pencil drawings.",
  by: "Nuriza Saputra",
  intro: [
    "In 2008 I was sixteen, and I spent most of my free time drawing a city that did not exist. Not one building at a time, but whole streets in perspective: towers, malls, an elevated railway, a plaza with a monument in the middle. I dated and signed every page, as if someone would one day want to know when each building was designed.",
    "The drawings came from a question I still have: what would a city look like if someone thought about all of it at once? Where the train runs, where people sit for lunch, where the river meets the sea. So beside the skylines I drew a map. It has a seaport and a lighthouse, an airport on its own island, a lake with a theme park, a national park in the west, and residential areas simply called A and B.",
  ],
  middle: [
    "Most of these drawings stayed in a folder for twelve years. When I photographed them in April 2020 the paper had yellowed and was tearing along the folds.",
    "city.za is where the sketchbook comes back to life. The map on this site is traced from that first pencil plan. The towers in the paper are renders of the 2008 perspectives. The roads, the people and the news are new, but they all live in the city I started drawing at sixteen.",
  ],
  statement: {
    label: "A statement",
    head: "This is not only a way to see my old drawings again.",
    lines: [
      "AI helps me finish what a sixteen-year-old started in pencil. But bringing the sketches back to life was never the whole point.",
      "Coastal City is a universe: one home for my imagination, my concepts and my ideas. Every building, street, person and story lives in the same world and follows the same rules, so each new idea has a place to belong.",
      "From here, the city will give back. Designs, a fashion style, stories and products will come out of this universe, each one carrying a piece of the place it was born.",
    ],
    pillars: [
      ["Design", "Buildings, objects and spaces drawn from its streets"],
      ["Fashion", "A style worn by the people who live here"],
      ["Stories", "Lives, news and history set inside the city"],
      ["Ideas", "Concepts tested in a world before the real one"],
    ],
    end: "One city. Every idea I have, given a home.",
  },
  close: "It isn’t finished, and I hope it never will be. A city, real or imagined, should never be finished.",
};

// oldest first; `now` is what the drawing became on this site
const SKETCHES = [
  { src: "mangrove-house", date: "9 February 2008", title: "Mangrove house",
    note: "A “beachside future home” on a single stem above the sea: six floors, a garden deck, an air vent on the roof and a link to the train hub. The earliest dated page in the book." },
  { src: "avenue-skytrain", date: "Sunday 4 May 2008", title: "Downtown avenue and the domed station",
    note: "A stacked tower over a domed station on the elevated railway, a billboard on the corner tower and palm trees along the avenue.",
    now: { src: "assets/news/cbd-skytrain-dusk.webp", caption: "The same avenue, rendered: the skytrain over the station and the billboard tower." } },
  { src: "avenue-railway", date: "July 2008", title: "The railway canyon",
    note: "The elevated railway runs straight down a canyon of towers: a braced skywalk on the left, a lattice tower in the middle and a stepped spire rising on the right.",
    now: { src: "assets/news/railway-canyon-day.webp", caption: "The railway canyon today, from the skywalk: the lattice tower, the stepped spire and the viaduct." } },
  { src: "twin-towers", date: "5 October 2008", title: "Twin towers, malls and skywalk hub",
    note: "Office tower, 50 floors. Apartments, 52 floors. A 5-floor mall and a 12-floor mall, joined by a skywalk to the railway. Every label is in the margin.",
    now: { src: "assets/news/twin-towers-dusk.webp", caption: "The twin towers today, over the mall and its glass wedge entrance." }, spot: ["Twin"] },
  { src: "marina-wfc", date: "19 October 2008", title: "Marina and the World Finance Center",
    note: "The Monumen Perkembangan stands in a plaza of little islands, with the zig-zag braced tower and the World Finance Center behind it.",
    now: { src: "assets/news/wfc-monument-dusk.webp", caption: "The Monumen Perkembangan on the marina at dusk." }, spot: ["Marina", "Finance"] },
  { src: "hotel-tower", date: "2008", title: "Hotel tower",
    note: "A hotel tower with a ribbon of glass climbing its spine and a sweeping base.",
    now: { src: "assets/news/ribbon-hotel.webp", caption: "The Ribbon, the hotel the drawing became: the steel wave up its spine and the sweeping lobby." } },
  { src: "exo-nightclub", date: "2008", title: "EXO outdoor nightclub",
    note: "An upper crowd section, a wall for a graphic display, the DJ set and the crowd place, with an indoor club and a hotel next door." },
  { src: "abc-complex", date: "28 September 2010", title: "Buildings A, B and C",
    note: "Two years later: three buildings under one wave-shaped roof, with a 39-floor office tower behind. The drawing got bolder; the city kept growing." },
];

const skSrc = (k) => `assets/sketches2008/${k}.webp`;

function renderOrigins() {
  const root = $("#origins");
  if (!root) return;
  const T = ORIGINS_TEXT, name = esc(city.name || "Coastal City");
  const spotOf = (words) => (city.spots || []).find((s) => words.some((w) => s.name.toLowerCase().includes(w.toLowerCase())));
  root.innerHTML = `
  <div class="og-layout">
  <article class="og">
    <header class="og-head">
      <div class="og-kicker">${esc(T.kicker)}</div>
      <h1 class="og-title">${esc(T.head)}</h1>
      <p class="og-dek">${esc(T.dek)}</p>
      <div class="og-by"><b>${esc(T.by)}</b><span>Drawing ${name} since 2008</span></div>
    </header>

    <figure class="og-hero">
      <button class="og-zoom" data-og="${skSrc("first-map")}" aria-label="Open the first map larger"><img src="${skSrc("first-map")}" alt="The first pencil map of the city, 2008"></button>
      <figcaption><b>The first map, 2008.</b> Seaport and lighthouse, International Airport 2 on its island, the theme park and zoo, Central Park, South Park, the race circuit, the national park, residents areas A and B. Photographed in April 2020.</figcaption>
    </figure>

    <div class="og-text og-first">${T.intro.map((p) => `<p>${esc(p)}</p>`).join("")}</div>

    <section class="og-pair">
      <figure><button class="og-zoom" data-og="${skSrc("first-map")}"><img src="${skSrc("first-map")}" alt=""></button><figcaption><b>Then</b> · pencil, 2008</figcaption></figure>
      <figure><a href="#map"><img src="assets/plan.webp" alt="The city plan today"></a><figcaption><b>Now</b> · the plan on the <a href="#map">map</a></figcaption></figure>
    </section>

    <div class="og-text">${T.middle.map((p) => `<p>${esc(p)}</p>`).join("")}</div>

    <section class="og-book">
      <h2 class="og-label">The sketchbook, 2008–2010</h2>
      ${SKETCHES.map((k, i) => {
        const s = k.spot ? spotOf(k.spot) : null;
        const fig = (src, alt, tag, cap) => `<figure class="og-sk-fig"><button class="og-zoom" data-og="${esc(src)}" aria-label="Open larger"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy"></button><figcaption><b>${tag}</b> · ${cap}</figcaption></figure>`;
        return `<article class="og-sk">
        <div class="og-sk-rail"><span class="og-sk-n">${String(i + 1).padStart(2, "0")}</span><time>${esc(k.date)}</time></div>
        <div class="og-sk-body">
          <h3>${esc(k.title)}</h3>
          <p>${esc(k.note)}</p>
          <div class="og-sk-pics">
            ${fig(skSrc(k.src), `${k.title}, ${k.date}`, "Then", `pencil, ${esc(k.date)}`)}
            ${k.now ? fig(k.now.src, k.title, "Now", `${esc(k.now.caption)}${s ? ` <a href="#" data-map="${s.x},${s.y}">On the map</a>` : ""}`)
              : `<div class="og-sk-empty">Not built yet</div>`}
          </div>
        </div>
      </article>`;
      }).join("")}
    </section>

    <section class="og-statement">
      <div class="og-st-label">${esc(T.statement.label)}</div>
      <h2>${esc(T.statement.head)}</h2>
      ${T.statement.lines.map((p) => `<p>${esc(p)}</p>`).join("")}
      <ul class="og-pillars">${T.statement.pillars.map(([h, d]) => `<li><b>${esc(h)}</b><span>${esc(d)}</span></li>`).join("")}</ul>
      <p class="og-st-end">${esc(T.statement.end)}</p>
    </section>

    <p class="og-close">${esc(T.close)}</p>
    <div class="og-sign">— Nuriza</div>
    <nav class="og-next"><a href="#map">Explore the map</a><a href="#people">Meet the people</a><a href="#front">Read today’s paper</a></nav>
  </article>
  <aside class="og-side" id="archive" aria-label="The archive"></aside>
  </div>
  <dialog class="og-box" id="og-box"><button class="og-box-x" aria-label="Close">×</button><img alt=""></dialog>`;
  if (typeof renderArchive === "function") renderArchive();
}

document.addEventListener("click", (e) => {
  const root = $("#origins");
  if (!root || !root.contains(e.target)) return;
  const z = e.target.closest("[data-og]");
  const box = $("#og-box");
  if (z && box) { box.querySelector("img").src = z.dataset.og; box.showModal(); return; }
  if (box && (e.target === box || e.target.closest(".og-box-x"))) { box.close(); return; }
  const m = e.target.closest("[data-map]");
  if (m && typeof showOnMap === "function") { e.preventDefault(); const [x, y] = m.dataset.map.split(",").map(Number); showOnMap(x, y); }
});
