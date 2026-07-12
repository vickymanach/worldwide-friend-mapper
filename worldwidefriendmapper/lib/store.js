/* ── localStorage persistence + migration ── */
import { TIERS, CATS } from "./constants";

const DATA_KEY = "friendmap_v1";
const VIS_KEY = "friendmap_vis";

export function migrate(p) {
  p = { type: "house", ...p }; // v1 records had no type
  if (p.type === "visit") {
    if (p.category === "travel") p.category = "meeting"; // travel category removed in v7
  }
  if (p.type !== "visit") {
    if (!p.kind) p.kind = "home";
    if (p.residence == null) p.residence = "primary";
    // old 5-tier likelihood → new 3-tier stay: second/holiday/parents' → grey; 4-5 → green; else yellow
    if (p.stay == null || ![1, 2, 3].includes(p.stay))
      p.stay = p.residence !== "primary" ? 1 : (p.likelihood || 3) >= 4 ? 3 : 2;
    if (p.residence !== "primary") p.stay = 1; // grey always wins for non-primary houses
    if (p.greyLik == null) p.greyLik = 2;
  }
  return p;
}

export function loadPlaces() {
  try {
    const s = localStorage.getItem(DATA_KEY);
    return (s ? JSON.parse(s) : []).map(migrate);
  } catch (e) {
    return [];
  }
}
export function savePlaces(d) {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(d));
  } catch (e) {}
}

export const VIS_KEYS = [...TIERS.map((t) => "h" + t.v), ...CATS.map((c) => c.k)];

export function loadVis() {
  let vis = {};
  try {
    vis = JSON.parse(localStorage.getItem(VIS_KEY) || "{}");
  } catch (e) {}
  if (vis.h4 !== undefined || vis.h5 !== undefined || vis.meeting === undefined) vis = {}; // stale pre-v4 layer state
  VIS_KEYS.forEach((k) => {
    if (typeof vis[k] !== "boolean") vis[k] = true;
  });
  return vis;
}
export function saveVis(vis) {
  try {
    localStorage.setItem(VIS_KEY, JSON.stringify(vis));
  } catch (e) {}
}
