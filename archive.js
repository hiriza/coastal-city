/* city.za — Archives: every sketch in one place, oldest first.
 *
 * Three sources: the 2008 sketchbook (SKETCHES in origins.js, plus the first map), the sketches
 * attached to spots on the map (spot.views[].sketch), and sketches added here (city.archive).
 * Adding and deleting only works on the Mac; the public copies are read-only.
 */
"use strict";

const AR_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
let arYear = "all";

// "Sunday 4 May 2008", "July 2008", "2008", "Juli 2008" -> a number that sorts by date; undated go last
function arKey(date) {
  const t = String(date || "").toLowerCase();
  const y = +(t.match(/(19|20)\d\d/) || [0])[0];
  if (!y) return 99999999;
  const mi = AR_MONTHS.findIndex((m) => new RegExp(`\\b${m}`).test(t));
  const d = +(t.match(/\b([12]?\d|3[01])\b(?!\d)/) || [0, 0])[1];
  return y * 10000 + (mi < 0 ? 13 : mi + 1) * 100 + (mi < 0 ? 0 : d);
}
const arYearOf = (date) => (String(date || "").match(/(19|20)\d\d/) || ["Undated"])[0];

function archiveItems() {
  const out = [];
  if (typeof SKETCHES !== "undefined") {
    out.push({ id: "sb-first-map", src: skSrc("first-map"), title: "The first map", date: "2008", from: "Sketchbook",
      note: "The whole city on one sheet: seaport and lighthouse, the airport island, the theme park, Central Park, the race circuit and the national park.",
      now: { src: "assets/plan.webp", caption: "The city plan today." } });
    SKETCHES.forEach((k) => out.push({ id: "sb-" + k.src, src: skSrc(k.src), title: k.title, date: k.date, note: k.note, from: "Sketchbook", now: k.now }));
  }
  (city.spots || []).forEach((s) => (s.views || []).forEach((v) => {
    if (v.sketch) out.push({ id: "spot-" + v.id, src: v.sketch, title: s.name, date: v.caption || (s.year ? String(s.year) : ""), note: s.desc || "",
      from: "On the map", now: v.render ? { src: v.render, caption: v.caption || "" } : null, spot: s });
  }));
  (city.archive || []).forEach((a) => out.push({ ...a, from: "Added", mine: true }));
  return out.sort((a, b) => arKey(a.date) - arKey(b.date));
}

function renderArchive() {
  const root = $("#archive");
  if (!root) return;
  const all = archiveItems();
  const years = [...new Set(all.map((a) => arYearOf(a.date)))].sort();
  if (arYear !== "all" && !years.includes(arYear)) arYear = "all";
  const shown = arYear === "all" ? all : all.filter((a) => arYearOf(a.date) === arYear);
  const withNow = all.filter((a) => a.now).length;
  root.innerHTML = `
  <section class="ar">
    <header class="ar-head">
      <div class="og-kicker">The archive</div>
      <h1 class="ar-title">Every sketch, in one place</h1>
      <p class="ar-dek">${all.length} drawings of ${esc(city.name || "the city")}, from the 2008 sketchbook to today. ${withNow} of them have become a picture of the place they imagined.</p>
    </header>
    <div class="ar-bar">
      <div class="ar-years" role="tablist" aria-label="Year">
        <button data-year="all" class="${arYear === "all" ? "on" : ""}">All <i>${all.length}</i></button>
        ${years.map((y) => `<button data-year="${esc(y)}" class="${arYear === y ? "on" : ""}">${esc(y)} <i>${all.filter((a) => arYearOf(a.date) === y).length}</i></button>`).join("")}
      </div>
      ${readOnly ? "" : `<button class="pill dark sm" data-ar="add">Add a sketch</button>`}
    </div>
    <div class="ar-grid">
      ${shown.map((a) => `<button class="ar-card" data-ar-open="${esc(a.id)}">
        <span class="ar-pic"><img src="${esc(a.src)}" alt="${esc(a.title)}" loading="lazy">${a.now ? `<b class="ar-now">Now</b>` : ""}</span>
        <time>${esc(a.date || "Undated")}</time>
        <strong>${esc(a.title)}</strong>
        <small>${esc(a.from)}</small>
      </button>`).join("") || `<p class="ar-empty">No sketches from this year yet.</p>`}
    </div>
  </section>
  <dialog class="ar-box" id="ar-box"></dialog>
  <dialog class="ar-box ar-add" id="ar-add"></dialog>`;
}

