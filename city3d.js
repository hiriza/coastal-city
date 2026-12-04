/* city.za — the 3D view of the map: every block cut into lots and raised as buildings.
 *
 * Two looks, switched in the view's top-left corner:
 *   Model   — white massing over a dark sea, like an architect's site model.
 *   Drawing — a light, monochrome, near-isometric city like an illustrated map: windows on every
 *             facade, trees in the parks and along the avenues, traffic, lane markings, grey water.
 *
 * The buildings come from tools/make_3d.py (web/assets/city3d.json); the ground (land, water, parks,
 * streets) is drawn from city.features into one texture. three.js (MIT) is in web/vendor and only
 * loads the first time the 3D layer is opened. One map pixel is about ten metres.
 *
 * Controls: drag to move · right-drag, shift-drag or two fingers to turn and tilt · wheel or pinch to zoom.
 */
"use strict";

const C3 = {
  building: 0xf4f4f2, exag: 1.5,
  roadW: { toll: 5, highway: 4.2, avenue: 3, street: 2, local: 1.4, lane: 0.9, walk: 0.7 },
};
const V3STYLES = {
  model: {
    bg: 0x141d2a, sea: 0x1b2738, fog: true, fov: 30, yaw: -0.35, pitch: 0.58,
    land: "#9aa2ad", urban: "#a7aeb8", park: "#8d9c89", open: "#a3aaa6", water: "#22324a",
    street: "#ffffff", casing: "#6f7884", lanes: null, walk: "#eef0e8",
    road: 0xf3f4f5, kerb: 0x4a5462, cable: 0xe9edf2, wood: 0xa08a6e, top: 0xb4b9c0, side: 0x8d949e, hemi: 0.3, sun: 1.4, edge: 0x343d4a, edgeOp: 0.75, windows: 0, extras: false,
  },
  drawing: {
    bg: 0xe6e6e3, sea: 0x55595d, fog: false, fov: 9, yaw: -Math.PI / 4, pitch: 0.62,
    land: "#efefec", urban: "#f4f4f2", park: "#e3e4de", open: "#ebebe7", water: "#86898d",
    street: "#c9cac7", casing: "#8e8f8c", lanes: "#ffffff", walk: "#d9dad5",
    road: 0xc2c3c0, kerb: 0x3a3b3d, cable: 0x4b4e52, wood: 0xb7b5b0, top: 0xffffff, side: 0x6c6f72, hemi: 0.62, sun: 0.95, edge: 0x2f3032, edgeOp: 0.9, windows: 1, extras: true,
    bank: "#6d7074", tree: [0xf1f2ee, 0xf1f2ee],
  },
  // like an architect's masterplan render: white massing, dark still water, sand promenades, green parks
  render: {
    bg: 0xdcdedf, sea: 0x1d262f, fog: false, fov: 20, yaw: -0.55, pitch: 0.78,
    land: "#e2e1dc", urban: "#e9e8e4", park: "#7f9a58", field: "#6f9a4a", yard: "#8fa566", yardMixed: "#a3b083", open: "#d9d5ca", water: "#1f2932", shore: "#d8c6a0",
    street: "#d3d5d6", casing: "#a6abb0", lanes: "#f6f6f4", walk: "#e3d3b0",
    road: 0xd6d8d9, kerb: 0x8f959b, cable: 0x8c9399, wood: 0x8a6847, top: 0xffffff, side: 0xd9dbdc, hemi: 0.6, sun: 1.15, edge: 0x99a0a7, edgeOp: 0.4, windows: 0, extras: true,
    tree: [0x3d5a2a, 0x6b8a3e],
  },
};
let v3 = null;           // the scene, once built
let v3on = false;
let v3labels = true;     // the 3D view has its own label switch (the names are how you pick a place here)
let v3style = "render";
try { const st = localStorage.getItem("city.za.3dstyle"); if (st && V3STYLES[st]) v3style = st; } catch (_) {}

function loadScript(src) {
  return new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
}

async function city3d(on) {
  v3on = on;
  const wrap = $("#view3d");
  if (!wrap) return;
  wrap.hidden = !on;
  if (!on) return;
  if (v3) { v3.resize(); v3.labels(); v3.draw(); return; }
  if (v3 === false) return;  // already loading
  v3 = false;
  wrap.querySelector(".v3-wait").hidden = false;
  try {
    const [, data] = await Promise.all([
      typeof THREE === "undefined" ? loadScript("vendor/three.min.js") : null,
      fetch("assets/city3d.json").then((r) => r.json()),
      typeof facReady !== "undefined" ? facReady : null,
    ]);
    v3 = build3d(wrap, data);
  } catch (e) {
    console.error(e);
    wrap.querySelector(".v3-wait").textContent = "The 3D view could not load.";
    v3 = null;
    return;
  }
  wrap.querySelector(".v3-wait").hidden = true;
  if (v3on) { v3.resize(); v3.draw(); }
}

const mapLine = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); };

