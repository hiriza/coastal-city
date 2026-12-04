/* city.za — the people of the city.
 *
 * Population model: every block of the street network holds residents according to its use and the kind of
 * district it is in (map scale M_PER_PX). Households and citizens are generated on demand from a seed made of
 * the block id, so the same citizen is always the same person, without storing millions of records.
 * Followed citizens are saved in city.followed (citizen ids).
 */
"use strict";

const M_PER_PX = 20; // one map pixel ≈ 20 m, so the toll ring is about 37 km around
// residents per hectare of block, by block use
const DENSITY = { residential: 150, mixed: 210, office: 12, retail: 18, civic: 4, industrial: 0, landmark: 0, park: 0 };
const KINDS = {
  downtown: { label: "Downtown", hh: 2.5, density: 1.25, age: [0.7, 0.7, 0.7, 0.8, 1.2, 1.45, 1.4, 1.2, 1.0, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.6, 0.55, 0.5] },
  residential: { label: "Residential", hh: 3.6, density: 1, age: [1.05, 1.05, 1.05, 1.0, 0.95, 0.95, 1.0, 1.05, 1.05, 1.0, 1.0, 1.0, 1.0, 0.95, 0.95, 0.95, 0.9, 0.9] },
  suburb: { label: "Suburb", hh: 3.9, density: 0.75, age: [1.15, 1.2, 1.2, 1.1, 0.8, 0.75, 0.9, 1.1, 1.15, 1.1, 1.0, 0.95, 0.9, 0.9, 0.85, 0.8, 0.8, 0.8] },
  gated: { label: "Gated estate", hh: 4.1, density: 0.4, age: [0.8, 0.9, 1.0, 1.05, 0.75, 0.6, 0.7, 0.9, 1.1, 1.25, 1.35, 1.35, 1.3, 1.25, 1.15, 1.0, 0.9, 0.8] },
  industrial: { label: "Port & industry", hh: 3.3, density: 0.5, age: [1, 1, 1, 1, 1.1, 1.2, 1.2, 1.1, 1, 1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.4] },
};
// a young, growing coastal city: share of residents per 5-year band (0–4 … 85+)
const AGE_BASE = [7.6, 7.7, 7.6, 7.5, 7.9, 8.2, 8.0, 7.6, 7.1, 6.5, 5.9, 5.0, 4.1, 3.2, 2.3, 1.6, 1.0, 0.7];
const BANDS = AGE_BASE.map((_, i) => (i === 17 ? "85+" : `${i * 5}–${i * 5 + 4}`));

/* ---------------- seeded randomness ---------------- */
function hashStr(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  return h1 >>> 0;
}
function rngOf(seed) {
  let a = typeof seed === "number" ? seed : hashStr(String(seed));
  const r = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < 4; i++) r(); // seeds that differ by one character start out alike: stir first
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.weighted = (pairs) => { const tot = pairs.reduce((s, p) => s + p[1], 0); let x = r() * tot; for (const p of pairs) { x -= p[1]; if (x <= 0) return p[0]; } return pairs[pairs.length - 1][0]; };
  r.shuffle = (arr) => { const a2 = [...arr]; for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; };
  return r;
}

/* ---------------- names ---------------- */
const GIVEN = {
  f: ["Ayu", "Putri", "Dewi", "Sari", "Nadia", "Citra", "Maya", "Rina", "Intan", "Kirana", "Laras", "Anisa", "Tiara", "Wulan", "Mei", "Lian", "Sofia", "Clara", "Hana", "Yuki",
    "Amara", "Leah", "Isabel", "Priya", "Nora", "Elena", "Mira", "Kartika", "Salsabila", "Aurelia", "Jasmine", "Felicia", "Grace", "Bunga", "Melati", "Zahra", "Alya", "Naomi", "Ruth", "Vania"],
  m: ["Adi", "Budi", "Rizky", "Arif", "Bayu", "Dimas", "Eko", "Fajar", "Gilang", "Hendra", "Irfan", "Joko", "Kevin", "Raka", "Satria", "Teguh", "Wahyu", "Yoga", "Daniel", "Lucas",
    "Kenji", "Arjun", "Marco", "Samuel", "Hiro", "Ethan", "Leon", "Rafael", "Bima", "Arya", "Gavin", "Nathan", "Reza", "Fikri", "Ilham", "Aditya", "Galih", "Wira", "Jonas", "Oscar"],
};
const FAMILY = ["Pratama", "Wijaya", "Santoso", "Halim", "Kusuma", "Tan", "Lim", "Siregar", "Nasution", "Hartono", "Gunawan", "Sutanto", "Rahman", "Hidayat", "Saputra", "Wibowo",
  "Setiawan", "Purnomo", "Lubis", "Harahap", "Tanoto", "Salim", "Chandra", "Liem", "Hakim", "Permana", "Ramadhan", "Silva", "Morgan", "Chen", "Nakamura", "Rossi", "Kim", "Patel",
  "Okafor", "Martin", "Novak", "Haddad", "Fernandes", "Weber", "Sato", "Park", "Nguyen", "Santos", "Muller", "Dubois", "Mahendra", "Adiwijaya", "Surya", "Kartadinata"];
const HOBBIES = ["jogs the Reservoir loop before sunrise", "never misses a Race Circuit weekend", "fishes off the Lighthouse pier", "plays in a Sunday futsal league",
  "keeps a balcony garden of chillies and orchids", "rides the Theme Park coaster on every birthday", "paints the harbour at dusk", "sings in a neighbourhood choir",
  "collects vinyl from the night markets", "cycles the park paths at the weekend", "plays the golf course twice a month", "volunteers at the National Park ranger station",
  "bakes for the local market", "plays chess at the Central Park tables", "photographs the toll ring at night", "swims in the bay every morning", "restores old motorbikes",
  "runs a food stall on weekends", "teaches kids to code on Saturdays", "birdwatches in South Park"];

