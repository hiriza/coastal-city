/* city.za — the street network as a graph, and routing on it.
 *
 * Built in the browser from the city's street features, so edits to streets are routed at once.
 * Where streets meet:
 *   - a street that ends on another street joins it there (T-junction);
 *   - two ordinary streets that cross meet at grade (crossroads);
 *   - the Inner Toll Ring and highways are limited access: nothing crosses them at grade. The toll ring is joined only
 *     at its six interchanges (T1–T6), by the arterials and interchange ramps; a few link roads end on highways.
 * Each travel mode has its own speeds and roads: motorbikes, bikes and people on foot may not use the toll ring or
 * highways (as on Indonesian toll roads); walking and cycling paths are for bikes and people on foot only.
 */
"use strict";

const SPEEDS = { // km/h by street kind; 0 = not allowed
  car:  { toll: 80, highway: 70, avenue: 45, street: 35, lane: 22, local: 22, walk: 0, other: 25 },
  bus:  { toll: 70, highway: 60, avenue: 32, street: 26, lane: 18, local: 18, walk: 0, other: 20 },
  cbus: { toll: 0, highway: 0, avenue: 28, street: 24, lane: 18, local: 18, walk: 0, other: 18 }, // city bus: stops, no toll
  moto: { toll: 0, highway: 0, avenue: 40, street: 32, lane: 24, local: 24, walk: 0, other: 24 },
  bike: { toll: 0, highway: 0, avenue: 16, street: 16, lane: 15, local: 15, walk: 15, other: 15 },
  walk: { toll: 0, highway: 0, avenue: 4.8, street: 4.8, lane: 4.8, local: 4.8, walk: 5, other: 4.8 },
};
const ROAD_NAME = { toll: "toll ring", highway: "highway", avenue: "arterial", street: "main street", lane: "collector", local: "local street", walk: "park path" };
const LIMITED = new Set(["toll", "highway"]);

let RG = null, RGkey = "";