function groundTexture(maxSize, S) {
  const k = Math.min(matchMedia("(max-width: 760px)").matches ? 2 : 2.8, maxSize / W);
  const cv = document.createElement("canvas");
  cv.width = Math.round(W * k); cv.height = Math.round(H * k);
  const g = cv.getContext("2d");
  g.scale(k, k);
  g.fillStyle = S.land; g.fillRect(0, 0, W, H);
  const feats = city.features || [];
  for (const f of feats) {
    if (f.type !== "plot" || f.pts.length < 3) continue;
    const park = f.kind === "green" || f.fill === "park";
    g.fillStyle = park ? S.park : ["leisure", "transport"].includes(f.kind) ? S.open : S.urban;
    mapLine(g, f.pts); g.closePath(); g.fill();
  }
  // the render: housing and mixed blocks are green inside, with a paved edge along the street
  if (S.yard) {
    for (const f of feats) {
      if (f.type !== "block" || f.pts.length < 3 || f.kind === "industrial") continue;
      mapLine(g, f.pts); g.closePath();
      g.fillStyle = f.kind === "mixed" ? S.yardMixed : S.yard; g.fill();
      g.strokeStyle = S.urban; g.lineWidth = 1.6; g.lineJoin = "round"; g.stroke();
    }
  }
  // facility grounds: playing fields and lawns, works yards
  if (typeof FAC !== "undefined" && FAC) {
    const bl = new Map(feats.filter((f) => f.type === "block").map((f) => [f.id, f.pts]));
    const LAWN = new Set(["sd", "smp", "sma", "campus", "stadium", "civic", "cemetery"]), YARD = new Set(["power", "wwtp", "water", "landfill", "terminal"]);
    for (const it of FAC.items) {
      if (!LAWN.has(it.type) && !YARD.has(it.type)) continue;
      g.fillStyle = LAWN.has(it.type) ? S.park : S.open;
      for (const b of it.blocks) { const pts = bl.get(b); if (pts) { mapLine(g, pts); g.closePath(); g.fill(); } }
    }
  }
  // the sports complex: its pitches, and the pitch inside the stadium bowl (white lines on green)
  if (typeof FAC !== "undefined" && FAC) for (const it of FAC.items) {
    const L = it.layout; if (!L) continue;
    const pitch = (cx, cy, w, d, a) => {
      g.save(); g.translate(cx, cy); g.rotate((a * Math.PI) / 180);
      g.fillStyle = S.field || S.park; g.fillRect(-w / 2, -d / 2, w, d);
      g.strokeStyle = "#ffffff"; g.lineWidth = 0.18;
      g.strokeRect(-w / 2 + 0.5, -d / 2 + 0.5, w - 1, d - 1);
      g.beginPath(); g.moveTo(0, -d / 2 + 0.5); g.lineTo(0, d / 2 - 0.5); g.stroke();
      g.beginPath(); g.arc(0, 0, Math.min(w, d) * 0.13, 0, Math.PI * 2); g.stroke();
      g.restore();
    };
    for (const [x, y, a] of L.pitches || []) pitch(x, y, 10, 6.6, a);
    if (L.stadium) pitch(L.stadium[0], L.stadium[1], 10.5, 6.8, L.stadium[2]);
  }
  // water, with an embankment edge in the drawing
  for (const f of feats) {
    if (f.type !== "water" || f.pts.length < 3) continue;
    mapLine(g, f.pts); g.closePath();
    if (S.shore) { g.strokeStyle = S.shore; g.lineWidth = 4.2; g.lineJoin = "round"; g.stroke(); }  // a 20 m sand promenade on the land side
    g.fillStyle = S.water; g.fill();
    if (S.bank) { g.strokeStyle = S.bank; g.lineWidth = 0.6; g.stroke(); }
  }
  // streets: a darker kerb first, then the road on top, then (drawing) the lane markings
  g.lineCap = "round"; g.lineJoin = "round";
  const wOf = (f) => C3.roadW[f.kind] || 1.4;
  if (v3net) {
    // from the 3D network: the open parts as roads, the tunnels as dashed outlines (the map sign for a tunnel)
    const pieces = (r, inT) => { const out = []; let cur = null; for (let i = 1; i < r.S.length; i++) { const t = !!(r.S[i - 1][4] && r.S[i][4]); if (t === inT) { if (!cur) { cur = [r.S[i - 1]]; out.push(cur); } cur.push(r.S[i]); } else cur = null; } return out; };
    const stroke = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    const nets = [...v3net.net].sort((a, b) => a.w - b.w);
    g.strokeStyle = S.casing; for (const r of nets) { g.lineWidth = r.w + 1.1; for (const pc of pieces(r, false)) stroke(pc); }
    g.strokeStyle = S.street; for (const r of nets) { g.lineWidth = r.w; for (const pc of pieces(r, false)) stroke(pc); }
    g.strokeStyle = S.casing; g.lineWidth = 0.35; g.setLineDash([1.4, 1.1]); g.lineCap = "butt";
    for (const r of nets) for (const pc of pieces(r, true)) for (const sg of [-1, 1]) {
      g.beginPath();
      pc.forEach((p, i) => { const a = pc[Math.max(0, i - 1)], b = pc[Math.min(pc.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const x = p[0] - ((b[1] - a[1]) / L) * (r.w / 2) * sg, y = p[1] + ((b[0] - a[0]) / L) * (r.w / 2) * sg; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke();
    }
    g.setLineDash([]); g.lineCap = "round";
  } else {
    const streets = feats.filter((f) => f.type === "street" && f.pts.length > 1 && f.kind !== "walk").sort((a, b) => wOf(a) - wOf(b));
    g.strokeStyle = S.casing;
    for (const f of streets) { g.lineWidth = wOf(f) + 1.1; mapLine(g, f.pts); g.stroke(); }
    g.strokeStyle = S.street;
    for (const f of streets) { g.lineWidth = wOf(f); mapLine(g, f.pts); g.stroke(); }
  }
  g.strokeStyle = S.walk; g.setLineDash([1.6, 1.4]);
  for (const f of feats) if (f.type === "street" && f.kind === "walk" && f.pts.length > 1) { g.lineWidth = C3.roadW.walk; mapLine(g, f.pts); g.stroke(); }
  g.setLineDash([]);
  return cv;
}

// a small deterministic random, so the trees and the traffic stand in the same place every time
function rand3(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0] * W, yi = pts[i][1] * H, xj = pts[j][0] * W, yj = pts[j][1] * H;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// where the water is: one lookup canvas, so "is this point wet?" is a pixel read
function waterMask() {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000";
  for (const f of city.features || []) if (f.type === "water" && f.pts.length > 2) { mapLine(g, f.pts); g.closePath(); g.fill(); }
  const a = g.getImageData(0, 0, W, H).data;
  return (x, y) => { const ix = x | 0, iy = y | 0; return ix >= 0 && iy >= 0 && ix < W && iy < H && a[(iy * W + ix) * 4 + 3] > 128; };
}

// sites a through road cannot cross at street level (race circuit, airport, theme park, zoo): it goes under
function siteMask() {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000";
  for (const f of city.features || []) {
    if (f.type !== "plot" || f.pts.length < 3 || !["leisure", "transport"].includes(f.kind) || /golf/i.test(f.name || "")) continue;
    mapLine(g, f.pts); g.closePath(); g.fill();
  }
  const a = g.getImageData(0, 0, W, H).data;
  return (x, y) => { const ix = x | 0, iy = y | 0; return ix >= 0 && iy >= 0 && ix < W && iy < H && a[(iy * W + ix) * 4 + 3] > 128; };
}

// the National Park: a crossing that starts or ends here is a small timber bridge
function parkMask() {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000";
  g.strokeStyle = "#000"; g.lineWidth = 10; g.lineJoin = "round";   // and 50 m round it, so a bridge landing on the bank counts
  for (const f of city.features || []) if (f.type === "plot" && f.pts.length > 2 && /national park/i.test(f.name || "")) { mapLine(g, f.pts); g.closePath(); g.fill(); g.stroke(); }
  const a = g.getImageData(0, 0, W, H).data;
  return (x, y) => { const ix = x | 0, iy = y | 0; return ix >= 0 && iy >= 0 && ix < W && iy < H && a[(iy * W + ix) * 4 + 3] > 128; };
}

const ROAD_TOP = 0.22;   // roads stand a little proud of the ground, so they read as slabs with kerbs
const BRIDGE_H = { toll: 5, highway: 5, avenue: 3.6, street: 2.6, local: 2, lane: 1.6 };
const TUNNEL_KINDS = new Set(["toll", "highway", "avenue", "street"]);
/* what a crossing needs, from its length (px; one px is ten metres) and the road it carries */
function bridgeType(span, w) {
  if (w < 1.4 || span < 50) return "viaduct";   // under 500 m, or a lane: a plain deck on piers
  if (span < 100) return "arch";                 // 500 m – 1 km: one arch over the main channel
  return "cable";                                // over 1 km: cable-stayed, two or three pylons
}
// named landmark bridges keep their own form whatever their length
// (name of the spot, the form, how near the crossing must pass in px): the Harbour Bridge is cable-stayed;
// the long crossing to the airport island is a plain viaduct, low over the water
// the inner toll ring stays underground past the Race Circuit: the channels either side are crossed in immersed tunnels
const NAMED_BRIDGES = { "harbour bridge": ["cable", 30], "international airport": ["viaduct", 200], "race circuit": ["tunnel", 70, "toll"] };
function namedBridge(S, run, kind) {
  for (const sp of city.spots || []) {
    const nb = NAMED_BRIDGES[String(sp.name || "").toLowerCase()];
    if (!nb) continue;
    const x = sp.x * W, y = sp.y * H;
    for (let k = run.i; k < run.j; k++) if (Math.hypot(S[k][0] - x, S[k][1] - y) < nb[1] && (!nb[2] || nb[2] === kind)) return nb[0];
  }
  return null;
}

/* The road network in 3D: every street as a list of samples [x, y, h, wet, tunnel] (map px; h = height
 * above the road surface). Streets that cross water are resampled every pixel and lifted onto a bridge,
 * with ramps either side; through roads that cross a site go into a tunnel. Junctions are where street
 * ends meet. */
let v3net = null;
function roadNet(wet, site, park = () => false) {
  const net = [], nodes = new Map();
  const key = (x, y) => Math.round(x * 2) + "," + Math.round(y * 2);
  const runsOf = (S, k, min) => {
    const out = [];
    for (let i = 0; i < S.length;) {
      if (!S[i][k]) { i++; continue; }
      let j = i; while (j < S.length && S[j][k]) j++;
      if (j - i < min) for (let q = i; q < j; q++) S[q][k] = false; else out.push([i, j]);
      i = j;
    }
    return out;
  };
  for (const f of city.features || []) {
    if (f.type !== "street" || f.kind === "walk" || f.pts.length < 2) continue;
    const w = C3.roadW[f.kind] || 1.4, P = f.pts.map(([x, y]) => [x * W, y * H]), canTunnel = TUNNEL_KINDS.has(f.kind);
    const odd = (x, y) => wet(x, y) || (canTunnel && site(x, y));
    let crosses = false;
    for (let i = 1; i < P.length && !crosses; i++) {
      const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      for (let t = 0; t <= L; t += 1.5) if (odd(P[i - 1][0] + ((P[i][0] - P[i - 1][0]) * t) / L, P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * t) / L)) { crosses = true; break; }
    }
    let S, runs = [], tunnels = [];
    if (!crosses) S = P.map(([x, y]) => [x, y, 0, false, false]);
    else {
      S = [];
      for (let i = 1; i < P.length; i++) {
        const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), n = Math.max(1, Math.ceil(L));
        for (let j = i === 1 ? 0 : 1; j <= n; j++) {
          const x = P[i - 1][0] + ((P[i][0] - P[i - 1][0]) * j) / n, y = P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * j) / n, wt = wet(x, y);
          S.push([x, y, 0, wt, !wt && canTunnel && site(x, y)]);
        }
      }
      const s = [0]; for (let i = 1; i < S.length; i++) s.push(s[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]));
      runs = runsOf(S, 3, 3).map(([i, j]) => ({ i, j, span: s[j - 1] - s[i], type: bridgeType(s[j - 1] - s[i], w) }));
      for (const r of runs) if (w >= 1.4 && r.span >= 15) { const t = namedBridge(S, r, f.kind); if (t) { r.type = t; r.named = true; } }
      for (const r of runs) {   // in the National Park: timber, low over the stream
        const a = S[Math.max(0, r.i - 1)], b = S[Math.min(S.length - 1, r.j)];
        if (r.span < 30 && !["toll", "highway", "avenue"].includes(f.kind) && (park(a[0], a[1]) || park(b[0], b[1]))) { r.type = "wood"; r.named = true; for (let k = Math.max(0, r.i - 1); k <= Math.min(S.length - 1, r.j); k++) S[k][5] = true; }
      }
      // a crossing made a tunnel goes under the water: no deck; it joins any tunnel close by
      for (const r of runs) if (r.type === "tunnel") for (let k = r.i; k < r.j; k++) { S[k][3] = false; S[k][4] = true; }
      runs = runs.filter((r) => r.type !== "tunnel");
      { let lastT = -1; for (let k = 0; k < S.length; k++) if (S[k][4]) { if (lastT >= 0 && k - lastT > 1 && s[k] - s[lastT] < 30) for (let q = lastT + 1; q < k; q++) S[q][4] = true; lastT = k; } }
      tunnels = runsOf(S, 4, 15).map(([i, j]) => ({ i, j }));
      // a long crossing stands higher (ships pass under the main span)
      const longest = Math.max(0, ...runs.filter((r) => !(r.named && (r.type === "viaduct" || r.type === "wood"))).map((r) => r.span));
      const allWood = runs.length && runs.every((r) => r.type === "wood");
      const Hb = allWood ? 0.7 : Math.max(BRIDGE_H[f.kind] || 2, longest >= 100 || runs.some((r) => r.type === "cable") ? 8 : longest >= 50 ? 5.5 : 0),
        ramp = allWood ? 3 : Math.max(8, Hb * 5), d = s.map(() => Infinity);
      let last = -Infinity;
      for (let i = 0; i < S.length; i++) { if (S[i][3]) last = s[i]; d[i] = s[i] - last; }
      last = Infinity;
      for (let i = S.length - 1; i >= 0; i--) { if (S[i][3]) last = s[i]; d[i] = Math.min(d[i], last - s[i]); }
      S.forEach((p, i) => { const t = Math.min(1, Math.max(0, 1 - d[i] / ramp)); p[2] = Hb * t * t * (3 - 2 * t); });
      for (const p of S) if (p[4]) p[2] = 0;
    }
    const r = { f, kind: f.kind, w, S, runs, tunnels, bridge: runs.length > 0 };
    net.push(r);
    for (const e of [0, S.length - 1]) {
      const k = key(S[e][0], S[e][1]), nd = nodes.get(k) || { x: S[e][0], y: S[e][1], deg: 0, w: 0, ends: [] };
      nd.deg++; nd.w = Math.max(nd.w, w); nd.ends.push({ r, at: e }); nodes.set(k, nd);
    }
  }
  return { net, nodes: [...nodes.values()], key: (x, y) => nodes.get(key(x, y)) };
}