/* ---------------- jobs and where people work ---------------- */
// sector: [titles], workplace = a spot whose name matches one of the words, or a district of a kind
const SECTORS = [
  ["port", ["dock crane operator", "port logistics planner", "customs officer", "ship pilot", "warehouse supervisor"], { spot: ["Seaport", "Port"], kind: "industrial" }, 9],
  ["air", ["air traffic controller", "flight attendant", "aircraft engineer", "ground crew lead", "airline pilot"], { spot: ["Airport"] }, 5],
  ["finance", ["investment analyst", "bank teller", "insurance broker", "accountant", "fintech developer"], { spot: ["Finance", "Marina"] }, 9],
  ["retail", ["shop owner", "mall manager", "barista", "chef", "fashion buyer", "market trader"], { spot: ["mall", "Twin"], kind: "downtown" }, 13],
  ["leisure", ["ride technician", "race marshal", "golf caddie", "event producer", "tour guide", "hotel concierge"], { spot: ["Theme", "Race", "Golf"] }, 7],
  ["health", ["nurse", "doctor", "pharmacist", "paramedic", "physiotherapist"], { kind: "local" }, 9],
  ["education", ["teacher", "university lecturer", "school principal", "librarian", "kindergarten teacher"], { kind: "local" }, 9],
  ["public", ["city planner", "police officer", "firefighter", "toll ring operator", "park ranger", "bus driver"], { kind: "local", spot: ["Park"] }, 9],
  ["build", ["civil engineer", "architect", "site foreman", "electrician", "welder"], { kind: "industrial" }, 9],
  ["tech", ["software engineer", "game designer", "data scientist", "product designer", "content creator"], { kind: "downtown" }, 8],
  ["craft", ["tailor", "mechanic", "baker", "carpenter", "florist", "photographer"], { kind: "local" }, 8],
];
const TITLE_SECTOR = Object.fromEntries(SECTORS.flatMap(([k, ts]) => ts.map((t) => [t, k])));

/* ---------------- the model ---------------- */
let PM = null, PMkey = "";

function areaPx(pts) { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]) * W * H; return Math.abs(a / 2); }
function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function districtKind(f) {
  if (f.gated) return "gated";
  if (["downtown", "commercial", "mixed"].includes(f.kind)) return "downtown";
  if (f.kind === "residential") return "residential";
  if (f.kind === "industrial") return "industrial";
  return f.fill === "built" ? "downtown" : "suburb";
}
function districtName(f, used) {
  let n = String(f.name || "").split(" / ")[0].trim();
  if (!n) { const [x, y] = centroid(f); const k = cellOf(x, y); n = "Ward " + cellId(k.c, k.r); }
  else if (n.length <= 2) n = "District " + n;
  let out = n, i = 2;
  while (used.has(out)) out = `${n} ${i++}`;
  used.add(out);
  return out;
}

function popModel() {
  const feats = city.features || [];
  const key = feats.length + ":" + (city.networkVersion || 0) + ":" + (city.baseMapping || 0);
  if (PM && PMkey === key) return PM;
  const plots = feats.filter((f) => f.type === "plot" && f.pts.length > 2 && f.kind !== "green" && f.fill !== "park" && !["leisure", "transport", "water"].includes(f.kind));
  const used = new Set();
  const districts = plots.map((f) => ({ id: f.id, f, name: districtName(f, used), kind: districtKind(f), pop: 0, hh: 0, blocks: [], ha: 0, cx: centroid(f)[0], cy: centroid(f)[1] }));
  const byId = Object.fromEntries(districts.map((d) => [d.id, d]));
  const blocks = [];
  for (const b of feats) {
    if (b.type !== "block" || b.pts.length < 3) continue;
    const [cx, cy] = centroid(b);
    let d = b.plot && byId[b.plot];
    if (!d) d = districts.find((dd) => inPoly(cx, cy, dd.f.pts));
    if (!d) continue;
    const K = KINDS[d.kind];
    const ha = (areaPx(b.pts) * M_PER_PX * M_PER_PX) / 10000;
    const dens = (DENSITY[b.kind] ?? DENSITY.residential) * K.density;
    const pop = Math.round(ha * dens);
    const hh = Math.max(pop > 0 ? 1 : 0, Math.round(pop / K.hh));
    const blk = { id: b.id, d, pop, hh, ha, x: cx, y: cy, pts: b.pts, kind: b.kind };
    blocks.push(blk); d.blocks.push(blk); d.pop += pop; d.hh += hh; d.ha += ha;
  }
  const live = districts.filter((d) => d.pop > 0);
  const total = live.reduce((s, d) => s + d.pop, 0);
  // age structure: district kind shifts the city's base pyramid
  const ages = AGE_BASE.map(() => 0);
  for (const d of live) {
    // each district leans a little younger or older than others of its kind
    const tilt = (rngOf("age " + d.id)() - 0.5) * 0.6;
    const w = AGE_BASE.map((v, i) => v * KINDS[d.kind].age[i] * Math.max(0.2, 1 + (tilt * (i - 7)) / 7));
    const sum = w.reduce((a, b) => a + b, 0);
    d.ages = w.map((v) => (v / sum) * d.pop);
    d.ages.forEach((v, i) => (ages[i] += v));
    d.median = medianAge(d.ages);
  }
  // workplaces: spots and districts that employ people
  const spots = city.spots || [];
  PM = { districts: live.sort((a, b) => b.pop - a.pop), blocks: blocks.filter((b) => b.pop > 0), total, hh: live.reduce((s, d) => s + d.hh, 0), ages, median: medianAge(ages), spots, byBlock: Object.fromEntries(blocks.map((b) => [b.id, b])),
    jobsAt: { industrial: live.filter((d) => d.kind === "industrial"), downtown: live.filter((d) => d.kind === "downtown") } };
  PM.byDistrict = Object.fromEntries(live.map((d) => [d.id, d]));
  PMkey = key;
  return PM;
}
function medianAge(bands) {
  const tot = bands.reduce((a, b) => a + b, 0); let acc = 0;
  for (let i = 0; i < bands.length; i++) { if (acc + bands[i] >= tot / 2) return Math.round((i * 5 + ((tot / 2 - acc) / (bands[i] || 1)) * 5) * 10) / 10; acc += bands[i]; }
  return 0;
}

