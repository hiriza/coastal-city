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
    road: 0xf3f4f5, kerb: 0x4a5462, top: 0xb4b9c0, side: 0x8d949e, hemi: 0.3, sun: 1.4, edge: 0x343d4a, edgeOp: 0.75, windows: 0, extras: false,
  },
  drawing: {
    bg: 0xe6e6e3, sea: 0x55595d, fog: false, fov: 9, yaw: -Math.PI / 4, pitch: 0.62,
    land: "#efefec", urban: "#f4f4f2", park: "#e3e4de", open: "#ebebe7", water: "#86898d",
    street: "#c9cac7", casing: "#8e8f8c", lanes: "#ffffff", walk: "#d9dad5",
    road: 0xc2c3c0, kerb: 0x3a3b3d, top: 0xffffff, side: 0x6c6f72, hemi: 0.62, sun: 0.95, edge: 0x2f3032, edgeOp: 0.9, windows: 1, extras: true,
  },
};
let v3 = null;           // the scene, once built
let v3on = false;
let v3labels = true;     // the 3D view has its own label switch (the names are how you pick a place here)
let v3style = "model";
try { if (localStorage.getItem("city.za.3dstyle") === "drawing") v3style = "drawing"; } catch (_) {}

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
  // water, with an embankment edge in the drawing
  for (const f of feats) {
    if (f.type !== "water" || f.pts.length < 3) continue;
    mapLine(g, f.pts); g.closePath();
    g.fillStyle = S.water; g.fill();
    if (S.lanes) { g.strokeStyle = "#6d7074"; g.lineWidth = 0.6; g.stroke(); }
  }
  // streets: a darker kerb first, then the road on top, then (drawing) the lane markings
  g.lineCap = "round"; g.lineJoin = "round";
  const wOf = (f) => C3.roadW[f.kind] || 1.4;
  const streets = feats.filter((f) => f.type === "street" && f.pts.length > 1 && f.kind !== "walk").sort((a, b) => wOf(a) - wOf(b));
  g.strokeStyle = S.casing;
  for (const f of streets) { g.lineWidth = wOf(f) + 1.1; mapLine(g, f.pts); g.stroke(); }
  g.strokeStyle = S.street;
  for (const f of streets) { g.lineWidth = wOf(f); mapLine(g, f.pts); g.stroke(); }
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

const ROAD_TOP = 0.22;   // roads stand a little proud of the ground, so they read as slabs with kerbs
const BRIDGE_H = { toll: 5, highway: 5, avenue: 3.6, street: 2.6, local: 2, lane: 1.6 };

/* The road network in 3D: every street as a list of samples [x, y, h, wet] (map px; h = height above
 * the road surface). Streets that cross water are resampled every pixel and lifted onto a bridge,
 * with ramps either side. Junctions are where street ends meet. */
function roadNet(wet) {
  const net = [], nodes = new Map();
  const key = (x, y) => Math.round(x * 2) + "," + Math.round(y * 2);
  for (const f of city.features || []) {
    if (f.type !== "street" || f.kind === "walk" || f.pts.length < 2) continue;
    const w = C3.roadW[f.kind] || 1.4, P = f.pts.map(([x, y]) => [x * W, y * H]);
    let crosses = false;
    for (let i = 1; i < P.length && !crosses; i++) {
      const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      for (let t = 0; t <= L; t += 1.5) if (wet(P[i - 1][0] + ((P[i][0] - P[i - 1][0]) * t) / L, P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * t) / L)) { crosses = true; break; }
    }
    let S;
    if (!crosses) S = P.map(([x, y]) => [x, y, 0, false]);
    else {
      S = [];
      for (let i = 1; i < P.length; i++) {
        const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), n = Math.max(1, Math.ceil(L));
        for (let j = i === 1 ? 0 : 1; j <= n; j++) { const x = P[i - 1][0] + ((P[i][0] - P[i - 1][0]) * j) / n, y = P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * j) / n; S.push([x, y, 0, wet(x, y)]); }
      }
      // ignore wet blips under three samples (a road brushing a traced shoreline)
      for (let i = 0; i < S.length;) {
        if (!S[i][3]) { i++; continue; }
        let j = i; while (j < S.length && S[j][3]) j++;
        if (j - i < 3) for (let k = i; k < j; k++) S[k][3] = false;
        i = j;
      }
      const s = [0]; for (let i = 1; i < S.length; i++) s.push(s[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]));
      const Hb = BRIDGE_H[f.kind] || 2, ramp = Math.max(8, Hb * 5), d = s.map(() => Infinity);
      let last = -Infinity;
      for (let i = 0; i < S.length; i++) { if (S[i][3]) last = s[i]; d[i] = s[i] - last; }
      last = Infinity;
      for (let i = S.length - 1; i >= 0; i--) { if (S[i][3]) last = s[i]; d[i] = Math.min(d[i], last - s[i]); }
      S.forEach((p, i) => { const t = Math.min(1, Math.max(0, 1 - d[i] / ramp)); p[2] = Hb * t * t * (3 - 2 * t); });
      crosses = S.some((p) => p[3]);
    }
    const r = { f, kind: f.kind, w, S, bridge: crosses };
    net.push(r);
    for (const e of [0, S.length - 1]) {
      const k = key(S[e][0], S[e][1]), nd = nodes.get(k) || { x: S[e][0], y: S[e][1], deg: 0, w: 0, ends: [] };
      nd.deg++; nd.w = Math.max(nd.w, w); nd.ends.push({ r, at: e }); nodes.set(k, nd);
    }
  }
  return { net, nodes: [...nodes.values()], key: (x, y) => nodes.get(key(x, y)) };
}