// trees: in every park and along both sides of the avenues
function treeSpots(wet, B) {
  const rnd = rand3(2008), out = [], feats = city.features || [];
  // inside the blocks: trees in the courtyards and gaps, never on a building (the render images: a green city)
  {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d", { willReadFrequently: true });
    for (const f of feats) {
      if (f.type !== "block" || f.pts.length < 3 || f.kind === "industrial") continue;
      g.fillStyle = f.kind === "mixed" ? "rgb(0,0,255)" : "rgb(255,0,0)"; mapLine(g, f.pts); g.closePath(); g.fill();
    }
    g.fillStyle = "#000"; g.strokeStyle = "#000"; g.lineWidth = 1.6;   // the street edge of each block stays paved
    for (const f of feats) if (f.type === "street" && f.pts.length > 1) { g.lineWidth = (C3.roadW[f.kind] || 1.4) + 2; mapLine(g, f.pts); g.stroke(); }
    for (const [cx, cy, w, d, a] of B || []) {   // buildings, with a little room round them
      g.save(); g.translate(cx, cy); g.rotate((a * Math.PI) / 180); g.fillRect(-w / 2 - 0.6, -d / 2 - 0.6, w + 1.2, d + 1.2); g.restore();
    }
    const px = g.getImageData(0, 0, W, H).data;
    for (let y = 1; y < H; y += 2.1) for (let x = 1; x < W; x += 2.1) {
      const tx = x + rnd() * 1.6, ty = y + rnd() * 1.6, o = ((ty | 0) * W + (tx | 0)) * 4, res = px[o] > 128, mix = px[o + 2] > 128;
      if (!(res || mix) || rnd() > (res ? 0.85 : 0.55)) continue;
      out.push([tx, ty, 0.5 + rnd() * 0.45]);
    }
  }
  // street trees on the ordinary streets
  for (const f of feats) {
    if (f.type !== "street" || !["street", "local"].includes(f.kind) || f.pts.length < 2) continue;
    const off = (C3.roadW[f.kind] || 1.4) / 2 + 0.45;
    for (let i = 1; i < f.pts.length; i++) {
      const ax = f.pts[i - 1][0] * W, ay = f.pts[i - 1][1] * H, bx = f.pts[i][0] * W, by = f.pts[i][1] * H;
      const L = Math.hypot(bx - ax, by - ay); if (L < 1) continue;
      const nx = -(by - ay) / L, ny = (bx - ax) / L;
      for (let t = 1.5; t < L - 1; t += 3.6) {
        const px2 = ax + ((bx - ax) * t) / L, py2 = ay + ((by - ay) * t) / L;
        for (const sd of [-1, 1]) if (rnd() < 0.8 && !wet(px2 + nx * off * sd, py2 + ny * off * sd)) out.push([px2 + nx * off * sd, py2 + ny * off * sd, 0.4 + rnd() * 0.15]);
      }
    }
  }
  for (const f of feats) {
    if (f.type !== "plot" || f.pts.length < 3 || !(f.kind === "green" || f.fill === "park")) continue;
    const xs = f.pts.map((p) => p[0] * W), ys = f.pts.map((p) => p[1] * H);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let x = x0; x < x1; x += 3.4) for (let y = y0; y < y1; y += 3.4) {
      if (rnd() < 0.35) continue;  // clearings
      const px = x + rnd() * 2.6, py = y + rnd() * 2.6;
      if (!wet(px, py) && inPoly(px, py, f.pts)) out.push([px, py, 0.7 + rnd() * 0.5]);
    }
  }
  for (const f of feats) {
    if (f.type !== "street" || f.kind !== "avenue" || f.pts.length < 2) continue;
    const off = C3.roadW.avenue / 2 + 0.55;
    for (let i = 1; i < f.pts.length; i++) {
      const ax = f.pts[i - 1][0] * W, ay = f.pts[i - 1][1] * H, bx = f.pts[i][0] * W, by = f.pts[i][1] * H;
      const L = Math.hypot(bx - ax, by - ay); if (L < 1) continue;
      const nx = -(by - ay) / L, ny = (bx - ax) / L;
      for (let t = 2; t < L - 1; t += 4.2) {
        const px = ax + ((bx - ax) * t) / L, py = ay + ((by - ay) * t) / L;
        if (wet(px, py)) continue;  // no trees on the bridges
        for (const sd of [-1, 1]) if (!wet(px + nx * off * sd, py + ny * off * sd)) out.push([px + nx * off * sd, py + ny * off * sd, 0.55]);
      }
    }
  }
  return out.slice(0, matchMedia("(max-width: 760px)").matches ? 40000 : 70000);
}