function arOpen(id) {
  const a = archiveItems().find((x) => x.id === id), box = $("#ar-box");
  if (!a || !box) return;
  box.innerHTML = `
    <button class="og-box-x" data-ar="close" aria-label="Close">×</button>
    <div class="ar-view${a.now ? " two" : ""}">
      <figure><img src="${esc(a.src)}" alt="${esc(a.title)}"><figcaption><b>Sketch</b> · ${esc(a.date || "undated")}</figcaption></figure>
      ${a.now ? `<figure><img src="${esc(a.now.src)}" alt=""><figcaption><b>Now</b>${a.now.caption ? " · " + esc(a.now.caption) : ""}</figcaption></figure>` : ""}
    </div>
    <div class="ar-info">
      <div><small>${esc(a.from)}</small><h2>${esc(a.title)}</h2>${a.note ? `<p>${esc(a.note)}</p>` : ""}</div>
      <div class="ar-acts">
        ${a.spot ? `<button class="pill soft sm" data-ar-map="${a.spot.x},${a.spot.y}">On the map</button>` : ""}
        ${a.mine && !readOnly ? `<button class="pill soft sm danger" data-ar-del="${esc(a.id)}">Delete</button>` : ""}
      </div>
    </div>`;
  box.showModal();
}

function arAddForm() {
  const box = $("#ar-add");
  box.innerHTML = `
    <form class="ar-form" method="dialog">
      <h2>Add a sketch</h2>
      <label class="field"><span>Photo or scan</span><input type="file" name="file" accept="image/*" required></label>
      <label class="field"><span>Title</span><input name="title" placeholder="e.g. Harbour bridge, first try" required></label>
      <label class="field"><span>Date</span><input name="date" placeholder="e.g. 12 March 2009, or just 2009"></label>
      <label class="field"><span>Note</span><textarea name="note" rows="3" placeholder="What did you draw, and why?"></textarea></label>
      <div class="ar-form-row"><button class="pill soft sm" value="cancel" formnovalidate>Cancel</button><button class="pill dark sm" value="save">Save to the archive</button></div>
    </form>`;
  box.showModal();
}

document.addEventListener("click", (e) => {
  const root = $("#archive");
  if (!root || !root.contains(e.target)) return;
  const t = e.target;
  const y = t.closest("[data-year]");
  if (y) { arYear = y.dataset.year; renderArchive(); return; }
  const o = t.closest("[data-ar-open]");
  if (o) { arOpen(o.dataset.arOpen); return; }
  if (t.closest('[data-ar="add"]') && !readOnly) { arAddForm(); return; }
  const box = t.closest("dialog");
  if (box && (t === box || t.closest('[data-ar="close"]'))) { box.close(); return; }
  const m = t.closest("[data-ar-map]");
  if (m) { const [x, yy] = m.dataset.arMap.split(",").map(Number); showOnMap(x, yy); return; }
  const d = t.closest("[data-ar-del]");
  if (d && !readOnly) {
    if (!d.dataset.armed) { d.dataset.armed = "1"; d.textContent = "Click again to delete"; return; }
    city.archive = (city.archive || []).filter((a) => a.id !== d.dataset.arDel);
    save(); $("#ar-box").close(); renderArchive(); toast("Sketch removed from the archive");
  }
});

document.addEventListener("submit", async (e) => {
  const f = e.target;
  if (!f.classList || !f.classList.contains("ar-form") || readOnly) return;
  if (e.submitter && e.submitter.value === "cancel") return;
  e.preventDefault();
  const fd = new FormData(f), file = fd.get("file");
  if (!file || !file.size) return;
  const btn = e.submitter; if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
  try {
    const src = await uploadImage(file);
    city.archive = city.archive || [];
    city.archive.push({ id: "ar-" + Date.now().toString(36), src, title: String(fd.get("title")).trim(), date: String(fd.get("date") || "").trim(), note: String(fd.get("note") || "").trim(), added: new Date().toISOString().slice(0, 10) });
    save(); $("#ar-add").close(); renderArchive(); toast("Added to the archive");
  } catch (_) {
    toast("Could not save the image");
    if (btn) { btn.disabled = false; btn.textContent = "Save to the archive"; }
  }
});