function roadGraph() {
  const feats = city.features || [];
  const key = feats.length + ":" + (city.networkVersion || 0) + ":" + (city.baseMapping || 0) + ":" + (city.roadEdits || 0);
  if (RG && RGkey === key) return RG;
  const t0 = performance.now();
  const streets = feats.filter((f) => f.type === "street" && f.pts && f.pts.length >= 2 && f.kind !== "rail")
    .map((f) => ({ f, kind: f.kind || "other", p: f.pts.map(([x, y]) => [x * W, y * H]), splits: [] }));
  // segments in a spatial grid
  const CELL = 16, grid = new Map();
  const cellKey = (cx, cy) => cx * 4096 + cy;
  streets.forEach((s, si) => {
    for (let i = 0; i < s.p.length - 1; i++) {
      const [x1, y1] = s.p[i], [x2, y2] = s.p[i + 1];
      for (let cx = Math.floor(Math.min(x1, x2) / CELL); cx <= Math.floor(Math.max(x1, x2) / CELL); cx++)
        for (let cy = Math.floor(Math.min(y1, y2) / CELL); cy <= Math.floor(Math.max(y1, y2) / CELL); cy++) {
          const k = cellKey(cx, cy); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([si, i]);
        }
    }
  });
  const near = (x, y) => grid.get(cellKey(Math.floor(x / CELL), Math.floor(y / CELL))) || [];
  const proj = (s, i, x, y) => {
    const [x1, y1] = s.p[i], [x2, y2] = s.p[i + 1], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L));
    return { t, d: Math.hypot(x1 + t * dx - x, y1 + t * dy - y) };
  };
  const toll = streets.find((s) => s.kind === "toll");
  const tpts = toll && toll.f.junctions ? toll.f.junctions.map((j) => ({ j, x: j.at[0] * W, y: j.at[1] * H })) : [];
  // (a) street ends that touch another street join it
  streets.forEach((s, si) => {
    for (const [x, y] of [s.p[0], s.p[s.p.length - 1]]) {
      for (const [oi, i] of near(x, y)) {
        if (oi === si) continue;
        const o = streets[oi];
        // the toll ring is joined only at its interchanges (a road that ends beside it elsewhere passes under it);
        // a link road that ends on a highway joins it there
        if (o.kind === "toll" && s.kind !== "toll" && !tpts.some((t) => Math.hypot(t.x - x, t.y - y) < 3)) continue;
        const pr = proj(o, i, x, y);
        if (pr.d < 0.8) o.splits.push({ i, t: pr.t, x, y });
      }
    }
  });
  // (b) ordinary streets that cross meet at grade
  const seen = new Set();
  for (const list of grid.values()) {
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const [sa, ia] = list[a], [sb, ib] = list[b];
      if (sa === sb) continue;
      const A = streets[sa], B = streets[sb];
      if (LIMITED.has(A.kind) || LIMITED.has(B.kind)) continue;
      const k = sa < sb ? `${sa}.${ia}.${sb}.${ib}` : `${sb}.${ib}.${sa}.${ia}`;
      if (seen.has(k)) continue; seen.add(k);
      const [x1, y1] = A.p[ia], [x2, y2] = A.p[ia + 1], [x3, y3] = B.p[ib], [x4, y4] = B.p[ib + 1];
      const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
      if (Math.abs(den) < 1e-9) continue;
      const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den, u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / den;
      if (t <= 1e-6 || t >= 1 - 1e-6 || u <= 1e-6 || u >= 1 - 1e-6) continue;
      const x = x1 + t * (x2 - x1), y = y1 + t * (y2 - y1);
      A.splits.push({ i: ia, t, x, y }); B.splits.push({ i: ib, t: u, x, y });
    }
  }
  // (c) the interchanges are nodes on the toll ring
  if (toll) for (const tp of tpts) {
    let best = null;
    for (let i = 0; i < toll.p.length - 1; i++) { const pr = proj(toll, i, tp.x, tp.y); if (!best || pr.d < best.d) best = { i, ...pr }; }
    if (best && best.d < 4) toll.splits.push({ i: best.i, t: best.t, x: tp.x, y: tp.y, T: tp.j });
  }
  // nodes and edges
  const xs = [], ys = [], adj = [], ids = new Map(), Tnode = new Map();
  const node = (x, y) => {
    const k = Math.round(x * 4) + "," + Math.round(y * 4);
    let id = ids.get(k);
    if (id === undefined) { id = xs.length; ids.set(k, id); xs.push(x); ys.push(y); adj.push([]); }
    return id;
  };
  const edges = [];
  for (const s of streets) {
    s.splits.sort((a, b) => a.i - b.i || a.t - b.t);
    let cur = [s.p[0]], from = node(...s.p[0]), si = 0;
    const close = (x, y, T) => {
      cur.push([x, y]);
      const to = node(x, y);
      if (T) Tnode.set(to, T);
      if (to !== from) {
        let len = 0; for (let k = 1; k < cur.length; k++) len += Math.hypot(cur[k][0] - cur[k - 1][0], cur[k][1] - cur[k - 1][1]);
        const e = { a: from, b: to, len, kind: s.kind, geom: cur, f: s.f };
        edges.push(e); adj[from].push(e); adj[to].push(e);
      }
      cur = [[x, y]]; from = to;
    };
    for (let i = 0; i < s.p.length - 1; i++) {
      while (si < s.splits.length && s.splits[si].i === i) { const sp = s.splits[si++]; close(sp.x, sp.y, sp.T); }
      if (i + 1 < s.p.length - 1) cur.push(s.p[i + 1]);
    }
    close(...s.p[s.p.length - 1]);
  }
  // street ends left loose by a fraction of a pixel join the nearest node within 1.5 px (rounding in saved data)
  const ngrid = new Map();
  xs.forEach((x, i) => { const k = cellKey(Math.floor(x / CELL), Math.floor(ys[i] / CELL)); if (!ngrid.has(k)) ngrid.set(k, []); ngrid.get(k).push(i); });
  const nodesNear = (x, y, r = 1) => { const out = []; const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) out.push(...(ngrid.get(cellKey(cx + dx, cy + dy)) || [])); return out; };
  let mended = 0;
  adj.forEach((es, i) => {
    if (es.length !== 1 || LIMITED.has(es[0].kind)) return;
    let best = -1, bd = 1.5;
    for (const j of nodesNear(xs[i], ys[i])) {
      if (j === i || es[0].a === j || es[0].b === j) continue;
      if (adj[j].every((e) => LIMITED.has(e.kind)) && !Tnode.has(j)) continue;
      const d = Math.hypot(xs[j] - xs[i], ys[j] - ys[i]);
      if (d < bd) { bd = d; best = j; }
    }
    if (best >= 0) { const e = { a: i, b: best, len: bd, kind: es[0].kind, geom: [[xs[i], ys[i]], [xs[best], ys[best]]], f: es[0].f }; edges.push(e); adj[i].push(e); adj[best].push(e); mended++; }
  });
  // a street that runs a hair past the junction leaves a stub shorter than 2 px: that is the junction, not a dead end
  let stubs = 0;
  adj.forEach((es, i) => {
    if (es.length !== 1) return;
    const e = es[0], o = e.a === i ? e.b : e.a;
    if (Math.hypot(xs[o] - xs[i], ys[o] - ys[i]) >= 2) return; // the end lies on the junction (a short stub or a hook back to it)
    if (adj[o].length < 3) return;
    adj[i] = []; adj[o] = adj[o].filter((x) => x !== e); stubs++;
  });
  // connected parts, for the health check
  const comp = new Int32Array(xs.length).fill(-1); let nComp = 0; const sizes = [];
  for (let s0 = 0; s0 < xs.length; s0++) {
    if (comp[s0] >= 0 || !adj[s0].length) continue; // a trimmed stub belongs to no part
    const st = [s0]; comp[s0] = nComp; let n = 0;
    while (st.length) { const v = st.pop(); n++; for (const e of adj[v]) { const w = e.a === v ? e.b : e.a; if (comp[w] < 0) { comp[w] = nComp; st.push(w); } } }
    sizes.push(n); nComp++;
  }
  const main = sizes.indexOf(Math.max(...sizes));
  RG = { xs, ys, adj, edges, Tnode, comp, main, sizes, nodesNear, mended, stubs, ms: Math.round(performance.now() - t0), cache: new Map() };
  RGkey = key;
  return RG;
}