// traffic: cars and a few buses on the bigger roads, in their lanes (and up on the bridges)
function carSpots(net) {
  const rnd = rand3(1992), out = [];
  for (const r of net) {
    if (!["toll", "highway", "avenue", "street"].includes(r.kind)) continue;
    const w = r.w, gap = r.kind === "street" ? 9 : 5, S = r.S;
    let carry = rnd() * gap;
    for (let i = 1; i < S.length; i++) {
      const [ax, ay, ah] = S[i - 1], [bx, by, bh] = S[i];
      const L = Math.hypot(bx - ax, by - ay); if (L < 0.01 || (S[i - 1][4] && S[i][4]) || (S[i - 1][5] && S[i][5])) continue;  // nobody shown in the tunnels
      const nx = -(by - ay) / L, ny = (bx - ax) / L, ang = Math.atan2(by - ay, bx - ax);
      let t = carry;
      for (; t < L; t += gap * (0.5 + rnd())) {
        const lane = (rnd() < 0.5 ? -1 : 1) * w * (w >= 3 ? (rnd() < 0.5 ? 0.15 : 0.33) : 0.22);
        out.push([ax + ((bx - ax) * t) / L + nx * lane, ay + ((by - ay) * t) / L + ny * lane, ang, rnd() < 0.07 ? 1 : 0, rnd(), ah + ((bh - ah) * t) / L]);
      }
      carry = t - L;
    }
  }
  return out.slice(0, 12000);
}

