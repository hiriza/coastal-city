/* city.za — live traffic on the front page ("On the roads now").
 *
 * A small agent simulation on the real street graph (roads.js roadGraph()). Trips run from homes (block population,
 * people.js popModel()) to jobs (downtown mixed blocks, industry, and the big employers among the spots), out in the
 * morning and home in the evening, routed by our own A* (same rules as findRoute: toll ring only at T1–T6, motorbikes
 * barred from toll and highways). The number of dots follows the hour in WIB (weekday or weekend curve). Each road's
 * speed falls with its load (vehicles per km per lane against a jam density), and junctions slow the last stretch of
 * the roads into them; rain (news.js weatherAt) slows everything.
 *
 * Cheap enough for a phone: a capped number of dots, a 1 s tick for loads, speeds and readouts, and per-frame motion
 * along each road's geometry. It runs only while the panel is on screen and the tab is visible. Nothing is saved.
 */
"use strict";

const TRF = {
  SCALE: 30,          // shown 30× faster than life: one real second is half a minute on the road
  PEAK: 100000,       // vehicles on the city's roads at the evening peak (about one for every eleven people)
  KJAM: 150,          // vehicles per km per lane at a standstill (motorbikes pack in between the cars)
  LANES: { toll: 6, highway: 6, avenue: 4, street: 3, lane: 2, local: 2, other: 2 },
  PCU: { car: 1, moto: 0.45, truck: 2.5 },
  // a dot on a minor street stands for traffic spread over the parallel streets around it, so it loads its own street less
  SPREAD: { toll: 1, highway: 1, avenue: 0.5, street: 0.35, lane: 0.18, local: 0.08, other: 0.2 },
  MOTO: 0.52,         // share of trips by motorbike (Indonesian cities are motorbike cities)
  POOL: 220,          // routes kept per mode; vehicles reuse them
  RING: 0.06,         // share of trips that are through and freight traffic between the toll ring's interchanges
  // share of the peak on the road, hour by hour (WIB)
  WEEKDAY: [0.1, 0.07, 0.05, 0.05, 0.09, 0.26, 0.62, 0.95, 1, 0.8, 0.64, 0.62, 0.66, 0.63, 0.62, 0.68, 0.84, 0.99, 1, 0.86, 0.64, 0.46, 0.3, 0.17],
  WEEKEND: [0.15, 0.1, 0.07, 0.05, 0.05, 0.1, 0.2, 0.34, 0.5, 0.62, 0.7, 0.74, 0.76, 0.73, 0.7, 0.7, 0.73, 0.77, 0.8, 0.74, 0.62, 0.47, 0.33, 0.21],
};
let TS = null; // the simulation, kept while the front page re-renders

const wibNow = () => { const d = new Date(Date.now() + 7 * 3600e3); return { h: d.getUTCHours(), m: d.getUTCMinutes(), dow: d.getUTCDay() }; };
function trClock() {
  const w = wibNow();
  if (TS && TS.preview != null) return { h: Math.floor(TS.preview), m: Math.round((TS.preview % 1) * 60), dow: w.dow === 0 || w.dow === 6 ? 3 : w.dow, preview: true };
  return w;
}
function trDemand(c) {
  const curve = c.dow === 0 || c.dow === 6 ? TRF.WEEKEND : TRF.WEEKDAY, t = c.h + c.m / 60;
  const a = curve[Math.floor(t) % 24], b = curve[(Math.floor(t) + 1) % 24];
  return a + (b - a) * (t % 1);
}
// share of trips heading to work (the rest head home)
function trToWork(c) { const t = c.h + c.m / 60; return t >= 4 && t < 10.5 ? 0.86 : t < 15 ? 0.5 : t < 21.5 ? 0.14 : 0.35; }
function trPhase(c) {
  const t = c.h + c.m / 60, we = c.dow === 0 || c.dow === 6;
  if (t < 4.5 || t >= 23) return "Quiet night";
  if (t < 6) return "Before dawn";
  if (!we && t < 9.5) return "Morning rush";
  if (!we && t >= 16 && t < 19.5) return "Evening rush";
  if (t >= 19.5) return "Evening";
  return we ? "Weekend" : "Daytime";
}

