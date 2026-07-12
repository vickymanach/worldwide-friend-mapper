/* ── FriendMap shared constants & helpers ── */

export const TIERS = [
  { v: 3, label: "Definitely / very likely", color: "#34C759" },
  { v: 2, label: "Maybe", color: "#FFCC00" },
  { v: 1, label: "Second home", color: "#8E8E93" },
];
export const tier = (v) => TIERS.find((t) => t.v === v) || TIERS[1];

/* grey shades — grade how likely you could stay at a second home */
export const GREYS = [
  { v: 3, label: "Very likely", color: "#55555A" },
  { v: 2, label: "Maybe", color: "#8E8E93" },
  { v: 1, label: "Long shot", color: "#C2C2C7" },
];
export const greyShade = (v) => GREYS.find((g) => g.v === v) || GREYS[1];
export const houseColor = (p) =>
  p.stay === 1
    ? p.residence === "parents"
      ? "#8E8E93"
      : greyShade(p.greyLik).color
    : tier(p.stay).color;

export const PERSON_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';

export const CATS = [
  { k: "meeting", label: "Visit someone important", short: "Visit someone", color: "#FF3B30", icon: PERSON_ICON },
  { k: "know", label: "Know someone from there (no need to meet)", short: "Know someone from there", color: "#8E8E93", icon: PERSON_ICON },
  { k: "local", label: "Lives there — could show me around", short: "Could show me around", color: "#AF52DE", icon: PERSON_ICON },
  { k: "work", label: "Visit someone for work (work contact)", short: "Work contact", color: "#007AFF", icon: PERSON_ICON },
];
export const cat = (k) => CATS.find((c) => c.k === k) || CATS[0];

export const HOUSE_SVG = (c) =>
  `<svg viewBox="0 0 24 24"><path d="M12 2.6 1.8 11.2h2.7V21a1 1 0 0 0 1 1h4.6v-6.2h3.8V22h4.6a1 1 0 0 0 1-1v-9.8h2.7L12 2.6z" fill="${c}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
export const CAP_SVG = (c) =>
  `<svg viewBox="0 0 24 24"><path d="M12 2.8.9 8l11.1 5.2L21 9.1V15h2V8L12 2.8z" fill="${c}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/><path d="M5 11.6v3.6c0 1.9 3.1 3.4 7 3.4s7-1.5 7-3.4v-3.6l-7 3.3-7-3.3z" fill="${c}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
export const CASE_SVG = (c) =>
  `<svg viewBox="0 0 24 24"><path d="M9 6V4.8C9 3.8 9.8 3 10.8 3h2.4c1 0 1.8.8 1.8 1.8V6h4.2C20.2 6 21 6.8 21 7.8v11.4c0 1-.8 1.8-1.8 1.8H4.8c-1 0-1.8-.8-1.8-1.8V7.8C3 6.8 3.8 6 4.8 6H9zm1.8-1.2a.6.6 0 0 0-.6.6V6h3.6V5.4a.6.6 0 0 0-.6-.6h-2.4z" fill="${c}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
export const PIN_SVG = (k, c) => (k === "uni" ? CAP_SVG(c) : k === "work" ? CASE_SVG(c) : HOUSE_SVG(c));
/* big person-shaped pin for the "lives there — could show me around" category */
export const PERSON_PIN_SVG = (c) =>
  `<svg viewBox="0 0 24 24"><path d="M12 11.5a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5zM3.8 21a8.2 8.2 0 0 1 16.4 0v.5H3.8V21z" fill="${c}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;

export const KIND_LABEL = { home: "Home", uni: "🎓 University", work: "💼 Work" };
export const RES_LABEL = { primary: "Primary home", secondary: "Second home", vacation: "Holiday home", parents: "Parents' home" };
export const AV_COLORS = ["#5856D6", "#AF52DE", "#FF2D55", "#007AFF", "#FF9500", "#32ADE6", "#A2845E"];

export const esc = (s) =>
  (s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const initial = (name) => (name || "?").trim().charAt(0).toUpperCase();
export function avColor(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AV_COLORS[h % AV_COLORS.length];
}

/* group same-category visit squares / houses that share a city */
export const cityKey = (p) => (p.place || "").split(",")[0].trim().toLowerCase();
export const groupKey = (p) => p.category + "|" + cityKey(p);

/* Nominatim helpers */
export async function geocode(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(q)}`;
  const r = await fetch(url, { headers: { "Accept-Language": "en" } });
  return r.ok ? r.json() : [];
}
export function niceName(r) {
  const a = r.address || {};
  const city = a.city || a.town || a.village || a.municipality || a.county || r.name;
  const parts = [city, a.state, a.country].filter(Boolean);
  return [...new Set(parts)].join(", ");
}

export const MAP_STYLE = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