function build3d(wrap, data) {
  const phone = matchMedia("(max-width: 760px)").matches;
  const canvas = wrap.querySelector("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  const maxTex = renderer.capabilities.maxTextureSize;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const fog = new THREE.Fog(0x000000, 1500, 4200);
  const cam = new THREE.PerspectiveCamera(30, 1, 4, 9000);

  const hemi = new THREE.HemisphereLight(0xeef2f8, 0x2c3a4e, 0.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfffaf2, 1.4);
  sun.position.set(-620, 640, -420);  // a low sun: long, clear shadows
  sun.castShadow = true;
  const sm = phone ? 2048 : 4096;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -820, right: 820, top: 680, bottom: -680, near: 100, far: 2600 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.4;
  scene.add(sun);

  // the sea all round, and the land as a slab with the city drawn on it
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), new THREE.MeshLambertMaterial());
  sea.rotation.x = -Math.PI / 2; sea.position.y = -3;
  scene.add(sea);
  const tex = new THREE.CanvasTexture(document.createElement("canvas"));
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const side = new THREE.MeshLambertMaterial();
  const top = new THREE.MeshLambertMaterial({ map: tex });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, 3, H), [side, side, top, side, side, side]);
  slab.position.y = -1.5; slab.receiveShadow = true;
  scene.add(slab);

  // the buildings: one instanced box each; in the drawing their facades get floors and windows
  const B = data.b, n = B.length, ex = C3.exag / data.px_m;
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
  const uWin = { value: 0 };
  mat.extensions = { derivatives: true };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWin = uWin;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.0); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vWP = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uWin;\nvarying vec3 vWP;\nvarying vec3 vWN;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        if (uWin > 0.5 && abs(vWN.y) < 0.5) {
          vec2 tg = normalize(vec2(-vWN.z, vWN.x));
          float fy = vWP.y / ${(3.6 * ex).toFixed(4)};
          float hx = dot(vWP.xz, tg) / 0.42;
          vec2 f = fract(vec2(hx, fy));
          float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.32, f.y) * step(f.y, 0.82) * step(0.35, vWP.y);
          float aa = clamp(1.0 - max(fwidth(fy), fwidth(hx)) * 1.6, 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - 0.38 * mix(0.3, win, aa);
        }`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const P = new THREE.Vector3(), Sc = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const [cx, cy, w, d, a, h] = B[i];
    q.setFromAxisAngle(up, -a * Math.PI / 180);
    m4.compose(P.set(cx - W / 2, 0, cy - H / 2), q, Sc.set(w, Math.max(0.6, h * ex), d));
    mesh.setMatrixAt(i, m4);
    const t = h > 60 ? 1 : 0.9 + 0.08 * ((i * 2654435761) % 1000) / 1000;  // a slight variety; towers pure white
    mesh.setColorAt(i, col.setHex(C3.building).multiplyScalar(t));
  }
  scene.add(mesh);

  // outlines: the twelve edges of every box, in one line mesh
  const ev = new Float32Array(n * 24 * 3);
  const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cn = new Float32Array(24);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const [cx, cy, w, d, a, h] = B[i];
    const c = Math.cos(a * Math.PI / 180), sn = Math.sin(a * Math.PI / 180), y1 = Math.max(0.6, h * ex);
    const X = cx - W / 2, Z = cy - H / 2;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], j) => {
      const lx = u * w / 2, lz = v * d / 2, x = X + lx * c - lz * sn, z = Z + lx * sn + lz * c;
      cn.set([x, 0.05, z], j * 3); cn.set([x, y1, z], (j + 4) * 3);
    });
    for (const [p0, p1] of E) { ev.set(cn.subarray(p0 * 3, p0 * 3 + 3), k); ev.set(cn.subarray(p1 * 3, p1 * 3 + 3), k + 3); k += 6; }
  }
  const eg = new THREE.BufferGeometry();
  eg.setAttribute("position", new THREE.BufferAttribute(ev, 3));
  const edgeMat = new THREE.LineBasicMaterial({ transparent: true });
  scene.add(new THREE.LineSegments(eg, edgeMat));

  // ---- the roads in 3D: slabs with kerbs, filled junctions, bridges on piers with arch trusses ----
  const wet = waterMask(), RN = roadNet(wet, siteMask(), parkMask());
  v3net = RN;
  const roadMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const markMat = new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const rp = [], mp = [], kp = [];   // road triangles, lane-mark triangles, kerb lines
  const wx = (x) => x - W / 2, wz = (y) => y - H / 2;
  const quad = (arr, a, b, c, d) => arr.push(...a, ...b, ...c, ...a, ...c, ...d);
  // left/right offsets of a sample list, with each point's normal averaged from its two segments
  function sides(S, half) {
    return S.map((p, i) => {
      const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      return [[p[0] - dy * half, p[1] + dx * half], [p[0] + dy * half, p[1] - dx * half]];
    });
  }
  // a sample list with `rs` px cut from its start and `re` from its end (kerbs stop at a junction)
  function trim(S, rs, re) {
    const cut = (L, r) => {
      if (r <= 0) return L;
      let acc = 0;
      for (let i = 1; i < L.length; i++) {
        const d = Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]);
        if (acc + d >= r) { const t = (r - acc) / d; return [[L[i - 1][0] + (L[i][0] - L[i - 1][0]) * t, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * t, L[i - 1][2] + (L[i][2] - L[i - 1][2]) * t], ...L.slice(i)]; }
        acc += d;
      }
      return [];
    };
    const a = cut(S, rs);
    return a.length < 2 ? [] : cut(a.slice().reverse(), re).reverse();
  }
  // split long segments into ~1 px pieces (so the dashes can dash on straight streets)
  function densify(S) {
    const out = S.length ? [S[0]] : [];
    for (let i = 1; i < S.length; i++) {
      const a = S[i - 1], b = S[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
      for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n, false, !!(a[4] && b[4]), !!(a[5] && b[5])]);
    }
    return out;
  }
  for (const r of RN.net) {
    const S = r.S, half = r.w / 2, sd = sides(S, half);
    for (let i = 1; i < S.length; i++) {
      if ((S[i - 1][4] && S[i][4]) || (S[i - 1][5] && S[i][5])) continue;  // underground, or a timber deck (built below)
      const t0 = ROAD_TOP + S[i - 1][2], t1 = ROAD_TOP + S[i][2];
      const b0 = S[i - 1][2] > 0.5 ? t0 - 0.8 : -0.05, b1 = S[i][2] > 0.5 ? t1 - 0.8 : -0.05;
      const [L0, R0] = sd[i - 1], [L1, R1] = sd[i];
      quad(rp, [wx(L0[0]), t0, wz(L0[1])], [wx(R0[0]), t0, wz(R0[1])], [wx(R1[0]), t1, wz(R1[1])], [wx(L1[0]), t1, wz(L1[1])]);
      quad(rp, [wx(L0[0]), b0, wz(L0[1])], [wx(L0[0]), t0, wz(L0[1])], [wx(L1[0]), t1, wz(L1[1])], [wx(L1[0]), b1, wz(L1[1])]);
      quad(rp, [wx(R0[0]), t0, wz(R0[1])], [wx(R0[0]), b0, wz(R0[1])], [wx(R1[0]), b1, wz(R1[1])], [wx(R1[0]), t1, wz(R1[1])]);
    }
    // kerbs (and bridge railings): the two top edges, stopping short of the junctions
    const ns = RN.key(S[0][0], S[0][1]), ne = RN.key(S[S.length - 1][0], S[S.length - 1][1]);
    const K = trim(S, ns && ns.deg > 1 ? ns.w / 2 + 0.1 : 0, ne && ne.deg > 1 ? ne.w / 2 + 0.1 : 0);
    if (K.length > 1) {
      const ks = sides(K, half);
      for (let i = 1; i < K.length; i++) for (const s of [0, 1]) {
        if ((K[i - 1][4] && K[i][4]) || (K[i - 1][5] && K[i][5])) continue;
        const a = ks[i - 1][s], b = ks[i][s];
        kp.push(wx(a[0]), ROAD_TOP + K[i - 1][2] + 0.01, wz(a[1]), wx(b[0]), ROAD_TOP + K[i][2] + 0.01, wz(b[1]));
      }
    }
    // lane marks: solid down the big roads, dashed on streets
    if (r.w >= 2) {
      const M = densify(trim(S, ns && ns.deg > 2 ? ns.w / 2 + 1.2 : 0, ne && ne.deg > 2 ? ne.w / 2 + 1.2 : 0));
      const ms = sides(M, 0.09), dashed = r.w < 3;
      let run = 0;
      for (let i = 1; i < M.length; i++) {
        const seg = Math.hypot(M[i][0] - M[i - 1][0], M[i][1] - M[i - 1][1]);
        run += seg;
        if ((dashed && Math.floor(run / 1.1) % 2) || M[i][4] || M[i][5]) continue;
        const t0 = ROAD_TOP + M[i - 1][2] + 0.005, t1 = ROAD_TOP + M[i][2] + 0.005, [L0, R0] = ms[i - 1], [L1, R1] = ms[i];
        quad(mp, [wx(L0[0]), t0, wz(L0[1])], [wx(R0[0]), t0, wz(R0[1])], [wx(R1[0]), t1, wz(R1[1])], [wx(L1[0]), t1, wz(L1[1])]);
      }
    }
  }
  const mkGeo = (arr) => { const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3)); gg.computeVertexNormals(); return gg; };
  const roads = new THREE.Mesh(mkGeo(rp), roadMat);
  roads.castShadow = true; roads.receiveShadow = true;
  scene.add(roads);
  const marks = new THREE.Mesh(mkGeo(mp), markMat);
  scene.add(marks);
  const kg = new THREE.BufferGeometry(); kg.setAttribute("position", new THREE.Float32BufferAttribute(kp, 3));
  const kerbMat = new THREE.LineBasicMaterial({ transparent: true });
  scene.add(new THREE.LineSegments(kg, kerbMat));

  // junctions: a round pad at every street vertex on land, so corners and crossings close up
  const pads = [];
  for (const r of RN.net) r.S.forEach((p, i) => { if (p[2] < 0.01 && !p[4] && (r.S.length < 40 || i % 6 === 0 || i === r.S.length - 1)) pads.push([p[0], p[1], r.w]); });
  const padGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 16); padGeo.translate(0, 0.5, 0);
  const padMesh = new THREE.InstancedMesh(padGeo, roadMat, pads.length);
  padMesh.receiveShadow = true;
  pads.forEach(([x, y, w], i) => { m4.compose(P.set(wx(x), -0.05, wz(y)), q.identity(), Sc.set(w, ROAD_TOP + 0.05, w)); padMesh.setMatrixAt(i, m4); });
  scene.add(padMesh);

  // zebra crossings where three or more streets meet
  const zebra = [];
  for (const nd of RN.nodes) {
    if (nd.deg < 3) continue;
    for (const { r, at } of nd.ends) {
      if (r.w < 1.4) continue;
      const S = r.S, a = S[at], b = S[at === 0 ? Math.min(S.length - 1, 1) : Math.max(0, S.length - 2)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy); if (L < 0.5) continue; dx /= L; dy /= L;
      const c = nd.w / 2 + 0.75; if (c > L) continue;
      const n = Math.max(2, Math.floor(r.w / 0.36));
      for (let k = 0; k < n; k++) {
        const off = (k - (n - 1) / 2) * (r.w * 0.86 / n);
        zebra.push([a[0] + dx * c - dy * off, a[1] + dy * c + dx * off, Math.atan2(dy, dx), a[2]]);
      }
    }
  }
  const zMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), markMat, zebra.length);
  zebra.forEach(([x, y, ang, h], i) => { q.setFromAxisAngle(up, -ang); m4.compose(P.set(wx(x), ROAD_TOP + h + 0.004, wz(y)), q, Sc.set(0.85, 0.01, 0.17)); zMesh.setMatrixAt(i, m4); });
  scene.add(zMesh);

  // bridges, by what each crossing needs: a viaduct on piers, one arch over the channel, or cable-stayed pylons
  const piers = [], members = [], cables = [], walls = [], holes = [], wood = [];
  const member = (a, b, t) => members.push([a, b, t]);
  const box = (x, y, z, lx, ly, lz, ang, list = walls) => list.push([x, y, z, lx, ly, lz, ang]);
  for (const r of RN.net) {
    const S = r.S;
    if (!r.bridge && !r.tunnels.length) continue;
    const s = [0]; for (let i = 1; i < S.length; i++) s.push(s[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]));
    const at = (sv) => { let k = 0; while (k < S.length - 2 && s[k + 1] < sv) k++; const k2 = k + 1, t = s[k2] > s[k] ? Math.min(1, Math.max(0, (sv - s[k]) / (s[k2] - s[k]))) : 0;
      const a = S[k], b = S[k2]; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      return { x: a[0] + dx * t, y: a[1] + dy * t, h: ROAD_TOP + a[2] + (b[2] - a[2]) * t, dx: dx / L, dy: dy / L, nx: -dy / L, ny: dx / L }; };
    const half = r.w / 2 + 0.15, free = [];
    // timber bridges: a plank deck, posts in the stream every 30 m, and a rail along each side
    for (let i = 1; i < S.length; i++) {
      if (!(S[i - 1][5] && S[i][5])) continue;
      const a = S[i - 1], b = S[i], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx);
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, top = ROAD_TOP + (a[2] + b[2]) / 2, nx = -dy / L, ny = dx / L, hw = r.w / 2;
      box(wx(mx), top - 0.08, wz(my), L + 0.05, 0.16, r.w, ang, wood);
      for (const sg of [-1, 1]) {
        box(wx(mx + nx * hw * sg), top + 0.42, wz(my + ny * hw * sg), L + 0.05, 0.07, 0.08, ang, wood);
        if (i % 3 === 0) box(wx(b[0] + nx * hw * sg), (top + 0.45 - 1.2) / 2, wz(b[1] + ny * hw * sg), 0.14, top + 0.45 + 1.2, 0.14, ang, wood);
      }
    }   // stretches of deck carried by the structure, so no piers there
    for (const run of r.runs) {
      const c = (s[run.i] + s[run.j - 1]) / 2;
      if (run.type === "arch") {
        const La = Math.min(run.span * 0.6, 48), s0 = c - La / 2, rise = Math.min(La * 0.24, 10), N = 14, pts = [];
        free.push([s0 + 1, s0 + La - 1]);
        for (let k = 0; k <= N; k++) { const t = k / N, p = at(s0 + t * La); pts.push({ p, y: p.h + rise * 4 * t * (1 - t) }); }
        for (const sg of [-1, 1]) {
          const X = (o) => [wx(o.p.x + o.p.nx * half * sg), wz(o.p.y + o.p.ny * half * sg)];
          for (let k = 1; k <= N; k++) {
            const [x0, z0] = X(pts[k - 1]), [x1, z1] = X(pts[k]);
            member([x0, pts[k - 1].y, z0], [x1, pts[k].y, z1], 0.34);
            if (k < N) member([x1, pts[k].p.h, z1], [x1, pts[k].y, z1], 0.1);
            if (k % 2 === 0 && k < N) member([x0, pts[k - 1].y, z0], [x1, pts[k].p.h, z1], 0.08);
          }
        }
        for (let k = 2; k < N; k += 2) {
          const o = pts[k];
          if (o.y - o.p.h > 2.4) member([wx(o.p.x + o.p.nx * half), o.y, wz(o.p.y + o.p.ny * half)], [wx(o.p.x - o.p.nx * half), o.y, wz(o.p.y - o.p.ny * half)], 0.12);
        }
        for (const e of [s0, s0 + La]) { const p = at(e); piers.push([p.x, p.y, Math.atan2(p.dy, p.dx), p.h - 0.8, r.w, 1.6]); }
      } else if (run.type === "cable") {
        const n = run.span >= 200 ? 3 : 2, Lm = Math.min(run.span * (n === 3 ? 0.3 : 0.5), 72), reach = Lm / 2 * 0.94;
        const Hp = Math.max(10, Math.min(24, Lm * 0.34));
        const towers = n === 3 ? [c - Lm, c, c + Lm] : [c - Lm / 2, c + Lm / 2];
        free.push([towers[0] - reach, towers[towers.length - 1] + reach]);
        for (const tw of towers) {
          const p = at(tw), top = p.h + Hp, leg = half + 0.45;
          const L = [wx(p.x + p.nx * leg), wz(p.y + p.ny * leg)], R = [wx(p.x - p.nx * leg), wz(p.y - p.ny * leg)];
          // H-shaped pylon: two legs from the water, a beam under the deck and one near the top
          member([L[0], -3, L[1]], [L[0], top, L[1]], 0.9);
          member([R[0], -3, R[1]], [R[0], top, R[1]], 0.9);
          member([L[0], p.h - 0.9, L[1]], [R[0], p.h - 0.9, R[1]], 0.7);
          member([L[0], top - 1.4, L[1]], [R[0], top - 1.4, R[1]], 0.6);
          // a fan of stay cables in two planes, to both sides of the pylon
          const NC = 11;
          for (const sg of [-1, 1]) {
            const ax = sg > 0 ? L : R;
            for (const dir of [-1, 1]) for (let k = 1; k <= NC; k++) {
              const q2 = at(tw + dir * reach * (k / NC)), ay = top - 1.6 - (Hp * 0.32) * (1 - k / NC);
              cables.push(ax[0], ay, ax[1], wx(q2.x + q2.nx * half * sg), q2.h, wz(q2.y + q2.ny * half * sg));
            }
          }
        }
      }
    }
    // piers: every 90 m under the deck wherever it is lifted and not carried by an arch or the cables
    S.forEach((p, i) => {
      if (p[2] < 1 || i % 9 !== 4 || free.some(([a, b]) => s[i] > a && s[i] < b)) return;
      const b = S[Math.min(S.length - 1, i + 1)], a = S[Math.max(0, i - 1)];
      piers.push([p[0], p[1], Math.atan2(b[1] - a[1], b[0] - a[0]), ROAD_TOP + p[2] - 0.8, r.w, 0.7]);
    });
    // tunnels: at each portal, retaining walls rise beside the road and a headwall frames the dark mouth
    for (const tn of r.tunnels) {
      for (const [pi, step] of [[tn.i, -1], [tn.j - 1, 1]]) {
        const p = S[pi], q2 = S[Math.min(S.length - 1, Math.max(0, pi - step))];
        let dx = p[0] - q2[0], dy = p[1] - q2[1]; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;   // into the tunnel
        const ang = Math.atan2(dy, dx), nx = -dy, ny = dx, wl = r.w / 2 + 0.25, hw = 1.25;
        for (let k = 0; k < 9; k++) {   // the cutting: walls from nothing up to the headwall over 90 m
          const h = hw * (1 - k / 9), cx = p[0] - dx * (k + 0.5), cy = p[1] - dy * (k + 0.5);
          if (h < 0.05) continue;
          for (const sg of [-1, 1]) box(wx(cx + nx * wl * sg), h / 2, wz(cy + ny * wl * sg), 1.02, h, 0.28, ang);
        }
        box(wx(p[0] + dx * 0.25), hw + 0.3, wz(p[1] + dy * 0.25), 0.55, 0.6, r.w + 1.1, ang);              // headwall over the mouth
        for (const sg of [-1, 1]) box(wx(p[0] + dx * 0.25 + nx * (wl + 0.1) * sg), (hw + 0.6) / 2, wz(p[1] + dy * 0.25 + ny * (wl + 0.1) * sg), 0.55, hw + 0.6, 0.45, ang);
        box(wx(p[0] + dx * 0.5), (hw + ROAD_TOP) / 2, wz(p[1] + dy * 0.5), 0.06, hw - ROAD_TOP, r.w + 0.4, ang, holes);  // the dark opening
      }
    }
  }
  const pierMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), roadMat, piers.length);
  pierMesh.castShadow = true;
  piers.forEach(([x, y, ang, top, w, th], i) => { q.setFromAxisAngle(up, -ang); m4.compose(P.set(wx(x), (top - 3) / 2, wz(y)), q, Sc.set(th, top + 3, w * 0.75)); pierMesh.setMatrixAt(i, m4); });
  scene.add(pierMesh);
  const mg = new THREE.BoxGeometry(1, 1, 1), memMesh = new THREE.InstancedMesh(mg, steelMat, members.length);
  memMesh.castShadow = true;
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), X1 = new THREE.Vector3(1, 0, 0);
  members.forEach(([a, b, t], i) => {
    va.set(...a); vb.set(...b);
    const len = va.distanceTo(vb);
    q.setFromUnitVectors(X1, vb.clone().sub(va).normalize());
    m4.compose(P.copy(va).add(vb).multiplyScalar(0.5), q, Sc.set(len + t * 0.5, t, t));
    memMesh.setMatrixAt(i, m4);
  });
  scene.add(memMesh);
  const wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), roadMat, Math.max(1, walls.length));
  wallMesh.count = walls.length; wallMesh.castShadow = true; wallMesh.receiveShadow = true;
  const holeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x14171b }), Math.max(1, holes.length));
  holeMesh.count = holes.length;
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x8b6b4a });
  const woodMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), woodMat, Math.max(1, wood.length));
  woodMesh.count = wood.length; woodMesh.castShadow = true; woodMesh.receiveShadow = true; scene.add(woodMesh);
  for (const [list, mesh] of [[walls, wallMesh], [holes, holeMesh], [wood, woodMesh]]) list.forEach(([x, y, z, lx, ly, lz, ang], i) => { q.setFromAxisAngle(up, -ang); m4.compose(P.set(x, y, z), q, Sc.set(lx, ly, lz)); mesh.setMatrixAt(i, m4); });
  scene.add(wallMesh); scene.add(holeMesh);
  const cg2 = new THREE.BufferGeometry(); cg2.setAttribute("position", new THREE.Float32BufferAttribute(cables, 3));
  const cableMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.85 });
  scene.add(new THREE.LineSegments(cg2, cableMat));
  const roadExtras = [marks, zMesh];

  // the drawing's extras (made the first time the drawing is shown)
  let extras = null;
  function makeExtras() {
    const T = treeSpots(wet, B), tg = new THREE.IcosahedronGeometry(1, 1); tg.translate(0, 1.15, 0);
    const trees = new THREE.InstancedMesh(tg, new THREE.MeshLambertMaterial({ color: 0xffffff }), T.length);
    trees.castShadow = true;
    T.forEach(([x, y, r], i) => {
      m4.compose(P.set(x - W / 2, 0, y - H / 2), q.identity(), Sc.set(r, r * 1.05, r));
      trees.setMatrixAt(i, m4);
    });
    paintTrees(trees);
    const Cs = carSpots(RN.net), cg = new THREE.BoxGeometry(1, 1, 1); cg.translate(0, 0.5, 0);
    const cars = new THREE.InstancedMesh(cg, new THREE.MeshLambertMaterial({ color: 0xffffff }), Cs.length);
    cars.castShadow = true;
    Cs.forEach(([x, y, a, bus, r, h], i) => {
      q.setFromAxisAngle(up, -a);
      m4.compose(P.set(x - W / 2, ROAD_TOP + h + 0.01, y - H / 2), q, bus ? Sc.set(1.2, 0.36, 0.28) : Sc.set(0.46, 0.17, 0.21));
      cars.setMatrixAt(i, m4);
      cars.setColorAt(i, col.setHex(r < 0.55 ? 0xffffff : r < 0.8 ? 0xb9bcbf : 0x6b6f73));
    });
    scene.add(trees); scene.add(cars);
    return [trees, cars];
  }

  // tree colours follow the look: white in the drawing, mixed greens in the render
  function paintTrees(trees) {
    const [a, b] = S.tree || [0xf1f2ee, 0xf1f2ee], ca = new THREE.Color(a), cb = new THREE.Color(b);
    for (let i = 0; i < trees.count; i++) { const t = ((i * 40503) % 100) / 100; trees.setColorAt(i, col.copy(ca).lerp(cb, t).multiplyScalar(0.9 + 0.1 * (((i * 7919) % 100) / 100))); }
    if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
  }

  // camera: orbit round a point on the ground. The drawing uses a long lens (a near-isometric view);
  // o.dist is always the distance a 30° lens would need, so zoom and pan feel the same in both looks.
  let S = V3STYLES[v3style];
  const home = () => ({ x: 0, z: -60, dist: phone ? 1900 : 1250, yaw: S.yaw, pitch: S.pitch });
  let o = home();
  const lens = () => Math.tan((15 * Math.PI) / 180) / Math.tan((S.fov * Math.PI) / 360);
  function place() {
    o.pitch = Math.min(1.45, Math.max(0.16, o.pitch));
    o.dist = Math.min(3600, Math.max(110, o.dist));  // closer than this the ground texture goes soft
    o.x = Math.min(W * 0.75, Math.max(-W * 0.75, o.x));
    o.z = Math.min(H * 0.75, Math.max(-H * 0.75, o.z));
    const D = o.dist * lens(), c = Math.cos(o.pitch);
    cam.position.set(o.x + D * c * Math.sin(o.yaw), D * Math.sin(o.pitch), o.z + D * c * Math.cos(o.yaw));
    cam.lookAt(o.x, 0, o.z);
    cam.near = Math.max(2, D * 0.08); cam.far = D * 3 + 4000; cam.updateProjectionMatrix();
    fog.near = o.dist * 0.9; fog.far = o.dist * 3.2;
  }

  function setStyle(name, keepView) {
    v3style = name; S = V3STYLES[name];
    try { localStorage.setItem("city.za.3dstyle", name); } catch (_) {}
    scene.background.setHex(S.bg);
    fog.color.setHex(S.bg); scene.fog = S.fog ? fog : null;
    sea.material.color.setHex(S.sea);
    top.color.setHex(S.top); side.color.setHex(S.side);
    hemi.intensity = S.hemi; sun.intensity = S.sun;
    edgeMat.color.setHex(S.edge); edgeMat.opacity = S.edgeOp;
    uWin.value = S.windows;
    cableMat.color.setHex(S.cable); woodMat.color.setHex(S.wood); roadMat.color.setHex(S.road); kerbMat.color.setHex(S.kerb); kerbMat.opacity = S.edgeOp;
    roadExtras.forEach((m) => (m.visible = S.extras));
    if (S.extras && !extras) extras = makeExtras();
    if (extras) { extras.forEach((m) => (m.visible = S.extras)); paintTrees(extras[0]); }
    tex.image = groundTexture(maxTex, S); tex.needsUpdate = true;
    cam.fov = S.fov; cam.updateProjectionMatrix();
    if (!keepView) { o.yaw = S.yaw; o.pitch = S.pitch; }
    wrap.classList.toggle("drawing", name === "drawing"); wrap.classList.toggle("render", name === "render");
    wrap.querySelectorAll("[data-v3style]").forEach((b) => b.classList.toggle("on", b.dataset.v3style === name));
    draw();
  }

  // spot labels, raised to the top of whatever stands on them
  const lab = wrap.querySelector(".v3-labels");
  let spots = [];
  const heightAt = (px, py) => { let h = 0; for (let i = 0; i < n; i++) { const b = B[i]; if (Math.abs(b[0] - px) < 6 && Math.abs(b[1] - py) < 6) h = Math.max(h, b[5]); } return h; };
  function labels() {
    spots = (city.spots || []).map((s) => {
      const px = s.x * W, py = s.y * H;
      return { s, p: new THREE.Vector3(px - W / 2, heightAt(px, py) * ex + 4, py - H / 2) };
    });
    const facs = typeof FAC !== "undefined" && FAC && facOn ? FAC.items : [];
    facs.forEach((it) => { const px = it.x * W, py = it.y * H; spots.push({ fac: it, p: new THREE.Vector3(px - W / 2, Math.min(heightAt(px, py), 60) * ex + 2.5, py - H / 2) }); });
    lab.innerHTML = spots.map(({ s, fac }) => fac
      ? `<button class="v3-lab v3-fac${fac.major ? " major" : ""}" data-v3fac="${esc(fac.id)}" title="${esc(fac.name)}">${fac.major ? "<i></i>" : ""}<span>${facSvg(fac.type)}${fac.major ? `<em class="fac-name">${esc(fac.name.replace(/^Coastal City /, ""))}</em>` : ""}</span></button>`
      : `<button class="v3-lab${s.id === selected ? " on" : ""}" data-v3spot="${esc(s.id)}"><i></i><span>${esc(s.name)}</span></button>`).join("");
    lab.hidden = !v3labels;
  }
  const tmp = new THREE.Vector3();
  function placeLabels() {
    if (lab.hidden) return;
    const r = canvas.getBoundingClientRect(), els = lab.children, far = o.dist * lens() * 2.2;
    lab.classList.toggle("far", o.dist > (phone ? 650 : 1100));  // zoomed out: facilities as icons, names as you come closer
    spots.forEach(({ p, fac }, i) => {
      tmp.copy(p).project(cam);
      const show = (!fac || fac.major || o.dist < 520) && tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 && cam.position.distanceTo(p) < far;
      els[i].style.display = show ? "" : "none";
      if (show) els[i].style.transform = `translate(${((tmp.x + 1) / 2) * r.width}px, ${((1 - tmp.y) / 2) * r.height}px)`;
    });
  }

  let queued = false;
  function draw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; if (!v3on) return; place(); renderer.render(scene, cam); placeLabels(); });
  }
  function resize() {
    const r = wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    renderer.setSize(r.width, r.height, false);
    cam.aspect = r.width / r.height; cam.updateProjectionMatrix();
    draw();
  }
  new ResizeObserver(resize).observe(wrap);

  // gestures (kept away from the 2D map's own handlers underneath)
  const ptr = new Map();
  let g = null;
  const perPx = () => (2 * o.dist * Math.tan((15 * Math.PI) / 180)) / canvas.clientHeight;
  function pan(dx, dy) {
    const k = perPx() * (1 + 0.6 * Math.cos(o.pitch)), s = Math.sin(o.yaw), c = Math.cos(o.yaw);
    o.x -= (dx * c + dy * s) * k;
    o.z -= (-dx * s + dy * c) * k;
  }
  const two = () => { const [a, b] = [...ptr.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) }; };
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    canvas.setPointerCapture(e.pointerId);
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    g = { moved: 0, turn: e.button === 2 || e.shiftKey || e.ctrlKey, last: ptr.size === 2 ? two() : { x: e.clientX, y: e.clientY } };
    wrap.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!ptr.has(e.pointerId) || !g) return;
    e.stopPropagation();
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 2) {
      const t = two(), l = g.last;
      if (l.d) {
        o.dist *= l.d / t.d;
        let da = t.a - l.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        o.yaw -= da;
        o.pitch += (t.y - l.y) * 0.006;
        pan(t.x - l.x, 0);
      }
      g.last = t; g.moved += 10;
    } else {
      const dx = e.clientX - g.last.x, dy = e.clientY - g.last.y;
      if (g.turn) { o.yaw -= dx * 0.006; o.pitch += dy * 0.005; } else pan(dx, dy);
      g.moved += Math.abs(dx) + Math.abs(dy);
      g.last = { x: e.clientX, y: e.clientY };
    }
    draw();
  });
  const end = (e) => {
    if (!ptr.has(e.pointerId)) return;
    e.stopPropagation();
    ptr.delete(e.pointerId);
    if (ptr.size === 1) { const [p] = [...ptr.values()]; g.last = { x: p.x, y: p.y }; g.turn = false; }
    if (!ptr.size) { g = null; wrap.classList.remove("dragging"); }
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  wrap.addEventListener("wheel", (e) => {
    e.preventDefault(); e.stopPropagation();
    const trackpadPan = !e.ctrlKey && e.deltaMode === 0 && (Math.abs(e.deltaX) > 0 || !Number.isInteger(e.deltaY)) && Math.abs(e.deltaY) < 60;
    if (trackpadPan) pan(-e.deltaX, -e.deltaY);
    else o.dist *= Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0018));
    draw();
  }, { passive: false });

  wrap.addEventListener("click", (e) => {
    const st = e.target.closest("[data-v3style]");
    if (st) { if (st.dataset.v3style !== v3style) setStyle(st.dataset.v3style); return; }
    const b = e.target.closest("[data-v3]");
    if (b) {
      const k = b.dataset.v3;
      if (k === "left") o.yaw += Math.PI / 4;
      if (k === "right") o.yaw -= Math.PI / 4;
      if (k === "top") o.pitch = o.pitch > 1.2 ? S.pitch : 1.45;
      if (k === "home") o = home();
      draw(); return;
    }
    const fb = e.target.closest("[data-v3fac]");
    if (fb) { const it = FAC.items.find((x) => x.id === fb.dataset.v3fac); if (it) { openFac(it.id); o.x = it.x * W - W / 2; o.z = it.y * H - H / 2; o.dist = Math.min(o.dist, 520); draw(); } return; }
    const sp = e.target.closest("[data-v3spot]");
    if (sp) {
      const s = (city.spots || []).find((x) => x.id === sp.dataset.v3spot);
      if (s) { select(s.id); o.x = s.x * W - W / 2; o.z = s.y * H - H / 2; o.dist = Math.min(o.dist, 520); draw(); }
    }
  });
  wrap.addEventListener("pointerdown", (e) => e.stopPropagation());

  labels();
  setStyle(v3style, true);
  return { resize, draw, labels, home: () => { o = home(); draw(); }, focus: (x, y) => { o.x = x * W - W / 2; o.z = y * H - H / 2; o.dist = Math.min(o.dist, 520); draw(); } };
}

// the map's own buttons, while the 3D view is on
$("#btn-fit").addEventListener("click", () => { if (v3on && v3) v3.home(); });
$("#btn-labels").addEventListener("click", () => setTimeout(() => { if (v3on && v3) { v3labels = !v3labels; v3.labels(); v3.draw(); } }));
const v3renderPins = renderPins;
renderPins = function () { v3renderPins(); if (v3on && v3) { v3.labels(); v3.draw(); } };