/* ---------------- households and citizens ---------------- */
function citizenAge(r, lo, hi) { return r.int(lo, hi); }
function makePerson(r, house, role, sex, age, family) {
  return { role, sex, age, given: r.pick(GIVEN[sex]), family };
}
function household(blockId, i) {
  const m = popModel(); const b = m.byBlock[blockId];
  if (!b || i < 0 || i >= b.hh) return null;
  const r = rngOf(`${blockId}/${i}`);
  const kind = b.d.kind;
  const type = r.weighted({
    downtown: [["single", 34], ["couple", 22], ["family", 26], ["shared", 12], ["single parent", 6]],
    residential: [["single", 12], ["couple", 16], ["family", 50], ["multigen", 14], ["single parent", 8]],
    suburb: [["single", 8], ["couple", 14], ["family", 54], ["multigen", 18], ["single parent", 6]],
    gated: [["couple", 22], ["family", 52], ["multigen", 22], ["single", 4]],
    industrial: [["single", 30], ["couple", 18], ["family", 36], ["shared", 16]],
  }[kind]);
  const fam = r.pick(FAMILY);
  const ppl = [];
  const adultAge = () => citizenAge(r, kind === "gated" ? 34 : 24, kind === "gated" ? 66 : 58);
  if (type === "single") ppl.push(makePerson(r, 0, "lives alone", r() < 0.5 ? "f" : "m", citizenAge(r, 21, 78), fam));
  if (type === "shared") { const n = r.int(2, 4); for (let k = 0; k < n; k++) ppl.push(makePerson(r, 0, "housemate", r() < 0.5 ? "f" : "m", citizenAge(r, 19, 31), r.pick(FAMILY))); }
  if (["couple", "family", "multigen"].includes(type)) {
    const a = adultAge(), b2 = Math.max(20, a + r.int(-5, 5));
    ppl.push(makePerson(r, 0, "parent", "m", a, fam), makePerson(r, 0, "parent", "f", b2, fam));
    if (type === "couple") ppl.forEach((p) => (p.role = "partner"));
  }
  if (type === "single parent") ppl.push(makePerson(r, 0, "parent", r() < 0.75 ? "f" : "m", citizenAge(r, 26, 50), fam));
  if (["family", "multigen", "single parent"].includes(type)) {
    const parentAge = Math.min(...ppl.map((p) => p.age));
    const n = r.weighted([[1, 34], [2, 40], [3, 18], [4, 8]]);
    for (let k = 0; k < n; k++) ppl.push(makePerson(r, 0, "child", r() < 0.5 ? "f" : "m", Math.max(0, Math.min(parentAge - 19, r.int(0, 22))), fam));
  }
  if (type === "multigen") {
    const old = Math.max(...ppl.map((p) => p.age)) + r.int(24, 32);
    ppl.push(makePerson(r, 0, "grandparent", r() < 0.6 ? "f" : "m", Math.min(96, old), fam));
  }
  const id = `${blockId}~${i}`;
  const members = ppl.map((p, k) => finishCitizen(p, `${id}~${k}`, b, rngOf(`${id}~${k}`)));
  return { id, type, family: fam, block: b, district: b.d, members };
}
function finishCitizen(p, id, b, r) {
  const c = { ...p, id, block: b, district: b.d, name: `${p.given} ${p.family}` };
  const year = new Date().getFullYear();
  c.born = year - c.age;
  c.birthday = [r.int(1, 12), r.int(1, 28)];
  c.hobby = r.pick(HOBBIES);
  if (c.age < 5) c.job = { title: "toddler", at: null };
  else if (c.age < 18) c.job = { title: c.age < 12 ? "primary school pupil" : "secondary school student", at: localPlace(b, "school") };
  else if (c.age < 23 && r() < 0.55) c.job = { title: "university student", at: { name: "Coastal City University", x: 0.43, y: 0.58 } };
  else if (c.age >= 65) c.job = { title: "retired " + r.pick(SECTORS)[1][0], at: null, retired: true };
  else if (r() < 0.06) c.job = { title: "looking for work", at: null };
  else {
    const s = r.weighted(SECTORS.map((x) => [x, x[3]]));
    c.job = { title: r.pick(s[1]), sector: s[0], at: workplace(s[2], b, r) };
  }
  // routing is work, so the commute is found only when something asks for it, then kept
  let cm;
  Object.defineProperty(c, "commute", { enumerable: true, get: () => (cm === undefined ? (cm = commute(c)) : cm) });
  return c;
}
function localPlace(b, what) { return { name: `${b.d.name} ${what === "school" ? "School" : "Clinic"}`, x: b.d.cx, y: b.d.cy, local: true }; }
function workplace(w, b, r) {
  const m = popModel();
  const spots = (w.spot ? m.spots.filter((s) => w.spot.some((k) => s.name.toLowerCase().includes(k.toLowerCase()))) : []);
  if (spots.length && (w.kind !== "local" || r() < 0.35)) { const s = r.pick(spots); return { name: s.name, x: s.x, y: s.y, spot: s.id }; }
  if (w.kind === "local") return { name: `${b.d.name}`, x: b.d.cx, y: b.d.cy, local: true };
  const ds = m.jobsAt[w.kind] || [];
  if (ds.length) {
    // most people work in a district not too far away
    const near = [...ds].sort((a, c) => Math.hypot(a.cx - b.x, a.cy - b.y) - Math.hypot(c.cx - b.x, c.cy - b.y)).slice(0, 4);
    const d = r.pick(near); return { name: d.name, x: d.cx, y: d.cy };
  }
  return { name: b.d.name, x: b.d.cx, y: b.d.cy, local: true };
}
function interchangeNear(x, y) {
  const t = (city.features || []).find((f) => f.junctions);
  if (!t) return null;
  return t.junctions.reduce((best, j) => (!best || Math.hypot(j.at[0] - x, j.at[1] - y) < Math.hypot(best.at[0] - x, best.at[1] - y) ? j : best), null);
}
// how a citizen gets about the city: one vehicle per person, so every trip they make is consistent
const CAR_SHARE = { gated: 0.9, suburb: 0.6, residential: 0.45, downtown: 0.25, industrial: 0.4 };
function vehicleOf(c) {
  if (c.vehicle) return c.vehicle;
  if (c.age < 18) return "kid";
  const r = rngOf("vehicle " + c.id);
  if (c.age >= 75) return r() < 0.3 ? "car" : "transit";
  if (r() < (CAR_SHARE[c.district.kind] ?? 0.4)) return "car";
  return r() < 0.45 ? "moto" : r() < 0.4 ? "bike" : "transit";
}
const VEHICLE = { car: "has a car", moto: "rides a motorbike", bike: "cycles", transit: "uses buses", kid: "travels with family or by bus" };
// where the citizen works or studies; local jobs and schools are a block in the neighbourhood
function workPlace(c) {
  const at = c.job.at;
  if (!at) return null;
  if (!at.local) return { x: at.x, y: at.y, name: at.name, local: false };
  const p = placeNear(rngOf("work " + c.id), c.block.x, c.block.y, ["mixed", "civic", "office"], 12);
  return { x: p.x, y: p.y, name: at.name, local: true };
}
// one trip: choose how this citizen travels, then route it on the street network (roads.js) for that mode
const LEG_MODES = { // mode shown, words, routing profile, minutes waiting/parking, slowdown for stops
  walk: ["walk", "on foot", "walk", 1, 1], cycle: ["cycle", "by bike", "bike", 2, 1], moto: ["moto", "by motorbike", "moto", 3, 1.05],
  car: ["drive", "by car", "car", 5, 1.1], parent: ["drive", "with a parent by car", "car", 6, 1.1],
  cbus: ["bus", "by city bus", "cbus", 7, 1.35], xbus: ["bus", "by express bus", "bus", 9, 1.2],
};
function legMode(c, km) {
  const v = vehicleOf(c);
  if (km < 1.2) return "walk";
  if (v === "kid") return c.age < 12 ? "parent" : km < 4 ? "cycle" : "cbus";
  if (v === "bike" && km < 6) return "cycle";
  if (v === "moto") return "moto";
  if (v === "car") return "car";
  return km < 5 ? "cbus" : "xbus";
}
function leg(c, a, b) {
  const crow = (Math.hypot((b.x - a.x) * W, (b.y - a.y) * H) * M_PER_PX * 1.3) / 1000;
  const [mode, words, prof, wait, slow] = LEG_MODES[legMode(c, crow)];
  const r = typeof findRoute === "function" ? findRoute(a, b, prof) : null;
  if (!r) { // no route found: a straight line at a rough speed
    const kmh = { walk: 4.8, bike: 14, moto: 28, car: 30, cbus: 18, bus: 24 }[prof];
    return { a, b, km: crow, mode, how: words, min: Math.round((crow / kmh) * 60 + wait), path: [[a.x, a.y], [b.x, b.y]], via: "" };
  }
  const toll = r.ja && r.jb && r.ja.id !== r.jb.id;
  return { a, b, km: r.km, mode, how: toll ? `${words} on the toll ring, ${r.ja.id} → ${r.jb.id}` : words, min: Math.max(1, Math.round(r.min * slow + wait)),
    path: r.path, via: routeSummary(r), ja: toll ? r.ja : null, jb: toll ? r.jb : null };
}
function commute(c) {
  const w = workPlace(c);
  return w ? leg(c, { x: c.block.x, y: c.block.y }, w) : null;
}
function citizen(id) {
  const [blockId, hh, k] = String(id).split("~");
  const h = household(blockId, +hh);
  return h ? h.members[+k] || null : null;
}
function randomCitizen(seed, filter) {
  const m = popModel(); const r = rngOf(seed);
  for (let tries = 0; tries < 40; tries++) {
    let x = r() * m.total, b = m.blocks[0];
    for (const bl of m.blocks) { x -= bl.pop; if (x <= 0) { b = bl; break; } }
    const h = household(b.id, r.int(0, b.hh - 1));
    const pool = h ? h.members.filter((c) => !filter || filter(c)) : [];
    if (pool.length) return r.pick(pool);
  }
  return null;
}
const HH_LABEL = { multigen: "three generations", family: "family", couple: "couple", single: "lives alone", shared: "shared house", "single parent": "single parent" };
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const describe = (c) => `${c.age}, ${c.job.title}${c.job.at && !c.job.at.local && !c.job.retired ? " at " + c.job.at.name : ""}, from ${c.district.name}`;