/* nearest node from which this mode can travel, on the main connected network */
function snapNode(x, y, mode) {
  const G = roadGraph(), sp = SPEEDS[mode];
  const ok = (j) => G.comp[j] === G.main && G.adj[j].some((e) => (sp[e.kind] ?? sp.other) > 0);
  for (let r = 1; r < 40; r += 2) {
    let best = -1, bd = Infinity;
    for (const j of G.nodesNear(x, y, r)) { if (!ok(j)) continue; const d = Math.hypot(G.xs[j] - x, G.ys[j] - y); if (d < bd) { bd = d; best = j; } }
    if (best >= 0) return { n: best, d: bd };
  }
  return null;
}

/* fastest route for a mode between two points (fractions of the map); A* on travel time */
function findRoute(a, b, mode) {
  const G = roadGraph(), sp = SPEEDS[mode];
  const A = snapNode(a.x * W, a.y * H, mode), B = snapNode(b.x * W, b.y * H, mode);
  if (!A || !B) return null;
  const ck = `${mode}|${A.n}|${B.n}`;
  if (G.cache.has(ck)) return G.cache.get(ck);
  const kmPx = M_PER_PX / 1000, vmax = Math.max(...Object.values(sp));
  const h = (v) => (Math.hypot(G.xs[v] - G.xs[B.n], G.ys[v] - G.ys[B.n]) * kmPx / vmax) * 60;
  const g = new Map([[A.n, 0]]), prev = new Map(), heap = [[h(A.n), A.n]], done = new Set();
  const push = (it) => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  heap.length = 0; push([h(A.n), A.n]);
  while (heap.length) {
    const [, v] = pop();
    if (v === B.n) break;
    if (done.has(v)) continue; done.add(v);
    for (const e of G.adj[v]) {
      const s = sp[e.kind] ?? sp.other; if (!s) continue;
      const w = e.a === v ? e.b : e.a;
      // the toll ring is entered and left only at interchanges
      if (e.kind === "toll" && G.adj[v].some((x) => x.kind !== "toll") && !G.Tnode.has(v)) continue;
      const ng = g.get(v) + (e.len * kmPx / s) * 60;
      if (ng < (g.get(w) ?? Infinity)) { g.set(w, ng); prev.set(w, [v, e]); push([ng + h(w), w]); }
    }
  }
  if (!g.has(B.n)) { G.cache.set(ck, null); return null; }
  // walk back: geometry, length, and the roads used in order
  const steps = []; let v = B.n;
  while (v !== A.n) { const [u, e] = prev.get(v); steps.push({ u, v, e }); v = u; }
  steps.reverse();
  const geom = [[a.x * W, a.y * H]]; let len = A.d + B.d; const roads = [];
  for (const { u, e } of steps) {
    const gpts = e.a === u ? e.geom : [...e.geom].reverse();
    geom.push(...gpts); len += e.len;
    const last = roads[roads.length - 1];
    if (last && last.kind === e.kind) { last.len += e.len; last.to = e.a === u ? e.b : e.a; }
    else roads.push({ kind: e.kind, len: e.len, from: u, to: e.a === u ? e.b : e.a, name: e.f.name || "" });
  }
  geom.push([b.x * W, b.y * H]);
  const tollPart = roads.find((r) => r.kind === "toll");
  const res = { km: len * kmPx, min: g.get(B.n) + ((A.d + B.d) * kmPx / 4.8) * 60, path: geom.map(([x, y]) => [x / W, y / H]), roads,
    ja: tollPart ? G.Tnode.get(tollPart.from) : null, jb: tollPart ? G.Tnode.get(tollPart.to) : null };
  G.cache.set(ck, res);
  return res;
}