// trees: in every park and along both sides of the avenues
function treeSpots(wet) {
  const rnd = rand3(2008), out = [], feats = city.features || [];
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
  return out.slice(0, 26000);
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
      const L = Math.hypot(bx - ax, by - ay); if (L < 0.01) continue;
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
  const wet = waterMask(), RN = roadNet(wet);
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
      for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n]);
    }
    return out;
  }
  for (const r of RN.net) {
    const S = r.S, half = r.w / 2, sd = sides(S, half);
    for (let i = 1; i < S.length; i++) {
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
        if (dashed && Math.floor(run / 1.1) % 2) continue;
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
  for (const r of RN.net) r.S.forEach((p, i) => { if (p[2] < 0.01 && (r.S.length < 40 || i % 6 === 0 || i === r.S.length - 1)) pads.push([p[0], p[1], r.w]); });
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

  // bridges: piers down into the water, and steel arch trusses over the long spans of the big roads
  const piers = [], members = [];
  const member = (a, b, t) => members.push([a, b, t]);
  for (const r of RN.net) {
    if (!r.bridge) continue;
    const S = r.S;
    const s = [0]; for (let i = 1; i < S.length; i++) s.push(s[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]));
    S.forEach((p, i) => {
      if (p[3] && i % 9 === 4) {
        const b = S[Math.min(S.length - 1, i + 1)], a = S[Math.max(0, i - 1)];
        piers.push([p[0], p[1], Math.atan2(b[1] - a[1], b[0] - a[0]), ROAD_TOP + p[2] - 0.8, r.w]);
      }
    });
    if (r.w < 1.4) continue;  // lanes and paths cross on plain decks
    // each wet run longer than 25 px gets arches, one every ~36 px
    for (let i = 0; i < S.length;) {
      if (!S[i][3]) { i++; continue; }
      let j = i; while (j < S.length && S[j][3]) j++;
      const span = s[j - 1] - s[i];
      if (span >= 25) {
        const mods = Math.max(1, Math.round(span / 36)), Lm = span / mods, half = r.w / 2 + 0.15;
        const at = (sv) => { let k = i; while (k < j - 1 && s[k + 1] < sv) k++; const k2 = Math.min(j - 1, k + 1), t = s[k2] > s[k] ? (sv - s[k]) / (s[k2] - s[k]) : 0;
          const a = S[k], b = S[k2]; let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1;
          return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, h: ROAD_TOP + a[2] + (b[2] - a[2]) * t, nx: -dy / L, ny: dx / L }; };
        for (let m = 0; m < mods; m++) {
          const s0 = s[i] + m * Lm, rise = Math.min(Lm * 0.22, 8), N = 12, pts = [];
          for (let k = 0; k <= N; k++) { const t = k / N, p = at(s0 + t * Lm); pts.push({ p, y: p.h + rise * 4 * t * (1 - t) }); }
          for (const sg of [-1, 1]) {
            const X = (o) => [wx(o.p.x + o.p.nx * half * sg), wz(o.p.y + o.p.ny * half * sg)];
            for (let k = 1; k <= N; k++) {
              const [x0, z0] = X(pts[k - 1]), [x1, z1] = X(pts[k]);
              member([x0, pts[k - 1].y, z0], [x1, pts[k].y, z1], 0.32);                          // the arch
              if (k < N) member([x1, pts[k].p.h, z1], [x1, pts[k].y, z1], 0.1);                   // hangers
              if (k % 2 === 0 && k < N) member([x0, pts[k - 1].y, z0], [x1, pts[k].p.h, z1], 0.08); // lattice
            }
          }
          for (let k = 2; k < N; k += 2) {   // bracing across the top
            const o = pts[k], a = [wx(o.p.x + o.p.nx * half), o.y, wz(o.p.y + o.p.ny * half)], b = [wx(o.p.x - o.p.nx * half), o.y, wz(o.p.y - o.p.ny * half)];
            if (o.y - o.p.h > 2.4) member(a, b, 0.12);
          }
        }
      }
      i = j;
    }
  }
  const pierMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), roadMat, piers.length);
  pierMesh.castShadow = true;
  piers.forEach(([x, y, ang, top, w], i) => { q.setFromAxisAngle(up, -ang); m4.compose(P.set(wx(x), (top - 3) / 2, wz(y)), q, Sc.set(0.7, top + 3, w * 0.7)); pierMesh.setMatrixAt(i, m4); });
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
  const roadExtras = [marks, zMesh];

  // the drawing's extras (made the first time the drawing is shown)
  let extras = null;
  function makeExtras() {
    const T = treeSpots(wet), tg = new THREE.IcosahedronGeometry(1, 1); tg.translate(0, 1.15, 0);
    const trees = new THREE.InstancedMesh(tg, new THREE.MeshLambertMaterial({ color: 0xffffff }), T.length);
    trees.castShadow = true;
    T.forEach(([x, y, r], i) => {
      m4.compose(P.set(x - W / 2, 0, y - H / 2), q.identity(), Sc.set(r, r * 1.05, r));
      trees.setMatrixAt(i, m4);
      trees.setColorAt(i, col.setHex(0xf1f2ee).multiplyScalar(0.9 + 0.1 * ((i * 40503) % 100) / 100));
    });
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
    roadMat.color.setHex(S.road); kerbMat.color.setHex(S.kerb); kerbMat.opacity = S.edgeOp;
    roadExtras.forEach((m) => (m.visible = S.extras));
    if (S.extras && !extras) extras = makeExtras();
    if (extras) extras.forEach((m) => (m.visible = S.extras));
    tex.image = groundTexture(maxTex, S); tex.needsUpdate = true;
    cam.fov = S.fov; cam.updateProjectionMatrix();
    if (!keepView) { o.yaw = S.yaw; o.pitch = S.pitch; }
    wrap.classList.toggle("drawing", name === "drawing");
    wrap.querySelectorAll("[data-v3style]").forEach((b) => b.classList.toggle("on", b.dataset.v3style === name));
    draw();
  }

  // spot labels, raised to the top of whatever stands on them
  const lab = wrap.querySelector(".v3-labels");
  let spots = [];
  function labels() {
    spots = (city.spots || []).map((s) => {
      const px = s.x * W, py = s.y * H;
      let h = 0;
      for (let i = 0; i < n; i++) { const b = B[i]; if (Math.abs(b[0] - px) < 6 && Math.abs(b[1] - py) < 6) h = Math.max(h, b[5]); }
      return { s, p: new THREE.Vector3(px - W / 2, h * ex + 4, py - H / 2) };
    });
    lab.innerHTML = spots.map(({ s }) => `<button class="v3-lab${s.id === selected ? " on" : ""}" data-v3spot="${esc(s.id)}"><i></i><span>${esc(s.name)}</span></button>`).join("");
    lab.hidden = !v3labels;
  }
  const tmp = new THREE.Vector3();
  function placeLabels() {
    if (lab.hidden) return;
    const r = canvas.getBoundingClientRect(), els = lab.children, far = o.dist * lens() * 2.2;
    spots.forEach(({ p }, i) => {
      tmp.copy(p).project(cam);
      const show = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 && cam.position.distanceTo(p) < far;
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
    const sp = e.target.closest("[data-v3spot]");
    if (sp) {
      const s = (city.spots || []).find((x) => x.id === sp.dataset.v3spot);
      if (s) { select(s.id); o.x = s.x * W - W / 2; o.z = s.y * H - H / 2; o.dist = Math.min(o.dist, 520); draw(); }
    }
  });
  wrap.addEventListener("pointerdown", (e) => e.stopPropagation());

  labels();
  setStyle(v3style, true);
  return { resize, draw, labels, home: () => { o = home(); draw(); } };
}

// the map's own buttons, while the 3D view is on
$("#btn-fit").addEventListener("click", () => { if (v3on && v3) v3.home(); });
$("#btn-labels").addEventListener("click", () => setTimeout(() => { if (v3on && v3) { v3labels = !v3labels; v3.labels(); v3.draw(); } }));
const v3renderPins = renderPins;
renderPins = function () { v3renderPins(); if (v3on && v3) { v3.labels(); v3.draw(); } };