/* ---------------- People page ---------------- */
let peopleState = { district: null, block: null, hhPage: 0, citizen: null };
function followed() { return (city.followed = city.followed || []); }
function toggleFollow(id) {
  const f = followed(); const i = f.indexOf(id);
  if (i >= 0) f.splice(i, 1); else f.unshift(id);
  save(); renderPeople();
}

function bigFigure(n) {
  const s = fmt(n); const cut = s.length > 4 ? s.length - 3 : s.length;
  return `${s.slice(0, cut)}<span class="dim">${s.slice(cut)}</span>`;
}
function renderPeople(h) {
  const root = $("#people");
  if (!root) return;
  const m = popModel();
  if (h && h.startsWith("citizen-")) { const c = citizen(decodeURIComponent(h.slice(8))); if (c) { peopleState.citizen = c.id; peopleState.block = c.block.id; peopleState.district = c.district.id; peopleState.notable = null; } }
  if (h && h.startsWith("notable-") && typeof notableOf === "function" && notableOf(h.slice(8))) { peopleState.notable = h.slice(8); }
  const st = peopleState;
  const d = st.district ? m.byDistrict[st.district] : null;
  const ages = d ? d.ages : m.ages;
  const maxBand = Math.max(...ages);
  const builtKm2 = m.districts.reduce((s, x) => s + x.ha, 0) / 100;
  const kinds = Object.keys(KINDS).map((k) => [k, m.districts.filter((x) => x.kind === k).reduce((s, x) => s + x.pop, 0)]).filter((x) => x[1] > 0);
  const c = st.citizen ? citizen(st.citizen) : null;
  const nb = st.notable && typeof notableOf === "function" ? notableOf(st.notable) : null;
  root.innerHTML = `
  <section class="ppl-head">
    <div class="crumbs">${esc(city.name || "My city")} <span>›</span> People</div>
    <h1 class="h1">The people of ${esc(city.name || "the city")}</h1>
    <p class="meta">A model of who lives here, worked out from every block of the street network: ${fmt(m.blocks.length)} blocks with homes in ${m.districts.length} districts. Pick a district, a block or a household to meet the people who live there.</p>
  </section>
  <div class="ppl-layout">
  <div class="ppl-main">
  ${nb ? `<article class="card ppl-citizen ppl-notable" id="ppl-citizen">${notableCard(nb)}</article>` : ""}
  <section class="ppl-grid">
    <article class="card ppl-total">
      <h2>${d ? esc(d.name) : "Population"}</h2>
      <p class="sub">${d ? KINDS[d.kind].label + " · " + fmt(d.blocks.length) + " blocks" : "Everyone who lives in the city"}</p>
      <div class="big-figure">${bigFigure(d ? d.pop : m.total)}</div>
      <div class="minis">
        <div class="mini"><small>Households</small><b>${fmt(d ? d.hh : m.hh)}</b></div>
        <div class="mini"><small>Median age</small><b>${d ? d.median : m.median}</b></div>
        <div class="mini"><small>People per km²</small><b>${fmt(d ? d.pop / (d.ha / 100) : m.total / builtKm2)}</b></div>
      </div>
      ${d ? `<button class="pill soft sm" data-act="all">Whole city</button>` : `<div class="stack-bar">${kinds.map(([k, v]) => `<span class="k-${k}" style="flex:${v}" title="${KINDS[k].label}: ${fmt(v)}"></span>`).join("")}</div>
      <ul class="legend">${kinds.map(([k, v]) => `<li><i class="k-${k}"></i>${KINDS[k].label}<b>${Math.round((v / m.total) * 100)}%</b></li>`).join("")}</ul>`}
    </article>
    <article class="card ppl-ages">
      <h2>Age</h2><p class="sub">${d ? "In " + esc(d.name) : "Across the city"}, in five-year groups</p>
      <div class="pyramid">${ages.map((v, i) => ({ v, i })).reverse().map(({ v, i }) => `<div class="pyr-row"><span>${BANDS[i]}</span><i style="width:${(v / maxBand) * 100}%"></i><b>${fmt(v)}</b></div>`).join("")}</div>
    </article>
  </section>
    <article class="card ppl-picker">
      <div class="card-head"><h2>Meet the citizens</h2><button class="pill dark sm" data-act="random">Pick someone at random</button></div>
      <p class="sub">Click a block on the map to see who lives there.</p>
      <svg class="ppl-map" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${pickMapSVG(m, d)}</svg>
      ${followed().length ? `<div class="follow-row"><small>Following</small>${followed().map((id) => { const fc = citizen(id); return fc ? `<button class="chip" data-cit="${esc(id)}">${esc(fc.name)}</button>` : ""; }).join("")}</div>` : ""}
      ${st.block ? blockPanel(m.byBlock[st.block]) : ""}
    </article>
    ${!nb && c ? `<article class="card ppl-citizen" id="ppl-citizen">${citizenCard(c)}</article>` : ""}
    <article class="card ppl-districts">
      <div class="card-head"><h2>Districts</h2><span class="sub">by population</span></div>
      <div class="dtable-wrap"><table class="dtable"><thead><tr><th>District</th><th>Kind</th><th class="n">People</th><th></th><th class="n">Median age</th></tr></thead><tbody>
      ${m.districts.map((x) => `<tr data-dist="${x.id}" class="${x.id === st.district ? "on" : ""}"><td>${esc(x.name)}</td><td>${KINDS[x.kind].label}</td><td class="n">${fmt(x.pop)}</td><td class="bar"><i style="width:${(x.pop / m.districts[0].pop) * 100}%"></i></td><td class="n">${x.median}</td></tr>`).join("")}
      </tbody></table></div>
    </article>
  </div>
  ${typeof notablesStrip === "function" ? `<aside class="ppl-side">${notablesStrip(st.notable)}</aside>` : ""}
  </div>`;
  if (h && h.startsWith("notable-")) requestAnimationFrame(() => document.getElementById("ppl-citizen")?.scrollIntoView({ behavior: "smooth", block: "start" }));
}
function pickMapSVG(m, d) {
  const pts = (p) => p.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(" ");
  const water = (city.features || []).filter((f) => f.type === "water").map((f) => `<polygon class="w" points="${pts(f.pts)}"/>`).join("");
  const maxD = Math.max(...m.blocks.map((b) => b.pop / b.ha));
  const blocks = m.blocks.map((b) => `<polygon class="b${d && b.d.id !== d.id ? " dim" : ""}${b.id === peopleState.block ? " on" : ""}" data-blk="${b.id}" style="--o:${(0.25 + 0.75 * (b.pop / b.ha / maxD)).toFixed(2)}" points="${pts(b.pts)}"/>`).join("");
  const walls = (city.features || []).filter((f) => f.gated).map((f) => `<polygon class="g" points="${pts(f.pts)}"/>`).join("");
  return water + blocks + walls;
}
function blockPanel(b) {
  if (!b) return "";
  const per = 6, pages = Math.ceil(b.hh / per), p = Math.min(peopleState.hhPage, pages - 1);
  const rows = [];
  for (let i = p * per; i < Math.min(b.hh, (p + 1) * per); i++) {
    const h = household(b.id, i);
    rows.push(`<li><span class="hh-name">The ${esc(h.family)} household <small>${HH_LABEL[h.type] || h.type}</small></span>${h.members.map((c) => `<button class="chip${c.id === peopleState.citizen ? " on" : ""}" data-cit="${esc(c.id)}">${esc(c.given)} <small>${c.age}</small></button>`).join("")}</li>`);
  }
  return `<div class="blk-panel"><div class="blk-head"><b>A block in ${esc(b.d.name)}</b><span class="sub">${fmt(b.pop)} people · ${fmt(b.hh)} households</span></div>
    <ul class="hh-list">${rows.join("")}</ul>
    ${pages > 1 ? `<div class="hh-pager"><button class="icon" data-act="prev" ${p === 0 ? "disabled" : ""}>←</button><span>Households ${p * per + 1}–${Math.min(b.hh, (p + 1) * per)} of ${fmt(b.hh)}</span><button class="icon" data-act="next" ${p >= pages - 1 ? "disabled" : ""}>→</button></div>` : ""}</div>`;
}
function citizenCard(c) {
  const h = household(c.block.id, +c.id.split("~")[1]);
  const on = followed().includes(c.id);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `<div class="cit-wrap"><div class="cit-info"><div class="card-head"><div><div class="cit-kicker">Citizen</div><h2 class="cit-name">${esc(c.name)}</h2></div>
      <button class="pill ${on ? "dark" : "soft"} sm" data-act="follow" data-id="${esc(c.id)}">${on ? "Following" : "Follow"}</button></div>
    <p class="cit-line">${c.age} · ${c.sex === "f" ? "woman" : "man"} · born ${months[c.birthday[0] - 1]} ${c.birthday[1]}, ${c.born}</p>
    <dl class="cit-facts">
      <dt>Work</dt><dd>${esc(cap(c.job.title))}${c.job.at && !c.job.at.local ? ` at <a href="#" data-map="${c.job.at.x},${c.job.at.y}">${esc(c.job.at.name)}</a>` : c.job.at ? ` in ${esc(c.job.at.name)}` : ""}</dd>
      ${c.commute ? `<dt>Commute</dt><dd>${esc(cap(c.commute.how))} · ${c.commute.km.toFixed(1)} km, about ${c.commute.min} min${c.commute.via ? `<small class="cit-via">${esc(cap(c.commute.via))}</small>` : ""}</dd>` : ""}
      <dt>Home</dt><dd><a href="#" data-map="${c.block.x},${c.block.y}">${esc(c.district.name)}</a> · ${KINDS[c.district.kind].label.toLowerCase()}</dd>
      <dt>Gets about</dt><dd>${cap(VEHICLE[vehicleOf(c)])}</dd>
      <dt>Spare time</dt><dd>${esc(cap(c.hobby))}</dd>
      <dt>Household</dt><dd>${h.members.map((x) => `<button class="chip${x.id === c.id ? " on" : ""}" data-cit="${esc(x.id)}">${esc(x.given)} <small>${x.age} · ${x.role}</small></button>`).join("")}</dd>
    </dl></div>${dayView(c)}</div>`;
}
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

