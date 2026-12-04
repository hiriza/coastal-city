/* city.za — the city's public facilities, planned from its demography by tools/plan_facilities.py
 * (web/assets/facilities.json). Shown on the 2D map (big sites always, neighbourhood facilities as you
 * zoom in), in the 3D view (city3d.js reads FAC), and in the "City services" card under the map.
 */
"use strict";

const FAC_ICON = {
  edu: "M2 9.5l10-5 10 5-10 5z M6 11.6v4.6c3.4 2.4 8.6 2.4 12 0v-4.6 M21 10v5",
  health: "M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z",
  fire: "M12 2.5c.6 3.6 5.5 5.3 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.8 1.8-4.2 2.4-6 1 1.1 1.7 2.3 1.8 3.5 1.2-2.3 1.6-4.9 1.3-8z",
  police: "M12 2.8l8 3v6.1c0 5-3.6 8.4-8 9.6-4.4-1.2-8-4.6-8-9.6V5.8z",
  market: "M3.5 9h17l-1.8 10.5H5.3z M8 9l4-5 4 5",
  civic: "M3 9l9-5.2L21 9z M5.5 10.5v7.5 M10 10.5v7.5 M14 10.5v7.5 M18.5 10.5v7.5 M3 20h18",
  tech: "M7 7h10v10H7z M10 3.5V7 M14 3.5V7 M10 17v3.5 M14 17v3.5 M3.5 10H7 M3.5 14H7 M17 10h3.5 M17 14h3.5",
  convention: "M3.5 5.5h17v11h-17z M8 20.5h8 M12 16.5v4",
  stadium: "M2.5 12a9.5 5.5 0 1 0 19 0a9.5 5.5 0 1 0-19 0z M7 12a5 2.4 0 1 0 10 0a5 2.4 0 1 0-10 0z",
  terminal: "M5 3.5h14v13H5z M5 10h14 M7.5 20v-3.5 M16.5 20v-3.5 M8 13.3h.01 M16 13.3h.01",
  power: "M13.5 2L5 14h6.2l-1.2 8L19 10h-6.3z",
  water: "M12 2.8c4.2 5 6.3 8.2 6.3 11.4a6.3 6.3 0 0 1-12.6 0C5.7 11 7.8 7.8 12 2.8z",
  waste: "M4 7h16 M9 7V4h6v3 M6 7l1.2 13h9.6L18 7",
  cemetery: "M8.5 21V9.5a3.5 3.5 0 0 1 7 0V21 M5.5 21h13 M12 11v5 M10 13h4",
};
const FAC_TYPE = {
  sd: ["edu", "Primary school"], smp: ["edu", "Junior high school"], sma: ["edu", "Senior high school"], campus: ["edu", "University"],
  clinic: ["health", "Health centre"], hospital: ["health", "Hospital"], fire: ["fire", "Fire station"], police: ["police", "Police station"],
  market: ["market", "Market"], civic: ["civic", "Civic centre"], tech: ["tech", "Tech park"], convention: ["convention", "Convention centre"],
  stadium: ["stadium", "Stadium"], terminal: ["terminal", "Bus terminal"], power: ["power", "Power station"], wwtp: ["water", "Wastewater treatment"],
  water: ["water", "Water treatment"], landfill: ["waste", "Recycling & waste"], cemetery: ["cemetery", "Cemetery"],
};
const facSvg = (t, cls = "") => `<svg class="fac-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${FAC_ICON[(FAC_TYPE[t] || ["civic"])[0]]}"/></svg>`;

let FAC = null;
let facOn = true;
try { facOn = localStorage.getItem("city.za.services") !== "0"; } catch (_) {}
const facReady = fetch("assets/facilities.json").then((r) => (r.ok ? r.json() : null)).then((j) => { FAC = j; return j; }).catch(() => null);

/* ---------- 2D map markers ---------- */
const facEl = document.createElement("div");
facEl.id = "facpins";
$("#viewport").insertBefore(facEl, $("#pins"));

function renderFac() {
  if (!FAC) return;
  facEl.innerHTML = FAC.items.map((it) => `<button class="facp${it.major ? " major" : ""}" data-fac="${esc(it.id)}" title="${esc(it.name)}">
    ${facSvg(it.type)}${it.major ? `<span>${esc(it.name.replace(/^Coastal City /, ""))}</span>` : ""}</button>`).join("");
  facEl.hidden = !facOn;
  $("#btn-services")?.setAttribute("aria-pressed", facOn);
  placeFac();
}
function placeFac() {
  if (!FAC || facEl.hidden) return;
  const zoomedIn = view.s > minS * 2.4, named = view.s > minS * 1.5;
  facEl.classList.toggle("named", named);
  facEl.querySelectorAll(".facp").forEach((el, i) => {
    const it = FAC.items[i];
    const show = it.major || zoomedIn;
    el.style.display = show ? "" : "none";
    if (show) { el.style.left = (view.tx + it.x * W * view.s) + "px"; el.style.top = (view.ty + it.y * H * view.s) + "px"; }
  });
}
const facPlacePins = placePins;
placePins = function () { facPlacePins(); placeFac(); };