/* ---------- setup ---------- */
function trInit(cap) {
  const G = roadGraph(), E = G.edges, nE = E.length, nN = G.xs.length;
  const eIdx = new Map(E.map((e, i) => [e, i]));
  const adjI = G.adj.map((es) => es.map((e) => eIdx.get(e)));
  const kmPx = M_PER_PX / 1000;
  const lenKm = new Float32Array(nE), capV = new Float32Array(nE), vf = { car: new Float32Array(nE), moto: new Float32Array(nE) };
  const cum = new Array(nE), spread = new Float32Array(nE);
  E.forEach((e, i) => {
    lenKm[i] = e.len * kmPx;
    capV[i] = Math.max(lenKm[i], 0.5) * (TRF.LANES[e.kind] || 2) * TRF.KJAM;
    vf.car[i] = SPEEDS.car[e.kind] ?? SPEEDS.car.other;
    vf.moto[i] = SPEEDS.moto[e.kind] ?? SPEEDS.moto.other;
    spread[i] = TRF.SPREAD[e.kind] ?? TRF.SPREAD.other;
    const c = [0]; for (let k = 1; k < e.geom.length; k++) c.push(c[k - 1] + Math.hypot(e.geom[k][0] - e.geom[k - 1][0], e.geom[k][1] - e.geom[k - 1][1]));
    cum[i] = c;
  });
  // where trips start and end
  const m = popModel();
  const homes = m.blocks.map((b) => ({ x: b.x * W, y: b.y * H, w: b.pop, node: {} }));
  const JOBS = { mixed: 90, industrial: 140, residential: 6 };
  const jobs = [];
  for (const f of city.features || []) {
    if (f.type !== "block" || !f.pts || f.pts.length < 3) continue;
    const [cx, cy] = centroid(f), b = m.byBlock[f.id];
    const down = b && b.d.kind === "downtown";
    jobs.push({ x: cx * W, y: cy * H, w: (b ? b.ha : 1) * (JOBS[f.kind] || 6) * (down ? 3 : 1), node: {} });
  }
  const BIG = [["Marina", 30000], ["Twin", 18000], ["Seaport", 16000], ["Airport", 12000], ["Theme", 5000], ["Race", 1500], ["Central Park", 1500]];
  for (const s of city.spots || []) { const big = BIG.find(([k]) => s.name.includes(k)); if (big) jobs.push({ x: s.x * W, y: s.y * H, w: big[1], node: {}, spot: s }); }
  const cumW = (list) => { let t = 0; return list.map((x) => (t += x.w)); };
  // the frame: the drivable network, with a little margin
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let v = 0; v < nN; v++) if (G.comp[v] === G.main) { x0 = Math.min(x0, G.xs[v]); y0 = Math.min(y0, G.ys[v]); x1 = Math.max(x1, G.xs[v]); y1 = Math.max(y1, G.ys[v]); }
  const pad = 14;
  TS = {
    G, E, eIdx, adjI, lenKm, capV, vf, cum, spread, homes, jobs, homesW: cumW(homes), jobsW: cumW(jobs),
    box: { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad },
    pool: { car: [], moto: [], ring: [] }, Tn: [...G.Tnode.keys()], veh: [], cap, load: new Float32Array(nE), f: new Float32Array(nE).fill(1), nodeF: new Float32Array(nN).fill(1), nodeK: new Float32Array(nN),
    g: new Float64Array(nN), pe: new Int32Array(nN), st: new Uint32Array(nN), cl: new Uint32Array(nN), stamp: 0,
    preview: null, last: 0, lastTick: 0, ticks: 0, stats: null, refs: null, running: false,
  };
  // a first batch of routes so the roads fill at once
  const t0 = performance.now();
  while (performance.now() - t0 < 60 && (TS.pool.car.length < 60 || TS.pool.moto.length < 60)) {
    for (const mode of ["car", "moto"]) { const r = trTrip(mode); if (r) TS.pool[mode].push(r); }
  }
  TS.refs = trRefs();
}

