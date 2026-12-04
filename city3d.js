/* city.za — the 3D view of the map: every block cut into lots and raised as white massing models
 * over a dark sea, like an architect's site model.
 *
 * The buildings come from tools/make_3d.py (web/assets/city3d.json); the ground (land, water, parks,
 * streets) is drawn from city.features into one texture. three.js (MIT) is in web/vendor and only
 * loads the first time the 3D layer is opened. One map pixel is about ten metres.
 *
 * Controls: drag to move · right-drag, shift-drag or two fingers to turn and tilt · wheel or pinch to zoom.
 */
"use strict";

const C3 = {
  sea: 0x1b2738, bg: 0x141d2a, land: "#c3c8cf", urban: "#ced2d8", park: "#a3b09f", open: "#c0c6c0",
  water: "#22324a", street: "#e9ecef", building: 0xf4f4f2, exag: 1.5,
  roadW: { toll: 3.2, highway: 2.6, avenue: 1.8, street: 1.2, local: 0.8, lane: 0.5, walk: 0.4 },
};
let v3 = null;           // the scene, once built
let v3on = false;
let v3labels = true;   // the 3D view has its own label switch (the names are how you pick a place here)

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

function groundTexture(maxSize) {
  const k = Math.min(2, maxSize / W);
  const cv = document.createElement("canvas");
  cv.width = Math.round(W * k); cv.height = Math.round(H * k);
  const g = cv.getContext("2d");
  g.scale(k, k);
  g.fillStyle = C3.land; g.fillRect(0, 0, W, H);
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.closePath(); };
  const feats = city.features || [];
  for (const f of feats) {
    if (f.type !== "plot" || f.pts.length < 3) continue;
    const park = f.kind === "green" || f.fill === "park";
    g.fillStyle = park ? C3.park : ["leisure", "transport"].includes(f.kind) ? C3.open : C3.urban;
    poly(f.pts); g.fill();
  }
  g.fillStyle = C3.water;
  for (const f of feats) if (f.type === "water" && f.pts.length > 2) { poly(f.pts); g.fill(); }
  g.strokeStyle = C3.street; g.lineCap = "round"; g.lineJoin = "round";
  for (const f of feats) {
    if (f.type !== "street" || f.pts.length < 2) continue;
    g.lineWidth = C3.roadW[f.kind] || 1;
    g.beginPath(); f.pts.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.stroke();
  }
  return cv;
}

function build3d(wrap, data) {
  const phone = matchMedia("(max-width: 760px)").matches;
  const canvas = wrap.querySelector("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C3.bg);
  scene.fog = new THREE.Fog(C3.bg, 1500, 4200);
  const cam = new THREE.PerspectiveCamera(30, 1, 4, 9000);

  scene.add(new THREE.HemisphereLight(0xeef2f8, 0x2c3a4e, 0.55));
  const sun = new THREE.DirectionalLight(0xfffaf2, 1.15);
  sun.position.set(-520, 900, -380);
  sun.castShadow = true;
  const sm = phone ? 2048 : 4096;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -780, right: 780, top: 600, bottom: -600, near: 100, far: 2400 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.4;
  scene.add(sun);

  // the sea all round, and the land as a slab with the city drawn on it
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), new THREE.MeshLambertMaterial({ color: C3.sea }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -3;
  scene.add(sea);
  const tex = new THREE.CanvasTexture(groundTexture(renderer.capabilities.maxTextureSize));
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const side = new THREE.MeshLambertMaterial({ color: 0x8d949e });
  const top = new THREE.MeshLambertMaterial({ map: tex });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, 3, H), [side, side, top, side, side, side]);
  slab.position.y = -1.5; slab.receiveShadow = true;
  scene.add(slab);

  // the buildings: one instanced box each
  const B = data.b, n = B.length, ex = C3.exag / data.px_m;
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [cx, cy, w, d, a, h] = B[i];
    q.setFromAxisAngle(up, -a * Math.PI / 180);
    m4.compose(new THREE.Vector3(cx - W / 2, 0, cy - H / 2), q, new THREE.Vector3(w, Math.max(0.6, h * ex), d));
    mesh.setMatrixAt(i, m4);
    const t = h > 60 ? 1 : 0.9 + 0.08 * ((i * 2654435761) % 1000) / 1000;  // a slight variety; towers pure white
    mesh.setColorAt(i, col.setHex(C3.building).multiplyScalar(t));
  }
  scene.add(mesh);

  // camera: orbit round a point on the ground
  const home = () => ({ x: 0, z: -60, dist: phone ? 1900 : 1250, yaw: -0.35, pitch: 0.58 });
  let o = home();
  function place() {
    o.pitch = Math.min(1.45, Math.max(0.16, o.pitch));
    o.dist = Math.min(3600, Math.max(40, o.dist));
    o.x = Math.min(W * 0.75, Math.max(-W * 0.75, o.x));
    o.z = Math.min(H * 0.75, Math.max(-H * 0.75, o.z));
    const c = Math.cos(o.pitch);
    cam.position.set(o.x + o.dist * c * Math.sin(o.yaw), o.dist * Math.sin(o.pitch), o.z + o.dist * c * Math.cos(o.yaw));
    cam.lookAt(o.x, 0, o.z);
    scene.fog.near = o.dist * 0.9; scene.fog.far = o.dist * 3.2;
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
    const r = canvas.getBoundingClientRect(), els = lab.children;
    spots.forEach(({ p }, i) => {
      tmp.copy(p).project(cam);
      const show = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 && cam.position.distanceTo(p) < o.dist * 2.2;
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
  const perPx = () => (2 * o.dist * Math.tan((cam.fov * Math.PI) / 360)) / canvas.clientHeight;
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
    const b = e.target.closest("[data-v3]");
    if (b) {
      const k = b.dataset.v3;
      if (k === "left") o.yaw += Math.PI / 4;
      if (k === "right") o.yaw -= Math.PI / 4;
      if (k === "top") o.pitch = o.pitch > 1.2 ? 0.62 : 1.45;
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
  return { resize, draw, labels, home: () => { o = home(); draw(); } };
}

// the map's own buttons, while the 3D view is on
$("#btn-fit").addEventListener("click", () => { if (v3on && v3) v3.home(); });
$("#btn-labels").addEventListener("click", () => setTimeout(() => { if (v3on && v3) { v3labels = !v3labels; v3.labels(); v3.draw(); } }));
const v3renderPins = renderPins;
renderPins = function () { v3renderPins(); if (v3on && v3) { v3.labels(); v3.draw(); } };