/* ---------- the card for one facility (2D and 3D) ---------- */
const facCard = document.createElement("div");
facCard.className = "fac-card"; facCard.hidden = true;
$("#viewport").appendChild(facCard);
function openFac(id) {
  const it = FAC && FAC.items.find((x) => x.id === id);
  if (!it) return;
  facCard.innerHTML = `<button class="fac-x" data-fac-close aria-label="Close">×</button>
    <div class="fac-kind">${facSvg(it.type)}${esc(FAC_TYPE[it.type]?.[1] || it.type)} · ${it.area_ha} ha</div>
    <h3>${esc(it.name)}</h3><p>${esc(it.why)}</p>`;
  facCard.hidden = false;
}
facEl.addEventListener("pointerdown", (e) => { if (e.target.closest(".facp")) e.stopPropagation(); });
facEl.addEventListener("click", (e) => { const b = e.target.closest("[data-fac]"); if (b) openFac(b.dataset.fac); });
facCard.addEventListener("pointerdown", (e) => e.stopPropagation());
facCard.addEventListener("click", (e) => { if (e.target.closest("[data-fac-close]")) facCard.hidden = true; });

/* ---------- the map tool button ---------- */
(function addButton() {
  const b = document.createElement("button");
  b.className = "pill soft sm"; b.id = "btn-services"; b.setAttribute("aria-pressed", facOn);
  b.title = "Schools, hospitals and other public facilities";
  b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${FAC_ICON.civic}"/></svg>Services`;
  $("#btn-mapping").before(b);
  b.addEventListener("click", () => {
    facOn = !facOn;
    try { localStorage.setItem("city.za.services", facOn ? "1" : "0"); } catch (_) {}
    if (!facOn) facCard.hidden = true;
    renderFac();
    if (typeof v3 !== "undefined" && v3 && v3on) { v3.labels(); v3.draw(); }
  });
})();

/* ---------- "City services" card under the map ---------- */
function renderServices() {
  const root = $("#services");
  if (!root || !FAC) return;
  const D = FAC.demography, fmt = (n) => n.toLocaleString("en-GB");
  const maxShare = Math.max(...D.ages.map((a) => a.share));
  const local = FAC.needs.filter((n) => n.served !== undefined), city = FAC.items.filter((it) => it.major && it.type !== "hospital");
  root.innerHTML = `
    <div class="card-head"><h2>City services</h2><span class="sub">Planned from who lives where</span></div>
    <div class="sv-grid">
      <div class="sv-demo">
        <div class="sv-big"><b>${fmt(D.population)}</b><span>residents</span></div>
        <div class="sv-big"><b>${fmt(D.jobs)}</b><span>jobs</span></div>
        <div class="sv-ages">${D.ages.map((a) => `<div class="sv-age"><span>${esc(a.group)}</span><i style="--w:${(a.share / maxShare) * 100}%"></i><em>${a.share}%</em></div>`).join("")}</div>
        <p class="sv-note">${esc(D.method)}</p>
      </div>
      <div class="sv-needs">
        <h3 class="sv-h">Neighbourhood services</h3>
        ${local.map((n) => `<div class="sv-row">${facSvg(n.type)}<div><b>${n.count} ${esc(n.label.toLowerCase())}</b><small>${esc(n.standard)}</small></div><span class="sv-served" title="share of demand served">${n.served}%</span></div>`).join("")}
        <h3 class="sv-h">City-wide sites</h3>
        ${city.map((it) => `<button class="sv-row sv-site" data-fac-show="${esc(it.id)}">${facSvg(it.type)}<div><b>${esc(it.name)}</b><small>${esc(it.why)}</small></div></button>`).join("")}
      </div>
    </div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-fac-show]");
  if (!b || !FAC) return;
  const it = FAC.items.find((x) => x.id === b.dataset.facShow);
  if (!it) return;
  if (!facOn) $("#btn-services").click();
  showOnMap(it.x, it.y);
  if (typeof v3 !== "undefined" && v3 && v3on) v3.focus(it.x, it.y);
  setTimeout(() => openFac(it.id), 120);
});

facReady.then(() => { renderFac(); renderServices(); });