function pickW(list, cw) {
  const x = Math.random() * cw[cw.length - 1];
  let lo = 0, hi = cw.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (cw[mid] < x) lo = mid + 1; else hi = mid; }
  return list[lo];
}
function trSnap(p, mode) {
  if (!(mode in p.node)) { const s = snapNode(p.x, p.y, mode); p.node[mode] = s ? s.n : -1; }
  return p.node[mode];
}
/* fastest route between two nodes: edge indices and directions (1 = a→b) */
function trRoute(A, B, mode, taste = 0) {
  // taste: each driver weighs roads a little differently (0 = the plain fastest route), which spreads trips over parallel roads
  const seed = taste ? Math.random() * 1000 : 0, pref = (i) => (taste ? 1 + taste * (0.5 + 0.5 * Math.sin(i * 12.9898 + seed * 78.233)) : 1);
  const S = TS, G = S.G, E = S.E, sp = SPEEDS[mode], stamp = ++S.stamp, vmax = mode === "moto" ? 40 : 80;
  const { g, pe, st, cl } = S, hx = G.xs[B], hy = G.ys[B];
  const h = (v) => Math.hypot(G.xs[v] - hx, G.ys[v] - hy) / vmax; // never overestimates: pref ≥ 1
  const heap = [];
  const push = (f, v) => { heap.push([f, v]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let k = i; if (l < heap.length && heap[l][0] < heap[k][0]) k = l; if (r < heap.length && heap[r][0] < heap[k][0]) k = r; if (k === i) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return top; };
  g[A] = 0; st[A] = stamp; pe[A] = -1; push(h(A), A);
  while (heap.length) {
    const [, v] = pop();
    if (v === B) break;
    if (cl[v] === stamp) continue; cl[v] = stamp;
    const es = G.adj[v], ei = S.adjI[v];
    const mixed = es.some((x) => x.kind !== "toll"), isT = G.Tnode.has(v);
    for (let k = 0; k < es.length; k++) {
      const e = es[k], s = sp[e.kind] ?? sp.other; if (!s) continue;
      if (e.kind === "toll" && mixed && !isT) continue; // the toll ring is entered and left only at interchanges
      const w = e.a === v ? e.b : e.a, ng = g[v] + (e.len / (s * S.f[ei[k]])) * pref(ei[k]); // drivers plan on today's speeds
      if (st[w] !== stamp || ng < g[w]) { st[w] = stamp; g[w] = ng; pe[w] = ei[k]; push(ng + h(w), w); }
    }
  }
  if (st[B] !== stamp) return null;
  const es = [], fw = []; let v = B, guard = 0;
  while (v !== A && guard++ < 1e5) { const i = pe[v], e = E[i], f = e.b === v ? 1 : 0; es.push(i); fw.push(f); v = f ? e.a : e.b; }
  es.reverse(); fw.reverse();
  return { e: Int32Array.from(es), f: Uint8Array.from(fw) };
}
function trTrip(mode) {
  const S = TS;
  for (let t = 0; t < 4; t++) {
    const a = pickW(S.homes, S.homesW), b = pickW(S.jobs, S.jobsW);
    if (Math.hypot(a.x - b.x, a.y - b.y) * M_PER_PX < 1500) continue; // short hops are walked
    const A = trSnap(a, mode), B = trSnap(b, mode);
    if (A < 0 || B < 0 || A === B) continue;
    const r = trRoute(A, B, mode, 0.6);
    if (r && r.e.length >= 3) return r;
  }
  return null;
}
const trRev = (r) => r.rev || (r.rev = { e: Int32Array.from(r.e).reverse(), f: Uint8Array.from(r.f).reverse().map((x) => 1 - x), rev: r });

/* the travel-time lines: from the biggest home districts to the CBD and the airport, by car */
function trRefs() {
  const m = popModel(), cbd = findSpotT("Marina", "Finance"), air = findSpotT("Airport");
  const out = [];
  const from = m.districts.filter((d) => d.kind !== "downtown").slice(0, 3);
  for (const d of from) for (const [to, label] of [[cbd, "the CBD"], [air, "the airport"]]) {
    if (!to) continue;
    const A = snapNode(d.cx * W, d.cy * H, "car"), B = snapNode(to.x * W, to.y * H, "car");
    const r = A && B ? trRoute(A.n, B.n, "car") : null;
    if (r) out.push({ from: d.name, to: label, r, spot: to });
  }
  return out;
}
const findSpotT = (...w) => (city.spots || []).find((s) => w.some((k) => s.name.includes(k))) || null;

/* ---------- the tick: loads, speeds, spawning, readouts ---------- */
function trRingTrip() {
  const S = TS, T = S.Tn; if (T.length < 2) return null;
  const a = T[Math.floor(Math.random() * T.length)]; let b = a;
  while (b === a) b = T[Math.floor(Math.random() * T.length)];
  return trRoute(a, b, "car", 0.2);
}
function trSpawn(warm) {
  const S = TS, ring = S.Tn.length > 1 && Math.random() < TRF.RING;
  const mode = ring ? "car" : Math.random() < TRF.MOTO ? "moto" : "car", pk = ring ? "ring" : mode, pool = S.pool[pk];
  let r = null;
  if (pool.length < (ring ? 40 : TRF.POOL) && performance.now() - S.tickStart < 6) { r = ring ? trRingTrip() : trTrip(mode); if (r) pool.push(r); }
  if (!r) { if (!pool.length) return; r = pool[Math.floor(Math.random() * pool.length)]; }
  const R = ring || Math.random() < S.toWork ? r : trRev(r);
  const kind = mode === "car" && Math.random() < (ring ? 0.25 : 0.06) ? "truck" : mode;
  const v = { R, i: 0, s: 0, mode, kind, kmh: 0, x: 0, y: 0, done: false };
  if (warm) { v.i = Math.floor(Math.random() * R.e.length); v.s = Math.random() * S.E[R.e[v.i]].len; }
  trPlace(v);
  S.veh.push(v);
}
function trTick() {
  const S = TS, E = S.E, G = S.G, nE = E.length;
  S.tickStart = performance.now();
  const c = trClock(), wx = typeof weatherAt === "function" ? weatherAt(c.h) : null;
  S.clock = c; S.wx = wx;
  S.rainF = wx && wx.rain ? (wx.storm ? 0.72 : 0.83) : 1;
  S.toWork = trToWork(c);
  const demand = trDemand(c) * (wx && wx.rain ? 1.08 : 1);
  const target = Math.round(S.cap * Math.min(1.1, demand));
  // arrivals leave; new trips start
  S.veh = S.veh.filter((v) => !v.done);
  // drivers learn: a few of the remembered routes are forgotten each tick, and new ones are planned on current speeds
  for (const k of ["car", "moto", "ring"]) { const p = S.pool[k]; if (p.length > 30) for (let n = Math.ceil(p.length * 0.03); n > 0; n--) p.splice(Math.floor(Math.random() * p.length), 1); }
  const warm = S.ticks === 0;
  if (S.veh.length > target * 1.08) { const drop = Math.ceil((S.veh.length - target) * 0.25); for (let k = 0; k < drop; k++) S.veh.splice(Math.floor(Math.random() * S.veh.length), 1); }
  const add = warm ? target : Math.min(target - S.veh.length, Math.max(12, Math.ceil(target * 0.12)));
  for (let k = 0; k < add; k++) trSpawn(warm || S.veh.length < target * 0.5);
  // loads: vehicles per edge (in cars), smoothed
  const vpd = TRF.PEAK / S.cap, raw = new Float32Array(nE);
  for (const v of S.veh) { if (v.done) continue; const i = v.R.e[v.i]; raw[i] += TRF.PCU[v.kind] * S.spread[i]; }
  for (let i = 0; i < nE; i++) {
    S.load[i] = warm ? raw[i] * vpd : S.load[i] * 0.55 + raw[i] * vpd * 0.45;
    const k = S.load[i] / S.capV[i];
    S.f[i] = Math.max(0.1, 1 - Math.pow(Math.min(k, 1), 1.3));
  }
  // junctions: busy ones hold up the last stretch of the roads into them
  for (let n = 0; n < S.nodeF.length; n++) {
    const es = S.adjI[n]; if (es.length < 3) { S.nodeF[n] = 1; S.nodeK[n] = 0; continue; }
    let l = 0, cp = 0; for (const i of es) { l += S.load[i]; cp += S.capV[i]; }
    const k = l / cp; S.nodeK[n] = k;
    S.nodeF[n] = Math.max(0.4, 1 - 0.8 * Math.max(0, k - 0.45));
  }
  S.ticks++;
  if (S.ticks % 10 === 0) S.refs = trRefs(); // the travel-time lines take the best route at today's speeds
  trStats();
}
function trStats() {
  const S = TS, E = S.E, G = S.G;
  let sum = 0, n = 0, tSum = 0, tN = 0;
  for (const v of S.veh) { if (v.done) continue; sum += v.kmh; n++; if (E[v.R.e[v.i]].kind === "toll") { tSum += v.kmh; tN++; } }
  // the worst road: the named road (or toll section) losing the most vehicle-time to slowness
  const by = new Map();
  for (let i = 0; i < E.length; i++) {
    if (S.load[i] < 1) continue;
    const e = E[i], key = e.kind === "toll" ? "T" + [G.Tnode.get(e.a)?.id, G.Tnode.get(e.b)?.id].sort().join("") : e.f.id || e.f;
    let o = by.get(key); if (!o) by.set(key, (o = { e, delay: 0, len: 0, fl: 0, x: 0, y: 0 }));
    o.delay += S.load[i] * S.lenKm[i] * (1 / S.f[i] - 1); o.len += S.lenKm[i]; o.fl += S.f[i] * S.lenKm[i];
    if (S.lenKm[i] > o.x) { o.x = S.lenKm[i]; const mid = e.geom[Math.floor(e.geom.length / 2)]; o.y = mid; }
  }
  let worst = null; for (const o of by.values()) if (!worst || o.delay > worst.delay) worst = o;
  // the busiest junction
  let jn = -1, jv = 0;
  for (let k = 0; k < S.nodeK.length; k++) { const val = S.nodeK[k] * (G.Tnode.has(k) ? 1.25 : 1); if (S.adjI[k].length >= 3 && val > jv) { jv = val; jn = k; } }
  const kmPx = M_PER_PX / 1000, toKmh = (e, i) => S.vf.car[i] * S.f[i] * S.rainF;
  const times = (S.refs || []).map((x) => {
    let t = 0, t0 = 0;
    for (let k = 0; k < x.r.e.length; k++) { const i = x.r.e[k]; t += S.lenKm[i] / Math.max(4, toKmh(E[i], i) * (k < x.r.e.length - 1 ? 1 : 1)) * 60; t0 += S.lenKm[i] / S.vf.car[i] * 60; }
    // the junctions on the way add their wait
    for (let k = 1; k < x.r.e.length; k++) { const e = E[x.r.e[k]], nd = x.r.f[k] ? e.a : e.b; if (S.adjI[nd].length >= 3) t += (1 / S.nodeF[nd] - 1) * 0.35 + 0.12; }
    return { ...x, min: t, free: t0 + (x.r.e.length * 0.12) };
  });
  S.stats = {
    veh: Math.round(S.veh.length * (TRF.PEAK / S.cap) / 10) * 10, avg: n ? sum / n : 0, toll: tN ? tSum / tN : null,
    worst: worst && worst.delay > 0 ? { name: trRoadName(worst.e), kmh: (worst.fl / worst.len) * (S.vf.car[S.eIdx.get(worst.e)] || 40) * S.rainF, at: worst.y } : null,
    junction: jn >= 0 ? { name: trNodeName(jn), k: S.nodeK[jn], wait: S.nodeF[jn], at: [G.xs[jn], G.ys[jn]] } : null, times,
  };
  trReadouts();
  trJamLayer();
}
function trRoadName(e) {
  const G = TS.G;
  if (e.kind === "toll") { const a = G.Tnode.get(e.a), b = G.Tnode.get(e.b); return a && b ? `Toll ring, ${a.id} ${a.name} to ${b.id} ${b.name}` : "the Inner Toll Ring"; }
  return e.f.name || (cap(ROAD_NAME[e.kind] || "street") + trNear(e.geom[Math.floor(e.geom.length / 2)]));
}
function trNodeName(n) {
  const G = TS.G, T = G.Tnode.get(n);
  if (T) return `${T.id} ${T.name} interchange`;
  const names = [...new Set(G.adj[n].map((e) => e.f.name).filter(Boolean))];
  if (names.length >= 2) return `${names[0]} × ${names[1]}`;
  const big = G.adj[n].map((e) => e.kind).sort((a, b) => (LIMITED.has(b) ? 2 : b === "avenue" ? 1 : 0) - (LIMITED.has(a) ? 2 : a === "avenue" ? 1 : 0))[0];
  return (names[0] ? names[0] + " junction" : `${cap(ROAD_NAME[big] || "street")} junction`) + trNear([G.xs[n], G.ys[n]]);
}
function trNear([x, y]) {
  const m = popModel(); let best = null, bd = Infinity;
  for (const d of m.districts) { const dd = Math.hypot(d.cx * W - x, d.cy * H - y); if (dd < bd) { bd = dd; best = d; } }
  return best ? ` in ${best.name}` : "";
}

/* ---------- motion and drawing ---------- */
function trPlace(v) {
  const S = TS, i = v.R.e[v.i], e = S.E[i], c = S.cum[i], L = c[c.length - 1] || 1e-6;
  const d = v.R.f[v.i] ? v.s : L - v.s;
  let k = 1; while (k < c.length - 1 && c[k] < d) k++;
  const a = e.geom[k - 1], b = e.geom[k], seg = c[k] - c[k - 1] || 1e-6, t = Math.max(0, Math.min(1, (d - c[k - 1]) / seg));
  v.x = a[0] + (b[0] - a[0]) * t; v.y = a[1] + (b[1] - a[1]) * t;
}
function trMove(dt) {
  const S = TS, E = S.E, pxs = (1000 / 3600 / M_PER_PX) * TRF.SCALE * dt;
  for (const v of S.veh) {
    if (v.done) continue;
    let i = v.R.e[v.i], L = E[i].len;
    const end = v.R.f[v.i] ? E[i].b : E[i].a;
    let kmh = S.vf[v.mode][i] * S.f[i] * S.rainF * (v.kind === "truck" ? 0.85 : 1);
    if (v.s > L * 0.7 || L - v.s < 3) kmh *= S.nodeF[end];
    v.kmh = kmh;
    v.s += kmh * pxs;
    while (v.s >= L) {
      v.s -= L; v.i++;
      if (v.i >= v.R.e.length) { v.done = true; break; }
      i = v.R.e[v.i]; L = E[i].len;
    }
    if (!v.done) trPlace(v);
  }
}
function trBackground(cv, k, dpr) {
  const S = TS, bg = document.createElement("canvas");
  bg.width = cv.width; bg.height = cv.height;
  const g = bg.getContext("2d"), b = S.box;
  g.setTransform(k * dpr, 0, 0, k * dpr, -b.x * k * dpr, -b.y * k * dpr);
  g.fillStyle = "#eef0f1";
  for (const f of city.features || []) {
    if (f.type !== "water" || !f.pts || f.pts.length < 3) continue;
    g.beginPath(); f.pts.forEach(([x, y], j) => (j ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.closePath(); g.fill();
  }
  const thin = Math.min(1, 0.45 + k), WIDTH = { toll: 2.6, highway: 2, avenue: 1.4, street: 1, lane: 0.7, local: 0.45 }, INK = { toll: "#121212", highway: "#333", avenue: "#666", street: "#888", lane: "#c4c4c4", local: "#dedede" };
  g.lineCap = "round"; g.lineJoin = "round";
  for (const kind of ["local", "lane", "street", "avenue", "highway", "toll"]) {
    g.strokeStyle = INK[kind]; g.lineWidth = (WIDTH[kind] * thin) / k; g.beginPath();
    for (const e of S.E) if (e.kind === kind) e.geom.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
  // the interchanges
  g.fillStyle = "#121212";
  for (const [n] of S.G.Tnode) { g.beginPath(); g.arc(S.G.xs[n], S.G.ys[n], 3.2 / k, 0, 7); g.fill(); }
  return bg;
}
function trJamLayer() {
  const S = TS, P = S.panel; if (!P) return;
  const g = P.jam.getContext("2d"), b = S.box, k = P.k, dpr = P.dpr;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, P.jam.width, P.jam.height);
  g.setTransform(k * dpr, 0, 0, k * dpr, -b.x * k * dpr, -b.y * k * dpr);
  g.lineCap = "round"; g.strokeStyle = "#c8372d";
  for (const [lim, a, w] of [[0.6, 0.4, 2.8], [0.35, 0.85, 3.8]]) {
    g.globalAlpha = a; g.lineWidth = w / k; g.beginPath();
    for (let i = 0; i < S.E.length; i++) {
      if (S.f[i] >= lim || S.load[i] < 30 || (lim === 0.6 && S.f[i] < 0.35)) continue;
      S.E[i].geom.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}
function trDraw() {
  const S = TS, P = S.panel, g = P.ctx, b = S.box, k = P.k, dpr = P.dpr;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, P.cv.width, P.cv.height);
  g.drawImage(P.bg, 0, 0); g.drawImage(P.jam, 0, 0);
  g.setTransform(k * dpr, 0, 0, k * dpr, -b.x * k * dpr, -b.y * k * dpr);
  const d = P.w < 500 ? 0.75 : 1, sz = { car: (2.8 * d) / k, moto: (2 * d) / k, truck: (3.6 * d) / k };
  for (const [kind, col] of [["moto", "#6d6d6d"], ["car", "#121212"], ["truck", "#121212"]]) {
    g.fillStyle = col; const s = sz[kind], h = s / 2;
    for (const v of S.veh) if (v.kind === kind && !v.done) g.fillRect(v.x - h, v.y - h, s, s);
  }
}
function trFrame(now) {
  const S = TS;
  if (!S || !S.running) return;
  S.raf = requestAnimationFrame(trFrame);
  const dt = Math.min(0.1, (now - (S.last || now)) / 1000);
  if (S.panel.lowFps && now - S.last < 30) return; // about 30 frames a second on a phone
  S.last = now;
  if (now - S.lastTick > 1000) { S.lastTick = now; trTick(); }
  trMove(dt);
  trDraw();
}
function trStart() {
  const S = TS; if (!S || S.running || !S.panel || !S.visible || document.hidden) return;
  S.running = true; S.last = 0; S.raf = requestAnimationFrame(trFrame);
}
function trStop() { const S = TS; if (!S) return; S.running = false; if (S.raf) cancelAnimationFrame(S.raf); }
document.addEventListener("visibilitychange", () => (document.hidden ? trStop() : trStart()));

/* ---------- the panel ---------- */
const trFmt = (n) => Math.round(n).toLocaleString("en-US");
const trHM = (c) => `${String(c.h).padStart(2, "0")}:${String(c.m).padStart(2, "0")}`;
function trafficPanel() {
  return `<section class="np-traffic" id="np-traffic">
    <div class="np-tr-map"><canvas aria-label="Live traffic on the city's roads"></canvas>
      <div class="np-tr-key"><span><i class="k-car"></i>Car</span><span><i class="k-moto"></i>Motorbike</span><span><i class="k-jam"></i>Slow traffic</span><span class="np-tr-note">1 dot ≈ <span data-tr="per">—</span> vehicles · ${TRF.SCALE}× speed · tap to open the map</span></div></div>
    <div class="np-tr-side">
      <div class="np-label"><i class="np-live"></i>On the roads now</div>
      <div class="np-tr-when" data-tr="when">—</div>
      <div class="np-tr-big"><b data-tr="veh">—</b><span>vehicles on the road</span></div>
      <div class="np-tr-minis">
        <div><small>Average speed</small><b data-tr="avg">—</b><i class="bar"><em data-tr="avgbar"></em></i></div>
        <div><small>Toll ring</small><b data-tr="toll">—</b><i class="bar"><em data-tr="tollbar"></em></i></div>
      </div>
      <dl class="np-tr-lines">
        <dt>Slowest road</dt><dd data-tr="worst">—</dd>
        <dt>Busiest junction</dt><dd data-tr="junction">—</dd>
        <dt>By car</dt><dd data-tr="times">—</dd>
      </dl>
      <div class="np-tr-chips" role="group" aria-label="Time of day">${[["now", "Now"], ["7.5", "07:30"], ["12.5", "12:30"], ["18", "18:00"], ["2", "02:00"]].map(([k, l]) => `<button data-trt="${k}" class="${k === "now" ? "on" : ""}">${l}</button>`).join("")}</div>
    </div>
  </section>`;
}
function trReadouts() {
  const S = TS, P = S.panel, st = S.stats; if (!P || !st) return;
  const q = (k) => P.root.querySelector(`[data-tr="${k}"]`), set = (k, h) => { const el = q(k); if (el && el.innerHTML !== h) el.innerHTML = h; };
  const c = S.clock, wx = S.wx;
  set("when", `${trHM(c)} WIB${c.preview ? " (preview)" : ""} · ${trPhase(c)}${wx && wx.rain ? ` · <em>${wx.storm ? "Storm" : "Rain"} slowing traffic</em>` : ""}`);
  set("veh", trFmt(st.veh));
  set("avg", `${Math.round(st.avg)} <small>km/h</small>`);
  q("avgbar").style.width = Math.min(100, (st.avg / 60) * 100) + "%";
  set("toll", st.toll == null ? "—" : `${Math.round(st.toll)} <small>km/h</small>`);
  q("tollbar").style.width = st.toll == null ? "0" : Math.min(100, (st.toll / 80) * 100) + "%";
  const link = (at, label) => `<a href="#" class="pl" data-map="${(at[0] / W).toFixed(4)},${(at[1] / H).toFixed(4)}">${esc(label)}</a>`;
  set("worst", st.worst && st.worst.kmh < 0.8 * 60 ? `${link(st.worst.at, st.worst.name)}, ${Math.round(st.worst.kmh)} km/h` : "Traffic is moving freely everywhere");
  const J = st.junction;
  set("junction", J && J.k > 0.2 ? `${link(J.at, J.name)}${J.wait < 0.6 ? ", queues on every arm" : J.wait < 0.9 ? ", slow" : ", busy but moving"}` : "No queues at the junctions");
  // one line per destination, from a home district that rotates every few seconds
  const by = {}; for (const t of st.times) (by[t.to] = by[t.to] || []).push(t);
  const pickI = Math.floor(S.ticks / 6);
  set("times", Object.values(by).map((l) => { const t = l[pickI % l.length]; const late = t.min - t.free;
    return `${esc(t.from)} to ${t.to}: <b>${Math.round(t.min)} min</b>${late >= 3 ? ` <span class="np-tr-late">+${Math.round(late)}</span>` : ""}`; }).join("<br>") || "—");
  set("per", trFmt(Math.round(TRF.PEAK / S.cap / 10) * 10));
}
/* called by news.js after the front page renders */
function trafficMount() {
  const root = document.getElementById("np-traffic");
  if (!root) { trStop(); if (TS) TS.panel = null; return; }
  const phone = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
  try { if (!TS) trInit(phone ? 380 : 720); } catch (e) { console.warn("traffic", e); root.remove(); return; }
  const S = TS, cv = root.querySelector("canvas"), b = S.box;
  const size = () => {
    const w = cv.clientWidth || 600, dpr = Math.min(2, window.devicePixelRatio || 1), k = w / b.w;
    cv.style.height = Math.round(b.h * k) + "px";
    cv.width = Math.round(w * dpr); cv.height = Math.round(b.h * k * dpr);
    const jam = document.createElement("canvas"); jam.width = cv.width; jam.height = cv.height;
    S.panel = { root, cv, ctx: cv.getContext("2d"), k, dpr, lowFps: phone, jam, bg: null, w };
    S.panel.bg = trBackground(cv, k, dpr);
    trJamLayer(); trReadouts();
  };
  size();
  if (S.io) S.io.disconnect();
  S.io = new IntersectionObserver(([en]) => { S.visible = en.isIntersecting; S.visible ? trStart() : trStop(); });
  S.io.observe(cv);
  if (S.ro) S.ro.disconnect();
  S.ro = new ResizeObserver(() => { if (S.panel && Math.abs(cv.clientWidth - S.panel.w) > 2) size(); });
  S.ro.observe(cv);
  root.querySelectorAll("[data-trt]").forEach((bt) => bt.classList.toggle("on", (S.preview == null ? "now" : String(S.preview)) === bt.dataset.trt));
  if (!S.ticks) { for (let k = 0; k < 4; k++) { trTick(); trMove(1); } trStats(); S.lastTick = performance.now(); } // settle before the first paint
  trDraw();
}
document.addEventListener("click", (e) => {
  const root = document.getElementById("np-traffic");
  if (!root || !root.contains(e.target) || !TS) return;
  const chip = e.target.closest("[data-trt]");
  if (chip) {
    TS.preview = chip.dataset.trt === "now" ? null : Number(chip.dataset.trt);
    root.querySelectorAll("[data-trt]").forEach((b) => b.classList.toggle("on", b === chip));
    TS.lastTick = 0; return;
  }
  if (e.target.tagName === "CANVAS") {
    const r = e.target.getBoundingClientRect(), P = TS.panel, b = TS.box;
    const x = b.x + (e.clientX - r.left) / P.k, y = b.y + (e.clientY - r.top) / P.k;
    showOnMap(x / W, y / H);
  }
});
