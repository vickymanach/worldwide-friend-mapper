"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import {
  TIERS, tier, GREYS, greyShade, houseColor, CATS, cat,
  PIN_SVG, HOUSE_SVG, PERSON_PIN_SVG, KIND_LABEL, RES_LABEL,
  esc, initial, avColor, cityKey, groupKey, geocode, niceName, MAP_STYLE,
} from "@/lib/constants";
import { loadPlaces, savePlaces, loadVis, saveVis, migrate } from "@/lib/store";

const visibleOnMap = (p, vis) => (p.type === "visit" ? vis[p.category] : vis["h" + p.stay]);

const EMPTY_FORM = {
  type: "house", category: "meeting", kind: "home", greySub: "secondary", greyLik: 2,
  stay: 2, lat: null, lng: null, place: "", country: "", name: "", notes: "",
};

/* ── popup HTML (rendered by MapLibre outside React, so plain strings) ── */
function popupHTML(p) {
  if (p.type === "visit") {
    const c = cat(p.category);
    return `<div class="pop"><b>${esc(p.friend)}</b>
    <div class="place">${esc(p.place)}</div>
    <div class="tags"><span class="tag lk" style="background:${c.color}">${c.label}</span></div>
    ${p.notes ? `<div class="notes">${esc(p.notes)}</div>` : ""}
    <button class="editbtn" onclick="__fmEdit('${p.id}')">Edit</button>
    <button class="addbtn" onclick="__fmAddCity('${p.id}')">＋ Add another here</button></div>`;
  }
  const t = tier(p.stay);
  return `<div class="pop"><b>${esc(p.friend)}</b>
  <div class="place">${esc(p.place)}</div>
  <div class="tags">
    <span class="tag lk" style="background:${t.color}">${t.label}</span>
    <span class="tag">${RES_LABEL[p.residence] || ""}</span>
    ${p.stay === 1 && p.residence !== "parents" ? `<span class="tag">Stay: ${greyShade(p.greyLik).label}</span>` : ""}
    ${p.kind && p.kind !== "home" ? `<span class="tag">${KIND_LABEL[p.kind]}</span>` : ""}
  </div>
  ${p.notes ? `<div class="notes">${esc(p.notes)}</div>` : ""}
  <button class="editbtn" onclick="__fmEdit('${p.id}')">Edit</button>
  <button class="addbtn" onclick="__fmAddCity('${p.id}')">＋ Add another house here</button></div>`;
}

function groupPopupHTML(items) {
  const p = items[0], c = cat(p.category);
  const city = (p.place || "").split(",")[0].trim();
  const sorted = items.slice().sort((a, b) => a.friend.localeCompare(b.friend));
  return `<div class="pop"><b>${esc(city)}</b>
  <div class="place">${esc(p.place)}</div>
  <div class="tags"><span class="tag lk" style="background:${c.color}">${c.short} · ${items.length}</span></div>
  <div class="plist">${sorted.map((x) => `<div class="prow" onclick="__fmEdit('${x.id}')">
    <div class="pav" style="background:${c.color}">${initial(x.friend)}</div>
    <div class="pm"><b>${esc(x.friend)}</b>${x.notes ? `<small>${esc(x.notes)}</small>` : ""}</div>
    <svg class="go" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>
  </div>`).join("")}</div>
  <button class="addbtn" onclick="__fmAddCity('${p.id}')">＋ Add someone else here</button></div>`;
}

function houseGroupPopupHTML(items) {
  const p = items[0];
  const city = (p.place || "").split(",")[0].trim();
  const sorted = items.slice().sort((a, b) => (b.stay || 0) - (a.stay || 0) || a.friend.localeCompare(b.friend));
  return `<div class="pop"><b>${esc(city)}</b>
  <div class="place">${esc(p.place)}</div>
  <div class="tags"><span class="tag">🏠 ${items.length} houses</span></div>
  <div class="plist">${sorted.map((x) => `<div class="prow" onclick="__fmEdit('${x.id}')">
    <div class="pav" style="background:${houseColor(x)}">${initial(x.friend)}</div>
    <div class="pm"><b>${esc(x.friend)}</b><small>${x.kind && x.kind !== "home" ? KIND_LABEL[x.kind] + " · " : ""}${RES_LABEL[x.residence] || ""}${x.notes ? " · " + esc(x.notes) : ""}</small></div>
    <svg class="go" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>
  </div>`).join("")}</div>
  <button class="addbtn" onclick="__fmAddCity('${p.id}')">＋ Add another house here</button></div>`;
}