/* "local streets → arterial → toll ring T3 → T1 → arterial": the roads that carry most of the trip, in order */
function routeSummary(r) {
  if (!r || !r.roads.length) return "";
  const tot = r.roads.reduce((s, x) => s + x.len, 0);
  const minor = (k) => k === "local" || k === "lane" || k === "walk";
  // fold minor streets into one "local streets" run, then keep runs that matter
  const runs = [];
  for (const x of r.roads) {
    const name = x.kind === "toll" && r.ja && r.jb ? `toll ring ${r.ja.id} → ${r.jb.id}` : minor(x.kind) ? "local streets" : ROAD_NAME[x.kind] || "street";
    const last = runs[runs.length - 1];
    if (last && last.name === name) last.len += x.len; else runs.push({ name, len: x.len, big: LIMITED.has(x.kind) });
  }
  const keep = runs.filter((x, i) => x.big || x.len > tot * 0.15 || ((i === 0 || i === runs.length - 1) && x.len > tot * 0.05));
  return keep.map((x) => x.name).filter((n, i, a) => n !== a[i - 1]).join(" → ");
}

/* health of the network: connected parts and street ends that lead nowhere */
function networkHealth() {
  const G = roadGraph();
  const deadEnds = G.adj.reduce((n, es) => n + (es.length === 1 ? 1 : 0), 0);
  return { nodes: G.xs.length, edges: G.edges.length, parts: G.sizes.length, mainShare: Math.max(...G.sizes) / G.xs.length,
    smallParts: G.sizes.filter((s, i) => i !== G.main).sort((a, b) => b - a).slice(0, 12), deadEnds, mended: G.mended, ms: G.ms };
}
