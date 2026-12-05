/* city.za — interactive map of an imagined city. */
"use strict";

const W = 1448, H = 1086;
const STORE_KEY = "city.za.v1";

const CATS = [
  ["landmark", "Landmark"],
  ["business", "Business & finance"],
  ["residential", "Residential"],
  ["retail", "Retail & malls"],
  ["green", "Parks & nature"],
  ["transport", "Transport"],
  ["leisure", "Leisure & sport"],
  ["civic", "Civic & culture"],
  ["port", "Port & industry"],
];
const CAT_NAME = Object.fromEntries(CATS);
const STAGES = [["idea", "Idea"], ["sketched", "Sketched"], ["visualised", "Visualised"]];
const STAGE_NAME = Object.fromEntries(STAGES);

const ICON = {
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M4 20l4-1 11-11-3-3L5 16z"/></svg>',
  bulb: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg>',
};
const STAGE_ICON = { idea: ICON.bulb, sketched: ICON.pencil, visualised: ICON.check };

const uid = () => Math.random().toString(36).slice(2, 10);
const today = () => { const n = new Date(); return new Date(n - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cssUrl = (u) => `url('${String(u).replace(/'/g, "%27")}')`;

function spot(name, cat, x, y, extra = {}) {
  return { id: uid(), name, cat, x, y, status: "idea", year: "", desc: "", views: [], log: [], ...extra };
}

/* Places labelled on the city plan, plus the two 2008 drawings. Positions are fractions of the map. */
function seedCity() {
  return {
    name: "Coastal City",
    spots: [
      spot("Marina & World Finance Center", "business", 0.535, 0.225, {
        status: "sketched", year: "2008",
        desc: "Waterfront plaza on the marina with the Monumen Perkembangan (Monument of Development) — a twisting, petal-topped sculpture — in front of the World Finance Center towers: the lattice-braced tower with the crown of spikes, the zig-zag braced tower and the round glass towers.",
        views: [{ id: uid(), sketch: "", render: "", caption: "Pencil drawing, 19 Oct 2008" }],
        log: [{ id: uid(), date: "2008-10-19", text: "Drew the marina, the World Finance Center and the Monumen Perkembangan." }],
      }),
      spot("Twin towers, malls & skywalk hub", "retail", 0.462, 0.86, {
        status: "sketched", year: "2008",
        desc: "Office tower (50 floors) and apartment tower (52 floors) on a shared podium with a roof garden. A 5-floor mall with a glass wedge entrance on one side, a 12-floor mall on the other, and a skywalk hub linking the elevated railway to the malls.",
        views: [{ id: uid(), sketch: "", render: "", caption: "Pencil drawing, Sat 5 Oct 2008" }],
        log: [{ id: uid(), date: "2008-10-05", text: "Drew the office and apartment towers, both malls and the skywalk hub." }],
      }),
      spot("Lighthouse", "landmark", 0.185, 0.034),
      spot("Seaport", "port", 0.19, 0.2),
      spot("International Airport", "transport", 0.87, 0.2),
      spot("Theme Park", "leisure", 0.815, 0.34),
      spot("Central Park", "green", 0.582, 0.49),
      spot("Reservoir", "green", 0.662, 0.49),
      spot("Race Circuit", "leisure", 0.487, 0.6),
      spot("Golf Course", "leisure", 0.282, 0.67),
      spot("South Park", "green", 0.613, 0.74),
      spot("National Park", "green", 0.19, 0.85),
      spot("Harbour Bridge", "transport", 0.355, 0.367),
      spot("Bay Bridge", "transport", 0.41, 0.6),
    ],
  };
}

/* ---------------- storage ---------------- */
let city, useServer = false, saveTimer = null;
let readOnly = false; // the public copy: look, don't touch (server sends X-City-Readonly)

function enterReadOnly() {
  readOnly = true;
  document.body.classList.add("ro");
  document.querySelectorAll("#city-name, #detail :is(input, textarea, select), .plot-side :is(input, textarea, select)")
    .forEach((el) => { el.disabled = true; });
}

async function load() {
  // the static copy (tools/publish_static.py, GitHub Pages) has no server: a snapshot in data/city.json, read-only
  if (document.querySelector('meta[name="city-static"]')) {
    enterReadOnly();
    try { const r = await fetch("data/city.json", { cache: "no-cache" }); if (r.ok) return await r.json(); } catch (_) {}
    return seedCity();
  }
  try {
    const r = await fetch("api/city", { cache: "no-store" });
    if (r.ok) {
      useServer = true;
      if (r.headers.get("X-City-Readonly")) enterReadOnly();
      const data = await r.json();
      if (data && data.spots) return data;
    }
  } catch (_) {}
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return seedCity();
}

function save() {
  if (readOnly) return;
  clearTimeout(saveTimer);
  $("#save-state").textContent = "saving…";
  saveTimer = setTimeout(async () => {
    if (useServer) {
      try {
        const r = await fetch("api/city", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(city) });
        if (r.status === 409) {   // the city was changed on the Mac (a road network import): load that one, never save over it
          toast("The city was updated on the Mac — reloading"); setTimeout(() => location.reload(), 1200); return;
        }
        if (!r.ok) throw new Error(r.status);
        $("#save-state").textContent = "saved " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        return;
      } catch (e) { toast("Could not save to the Mac — kept in this browser"); }
    }
    try { localStorage.setItem(STORE_KEY, JSON.stringify(city)); $("#save-state").textContent = "saved in this browser"; }
    catch (_) { toast("Browser storage is full"); }
  }, 350);
}

async function uploadImage(file) {
  if (readOnly) throw new Error("read-only");
  if (useServer) {
    const r = await fetch("api/upload?name=" + encodeURIComponent(file.name || "image.png"), { method: "POST", body: file });
    if (!r.ok) throw new Error("upload failed");
    return (await r.json()).url;
  }
  return await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
}

/* ---------------- map: pan & zoom ---------------- */
const vp = $("#viewport"), stage = $("#stage"), pinsEl = $("#pins"), satWrap = $("#sat-wrap"), handle = $("#split-handle");
let view = { s: 1, tx: 0, ty: 0 }, minS = 0.3;
let split = 0.5;
let layer = "plan";
const briefOverlay = () => false;  // the brief sits below the map, never over it

function fit() {
  const r = vp.getBoundingClientRect();
  const s = Math.max(r.width / W, r.height / H);
  minS = Math.min(r.width / W, r.height / H) * 0.9;
  view = { s, tx: (r.width - W * s) / 2, ty: (r.height - H * s) / 2 };
  apply();
}

/* the zoomed-out aerials around the city, in map pixels (the city frame is 0,0 → W,H) */
const REGION = { x: -1358.2, y: -1850.7, w: 4164.2, h: 4788.1 };  // the city sits in its middle
const regionShown = () => ["plan", "sat", "split"].includes(layer);
function clampView() {
  const r = vp.getBoundingClientRect();
  if (regionShown()) {
    // zoom out until the region just fills the frame (never an empty border); never pan past its edges
    const lo = Math.max(r.width / REGION.w, r.height / REGION.h);
    view.s = Math.min(6, Math.max(lo, view.s));
    const w = REGION.w * view.s, h = REGION.h * view.s;
    view.tx = w <= r.width ? (r.width - w) / 2 - REGION.x * view.s : Math.min(-REGION.x * view.s, Math.max(r.width - (REGION.x + REGION.w) * view.s, view.tx));
    view.ty = h <= r.height ? (r.height - h) / 2 - REGION.y * view.s : Math.min(-REGION.y * view.s, Math.max(r.height - (REGION.y + REGION.h) * view.s, view.ty));
    return;
  }
  view.s = Math.min(6, Math.max(minS, view.s));
  const w = W * view.s, h = H * view.s, m = 140;
  view.tx = w < r.width ? (r.width - w) / 2 : Math.min(m + (briefOverlay() ? 340 : 0), Math.max(r.width - w - m, view.tx));
  view.ty = h < r.height ? (r.height - h) / 2 : Math.min(m, Math.max(r.height - h - m, view.ty));
}

function apply() {
  clampView();
  stage.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.s})`;
  const r = vp.getBoundingClientRect();
  if (layer === "split") {
    const sx = split * r.width;
    const cut = Math.max(0, Math.min(W, (sx - view.tx) / view.s));
    satWrap.style.clipPath = `inset(0 0 0 ${cut}px)`;
    $("#img-plan").style.clipPath = `inset(0 ${W - cut}px 0 0)`;  // the plan only on its own side, so it never shows through the aerial's soft edge
    handle.style.left = sx + "px";
  } else { satWrap.style.clipPath = "none"; $("#img-plan").style.clipPath = "none"; }
  if (layer === "roads" && typeof zoomScale === "function") zoomScale();
  placePins();
}

function zoomAt(px, py, factor) {
  const r0 = vp.getBoundingClientRect();
  const lo = regionShown() ? Math.max(r0.width / REGION.w, r0.height / REGION.h) : minS;
  const ns = Math.min(6, Math.max(lo, view.s * factor));
  const k = ns / view.s;
  view.tx = px - (px - view.tx) * k;
  view.ty = py - (py - view.ty) * k;
  view.s = ns;
  apply();
}

function toMap(clientX, clientY) {
  const r = vp.getBoundingClientRect();
  return { x: (clientX - r.left - view.tx) / view.s / W, y: (clientY - r.top - view.ty) / view.s / H };
}

vp.addEventListener("wheel", (e) => {
  e.preventDefault();
  const r = vp.getBoundingClientRect();
  const trackpadPan = !e.ctrlKey && e.deltaMode === 0 && (Math.abs(e.deltaX) > 0 || !Number.isInteger(e.deltaY)) && Math.abs(e.deltaY) < 60;
  if (trackpadPan) { view.tx -= e.deltaX; view.ty -= e.deltaY; apply(); return; }
  zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)));
}, { passive: false });

const pointers = new Map();
let gesture = null;
vp.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".dot, .call, #split-handle")) return;
  vp.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  gesture = { moved: 0, last: midpoint(), dist: spread() };
});
vp.addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId) || !gesture) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const m = midpoint(), d = spread();
  view.tx += m.x - gesture.last.x;
  view.ty += m.y - gesture.last.y;
  gesture.moved += Math.abs(m.x - gesture.last.x) + Math.abs(m.y - gesture.last.y);
  if (gesture.dist && d) { const r = vp.getBoundingClientRect(); zoomAt(m.x - r.left, m.y - r.top, d / gesture.dist); }
  gesture.last = m; gesture.dist = d;
  if (gesture.moved > 4) vp.classList.add("dragging");
  apply();
});
function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  vp.classList.remove("dragging");
  if (pointers.size === 0) {
    if (gesture && gesture.moved < 6 && e.type === "pointerup") mapClick(e);
    gesture = null;
  } else if (gesture) { gesture.last = midpoint(); gesture.dist = spread(); }
}
vp.addEventListener("pointerup", endPointer);
vp.addEventListener("pointercancel", endPointer);
function midpoint() { const p = [...pointers.values()]; return { x: p.reduce((a, b) => a + b.x, 0) / p.length, y: p.reduce((a, b) => a + b.y, 0) / p.length }; }
function spread() { const p = [...pointers.values()]; return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }

handle.addEventListener("pointerdown", (e) => {
  e.stopPropagation(); handle.setPointerCapture(e.pointerId);
  const move = (ev) => { const r = vp.getBoundingClientRect(); split = Math.min(0.98, Math.max(0.02, (ev.clientX - r.left) / r.width)); apply(); };
  const up = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); };
  handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up);
});

function setLayer(l) {
  layer = l;
  document.body.dataset.layer = l;
  $("#img-plan").src = l === "zoning" ? "assets/zoning.webp" : "assets/plan.webp";
  if (typeof renderOverlay === "function" && city) renderOverlay();
  handle.hidden = l !== "split";
  document.querySelectorAll("#layer-seg button").forEach((b) => b.classList.toggle("on", b.dataset.layer === l));
  try { localStorage.setItem("city.za.layer", l); } catch (_) {}
  apply();
  if (typeof city3d === "function") city3d(l === "3d");
}
$("#layer-seg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setLayer(b.dataset.layer); });

/* ---------------- modes: placing / moving ---------------- */
let mode = null;
function setMode(m) {
  mode = m;
  vp.classList.toggle("placing", !!m);
  $("#btn-add").classList.toggle("on", m === "place");
  const hint = $("#hint");
  hint.hidden = !m;
  hint.textContent = m === "place" ? "Click the map where the new spot goes · Esc to cancel" : m === "move" ? "Click the new position for this spot · Esc to cancel" : "";
  if (m) $("#map").scrollIntoView({ block: "nearest" });
}
$("#btn-add").addEventListener("click", () => setMode(mode === "place" ? null : "place"));

function mapClick(e) {
  const p = toMap(e.clientX, e.clientY);
  if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
  if (mode === "place") {
    const s = spot("", "landmark", p.x, p.y, { log: [{ id: uid(), date: today(), text: "Placed on the map." }] });
    city.spots.push(s);
    setMode(null); save(); select(s.id); openDrawer();
    setTimeout(() => $("#d-name").focus(), 50);
  } else if (mode === "move" && current()) {
    Object.assign(current(), { x: p.x, y: p.y });
    setMode(null); save(); renderAll();
  } else if (selected) {
    select(null);
  }
}

/* ---------------- state helpers ---------------- */
let selected = null, filterCat = "all", query = "";
const current = () => city.spots.find((s) => s.id === selected);
const stageOf = (s) => s.status || "idea";
const imgsOf = (s) => s.views.filter((v) => v.sketch || v.render);
const firstImg = (s) => { const v = imgsOf(s)[0]; return v ? v.render || v.sketch : ""; };

function visible(s) {
  if (filterCat !== "all" && s.cat !== filterCat) return false;
  if (!query) return true;
  const q = query.toLowerCase();
  return [s.name, s.desc, CAT_NAME[s.cat], s.year, ...s.log.map((l) => l.text), ...s.views.map((v) => v.caption)].join(" ").toLowerCase().includes(q);
}

function calloutLine(s) {
  const st = stageOf(s), n = imgsOf(s).length;
  if (st === "visualised") return `Visualised${n ? " · " + n + " view" + (n > 1 ? "s" : "") : ""}`;
  if (st === "sketched") return `Sketched${s.year ? " " + s.year : ""} · ${s.views.some((v) => v.render) ? "visualised" : "awaiting visualisation"}`;
  return `Idea · ${CAT_NAME[s.cat] || ""}`;
}

/* ---------------- pins ---------------- */
let callouts = true;
function renderPins() {
  pinsEl.innerHTML = city.spots.filter(visible).map((s) => `
    <div class="pin ${s.id === selected ? "sel" : ""} ${callouts ? "" : "compact"}" data-id="${s.id}" data-status="${stageOf(s)}">
      <span class="stem"></span>
      <div class="call"><span class="ic">${STAGE_ICON[stageOf(s)]}</span><div><div class="t1">${esc(s.name || "Untitled")}</div><div class="t2">${esc(calloutLine(s))}</div></div></div>
      <span class="dot" title="${esc(s.name)}"></span>
    </div>`).join("");
  placePins();
}
function placePins() {
  pinsEl.querySelectorAll(".pin").forEach((el) => {
    const s = city.spots.find((x) => x.id === el.dataset.id);
    if (!s) return;
    el.style.left = (view.tx + s.x * W * view.s) + "px";
    el.style.top = (view.ty + s.y * H * view.s) + "px";
  });
}
pinsEl.addEventListener("click", (e) => {
  const p = e.target.closest(".pin");
  if (p && e.target.closest(".dot, .call")) select(p.dataset.id === selected ? null : p.dataset.id);
});
$("#btn-labels").addEventListener("click", (e) => {
  callouts = !callouts;
  e.currentTarget.setAttribute("aria-pressed", callouts);
  try { localStorage.setItem("city.za.labels", callouts ? "1" : "0"); } catch (_) {}
  renderPins();
});
$("#btn-fit").addEventListener("click", fit);

function focusSpot(s) {
  if (!s) return;
  const r = vp.getBoundingClientRect();
  const cx = briefOverlay() ? 360 + (r.width - 360) / 2 : r.width / 2;
  view.s = Math.max(view.s, Math.max(r.width / W, r.height / H) * 1.5);
  view.tx = cx - s.x * W * view.s;
  view.ty = r.height * 0.58 - s.y * H * view.s;
  stage.style.transition = "transform .45s ease"; pinsEl.style.transition = "opacity .2s"; pinsEl.style.opacity = 0;
  apply();
  setTimeout(() => { stage.style.transition = ""; pinsEl.style.opacity = 1; }, 460);
}

/* ---------------- header, stepper ---------------- */
function years() {
  const ys = [...city.spots.map((s) => +s.year), ...city.spots.flatMap((s) => s.log.map((l) => +String(l.date).slice(0, 4)))].filter((y) => y > 1900);
  return ys.length ? Math.min(...ys) : 2008;
}
function counts() {
  const c = { idea: 0, sketched: 0, visualised: 0 };
  city.spots.forEach((s) => c[stageOf(s)]++);
  return c;
}
function lastChange() {
  const ds = city.spots.flatMap((s) => s.log.map((l) => l.date)).filter(Boolean).sort();
  return ds.length ? fmtDate(ds[ds.length - 1]) : "";
}
function renderHead() {
  const c = counts(), total = city.spots.length;
  const drawings = city.spots.reduce((n, s) => n + s.views.filter((v) => v.sketch).length + s.views.filter((v) => v.render).length, 0);
  $("#since").textContent = "Imagined since " + years();
  $("#head-meta").innerHTML = `<span><b>${total}</b> spots</span><span>·</span><span><b>${drawings}</b> drawings &amp; visualisations</span>${lastChange() ? `<span>·</span><span>last change ${esc(lastChange())}</span>` : ""}`;
  $("#tab-count").textContent = total;
  const td = $("#tab-drawings"); if (td) td.textContent = drawings;
  const steps = [["Placed on the map", total], ["Sketched", c.sketched + c.visualised], ["Visualised", c.visualised], ["Every spot visualised", c.visualised === total && total ? total : 0]];
  if ($("#stepper")) $("#stepper").innerHTML = steps.map(([n, v], i) => {
    const on = v > 0;
    return (i ? `<li class="line ${on ? "" : "off"}"></li>` : "") +
      `<li><span class="dot ${on ? "" : "off"}">${on ? ICON.check : ""}</span>${n}${i < 3 ? ` <b>${v}</b>` : ""}</li>`;
  }).join("");
}

/* ---------------- briefing card on the map ---------------- */
function renderBrief() {
  const b = $("#brief");
  const s = current();
  if (!s) {
    const c = counts(), total = city.spots.length;
    const waiting = city.spots.filter((x) => stageOf(x) === "sketched");
    const ideas = city.spots.filter((x) => stageOf(x) === "idea");
    b.innerHTML = `
      <div class="tags"><span class="tag idea">${ICON.spark} City briefing</span><span class="agent">${esc(lastChange() ? "Updated " + lastChange() : "")}</span></div>
      <h3>${esc(city.name || "My city")}</h3>
      <p>${total} spots on the map. ${c.sketched + c.visualised} have been drawn and ${c.visualised} visualised. First imagined in ${years()}, when you were 16.</p>
      ${waiting.length || ideas.length ? `<div class="label-sm">Needs attention</div><div class="attn">
        ${waiting.slice(0, 3).map((x) => `<button class="amber" data-go="${x.id}">${ICON.pencil}<span>${esc(x.name)}</span>add visualisation</button>`).join("")}
        ${ideas.length ? `<button class="idea" data-filter="idea">${ICON.bulb}<span>${ideas.length} spots are still ideas</span>sketch one</button>` : ""}
      </div>` : ""}
      <div class="minis"><div class="mini"><small>Drawn</small><b>${c.sketched + c.visualised} of ${total}</b></div><div class="mini"><small>Visualised</small><b>${c.visualised}</b></div></div>
      <button class="pill dark block" data-act="add">Place a new spot</button>`;
    return;
  }
  const st = stageOf(s), imgs = imgsOf(s), v = imgs[0];
  const tagCls = st === "visualised" ? "green" : st === "sketched" ? "amber" : "idea";
  const desc = s.desc ? (s.desc.length > 280 ? s.desc.slice(0, 277) + "…" : s.desc) : "No description yet. What did you imagine here?";
  b.innerHTML = `
    <div class="tags"><span class="tag ${tagCls}">${STAGE_ICON[st]} ${STAGE_NAME[st]}</span><span class="agent">${esc(CAT_NAME[s.cat] || "")}${s.year ? " · " + esc(s.year) : ""}</span></div>
    <h3>${esc(s.name || "Untitled spot")}</h3>
    <p>${esc(desc)}</p>
    ${v ? `<div class="thumbs">
      ${v.sketch ? `<div data-open="${v.id}" data-m="sketch" style="background-image:${cssUrl(v.sketch)}"><span>Sketch</span></div>` : ""}
      ${v.render ? `<div data-open="${v.id}" data-m="render" style="background-image:${cssUrl(v.render)}"><span>Visualisation</span></div>` : ""}
    </div>` : ""}
    <div class="btns">
      ${v && v.sketch && v.render ? `<button class="pill dark block" data-open="${v.id}">Compare sketch and visualisation</button>`
        : `<button class="pill dark block" data-act="edit">${v ? "Add the visualisation" : "Add your sketch"}</button>`}
      <button class="pill soft block" data-act="edit">${readOnly ? "Details &amp; log" : "Edit details &amp; log"}</button>
    </div>
    <div class="minis"><div class="mini"><small>Views</small><b>${imgs.length}</b></div><div class="mini"><small>Log entries</small><b>${s.log.length}</b></div></div>`;
}
$("#brief").addEventListener("click", (e) => {
  const t = e.target.closest("[data-go],[data-filter],[data-act],[data-open]");
  if (!t) return;
  if (t.dataset.go) { select(t.dataset.go); focusSpot(current()); }
  else if (t.dataset.filter) { $("#spots").scrollIntoView(); filterStage = "idea"; renderList(); }
  else if (t.dataset.act === "add") setMode("place");
  else if (t.dataset.act === "edit") openDrawer();
  else if (t.dataset.open) { const s = current(); openViewer(s, s.views.find((v) => v.id === t.dataset.open), t.dataset.m); }
});

/* ---------------- cards ---------------- */
let filterStage = null;
function renderCards() {
  if ($("#progress")) {
  const c = counts(), total = city.spots.length || 1;
  const drawn = c.sketched + c.visualised;
  $("#pct").innerHTML = `${Math.round((drawn / total) * 100)}%<small>drawn</small>`;
  const col = { idea: "var(--ink-3)", sketched: "var(--amber)", visualised: "var(--green)" };
  $("#stage-bar").innerHTML = ["visualised", "sketched", "idea"].map((k) => c[k] ? `<i style="flex:${c[k]};background:${col[k]}"></i>` : "").join("");
  $("#stage-legend").innerHTML = ["visualised", "sketched", "idea"].map((k) => `<li><i style="background:${col[k]}"></i>${STAGE_NAME[k]}<b>${c[k]}</b></li>`).join("");

  const y0 = years(), y1 = new Date().getFullYear();
  const per = {};
  city.spots.forEach((s) => s.log.forEach((l) => { const y = +String(l.date).slice(0, 4); if (y) per[y] = (per[y] || 0) + 1; }));
  const max = Math.max(1, ...Object.values(per));
  const span = [];
  for (let y = y0; y <= y1; y++) span.push(y);
  const step = span.length > 12 ? Math.ceil(span.length / 6) : 1;
  $("#years").innerHTML = span.map((y, i) => `<div class="y ${per[y] ? "" : "empty"}" title="${y}: ${per[y] || 0}">
    ${per[y] ? `<em>${per[y]}</em>` : ""}<i style="height:${per[y] ? Math.max(6, (per[y] / max) * 100) : 2}%"></i>
    ${i % step === 0 || y === y1 ? `<span>${String(y).slice(2) === String(y1).slice(2) && y === y1 ? y : "’" + String(y).slice(2)}</span>` : ""}</div>`).join("");

  const waiting = city.spots.filter((s) => stageOf(s) === "sketched");
  $("#waiting").innerHTML = waiting.length ? waiting.map((s) => `<li data-id="${s.id}"><span class="c amber">${ICON.pencil}</span><span>${esc(s.name)}</span><small>${esc(s.year || "")}</small></li>`).join("")
    : `<li class="none">Every sketch has a visualisation.</li>`;
  const ideas = city.spots.filter((s) => stageOf(s) === "idea");
  $("#ideas").innerHTML = ideas.length ? ideas.slice(0, 6).map((s) => `<li data-id="${s.id}"><span class="c"></span><span>${esc(s.name || "Untitled")}</span><small>${esc(CAT_NAME[s.cat] || "")}</small></li>`).join("") +
    (ideas.length > 6 ? `<li class="none">+ ${ideas.length - 6} more</li>` : "") : `<li class="none">No open ideas — everything is drawn.</li>`;

  }
  const tiles = city.spots.flatMap((s) => s.views.map((v) => ({ s, v })));
  const filled = tiles.filter(({ v }) => v.sketch || v.render).length;
  $("#drawings-sub").textContent = `${filled} of ${tiles.length} views have images`;
  $("#drawing-grid").innerHTML = tiles.length ? tiles.map(({ s, v }) => {
    const a = v.sketch || v.render, b = v.sketch && v.render ? v.render : "";
    return `<div class="drawing" data-s="${s.id}" data-v="${v.id}">
      ${a ? `<div class="im" style="background-image:${cssUrl(a)}">${b ? `<div class="half" style="background-image:${cssUrl(b)}"></div><div class="div"></div>` : ""}</div>`
          : `<div class="im blank">Add the drawing</div>`}
      <div class="cap"><b>${esc(s.name || "Untitled")}</b><small>${esc(v.caption || (v.sketch && v.render ? "Sketch → visualisation" : v.sketch ? "Sketch" : "Visualisation"))}</small></div></div>`;
  }).join("") : `<div class="none">No drawings yet. Open a spot and add a view.</div>`;
}
$("#waiting")?.addEventListener("click", listPick);
$("#ideas")?.addEventListener("click", listPick);
function listPick(e) { const li = e.target.closest("li[data-id]"); if (li) { select(li.dataset.id); $("#map").scrollIntoView(); focusSpot(current()); } }
$("#drawing-grid").addEventListener("click", (e) => {
  const d = e.target.closest(".drawing"); if (!d) return;
  const s = city.spots.find((x) => x.id === d.dataset.s), v = s.views.find((x) => x.id === d.dataset.v);
  if (v.sketch || v.render) openViewer(s, v);
  else { select(s.id); openDrawer(); }
});

function renderList() {
  const used = new Set(city.spots.map((s) => s.cat));
  $("#cat-filter").innerHTML = [["all", "All"], ...CATS.filter(([k]) => used.has(k))]
    .map(([k, n]) => `<button data-cat="${k}" class="${filterCat === k && !filterStage ? "on" : ""}">${n}</button>`).join("") +
    (filterStage ? `<button class="on" data-cat="all">${STAGE_NAME[filterStage]} only ✕</button>` : "");
  const rows = city.spots.filter(visible).filter((s) => !filterStage || stageOf(s) === filterStage)
    .sort((a, b) => ["visualised", "sketched", "idea"].indexOf(stageOf(a)) - ["visualised", "sketched", "idea"].indexOf(stageOf(b)) || (a.name || "").localeCompare(b.name || ""));
  $("#spot-list").innerHTML = rows.length ? rows.map((s) => {
    const img = firstImg(s), st = stageOf(s);
    const initials = (s.name || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    return `<div class="spot-row ${s.id === selected ? "sel" : ""}" data-id="${s.id}">
      <div class="thumb" style="${img ? `background-image:${cssUrl(img)}` : ""}">${img ? "" : esc(initials)}</div>
      <div class="meta2"><div class="name">${esc(s.name || "Untitled spot")}</div>
      <div class="sub2">${esc(CAT_NAME[s.cat] || "")}${s.year ? " · " + esc(s.year) : ""}</div></div>
      <span class="tag ${st === "visualised" ? "green" : st === "sketched" ? "amber" : "idea"}">${STAGE_NAME[st]}</span>
    </div>`;
  }).join("") : `<div class="empty">No spots match.</div>`;
}
$("#cat-filter").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { filterCat = b.dataset.cat; filterStage = null; renderPins(); renderList(); } });
$("#search").addEventListener("input", (e) => { query = e.target.value.trim(); renderPins(); renderList(); });
$("#spot-list").addEventListener("click", (e) => { const r = e.target.closest(".spot-row"); if (r) { select(r.dataset.id); $("#map").scrollIntoView(); focusSpot(current()); } });

/* ---------------- selection & drawer ---------------- */
const d = { name: $("#d-name"), cat: $("#d-cat"), year: $("#d-year"), desc: $("#d-desc") };
d.cat.innerHTML = CATS.map(([k, n]) => `<option value="${k}">${n}</option>`).join("");

function select(id) {
  selected = id;
  if (!id) $("#detail").hidden = true;
  renderAll();
}
function openDrawer() { if (current()) { $("#detail").hidden = false; renderDetail(); } }

function renderDetail() {
  const s = current();
  if (!s || $("#detail").hidden) return;
  if (document.activeElement !== d.name) d.name.value = s.name;
  d.cat.value = s.cat;
  if (document.activeElement !== d.year) d.year.value = s.year || "";
  if (document.activeElement !== d.desc) d.desc.value = s.desc || "";
  $("#d-title").textContent = s.name || "";
  if (readOnly) requestAnimationFrame(() => { d.desc.style.height = "auto"; d.desc.style.height = d.desc.scrollHeight + "px"; }); // visitors read the whole idea, no scroll box
  const st = stageOf(s);
  const tag = $("#d-stage-tag");
  tag.className = "tag " + (st === "visualised" ? "green" : st === "sketched" ? "amber" : "idea");
  tag.innerHTML = STAGE_ICON[st] + " " + STAGE_NAME[st];
  $("#d-status").innerHTML = STAGES.map(([k, n]) => `<button data-k="${k}" class="${st === k ? "on" : ""}">${n}</button>`).join("");
  renderViews();
  renderLog();
}

for (const [k, el] of Object.entries(d)) {
  el.addEventListener("input", () => {
    const s = current(); if (!s) return;
    s[k] = el.value;
    save();
    renderPins(); renderList(); renderBrief(); renderHead();
  });
}
$("#d-status").addEventListener("click", (e) => {
  const b = e.target.closest("button"); const s = current(); if (!b || !s) return;
  s.status = b.dataset.k; save(); renderAll();
});
$("#detail-close").addEventListener("click", () => ($("#detail").hidden = true));
$("#d-move").addEventListener("click", () => { $("#detail").hidden = true; setMode("move"); });
$("#d-delete").addEventListener("click", (e) => {
  const b = e.currentTarget;
  if (b.dataset.armed) {
    city.spots = city.spots.filter((s) => s.id !== selected);
    save(); select(null); toast("Spot deleted");
    b.textContent = "Delete spot"; delete b.dataset.armed;
  } else {
    b.dataset.armed = "1"; b.textContent = "Click again to delete";
    setTimeout(() => { b.textContent = "Delete spot"; delete b.dataset.armed; }, 3000);
  }
});

/* views: sketch + visualisation pairs */
function renderViews() {
  const s = current();
  const box = $("#d-views");
  if (!s.views.length) { box.innerHTML = `<div class="none">No drawings yet. Add a view, then drop your sketch on the left and the visualisation on the right.</div>`; return; }
  box.innerHTML = s.views.map((v) => `
    <div class="view" data-v="${v.id}">
      <div class="pair">${slot(v, "sketch", "Drop or click to add your sketch")}${slot(v, "render", "Drop or click to add the visualisation")}</div>
      <div class="cap-row">
        <input value="${esc(v.caption)}" placeholder="Caption (date, what it shows)" data-cap>
        ${v.sketch || v.render ? `<button class="pill dark sm" data-open>Open</button>` : ""}
        <button class="pill soft sm" data-del>Remove</button>
      </div>
    </div>`).join("");
}
function slot(v, kind, empty) {
  const url = v[kind];
  return `<div class="slot ${url ? "filled" : ""}" data-kind="${kind}" style="${url ? `background-image:${cssUrl(url)}` : ""}">
    <span class="tag2">${kind === "sketch" ? "Sketch" : "Visualisation"}</span>${url ? "" : esc(empty)}</div>`;
}

let uploadTarget = null;
$("#d-add-view").addEventListener("click", () => {
  const s = current(); if (!s) return;
  s.views.push({ id: uid(), sketch: "", render: "", caption: "" });
  save(); renderViews(); renderCards(); renderHead();
});
$("#d-views").addEventListener("click", (e) => {
  const s = current(); const vEl = e.target.closest(".view"); if (!s || !vEl) return;
  const v = s.views.find((x) => x.id === vEl.dataset.v);
  const sl = e.target.closest(".slot");
  if (sl) {
    if (v[sl.dataset.kind]) openViewer(s, v, sl.dataset.kind);
    else { uploadTarget = { v: v.id, kind: sl.dataset.kind }; $("#d-upload").click(); }
  } else if (e.target.closest("[data-open]")) {
    openViewer(s, v);
  } else if (e.target.closest("[data-del]")) {
    const b = e.target.closest("[data-del]");
    if (!b.dataset.armed && (v.sketch || v.render)) { b.dataset.armed = 1; b.textContent = "Sure?"; return; }
    s.views = s.views.filter((x) => x !== v); save(); renderAll();
  }
});
$("#d-views").addEventListener("input", (e) => {
  if (!e.target.matches("[data-cap]")) return;
  const s = current(); const v = s.views.find((x) => x.id === e.target.closest(".view").dataset.v);
  v.caption = e.target.value; save(); renderCards();
});
$("#d-upload").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  if (f && uploadTarget) await putImage(uploadTarget.v, uploadTarget.kind, f);
});
$("#d-views").addEventListener("dragover", (e) => {
  e.preventDefault();
  document.querySelectorAll(".slot.over").forEach((x) => x.classList.remove("over"));
  e.target.closest(".slot")?.classList.add("over");
});
$("#d-views").addEventListener("dragleave", (e) => e.target.closest(".slot")?.classList.remove("over"));
$("#d-views").addEventListener("drop", async (e) => {
  e.preventDefault();
  const sl = e.target.closest(".slot"); sl?.classList.remove("over");
  const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;
  const s = current();
  if (sl) { await putImage(sl.closest(".view").dataset.v, sl.dataset.kind, files[0]); return; }
  const v = { id: uid(), sketch: "", render: "", caption: "" }; s.views.push(v);
  await putImage(v.id, "sketch", files[0]);
  if (files[1]) await putImage(v.id, "render", files[1]);
});

async function putImage(viewId, kind, file) {
  const s = current(); const v = s && s.views.find((x) => x.id === viewId);
  if (!v) return;
  toast("Adding image…");
  try {
    v[kind] = await uploadImage(file);
    if (kind === "render") s.status = "visualised";
    else if (stageOf(s) === "idea") s.status = "sketched";
    s.log.push({ id: uid(), date: today(), text: kind === "render" ? "Added a visualisation." : "Added a sketch." });
    save(); renderAll(); toast("Added");
  } catch (err) { toast("Could not add that image"); }
}

/* development log */
function renderLog() {
  const s = current();
  const items = s.log.map((l, i) => [l, i]).sort((a, b) => (b[0].date || "").localeCompare(a[0].date || "") || b[1] - a[1]).map((x) => x[0]);
  $("#d-log").innerHTML = items.map((l) => `<li data-l="${l.id}"><button class="x" title="Remove">✕</button>
    <div class="when">${esc(fmtDate(l.date))}</div><div class="what">${esc(l.text)}</div></li>`).join("");
}
function fmtDate(iso) {
  if (!iso) return "";
  const dt = new Date(iso + "T00:00:00");
  return isNaN(dt) ? iso : dt.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
$("#log-date").value = today();
$("#log-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const s = current(); const t = $("#log-text").value.trim(); if (!s || !t) return;
  s.log.push({ id: uid(), date: $("#log-date").value || today(), text: t });
  $("#log-text").value = ""; save(); renderLog(); renderCards(); renderHead(); renderBrief();
});
$("#d-log").addEventListener("click", (e) => {
  if (!e.target.matches(".x")) return;
  const s = current(); s.log = s.log.filter((l) => l.id !== e.target.closest("li").dataset.l); save(); renderLog(); renderCards(); renderBrief();
});

/* ---------------- sketch ↔ visualisation viewer ---------------- */
const viewer = $("#viewer");
let vwSplit = 0.5;
function openViewer(s, v, prefer) {
  if (!v) return;
  $("#vw-sketch").src = v.sketch || ""; $("#vw-render").src = v.render || "";
  $("#vw-title").textContent = s.name || "Untitled";
  $("#vw-cap").textContent = v.caption ? "· " + v.caption : "";
  const both = v.sketch && v.render;
  $("#vw-seg").hidden = !both;
  setVwMode(both && !prefer ? "split" : prefer || (v.render ? "render" : "sketch"));
  viewer.hidden = false;
}
function setVwMode(m) {
  viewer.dataset.m = m;
  document.querySelectorAll("#vw-seg button").forEach((b) => b.classList.toggle("on", b.dataset.m === m));
  vwApply();
}
function vwApply() {
  const pct = (vwSplit * 100).toFixed(2) + "%";
  $("#vw-clip").style.clipPath = viewer.dataset.m === "split" ? `inset(0 calc(100% - ${pct}) 0 0)` : "none";
  $("#vw-handle").style.left = pct;
}
$("#vw-seg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setVwMode(b.dataset.m); });
$("#vw-close").addEventListener("click", () => (viewer.hidden = true));
$("#vw-stage").addEventListener("pointerdown", (e) => {
  if (viewer.dataset.m !== "split") return;
  const st = e.currentTarget; st.setPointerCapture(e.pointerId);
  const move = (ev) => { const r = st.getBoundingClientRect(); vwSplit = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)); vwApply(); };
  move(e);
  const up = () => { st.removeEventListener("pointermove", move); st.removeEventListener("pointerup", up); };
  st.addEventListener("pointermove", move); st.addEventListener("pointerup", up);
});

/* ---------------- misc ---------------- */
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 1800); }

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!viewer.hidden) viewer.hidden = true;
  else if (mode) setMode(null);
  else if (!$("#detail").hidden) $("#detail").hidden = true;
  else if (selected) select(null);
});
$("#city-name").addEventListener("input", (e) => { city.name = e.target.value; document.title = (city.name || "city") + " · city.za"; save(); renderBrief(); });
window.addEventListener("resize", () => { const r = vp.getBoundingClientRect(); minS = Math.min(r.width / W, r.height / H) * 0.9; apply(); });

/* ---------------- pages: front page (newspaper), map, people ---------------- */
const tabs = [...document.querySelectorAll("#tabs a")];
let page = "", mapShown = false;
function route() {
  const h = location.hash.slice(1) || "front";
  const p = h === "front" || h.startsWith("story") || h.startsWith("section-") ? "front" : h === "people" || h.startsWith("citizen") || h.startsWith("notable") ? "people" : h === "origins" || h === "archive" ? "origins" : "map";
  const changed = p !== page;
  page = p;
  document.querySelectorAll(".page").forEach((el) => (el.hidden = el.dataset.page !== p));
  tabs.forEach((a) => a.classList.toggle("on", a.dataset.page === p));
  document.body.dataset.page = p;
  if (p === "map") {
    // the map was laid out while hidden: size it now
    const r = vp.getBoundingClientRect(); minS = Math.min(r.width / W, r.height / H) * 0.9;
    if (!mapShown) { mapShown = true; fit(); } else apply();
    const el = document.getElementById(h);
    if (el && h !== "map") el.scrollIntoView();
  }
  if (p === "front" && typeof renderFront === "function") renderFront(h);
  if (p === "people" && typeof renderPeople === "function") renderPeople(h);
  if (p === "origins" && typeof renderOrigins === "function") renderOrigins();
  if (p === "origins" && h === "archive") setTimeout(() => $("#archive")?.scrollIntoView({ block: "start" }), 50);
  if (changed) window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
// other pages ask the map to show a place: go to the map page and centre on it
function showOnMap(x, y) {
  location.hash = "#map";
  setTimeout(() => { const r = vp.getBoundingClientRect(); const s = Math.max(view.s, minS * 3.2);
    view = { s, tx: r.width / 2 - x * W * s, ty: r.height / 2 - y * H * s }; apply(); }, 60);
}

function renderAll() { renderHead(); renderPins(); renderBrief(); renderCards(); renderList(); renderDetail(); }

/* The traced zoning map (tools/trace_zoning.py) is added once; later versions add only what is new. */
async function importBaseMapping() {
  await importLayer("assets/base-mapping.json", "baseMapping", (n) => `Main roads updated: ${n} districts, water and roads`, "base");
  await importLayer("assets/network.json", "networkVersion", (n) => `Street network: ${n} streets and blocks added`, "gen");
}
async function importLayer(url, key, msg, replace) {
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return;
    const base = await r.json();
    if ((city[key] || 0) >= base.version) return;
    city.features = city.features || [];
    // a newer version replaces what an older one added, except shapes you edited yourself
    const first = !city[key];
    if (replace === "gen") city.features = city.features.filter((f) => f.source !== "gen");
    if (replace === "base" && !first) city.features = city.features.filter((f) => f.source !== "base" || f.edited);
    const have = new Set(city.features.map((f) => f.id));
    let added = 0;
    for (const f of base.features) if (!have.has(f.id)) { city.features.push(f); added++; }
    city[key] = base.version;
    save();
    setTimeout(() => toast(msg(added)), key === "baseMapping" ? 600 : 2600);
  } catch (_) {}
}

if (new URLSearchParams(location.search).get("shell") === "mac") document.body.classList.add("mac");

(async function start() {
  city = await load();
  city.spots = (city.spots || []).map((s) => ({ views: [], log: [], status: "idea", ...s }));
  $("#city-name").value = city.name || "";
  document.title = (city.name || "city") + " · city.za";
  let l = "plan";
  try { l = localStorage.getItem("city.za.layer") || "plan"; if (l === "zoning" || l === "concept") l = "plan"; callouts = (localStorage.getItem("city.za.labels") ?? (matchMedia("(max-width: 760px)").matches ? "0" : "1")) === "1"; } catch (_) {}
  $("#btn-labels").setAttribute("aria-pressed", callouts);
  try { mappingOn = localStorage.getItem("city.za.mapping") === "1"; document.body.dataset.ink = localStorage.getItem("city.za.ink") || "blue"; } catch (_) { document.body.dataset.ink = "blue"; }
  await importBaseMapping();
  fit(); setLayer(l); renderAll(); setMapping(mappingOn); route();
  $("#save-state").textContent = useServer ? "ready" : "this browser only";
  if (useServer) save();
})();

/* ================= grid & plot editor ================= */
const COLS = 12, ROWS = 9, CW = W / COLS, CH = H / ROWS;
const ZONES = [["", "Not set"], ["downtown", "Downtown"], ["residential", "Residential"], ["commercial", "Commercial"], ["mixed", "Mixed use"],
  ["industrial", "Industrial & port"], ["green", "Park & nature"], ["leisure", "Leisure"], ["civic", "Civic"], ["water", "Water"], ["transport", "Transport"]];
const USES = [["residential", "Residential", "#d8b788"], ["office", "Office", "#7f9db6"], ["retail", "Retail & mall", "#c9805e"], ["mixed", "Mixed use", "#b7a66b"],
  ["civic", "Civic & culture", "#9c8ab6"], ["landmark", "Landmark", "#1d221e"], ["industrial", "Industrial", "#8b8b82"], ["park", "Park", "#7ea56a"]];
const STREETS = [["avenue", "Urban arterial", 5], ["street", "Street", 3.2], ["lane", "District collector", 2], ["local", "Local street", 1.4], ["walk", "Walking / cycling", 1.6], ["rail", "Rail line", 2.5], ["highway", "Highway", 7], ["toll", "Inner toll ring", 6.5]];
const USE = Object.fromEntries(USES.map(([k, n, c]) => [k, { n, c }]));
const STREET = Object.fromEntries(STREETS.map(([k, n, w]) => [k, { n, w }]));
const cellId = (c, r) => String.fromCharCode(65 + c) + (r + 1);
const cellOf = (x, y) => ({ c: Math.min(COLS - 1, Math.max(0, Math.floor(x * COLS))), r: Math.min(ROWS - 1, Math.max(0, Math.floor(y * ROWS))) });
const centroid = (f) => f.pts.reduce((a, p) => [a[0] + p[0] / f.pts.length, a[1] + p[1] / f.pts.length], [0, 0]);
const featCell = (f) => { const [x, y] = centroid(f); const k = cellOf(x, y); return cellId(k.c, k.r); };
const SVGNS = "http://www.w3.org/2000/svg";
const ZONE_COL = { downtown: "#8e9cb0", residential: "#d8b788", commercial: "#c9805e", mixed: "#b7a66b", industrial: "#8b8b82", green: "#7ea56a",
  leisure: "#d1a35a", civic: "#9c8ab6", water: "#7fb9dd", transport: "#9aa3a8" };
const FILL_COL = { built: "#a9adb3", land: "#ece8dc", park: "#7ea56a" };
const plotCol = (f) => ZONE_COL[f.kind] || FILL_COL[f.fill] || "#ece8dc";
const bboxOf = (f) => f.pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1, 1, 0, 0]);
let mappingOn = false;
document.getElementById("overlay").insertAdjacentHTML("beforeend", '<g id="ov-labels"></g>');

let gridOn = false, hoverCell = null;

function featureSVG(f, selId) {
  const pts = f.pts.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(" ");
  const sel = f.id === selId ? " sel" : "";
  if (f.type === "street") {
    const w = (STREET[f.kind] || STREET.street).w;
    const k = f.kind || "street";
    return `<polyline class="feat-street-casing k-${k}" points="${pts}" stroke-width="${w + 1.6}" style="--sw:${w}" data-f="${f.id}"/>` +
      `<polyline class="feat-street k-${k}${k === "rail" ? " rail" : ""}${sel}" points="${pts}" stroke-width="${w}" style="--sw:${w}" data-f="${f.id}"/>`;
  }
  if (f.type === "plot") {
    const extra = f.kind === "green" || f.fill === "park" ? " park" : ["leisure", "transport"].includes(f.kind) ? " open" : "";
    return `<polygon class="feat-plot${extra}${sel}" points="${pts}" fill="${plotCol(f)}" data-f="${f.id}"/>`;
  }
  if (f.type === "water") return `<polygon class="feat-water${sel}" points="${pts}" fill="#7fb9dd" data-f="${f.id}"/>`;
  return `<polygon class="feat-block${f.source === "gen" ? " gen" : ""}${sel}" points="${pts}" fill="${(USE[f.kind] || USE.mixed).c}" fill-opacity=".82" data-f="${f.id}"/>`;
}

const ORDER = { water: 0, plot: 1, street: 2, block: 3 };
const ROAD_RANK = { walk: 0, local: 1, lane: 2, street: 3, rail: 4, avenue: 5, highway: 6, toll: 7 };
// Google-style: blocks under the roads; per rank all casings, then all fills, so junctions join cleanly
function roadsSVG(streets) {
  const byRank = [...streets].sort((a, b) => (ROAD_RANK[a.kind] ?? 3) - (ROAD_RANK[b.kind] ?? 3));
  let out = "", i = 0;
  while (i < byRank.length) {
    const r = ROAD_RANK[byRank[i].kind] ?? 3; const group = [];
    while (i < byRank.length && (ROAD_RANK[byRank[i].kind] ?? 3) === r) group.push(byRank[i++]);
    const parts = group.map((f) => featureSVG(f).split("/>").filter(Boolean).map((x) => x + "/>"));
    out += parts.map((p) => p[0]).join("") + parts.map((p) => p[1]).join("");
  }
  return out;
}
function roadLabels(streets) {
  return streets.filter((f) => f.name && f.pts.length > 1).map((f) => {
    let pts = f.pts.map(([x, y]) => [x * W, y * H]);
    if (pts[0][0] > pts[pts.length - 1][0]) pts = pts.reverse(); // read left to right
    const d = "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L");
    return `<path id="rl-${f.id}" d="${d}" fill="none" stroke="none"/><text class="road-name k-${f.kind || "street"}"><textPath href="#rl-${f.id}" startOffset="50%">${esc(f.name)}</textPath></text>`;
  }).join("");
}
// toll ring interchanges (T1–T6): the only places the ring can be entered; gates of the gated neighbourhoods
function junctionMarks(feats) {
  const gates = feats.filter((f) => f.gates).flatMap((f) => f.gates.map(([x, y]) =>
    `<g class="gate" transform="translate(${x * W} ${y * H})"><title>Gate of ${esc(f.name)}</title><g class="gate-s"><rect x="-3.5" y="-3.5" width="7" height="7" rx="1"/></g></g>`)).join("");
  return gates + feats.filter((f) => f.junctions).flatMap((f) => f.junctions).map((j) => {
    const x = j.at[0] * W, y = j.at[1] * H;
    return `<g class="tj"><title>${esc(j.id)} ${esc(j.name)} interchange</title><circle cx="${x}" cy="${y}"/><text class="tj-id" x="${x}" y="${y}">${esc(j.id)}</text><text class="tj-name" x="${x}" y="${y}">${esc(j.name)}</text></g>`;
  }).join("");
}
function renderOverlay() {
  const roads = layer === "roads";
  const net = layer === "blocks" || roads; // the generated street network is drawn on Roads and Blocks only
  const showAll = mappingOn || net;
  // over a drawn map (Plan, Zoning, Aerial), Mapping shows the traced base, not the generated streets and blocks
  const feats = (city.features || []).filter((f) => net || !f.source || (mappingOn && f.source === "base"));
  if (roads) {
    const ord = { water: 0, plot: 1, block: 2 };
    $("#ov-features").innerHTML = feats.filter((f) => f.type !== "street").sort((a, b) => ord[a.type] - ord[b.type]).map((f) => featureSVG(f)).join("") +
      roadsSVG(feats.filter((f) => f.type === "street")) +
      // gated neighbourhoods: the wall goes over the streets, like the dashed outline on the concept
      feats.filter((f) => f.gated).map((f) => `<polygon class="wall" points="${f.pts.map(([x, y]) => `${x * W},${y * H}`).join(" ")}"/>`).join("");
  } else {
    $("#ov-features").innerHTML = [...feats].sort((a, b) => ORDER[a.type] - ORDER[b.type]).map((f) => featureSVG(f)).join("");
  }
  // the drawn maps already print district names, so there only your own shapes get a label
  $("#ov-labels").innerHTML = showAll ? feats.filter((f) => f.name && f.type !== "street" && (net || !f.source)).map((f) => {
    const b = bboxOf(f); return `<text class="${f.type === "plot" && (f.kind === "green" || f.fill === "park") ? "park" : ""}" x="${((b[0] + b[2]) / 2) * W}" y="${((b[1] + b[3]) / 2) * H}">${esc(f.name)}</text>`;
  }).join("") + (roads ? roadLabels(feats.filter((f) => f.type === "street")) + junctionMarks(feats) : "") : "";
  zoomScale(true);
  renderGrid();
}
// Roads layer: like a web map, roads and labels keep a readable size as you zoom
let lastRk = 0;
function zoomScale(force) {
  if (typeof city === "undefined" || !city) return;
  const ov = document.getElementById("overlay");
  const rk = Math.round(Math.min(1.7, Math.max(0.45, Math.pow(view.s, -0.55))) * 20) / 20;
  if (!force && rk === lastRk) return;
  lastRk = rk;
  ov.style.setProperty("--rk", rk);
  ov.style.setProperty("--rkm", Math.max(rk, 0.9)); // main roads stay bold when zoomed in
  ov.style.setProperty("--tk", (Math.round(100 / view.s) / 100).toFixed(2));
  // like a web map: a road name only shows when it fits along its road at this zoom
  requestAnimationFrame(() => ov.querySelectorAll("text.road-name").forEach((t) => {
    const path = document.getElementById(t.firstChild.getAttribute("href").slice(1));
    let fits = false;
    try { fits = t.getComputedTextLength() * 1.15 < path.getTotalLength(); } catch (_) {}
    t.style.visibility = fits ? "" : "hidden";
  }));
}
function renderGrid() {
  const feats = city.features || [];
  if (!gridOn) { $("#ov-grid").innerHTML = ""; return; }
  const used = new Set([...feats.filter((f) => !f.source).map(featCell), ...Object.keys(city.cells || {}).filter((k) => { const c = city.cells[k]; return c.name || c.zone || c.notes; })]);
  let g = "";
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const id = cellId(c, r);
    g += `<rect class="cell ${used.has(id) ? "has" : ""} ${hoverCell === id ? "hover" : ""}" x="${c * CW}" y="${r * CH}" width="${CW}" height="${CH}"/>`;
    g += `<text x="${c * CW + 5}" y="${r * CH + 13}">${id}${city.cells?.[id]?.name ? " · " + esc(city.cells[id].name) : ""}</text>`;
  }
  for (let c = 1; c < COLS; c++) g += `<line x1="${c * CW}" y1="0" x2="${c * CW}" y2="${H}"/>`;
  for (let r = 1; r < ROWS; r++) g += `<line x1="0" y1="${r * CH}" x2="${W}" y2="${r * CH}"/>`;
  $("#ov-grid").innerHTML = g;
}

function setGrid(on) {
  gridOn = on;
  if (on && !mappingOn) setMapping(true);
  document.body.classList.toggle("gridding", on);
  $("#btn-grid").classList.toggle("on", on);
  $("#btn-grid").setAttribute("aria-pressed", on);
  const hint = $("#hint");
  if (!mode) { hint.hidden = !on; hint.textContent = on ? "Click a square to edit its blocks, plots and streets" : ""; }
  renderOverlay();
}
$("#btn-grid").addEventListener("click", () => setGrid(!gridOn));
vp.addEventListener("pointermove", (e) => {
  if (!gridOn || pointers.size) return;
  const p = toMap(e.clientX, e.clientY);
  const id = p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? (({ c, r }) => cellId(c, r))(cellOf(p.x, p.y)) : null;
  if (id !== hoverCell) { hoverCell = id; renderGrid(); }
});
vp.addEventListener("pointerleave", () => { if (hoverCell) { hoverCell = null; renderGrid(); } });
function setMapping(on) {
  mappingOn = on;
  $("#btn-mapping").classList.toggle("on", on);
  $("#btn-mapping").setAttribute("aria-pressed", on);
  try { localStorage.setItem("city.za.mapping", on ? "1" : "0"); } catch (_) {}
  renderOverlay();
}
$("#btn-mapping").addEventListener("click", () => setMapping(!mappingOn));
$("#inks").addEventListener("click", (e) => {
  const b = e.target.closest("[data-ink]"); if (!b) return;
  document.body.dataset.ink = b.dataset.ink;
  try { localStorage.setItem("city.za.ink", b.dataset.ink); } catch (_) {}
});

// hook into map clicks: in grid mode a click opens the square
const _mapClick = mapClick;
mapClick = function (e) {
  if (gridOn && !mode) {
    const p = toMap(e.clientX, e.clientY);
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
    const k = cellOf(p.x, p.y);
    openCell(k.c, k.r);
    return;
  }
  _mapClick(e);
};

/* ---------- editor ---------- */
const psvg = $("#plot-svg");
let pc = null, tool = "select", fsel = null, plotLayer = "plan", drawing = null, drag = null;

$("#cell-zone").innerHTML = ZONES.map(([k, n]) => `<option value="${k}">${n}</option>`).join("");

function openCell(c, r) {
  pc = { c, r, id: cellId(c, r) };
  fsel = null; drawing = null;
  const m = 0.25; // show a margin of the neighbouring squares
  psvg.setAttribute("viewBox", `${(c - m) * CW} ${(r - m) * CH} ${CW * (1 + 2 * m)} ${CH * (1 + 2 * m)}`);
  const cell = $("#plot-cell");
  cell.setAttribute("x", c * CW); cell.setAttribute("y", r * CH); cell.setAttribute("width", CW); cell.setAttribute("height", CH);
  const info = (city.cells || {})[pc.id] || {};
  $("#cell-tag").textContent = "Square " + pc.id;
  $("#cell-name").value = info.name || ""; $("#cell-zone").value = info.zone || ""; $("#cell-notes").value = info.notes || "";
  setPlotLayer(plotLayer);
  setTool(tool);
  $("#plot").hidden = false;
  renderPlot();
}
function closePlot() { $("#plot").hidden = true; pc = null; renderOverlay(); renderHead(); }
$("#plot-close").addEventListener("click", closePlot);
$("#plot").addEventListener("pointerdown", (e) => { if (e.target.id === "plot") closePlot(); });
document.querySelectorAll(".plot-nav button").forEach((b) => b.addEventListener("click", () => {
  const [dc, dr] = b.dataset.dir.split(",").map(Number);
  const c = pc.c + dc, r = pc.r + dr;
  if (c >= 0 && c < COLS && r >= 0 && r < ROWS) openCell(c, r);
}));

function setPlotLayer(l) {
  plotLayer = l;
  $("#plot-img").setAttribute("href", l === "sat" ? "assets/satellite.webp" : l === "zoning" ? "assets/zoning.webp" : "assets/plan.webp");
  psvg.classList.toggle("ink", l === "blocks");
  psvg.classList.toggle("gmap", l === "roads");
  document.querySelectorAll("#plot-layer button").forEach((b) => b.classList.toggle("on", b.dataset.l === l));
}
$("#plot-layer").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setPlotLayer(b.dataset.l); });

const HINTS = {
  select: "Click a shape to edit it · drag to move · drag corners to reshape",
  block: "Drag to draw a building block",
  plot: "Drag to draw a plot boundary",
  street: "Click to add points · double-click or Enter to finish",
  split: "Click two points to draw a line across a plot or block — it is cut in two",
};
function setTool(t) {
  tool = t; drawing = null;
  document.querySelectorAll("#tool-seg button").forEach((b) => b.classList.toggle("on", b.dataset.tool === t));
  psvg.classList.toggle("drawing", t !== "select");
  $("#plot-hint").textContent = HINTS[t];
  renderPlot();
}
$("#tool-seg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setTool(b.dataset.tool); });

function cellFeatures() {
  const x0 = pc.c / COLS, x1 = (pc.c + 1) / COLS, y0 = pc.r / ROWS, y1 = (pc.r + 1) / ROWS;
  return (city.features || []).filter((f) => { const b = bboxOf(f); return b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0; })
    .sort((a, b) => ORDER[b.type] - ORDER[a.type]);
}
function nearFeatures() {
  const x0 = (pc.c - 1) / COLS, x1 = (pc.c + 2) / COLS, y0 = (pc.r - 1) / ROWS, y1 = (pc.r + 2) / ROWS;
  return (city.features || []).filter((f) => f.pts.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1));
}

function genLabel(gen) {
  const b = gen.filter((x) => x.type === "block").length, st = gen.filter((x) => x.type === "street").length;
  return [b && `${b} generated blocks`, st && `${st} local streets`].filter(Boolean).join(" · ");
}
function renderPlot() {
  if (!pc) return;
  const order = (f) => (f.type === "plot" ? 0 : f.type === "street" ? 1 : 2);
  $("#plot-features").innerHTML = nearFeatures().sort((a, b) => ORDER[a.type] - ORDER[b.type]).map((f) => featureSVG(f, fsel)).join("");
  const f = (city.features || []).find((x) => x.id === fsel);
  const k = psvg.viewBox.baseVal.width / 60; // handle size relative to view
  $("#plot-handles").innerHTML = f && tool === "select" ? f.pts.map(([x, y], i) => `<circle class="handle" data-h="${i}" cx="${x * W}" cy="${y * H}" r="${k * 0.9}"/>`).join("") : "";
  renderTemp();
  // side list
  const all = cellFeatures();
  const gen = all.filter((x) => x.source === "gen" && x.id !== fsel);
  const list = all.filter((x) => !(x.source === "gen" && x.id !== fsel));
  $("#feat-count").textContent = all.length ? `${all.filter((x) => x.type === "block").length} blocks · ${all.filter((x) => x.type === "plot").length} plots · ${all.filter((x) => x.type === "street").length} streets` : "";
  const label = (x) => x.name || (x.type === "street" ? "Unnamed " + (STREET[x.kind] || STREET.street).n.toLowerCase() : x.type === "plot" ? "Unnamed plot" : x.type === "water" ? "Water" : "Unnamed block");
  $("#feat-list").innerHTML = list.length ? list.map((x) => {
    const sw = x.type === "street" ? `<i class="street"></i>` : x.type === "plot" ? `<i style="background:${plotCol(x)};outline:1.5px dashed var(--ink-3);outline-offset:-1.5px"></i>` : x.type === "water" ? `<i style="background:#7fb9dd"></i>` : `<i style="background:${(USE[x.kind] || USE.mixed).c}"></i>`;
    const kind = x.type === "street" ? (STREET[x.kind] || STREET.street).n : x.type === "plot" ? "Plot" + (x.kind ? " · " + (ZONES.find(([k]) => k === x.kind) || ["", x.kind])[1] : "") : x.type === "water" ? "Water" : (USE[x.kind] || USE.mixed).n + (x.floors ? ` · ${x.floors} fl` : "");
    return `<div class="feat-row ${x.id === fsel ? "on" : ""}" data-id="${x.id}">${sw}<span>${esc(label(x))}</span><small>${esc(kind)}</small></div>`;
  }).join("") + (gen.length ? `<div class="feat-row group"><i style="background:var(--map-ink)"></i><span>${genLabel(gen)}</span><small>click one on the map to edit</small></div>` : "")
    : gen.length ? `<div class="feat-row group"><i style="background:var(--map-ink)"></i><span>${genLabel(gen)}</span><small>click one on the map to edit</small></div>`
    : `<div class="none">Nothing drawn here yet. Pick Block, Plot or Street and draw over the map.</div>`;
  renderFeatEdit();
}

function renderFeatEdit() {
  const f = (city.features || []).find((x) => x.id === fsel);
  $("#feat-edit").hidden = !f;
  if (!f) return;
  $("#feat-title").textContent = f.type === "street" ? "Street" : f.type === "plot" ? "Plot" : f.type === "water" ? "Water" : "Building block";
  const opts = f.type === "street" ? STREETS : f.type === "plot" ? ZONES : f.type === "water" ? [["water", "Water"]] : USES;
  $("#f-kind-label").textContent = f.type === "street" ? "Type" : f.type === "plot" ? "Planned for" : "Use";
  $("#f-kind").innerHTML = opts.map(([k, n]) => `<option value="${k}">${n}</option>`).join("");
  $("#f-kind").value = f.kind || opts[0][0];
  $("#f-kind").closest(".field").hidden = f.type === "water";
  $("#f-num-wrap").hidden = f.type !== "block";
  $("#f-num-label").textContent = "Floors";
  $("#f-name").placeholder = f.type === "street" ? "e.g. Marina Boulevard" : f.type === "plot" ? "e.g. Future convention centre site" : "e.g. World Finance Center";
  if (document.activeElement !== $("#f-name")) $("#f-name").value = f.name || "";
  if (document.activeElement !== $("#f-num")) $("#f-num").value = f.floors || "";
  if (document.activeElement !== $("#f-notes")) $("#f-notes").value = f.notes || "";
}

function curF() { return (city.features || []).find((x) => x.id === fsel); }
// once you edit a generated street or block it is yours: rebuilding the network leaves it alone
function mine() { const f = curF(); if (f && f.source === "gen") f.source = "edited"; if (f && f.source === "base") f.edited = true; return f; }
$("#f-name").addEventListener("input", (e) => { const f = mine(); if (f) { f.name = e.target.value; save(); renderPlot(); } });
$("#f-num").addEventListener("input", (e) => { const f = mine(); if (f) { f.floors = e.target.value.replace(/\D/g, ""); save(); renderPlot(); } });
$("#f-notes").addEventListener("input", (e) => { const f = mine(); if (f) { f.notes = e.target.value; save(); } });
$("#f-kind").addEventListener("change", (e) => { const f = mine(); if (f) { f.kind = e.target.value; save(); renderPlot(); renderOverlay(); } });
$("#f-delete").addEventListener("click", deleteFeature);
function deleteFeature() {
  if (!fsel) return;
  city.features = city.features.filter((x) => x.id !== fsel);
  fsel = null; save(); renderPlot(); renderOverlay();
}
$("#feat-list").addEventListener("click", (e) => { const r = e.target.closest(".feat-row"); if (r) { fsel = r.dataset.id; setTool("select"); } });

/* ---------- street network: blocks are the land between the streets ---------- */
const NO_BLOCKS = (f) => ["green", "leisure", "transport", "water"].includes(f.kind) || f.fill === "park";
function districtsHere() {
  const x0 = pc.c / COLS, x1 = (pc.c + 1) / COLS, y0 = pc.r / ROWS, y1 = (pc.r + 1) / ROWS;
  return (city.features || []).filter((f) => f.type === "plot" && !NO_BLOCKS(f)).filter((f) => { const b = bboxOf(f); return b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0; });
}
async function rebuildNetwork(mode) {
  const ds = districtsHere();
  if (!ds.length) { toast("No built-up district in this square"); return; }
  if (!useServer) { toast("Rebuilding needs the city.za server"); return; }
  const btns = [$("#btn-reblock"), $("#btn-restreet")]; btns.forEach((b) => (b.disabled = true));
  let nS = 0, nB = 0;
  try {
    for (const d of ds) {
      const b = bboxOf(d), m = 0.01;
      const near = (f) => { const q = bboxOf(f); return q[0] < b[2] + m && q[2] > b[0] - m && q[1] < b[3] + m && q[3] > b[1] - m; };
      const ownGen = (f) => f.source === "gen" && f.plot === d.id;
      const gatedIds = new Set(city.features.filter((f) => f.gated).map((f) => f.id));
      // a gated area joins only its gate roads; outside one, nobody joins the streets behind its wall
      const allowed = (f) => (d.gated ? f.plot === d.id || f.role === "gate" : !(gatedIds.has(f.plot) && f.role !== "gate"));
      const streets = city.features.filter((f) => f.type === "street" && f.pts.length > 1 && near(f) && allowed(f) && !(mode === "streets" && ownGen(f)));
      const body = {
        plot: { pts: d.pts, kind: d.kind || "", fill: d.fill || "" },
        roads: streets.map((f) => ({ pts: f.pts, w: (STREET[f.kind] || STREET.street).w })),
        local: mode === "streets" ? null : [],
        // outside a gated area its wall counts like water: no street may run into or across it
        water: city.features.filter((f) => (f.type === "water" || (f.gated && f.id !== d.id)) && near(f)).map((f) => f.pts),
        // where districts overlap, the land belongs to the one listed first (same rule as the generator)
        // gated neighbourhoods own their land outright
        claimed: d.gated ? [] : city.features.filter((f) => f.type === "plot" && f !== d && near(f) && (f.gated || f.forest || f.reserve || city.features.indexOf(f) < city.features.indexOf(d))).map((f) => f.pts),
        seed: Math.floor(Math.random() * 1e6),
      };
      const r = await fetch("/api/district", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const res = await r.json();
      if (!r.ok) { toast(res.error || "Could not rebuild"); return; }
      city.features = city.features.filter((f) => !(ownGen(f) && (mode === "streets" || f.type === "block")));
      for (const st of res.streets) { city.features.push({ id: uid(), type: "street", kind: st.kind, name: "", role: st.role, notes: st.notes || "", pts: st.pts, source: "gen", plot: d.id }); nS++; }
      for (const pts of res.blocks) { city.features.push({ id: uid(), type: "block", kind: res.use || "mixed", name: "", pts, source: "gen", plot: d.id }); nB++; }
    }
  } catch (_) { toast("Could not reach the server"); return; }
  finally { btns.forEach((b) => (b.disabled = false)); }
  fsel = null; save(); renderPlot(); renderOverlay();
  toast(mode === "streets" ? `${nS} local streets and ${nB} blocks redrawn` : `${nB} blocks rebuilt from the streets`);
}
$("#btn-reblock").addEventListener("click", () => rebuildNetwork("blocks"));
$("#btn-restreet").addEventListener("click", () => rebuildNetwork("streets"));

function cellInfo() { city.cells = city.cells || {}; return (city.cells[pc.id] = city.cells[pc.id] || {}); }
$("#cell-name").addEventListener("input", (e) => { cellInfo().name = e.target.value; save(); });
$("#cell-zone").addEventListener("change", (e) => { cellInfo().zone = e.target.value; save(); });
$("#cell-notes").addEventListener("input", (e) => { cellInfo().notes = e.target.value; save(); });

function svgPoint(e) {
  const pt = psvg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const p = pt.matrixTransform(psvg.getScreenCTM().inverse());
  return [Math.min(1, Math.max(0, p.x / W)), Math.min(1, Math.max(0, p.y / H))];
}

function renderTemp() {
  const t = $("#plot-temp");
  if (!drawing) { t.innerHTML = ""; return; }
  if (drawing.type === "split") {
    const b = drawing.hover || drawing.pts[0];
    t.innerHTML = `<line class="split-line" x1="${drawing.pts[0][0] * W}" y1="${drawing.pts[0][1] * H}" x2="${b[0] * W}" y2="${b[1] * H}"/>`;
    return;
  }
  if (drawing.type === "street") {
    const pts = [...drawing.pts, ...(drawing.hover ? [drawing.hover] : [])].map(([x, y]) => `${x * W},${y * H}`).join(" ");
    t.innerHTML = `<polyline class="temp-line" points="${pts}"/>`;
  } else {
    const [a, b] = [drawing.a, drawing.b || drawing.a];
    t.innerHTML = `<rect class="temp" x="${Math.min(a[0], b[0]) * W}" y="${Math.min(a[1], b[1]) * H}" width="${Math.abs(a[0] - b[0]) * W}" height="${Math.abs(a[1] - b[1]) * H}"/>`;
  }
}

psvg.addEventListener("pointerdown", (e) => {
  const p = svgPoint(e);
  if (tool === "block" || tool === "plot") {
    psvg.setPointerCapture(e.pointerId);
    drawing = { type: tool, a: p, b: p }; renderTemp(); return;
  }
  if (tool === "street") {
    if (!drawing) drawing = { type: "street", pts: [] };
    drawing.pts.push(p); renderTemp(); return;
  }
  if (tool === "split") {
    if (!drawing) { drawing = { type: "split", pts: [p] }; renderTemp(); return; }
    const a = drawing.pts[0]; drawing = null; renderTemp();
    splitAlong(a, p); return;
  }
  // select tool
  const h = e.target.closest("[data-h]");
  const fe = e.target.closest("[data-f]");
  if (h && curF()) { psvg.setPointerCapture(e.pointerId); drag = { kind: "vertex", i: +h.dataset.h, start: p }; return; }
  if (fe) {
    fsel = fe.dataset.f; renderPlot();
    psvg.setPointerCapture(e.pointerId);
    drag = { kind: "move", start: p, orig: curF().pts.map((q) => [...q]), moved: false };
    return;
  }
  fsel = null; renderPlot();
});
psvg.addEventListener("pointermove", (e) => {
  const p = svgPoint(e);
  if (drawing && drawing.type !== "street" && drawing.a && e.buttons) { drawing.b = p; renderTemp(); return; }
  if (drawing && (drawing.type === "street" || drawing.type === "split")) { drawing.hover = p; renderTemp(); return; }
  if (drag && curF()) {
    const f = curF();
    if (drag.kind === "vertex") f.pts[drag.i] = p;
    else { const dx = p[0] - drag.start[0], dy = p[1] - drag.start[1]; f.pts = drag.orig.map(([x, y]) => [x + dx, y + dy]); drag.moved = true; }
    renderPlot();
  }
});
psvg.addEventListener("pointerup", () => {
  if (drawing && drawing.type !== "street") {
    const [a, b] = [drawing.a, drawing.b];
    drawing = null;
    if (Math.abs(a[0] - b[0]) * W > 2 && Math.abs(a[1] - b[1]) * H > 2) {
      const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
      addFeature({ type: tool, kind: tool === "block" ? "mixed" : (cellInfo().zone || "mixed"), pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
    }
    renderTemp(); return;
  }
  if (drag) { if (curF() && (drag.kind === "vertex" || drag.moved)) curF().source = ["base", "gen"].includes(curF().source) ? "edited" : curF().source; drag = null; save(); renderOverlay(); }
});
psvg.addEventListener("dblclick", (e) => { if (tool === "street") finishStreet(); });
function finishStreet() {
  if (!drawing || drawing.type !== "street") return;
  // a double-click also lands two clicks; drop the duplicate last point
  const pts = drawing.pts.filter((q, i, arr) => i === 0 || Math.hypot((q[0] - arr[i - 1][0]) * W, (q[1] - arr[i - 1][1]) * H) > 1);
  drawing = null;
  if (pts.length >= 2) addFeature({ type: "street", kind: "street", pts });
  renderTemp();
}
function addFeature(f) {
  city.features = city.features || [];
  const nf = { id: uid(), name: "", notes: "", ...f };
  city.features.push(nf);
  fsel = nf.id;
  save(); setTool("select"); renderOverlay();
  setTimeout(() => $("#f-name").focus(), 30);
}

document.addEventListener("keydown", (e) => {
  if ($("#plot").hidden) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (e.key === "Escape") {
    e.stopImmediatePropagation();
    if (drawing) { drawing = null; renderTemp(); } else if (fsel) { fsel = null; renderPlot(); } else closePlot();
    return;
  }
  if (typing) return;
  if (e.key === "Enter") finishStreet();
  else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); deleteFeature(); }
  else if (e.key === "v") setTool("select");
  else if (e.key === "b") setTool("block");
  else if (e.key === "p") setTool("plot");
  else if (e.key === "s") setTool("street");
  else if (e.key === "x") setTool("split");
}, true);

/* cut a polygon in two along the segment a→b (in map fractions) */
function lineHit(a, b, c, d) {
  // where the infinite line a→b crosses segment c-d: [t along a→b, point], in pixel space
  const ax = a[0] * W, ay = a[1] * H, bx = b[0] * W, by = b[1] * H, cx = c[0] * W, cy = c[1] * H, dx = d[0] * W, dy = d[1] * H;
  const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den;
  if (u < 0 || u > 1) return null;
  return [t, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]];
}
function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const areaOf = (f) => Math.abs(f.pts.reduce((s, p, i) => { const q = f.pts[(i + 1) % f.pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
/* cut the plot/block under the line a→b in two; the cut runs to the shape's own edges */
function splitAlong(a, b) {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const cands = nearFeatures().filter((f) => (f.type === "plot" || f.type === "block" || f.type === "water") && inside(m, f.pts))
    .sort((x, y) => (y.id === fsel) - (x.id === fsel) || ORDER[y.type] - ORDER[x.type] || areaOf(x) - areaOf(y));
  const f = cands[0];
  if (!f) { toast("Draw the line through the middle of a plot or block"); return; }
  const hits = [];
  f.pts.forEach((p, i) => { const h = lineHit(a, b, p, f.pts[(i + 1) % f.pts.length]); if (h) hits.push({ i, t: h[0], pt: h[1] }); });
  hits.sort((x, y) => x.t - y.t);
  let k = hits.findIndex((h, i) => i + 1 < hits.length && h.t <= 0.5 && hits[i + 1].t >= 0.5);
  if (k < 0) { toast("Could not cut that shape here — try a straighter line"); return; }
  const [h1, h2] = [hits[k], hits[k + 1]].sort((x, y) => x.i - y.i);
  const n = f.pts.length;
  const ring1 = [h1.pt], ring2 = [h2.pt];
  for (let q = h1.i + 1; q <= h2.i; q++) ring1.push(f.pts[q]);
  ring1.push(h2.pt);
  for (let q = h2.i + 1; q <= h1.i + n; q++) ring2.push(f.pts[q % n]);
  ring2.push(h1.pt);
  if (ring1.length < 3 || ring2.length < 3) { toast("Could not cut that shape here"); return; }
  const copy = { ...f, id: uid(), pts: ring2, name: "", source: "edited" };
  f.pts = ring1; f.source = "edited";
  city.features.push(copy);
  fsel = copy.id;
  save(); setTool("select"); renderOverlay(); toast("Cut in two — name the new part");
  setTimeout(() => $("#f-name").focus(), 30);
}

// keep the overlay in step with the rest of the page
const _renderAll = renderAll;
renderAll = function () { _renderAll(); renderOverlay(); };