/* ---------------- a day in the life ----------------
 * Where a citizen goes in a week (home, work or school, gym, the place of their hobby, the market) and how they
 * get there: walking, cycling, bus, motorbike, or by car along the Inner Toll Ring between interchanges.
 * Everything comes from the citizen's seed, so it is the same each time. */
const GYMS = ["Tide Fitness", "Breakwater Gym", "Iron Harbour", "Pulse Studio", "Lighthouse Boxing Club", "Monsoon CrossFit", "Lotus Yoga Loft", "Bayside Swim Club", "Summit Climbing Wall"];
// a hobby happens at a spot (by name), at home, or somewhere in the neighbourhood
const HOBBY_AT = [[/reservoir/i, "Reservoir"], [/race circuit/i, "Race"], [/lighthouse/i, "Lighthouse"], [/theme park|coaster/i, "Theme"], [/golf/i, "Golf"],
  [/national park/i, "National Park"], [/south park/i, "South Park"], [/central park|chess|park paths/i, "Central Park"], [/harbour|bay every/i, "Harbour Bridge"],
  [/toll ring/i, "@ring"], [/night market|food stall|vinyl/i, "@downtown"], [/balcony|motorbike/i, "@home"]];
function placeNear(r, x, y, kinds, n = 25) {
  const m = popModel();
  const bs = m.blocks.filter((b) => !kinds || kinds.includes(b.kind));
  const near = bs.map((b) => [b, (b.x - x) ** 2 + (b.y - y) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, n);
  const b = near.length ? r.pick(near)[0] : null;
  return b ? { x: b.x, y: b.y, district: b.d.name } : { x, y, district: "" };
}
const hm = (mins) => `${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
function dayOf(c) {
  const r = rngOf("day " + c.id), S = (city.spots || []);
  const home = { key: "H", label: "Home", name: c.district.name, x: c.block.x, y: c.block.y };
  const places = [home], legs = [], week = [];
  const kid = c.age < 18, at = c.job.at;
  // work or school
  let work = null;
  const wp = workPlace(c);
  if (wp) work = { key: kid ? "S" : "W", label: kid ? "School" : "Work", name: wp.name, x: wp.x, y: wp.y, local: wp.local };
  // gym or sport
  let gym = null;
  if (c.age >= 16 && c.age < 75 && r() < (c.age < 40 ? 0.6 : 0.4)) {
    const base = work && r() < 0.5 ? work : home;
    gym = { key: "G", label: "Gym", name: r.pick(GYMS), ...placeNear(r, base.x, base.y, ["mixed"], 20) };
    gym.name += gym.district ? `, ${gym.district}` : "";
  }
  // the hobby
  let hob = null;
  const rule = HOBBY_AT.find(([re]) => re.test(c.hobby));
  if (rule) {
    const k = rule[1];
    if (k === "@ring") { const j = interchangeNear(c.block.x, c.block.y); if (j) hob = { key: "★", label: "Spare time", name: `${j.id} ${j.name} interchange`, x: j.at[0], y: j.at[1] }; }
    else if (k === "@downtown") { const ds = popModel().jobsAt.downtown; const d = ds.length ? ds.reduce((b, x) => (Math.hypot(x.cx - c.block.x, x.cy - c.block.y) < Math.hypot(b.cx - c.block.x, b.cy - c.block.y) ? x : b)) : null; if (d) hob = { key: "★", label: "Spare time", name: `night market, ${d.name}`, x: d.cx, y: d.cy }; }
    else if (k !== "@home") { const s = S.find((x) => x.name.toLowerCase().includes(k.toLowerCase())); if (s) hob = { key: "★", label: "Spare time", name: s.name, x: s.x, y: s.y }; }
  }
  if (!hob && rule && rule[1] === "@home") hob = null;
  else if (!hob) hob = { key: "★", label: "Spare time", name: "the neighbourhood", ...placeNear(r, c.block.x, c.block.y, ["mixed", "civic"], 15) };
  // weekly shop
  const market = c.age >= 18 ? { key: "M", label: "Market", name: `Market, ${c.district.name}`, ...placeNear(r, c.block.x, c.block.y, ["mixed"], 10) } : null;
  [work, gym, hob, market].forEach((p) => p && places.push(p));

  // the weekday
  const wake = kid ? 390 : c.job.retired || !at ? 420 + r.int(0, 60) : 330 + r.int(0, 60);
  week.push({ t: wake, text: `Wakes up at home in ${esc(c.district.name)}` });
  let now = wake + r.int(30, 60);
  if (work) {
    const l = leg(c, home, work); legs.push(l);
    week.push({ t: now, text: `Leaves for ${kid ? "school" : "work"} ${l.how}: ${l.km.toFixed(1)} km, ${l.min} min`, via: l.via, mode: l.mode });
    now += l.min; week.push({ t: now, text: `${kid ? "Classes" : "Starts work"} ${work.local ? "in" : "at"} ${esc(work.name)}` });
    now = kid ? 900 : Math.max(now + 480 + r.int(0, 60), 1020);
    let from = work;
    if (gym) { const lg = leg(c, work, gym); legs.push(lg); week.push({ t: now, text: `${gym.name.split(",")[0]} after ${kid ? "school" : "work"} (${lg.how}, ${lg.min} min), ${r.pick(["Monday, Wednesday and Friday", "Tuesday and Thursday", "every weekday", "three evenings a week"])}`, mode: lg.mode }); now += lg.min + 75; from = gym; }
    const back = leg(c, from, home); legs.push(back);
    week.push({ t: now, text: `Home ${back.how} (${back.min} min)`, via: back.via, mode: back.mode }); now += back.min;
  } else if (gym) {
    const lg = leg(c, home, gym); legs.push(lg, { ...leg(c, gym, home), hide: true });
    week.push({ t: now + 60, text: `Morning session at ${esc(gym.name)} (${lg.how}, ${lg.min} min)`, mode: lg.mode });
    now += 240;
  }
  if (c.age < 5) week.push({ t: 540, text: "Day at home and the playground with family" });
  else if (!work && c.age >= 18) {
    week.push({ t: wake + 60, text: `Morning walk around ${esc(c.district.name)}` });
    if (market) week.push({ t: 690, text: `Coffee and lunch with friends near the market` });
  }
  week.push({ t: Math.max(now + 30, 1140), text: `Dinner with the household` });
  week.sort((a, b) => a.t - b.t);
  // the weekend
  const weekend = [];
  if (hob) { const lh = leg(c, home, hob); legs.push(lh); weekend.push({ text: `${cap(c.hobby)}: ${esc(hob.name)}, ${lh.how} (${lh.min} min)`, mode: lh.mode }); }
  else weekend.push({ text: `${cap(c.hobby)}, at home` });
  if (market) { const lm = leg(c, home, market); legs.push(lm); weekend.push({ text: `Saturday shop at the market (${lm.how}, ${lm.min} min)`, mode: lm.mode }); }
  return { places, legs, week, weekend };
}
function dayView(c) {
  const D = dayOf(c);
  const xs = D.legs.flatMap((l) => l.path.map((p) => p[0])).concat(D.places.map((p) => p.x));
  const ys = D.legs.flatMap((l) => l.path.map((p) => p[1])).concat(D.places.map((p) => p.y));
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = 0.04; x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  // never closer than a few districts across, so a short walk still shows its neighbourhood
  const minW = 0.16;
  if (x1 - x0 < minW) { const m = (x0 + x1) / 2; x0 = m - minW / 2; x1 = m + minW / 2; }
  if (y1 - y0 < minW) { const m = (y0 + y1) / 2; y0 = m - minW / 2; y1 = m + minW / 2; }
  // keep the frame 4:3 like the map
  let w = (x1 - x0) * W, h = (y1 - y0) * H;
  if (w / h > 4 / 3) { const nh = w * 0.75; y0 -= (nh - h) / 2 / H; h = nh; } else { const nw = h / 0.75; x0 -= (nw - w) / 2 / W; w = nw; }
  const vb = `${(x0 * W).toFixed(1)} ${(y0 * H).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`, k = w / 400;
  const P = (p) => `${(p[0] * W).toFixed(1)},${(p[1] * H).toFixed(1)}`;
  const toll = (city.features || []).find((f) => f.junctions);
  const water = (city.features || []).filter((f) => f.type === "water").map((f) => `<polygon class="w" points="${f.pts.map(P).join(" ")}"/>`).join("");
  const blocks = popModel().blocks.filter((b) => b.x > x0 - 0.02 && b.x < x0 + w / W + 0.02 && b.y > y0 - 0.02 && b.y < y0 + h / H + 0.02).map((b) => `<polygon class="b" points="${b.pts.map(P).join(" ")}"/>`).join("");
  const inView = (f) => f.pts.some(([x, y]) => x > x0 && x < x0 + w / W && y > y0 && y < y0 + h / H);
  const SW = { toll: 0, highway: 2.2, avenue: 1.6, street: 1.1, lane: 0.8, local: 0.6, walk: 0.5 };
  const streets = (city.features || []).filter((f) => f.type === "street" && SW[f.kind] && inView(f))
    .map((f) => `<polyline class="st ${f.kind}" points="${f.pts.map(P).join(" ")}" style="stroke-width:${SW[f.kind] * k}"/>`).join("");
  const ring = toll ? `<polyline class="ring" points="${toll.pts.map(P).join(" ")}" style="stroke-width:${3 * k}"/>` : "";
  const legs = D.legs.filter((l) => !l.hide).map((l) => `<polyline class="leg ${l.mode}" points="${l.path.map(P).join(" ")}" style="stroke-width:${2.2 * k};stroke-dasharray:${l.mode === "walk" ? `${2 * k} ${3 * k}` : l.mode === "cycle" ? `${6 * k} ${3 * k}` : "none"}"/>`).join("");
  const pins = D.places.map((p) => `<g class="pin p-${p.key === "★" ? "S" : p.key}" transform="translate(${P([p.x, p.y])})"><circle r="${9 * k}"/><text y="${3.6 * k}" style="font-size:${10 * k}px">${p.key}</text></g>`).join("");
  const modes = [...new Set(D.legs.map((l) => l.mode))];
  const MODE = { walk: "Walk", cycle: "Cycle", bus: "Bus", moto: "Motorbike", drive: "Car" };
  return `<div class="day">
    <div class="cit-kicker">A week in the life</div>
    <svg class="day-map" viewBox="${vb}">${water}${blocks}${streets}${ring}${legs}${pins}</svg>
    <div class="day-legend">${D.places.map((p) => `<span><i class="pin-dot p-${p.key === "★" ? "S" : p.key}">${p.key}</i>${esc(p.label)}: <a href="#" data-map="${p.x},${p.y}">${esc(p.name)}</a></span>`).join("")}</div>
    <div class="day-modes">${modes.map((m) => `<span class="m-${m}"><i></i>${MODE[m]}</span>`).join("")}</div>
    <div class="day-cols">
      <div><b>Weekdays</b><ol class="day-list">${D.week.map((e) => `<li><time>${hm(e.t)}</time><span>${e.text}${e.via ? `<small class="via">${esc(cap(e.via))}</small>` : ""}</span></li>`).join("")}</ol></div>
      <div><b>Weekends</b><ul class="day-list plain">${D.weekend.map((e) => `<li><span>${e.text}</span></li>`).join("")}</ul></div>
    </div>
  </div>`;
}

document.addEventListener("click", (e) => {
  const root = $("#people");
  if (!root || !root.contains(e.target)) return;
  const t = e.target.closest("[data-act],[data-cit],[data-blk],[data-dist],[data-map],[data-notable]");
  if (!t) return;
  const st = peopleState;
  if (t.dataset.notable) {
    if (location.hash === "#notable-" + t.dataset.notable) { st.notable = t.dataset.notable; renderPeople("notable-" + t.dataset.notable); }
    else location.hash = "#notable-" + t.dataset.notable;
    return;
  }
  if (t.dataset.act === "close-notable") { st.notable = null; history.replaceState(null, "", "#people"); renderPeople(); return; }
  if (t.dataset.cit || t.dataset.blk || t.dataset.act === "random") { st.notable = null; if (location.hash.startsWith("#notable-")) history.replaceState(null, "", "#people"); }
  if (t.dataset.map) { e.preventDefault(); const [x, y] = t.dataset.map.split(",").map(Number); showOnMap(x, y); return; }
  if (t.dataset.cit) { const c = citizen(t.dataset.cit); if (c) { st.citizen = c.id; st.block = c.block.id; } }
  else if (t.dataset.blk) { st.block = t.dataset.blk; st.hhPage = 0; const h = household(st.block, 0); st.citizen = h ? h.members[0].id : null; }
  else if (t.dataset.dist) { st.district = st.district === t.dataset.dist ? null : t.dataset.dist; }
  else if (t.dataset.act === "all") st.district = null;
  else if (t.dataset.act === "random") { const c = randomCitizen(Date.now() + ":" + Math.random(), st.district ? (x) => x.district.id === st.district : null); if (c) { st.citizen = c.id; st.block = c.block.id; st.hhPage = Math.floor(+c.id.split("~")[1] / 6); } }
  else if (t.dataset.act === "prev") st.hhPage = Math.max(0, st.hhPage - 1);
  else if (t.dataset.act === "next") st.hhPage++;
  else if (t.dataset.act === "follow") { toggleFollow(t.dataset.id); return; }
  renderPeople();
  if (t.dataset.cit || t.dataset.act === "random") document.getElementById("ppl-citizen")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
});