export default function FriendMap() {
  const [places, setPlaces] = useState(() => loadPlaces());
  const [vis, setVis] = useState(() => loadVis());
  const [view, setView] = useState("map");
  const [listMode, setListMode] = useState("house");
  const [sheet, setSheet] = useState(null); // null | 'add' | 'settings'
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [legendOpen, setLegendOpen] = useState(true);
  const [toast, setToast] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [locResults, setLocResults] = useState(null);

  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const placesRef = useRef(places);
  const fileRef = useRef(null);
  const toastTimer = useRef(null);
  const locTyped = useRef(false); // only geocode when the user typed, not when we prefill

  placesRef.current = places;

  /* ── map init ── */
  useEffect(() => {
    const map = new maplibregl.Map({
      container: mapEl.current,
      style: MAP_STYLE,
      center: [5, 44], zoom: 3.4,
      attributionControl: { compact: true },
    });
    map.touchPitch.disable();
    mapRef.current = map;
    const pl = placesRef.current;
    if (pl.length) {
      const b = new maplibregl.LngLatBounds();
      pl.forEach((p) => b.extend([p.lng, p.lat]));
      map.fitBounds(b, { padding: 90, maxZoom: 6, duration: 0 });
    }
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  /* ── persist ── */
  useEffect(() => { savePlaces(places); }, [places]);
  useEffect(() => { saveVis(vis); }, [vis]);

  /* ── popup buttons live outside React — bridge via window ── */
  useEffect(() => {
    window.__fmEdit = (id) => openEdit(id);
    window.__fmAddCity = (id) => addToCity(id);
  });

  /* ── markers ── */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    Object.values(markersRef.current).forEach((m) => m.remove());
    markersRef.current = {};
    const groups = {}, hgroups = {};
    for (const p of places) {
      if (!visibleOnMap(p, vis)) continue;
      if (p.type === "visit") (groups[groupKey(p)] = groups[groupKey(p)] || []).push(p);
      else (hgroups[cityKey(p)] = hgroups[cityKey(p)] || []).push(p);
    }
    for (const key in hgroups) {
      const items = hgroups[key];
      const el = document.createElement("div");
      el.className = "pin";
      if (items.length > 1) {
        const best = Math.max(...items.map((x) => x.stay || 1)); // group pin shows the best chance in that city
        el.innerHTML = HOUSE_SVG(tier(best).color) + `<span class="cnt">${items.length}</span>`;
        el.title = `${items.length} houses in ${(items[0].place || "").split(",")[0]}`;
        const lat = items.reduce((s, x) => s + x.lat, 0) / items.length;
        const lng = items.reduce((s, x) => s + x.lng, 0) / items.length;
        const popup = new maplibregl.Popup({ offset: 20, closeButton: true }).setHTML(houseGroupPopupHTML(items));
        const m = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([lng, lat]).setPopup(popup).addTo(map);
        items.forEach((x) => (markersRef.current[x.id] = m));
      } else {
        const p = items[0];
        el.innerHTML = PIN_SVG(p.kind, houseColor(p));
        el.title = p.friend;
        const popup = new maplibregl.Popup({ offset: 20, closeButton: true }).setHTML(popupHTML(p));
        markersRef.current[p.id] = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([p.lng, p.lat]).setPopup(popup).addTo(map);
      }
    }
    for (const key in groups) {
      const items = groups[key], c = cat(items[0].category);
      const el = document.createElement("div");
      if (c.k === "local") { // person-shaped pin, not a square
        el.className = "pin";
        el.innerHTML = PERSON_PIN_SVG(c.color) + (items.length > 1 ? `<span class="cnt">${items.length}</span>` : "");
      } else {
        el.className = "sq";
        el.style.background = c.color;
        el.innerHTML = c.icon + (items.length > 1 ? `<span class="cnt">${items.length}</span>` : "");
      }
      el.title = items.length > 1 ? `${items.length} in ${(items[0].place || "").split(",")[0]}` : items[0].friend;
      const lat = items.reduce((s, x) => s + x.lat, 0) / items.length;
      const lng = items.reduce((s, x) => s + x.lng, 0) / items.length;
      const popup = new maplibregl.Popup({ offset: 20, closeButton: true })
        .setHTML(items.length > 1 ? groupPopupHTML(items) : popupHTML(items[0]));
      const m = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([lng, lat]).setPopup(popup).addTo(map);
      items.forEach((x) => (markersRef.current[x.id] = m));
    }
  }, [places, vis]);

  /* ── toast ── */
  function showToast(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  }

  /* ── top search (debounced) ── */
  useEffect(() => {
    const q = searchQ.trim();
    if (q.length < 3) { setSearchResults(null); return; }
    const t = setTimeout(async () => setSearchResults(await geocode(q)), 450);
    return () => clearTimeout(t);
  }, [searchQ]);

  /* ── sheet location search (debounced) ── */
  useEffect(() => {
    if (!locTyped.current) return;
    const q = (form.locQ || "").trim();
    if (q.length < 3) { setLocResults(null); return; }
    const t = setTimeout(async () => setLocResults(await geocode(q)), 450);
    return () => clearTimeout(t);
  }, [form.locQ]);

  /* ── form actions ── */
  function openAdd() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, locQ: "" });
    setLocResults(null);
    locTyped.current = false;
    setSheet("add");
  }
  function openEdit(id) {
    const p = placesRef.current.find((x) => x.id === id);
    if (!p) return;
    setEditingId(id);
    locTyped.current = false;
    setLocResults(null);
    setForm({
      type: p.type || "house", category: p.category || "meeting", kind: p.kind || "home",
      greySub: p.residence === "parents" ? "parents" : "secondary", greyLik: p.greyLik || 2,
      stay: p.stay || 2, lat: p.lat, lng: p.lng, place: p.place, country: p.country,
      name: p.friend, notes: p.notes || "", locQ: p.place,
    });
    setSheet("add");
  }
  function addToCity(id) {
    const src = placesRef.current.find((x) => x.id === id);
    if (!src) return;
    setEditingId(null);
    locTyped.current = false;
    setLocResults(null);
    setForm({
      ...EMPTY_FORM,
      type: src.type === "visit" ? "visit" : "house",
      category: src.type === "visit" ? src.category || "meeting" : "meeting",
      lat: src.lat, lng: src.lng, place: src.place, country: src.country, locQ: src.place,
    });
    setSheet("add");
  }
  const canSave = (form.name || "").trim() && form.lat != null;

  function save() {
    const base = {
      id: editingId || "p" + Date.now() + Math.random().toString(36).slice(2, 6),
      type: form.type, friend: form.name.trim(), place: form.place, country: form.country,
      lat: form.lat, lng: form.lng, notes: (form.notes || "").trim(),
    };
    const rec = form.type === "visit"
      ? { ...base, category: form.category }
      : { ...base, residence: form.stay === 1 ? form.greySub : "primary", kind: form.kind, stay: form.stay || 2, greyLik: form.greyLik || 2 };
    setPlaces((ps) => (editingId ? ps.map((p) => (p.id === editingId ? rec : p)) : [...ps, rec]));
    setSheet(null);
    showToast(editingId ? "Updated ✓" : `${rec.friend} added ✓`);
    if (!editingId) mapRef.current?.flyTo({ center: [rec.lng, rec.lat], zoom: 8, duration: 1600, essential: true });
  }
  function remove() {
    setPlaces((ps) => ps.filter((p) => p.id !== editingId));
    setSheet(null);
    showToast("Deleted");
  }

  function flyToPlace(id) {
    const p = places.find((x) => x.id === id);
    if (!p) return;
    if (!visibleOnMap(p, vis)) setVis((v) => ({ ...v, [p.type === "visit" ? p.category : "h" + p.stay]: true }));
    setView("map");
    mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 10, duration: 1600, essential: true });
    setTimeout(() => {
      const m = markersRef.current[p.id];
      if (m && !m.getPopup().isOpen()) m.togglePopup();
    }, 1700);
  }

  /* ── export / import ── */
  function exportBackup() {
    const blob = new Blob([JSON.stringify(places, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "friendmap-backup.json";
    a.click();
  }
  function importBackup(e) {
    const f = e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result);
        if (Array.isArray(d)) {
          setPlaces(d.map(migrate));
          setSheet(null);
          showToast("Backup restored ✓");
        }
      } catch (err) { showToast("Couldn't read that file"); }
    };
    rd.readAsText(f);
    e.target.value = "";
  }

  /* ── derived for stats ── */
  const houses = places.filter((p) => p.type !== "visit");
  const visits = places.filter((p) => p.type === "visit");
  const countries = {};
  for (const p of places) countries[p.country || "—"] = (countries[p.country || "—"] || 0) + 1;
  const tierCounts = TIERS.map((t) => ({ t, n: houses.filter((p) => p.stay === t.v).length })).filter((x) => x.n);
  const catCounts = CATS.map((c) => ({ c, n: visits.filter((p) => p.category === c.k).length })).filter((x) => x.n);

  const visitOrder = { meeting: 0, know: 1, local: 2, work: 3 };
  const visitList = visits.slice().sort((a, b) =>
    visitOrder[a.category] - visitOrder[b.category] || cityKey(a).localeCompare(cityKey(b)) || a.friend.localeCompare(b.friend));
  const houseList = houses.slice().sort((a, b) => b.stay - a.stay || a.friend.localeCompare(b.friend));

  /* ─────────────────────────── render ─────────────────────────── */
  return (
    <>
      <div id="map" ref={mapEl} />

      {/* top bar */}
      <div id="topbar">
        <div id="searchwrap">
          <div id="searchbar" className="glass">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>
            <input id="search" type="text" placeholder="Search city or country" autoComplete="off"
              value={searchQ} onChange={(e) => setSearchQ(e.target.value)} />
          </div>
          {searchResults && (
            <div id="searchresults" className="glass">
              {searchResults.length ? searchResults.map((r, i) => (
                <div className="sresult" key={i} onClick={() => {
                  setSearchResults(null); setSearchQ(r.name || "");
                  mapRef.current?.flyTo({ center: [+r.lon, +r.lat], zoom: r.type === "country" ? 4.5 : 9, duration: 1800, essential: true });
                }}>
                  <span className="pinIcon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" /></svg></span>
                  <div>{r.name || niceName(r)}<small>{r.display_name.split(",").slice(1, 4).join(",").trim()}</small></div>
                </div>
              )) : <div className="sresult">No results</div>}
            </div>
          )}
        </div>
        <div id="settingsBtn" className="glass" title="Settings" onClick={() => setSheet("settings")}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.09a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z" /></svg>
        </div>
      </div>

      {/* legend */}
      {view === "map" && (
        <div id="legend" className={`glass${legendOpen ? "" : " collapsed"}`}>
          <h4 onClick={() => setLegendOpen((o) => !o)}>
            Map key <svg className="chev" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
          </h4>
          <div className="legendRows">
            <div className="lsec">🏠 Chance of staying</div>
            {TIERS.map((t) => (
              <div key={t.v} className={`lrow${vis["h" + t.v] ? "" : " off"}`}
                onClick={() => setVis((v) => ({ ...v, ["h" + t.v]: !v["h" + t.v] }))}>
                <span className="dot" style={{ background: t.color }} />{t.label}<span className="tick">✓</span>
              </div>
            ))}
            <div className="lsec">◼ To visit</div>
            {CATS.map((c) => (
              <div key={c.k} className={`lrow${vis[c.k] ? "" : " off"}`}
                onClick={() => setVis((v) => ({ ...v, [c.k]: !v[c.k] }))}>
                <span className={`dot${c.k === "local" ? "" : " square"}`} style={{ background: c.color }} />{c.short}<span className="tick">✓</span>
              </div>
            ))}
            <div className="lsec">Pin symbols</div>
            <div style={{ fontSize: 11, color: "var(--ink2)", padding: "2px 0 1px" }}>🏠 home · 🎓 university · 💼 work</div>
          </div>
        </div>
      )}

      {!places.length && view === "map" && (
        <div id="hint">Tap <b>+</b> to add your first friend&apos;s place</div>
      )}
      {view === "map" && <button id="fab" title="Add a friend's place" onClick={openAdd}>+</button>}

      {/* tab bar */}
      <div id="tabbar" className="glass">
        <button className={`tab${view === "map" ? " active" : ""}`} onClick={() => setView("map")}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" /><circle cx="12" cy="10" r="2.6" /></svg>Map
        </button>
        <button className={`tab${view === "list" ? " active" : ""}`} onClick={() => setView("list")}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M16 3.1a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.85M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /></svg>Friends
        </button>
        <button className={`tab${view === "stats" ? " active" : ""}`} onClick={() => setView("stats")}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 20V10M12 20V4M6 20v-6" /></svg>Stats
        </button>
      </div>

      {/* list panel */}
      {view === "list" && (
        <div className="panel">
          <h2>Your places</h2>
          <div className="seg" style={{ marginBottom: 14, flex: "none" }}>
            <button className={listMode === "house" ? "on" : ""} onClick={() => setListMode("house")}>🏠 Friends&apos; houses</button>
            <button className={listMode === "visit" ? "on" : ""} onClick={() => setListMode("visit")}>🟥 To visit</button>
          </div>
          {listMode === "house" ? (
            houseList.length ? houseList.map((p) => {
              const t = tier(p.stay), hc = houseColor(p);
              const kicon = p.kind === "uni" ? "🎓 " : p.kind === "work" ? "💼 " : "";
              return (
                <div className="fcard" key={p.id} style={{ borderLeftColor: hc }} onClick={() => flyToPlace(p.id)}>
                  <div className="avatar" style={{ background: avColor(p.friend) }}>{initial(p.friend)}</div>
                  <div className="fmeta"><b>{p.friend}</b><span>{kicon}{p.place} · {RES_LABEL[p.residence]}</span></div>
                  <span className="badge" style={{ background: hc }}>{t.label}</span>
                </div>
              );
            }) : <div className="emptystate"><div className="big">🏠</div>No houses yet.<br />Tap <b>+</b> on the map to add a friend&apos;s house.</div>
          ) : (
            visitList.length ? visitList.map((p) => {
              const c = cat(p.category);
              return (
                <div className="fcard" key={p.id} style={{ borderLeftColor: c.color }} onClick={() => flyToPlace(p.id)}>
                  <div className="avatar" style={{ background: c.color, borderRadius: 12 }}
                    dangerouslySetInnerHTML={{ __html: c.icon.replace("<svg", '<svg width="20" height="20"') }} />
                  <div className="fmeta"><b>{p.friend}</b><span>{p.place}{p.notes ? " · " + p.notes : ""}</span></div>
                  <span className="badge" style={{ background: c.color }}>{c.short}</span>
                </div>
              );
            }) : <div className="emptystate"><div className="big">🟥</div>No must-visit places yet.<br />Tap <b>+</b> on the map and choose <b>Place to visit</b>.</div>
          )}
        </div>
      )}

      {/* stats panel */}
      {view === "stats" && (
        <div className="panel">
          <h2>Your network</h2>
          {!places.length ? (
            <div className="emptystate"><div className="big">📊</div>Stats appear once you&apos;ve added places.</div>
          ) : (
            <div>
              <div className="statgrid">
                <div className="stat"><b>{new Set(houses.map((p) => p.friend.toLowerCase())).size}</b><span>Friends</span></div>
                <div className="stat"><b>{houses.length}</b><span>Houses</span></div>
                <div className="stat"><b>{Object.keys(countries).length}</b><span>Countries</span></div>
              </div>
              {tierCounts.length > 0 && <>
                <div className="sectionTitle">Chance of staying</div>
                <div className="likbar">{tierCounts.map((x) => <div key={x.t.v} style={{ flex: x.n, background: x.t.color }} title={x.t.label} />)}</div>
                {tierCounts.map((x) => (
                  <div key={x.t.v} className="lrow" style={{ fontSize: 14, padding: "4px 2px", cursor: "default" }}>
                    <span className="dot" style={{ background: x.t.color }} />{x.t.label} — <b style={{ marginLeft: "auto" }}>{x.n}</b>
                  </div>
                ))}
              </>}
              {catCounts.length > 0 && <>
                <div className="sectionTitle">To visit ({visits.length})</div>
                {catCounts.map((x) => (
                  <div key={x.c.k} className="lrow" style={{ fontSize: 14, padding: "4px 2px", cursor: "default" }}>
                    <span className="dot square" style={{ background: x.c.color }} />{x.c.label} — <b style={{ marginLeft: "auto" }}>{x.n}</b>
                  </div>
                ))}
              </>}
              <div className="sectionTitle">Countries</div>
              {Object.entries(countries).sort((a, b) => b[1] - a[1]).map(([c, n]) => (
                <div key={c} className="countryrow">{c}<span>{n} place{n > 1 ? "s" : ""}</span></div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* scrim */}
      <div id="scrim" className={sheet ? "show" : ""} onClick={() => setSheet(null)} />

      {/* add / edit sheet */}
      <div className={`sheet${sheet === "add" ? " show" : ""}`}>
        <div className="grabber" />
        <div className="sheetHead">
          <button className="hbtn" onClick={() => setSheet(null)}>Cancel</button>
          <h3>{editingId ? "Edit place" : form.lat != null && !locTyped.current && form.place ? `Add in ${form.place.split(",")[0].trim()}` : "Add a place"}</h3>
          <button className="hbtn bold" disabled={!canSave} onClick={save}>Save</button>
        </div>
        <div className="sheetBody">
          <div className="flabel">What are you adding?</div>
          <div className="seg">
            <button className={form.type === "house" ? "on" : ""} onClick={() => setForm((f) => ({ ...f, type: "house" }))}>🏠 Friend&apos;s house</button>
            <button className={form.type === "visit" ? "on" : ""} onClick={() => setForm((f) => ({ ...f, type: "visit" }))}>🟥 Place to visit</button>
          </div>

          <div className="flabel">{form.type === "visit" ? "What / who is it?" : "Friend's name"}</div>
          <input className="finput" type="text" autoComplete="off"
            placeholder={form.type === "visit" ? "e.g. Meet Laura, HQ office, visit vineyard" : "e.g. Sofia"}
            value={form.name || ""} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />

          <div className="flabel">{form.type === "visit" ? "Where is it?" : "Where is the house?"}</div>
          <input className="finput" type="text" autoComplete="off" placeholder="Search a city, town or address"
            value={form.locQ || ""}
            onChange={(e) => { locTyped.current = true; setForm((f) => ({ ...f, locQ: e.target.value, lat: null, lng: null })); }} />
          {locResults && (
            <div id="locresults">
              {locResults.length ? locResults.map((r, i) => (
                <div className="sresult" key={i} onClick={() => {
                  locTyped.current = false;
                  setLocResults(null);
                  setForm((f) => ({ ...f, lat: +r.lat, lng: +r.lon, place: niceName(r), country: (r.address && r.address.country) || "", locQ: niceName(r) }));
                }}>
                  <span className="pinIcon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" /></svg></span>
                  <div>{r.name || niceName(r)}<small>{r.display_name}</small></div>
                </div>
              )) : <div className="sresult">No results — try the nearest city</div>}
            </div>
          )}
          {form.lat != null && <div id="locpicked">📍 {form.place}</div>}

          {form.type === "visit" ? (
            <>
              <div className="flabel">Why do you need to go?</div>
              <div className="seg">
                {[["meeting", "Visit"], ["know", "Know"], ["local", "Local"], ["work", "Work contact"]].map(([k, label]) => (
                  <button key={k} className={form.category === k ? "on" : ""} onClick={() => setForm((f) => ({ ...f, category: k }))}>{label}</button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="flabel">What kind of place?</div>
              <div className="seg">
                {[["home", "🏠 Home"], ["uni", "🎓 University"], ["work", "💼 Work"]].map(([k, label]) => (
                  <button key={k} className={form.kind === k ? "on" : ""} onClick={() => setForm((f) => ({ ...f, kind: k }))}>{label}</button>
                ))}
              </div>
              <div className="flabel">Chance you could stay — your call</div>
              <div className="likrow">
                {TIERS.slice().reverse().map((t) => (
                  <div key={t.v} className={`lik${form.stay === t.v ? " on" : ""}`}
                    style={{ borderColor: form.stay === t.v ? t.color : "transparent" }}
                    onClick={() => setForm((f) => ({ ...f, stay: t.v }))}>
                    <div className="ldot" style={{ background: t.color }} /><b>{t.label}</b>
                  </div>
                ))}
              </div>
              {form.stay === 1 && (
                <>
                  <div className="flabel">Grey house — which is it?</div>
                  <div className="seg">
                    <button className={form.greySub === "secondary" ? "on" : ""} onClick={() => setForm((f) => ({ ...f, greySub: "secondary" }))}>Second / holiday home</button>
                    <button className={form.greySub === "parents" ? "on" : ""} onClick={() => setForm((f) => ({ ...f, greySub: "parents" }))}>Parents&apos; home</button>
                  </div>
                  {form.greySub !== "parents" && (
                    <>
                      <div className="flabel">How likely could you stay?</div>
                      <div className="likrow">
                        {GREYS.slice().reverse().map((g) => (
                          <div key={g.v} className={`lik${form.greyLik === g.v ? " on" : ""}`}
                            style={{ borderColor: form.greyLik === g.v ? g.color : "transparent" }}
                            onClick={() => setForm((f) => ({ ...f, greyLik: g.v }))}>
                            <div className="ldot" style={{ background: g.color }} /><b>{g.label}</b>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          )}

          <div className="flabel">Notes (optional)</div>
          <textarea className="finput" placeholder="Spare room, offered before, best season to visit…"
            value={form.notes || ""} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
          {editingId && <button className="danger" onClick={remove}>Delete this place</button>}
        </div>
      </div>

      {/* settings sheet */}
      <div className={`sheet${sheet === "settings" ? " show" : ""}`}>
        <div className="grabber" />
        <div className="sheetHead">
          <button className="hbtn" onClick={() => setSheet(null)}>Close</button>
          <h3>Settings</h3><span style={{ width: 48 }} />
        </div>
        <div className="sheetBody">
          <div className="flabel">Your data</div>
          <button className="rowbtn" onClick={exportBackup}>Export backup <span>JSON file</span></button>
          <button className="rowbtn" onClick={() => fileRef.current?.click()}>Import backup <span>restore</span></button>
          <input type="file" ref={fileRef} accept=".json" style={{ display: "none" }} onChange={importBackup} />
          <div className="flabel">About</div>
          <div style={{ fontSize: 13.5, color: "var(--ink2)", lineHeight: 1.5, padding: "2px 4px" }}>
            FriendMap keeps everything on this device — nothing is uploaded anywhere. Pin colours show how likely it is you could stay at each place. Add it to your home screen for the full app feel.
          </div>
        </div>
      </div>

      {/* toast */}
      <div id="toast" className={toast ? "show" : ""}>{toast}</div>
    </>
  );
}
