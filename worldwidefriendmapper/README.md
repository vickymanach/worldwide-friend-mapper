# FriendMap — Next.js

A map of your friends' houses with a colour-coded "chance of staying" ranking, plus squares for people and places to visit. This is the Next.js (JavaScript) version of the single-file FriendMap app — same look, same features, same data format.

## Run it locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Deploy it (and get it on your phone)

The easiest path is [Vercel](https://vercel.com) — it's made by the Next.js team and free for personal projects:

1. Push this folder to a GitHub repository.
2. On vercel.com, click **Add New → Project**, pick the repo, and press **Deploy** (no settings needed).
3. Open the URL it gives you on your iPhone in Safari → Share → **Add to Home Screen**. FriendMap now opens full-screen like a real app.

## Bringing your existing data over

Your places are stored in the browser's localStorage, which is tied to the address the app runs at. So the data you entered in the single-file version won't appear automatically. To move it:

1. In the old version: ⚙️ Settings → **Export backup** (downloads `friendmap-backup.json`).
2. In this version: ⚙️ Settings → **Import backup** and pick that file.

The importer runs the same migration as the app, so backups from any older version work.

## Project layout

```
app/
  layout.js        — metadata, viewport, global CSS imports
  page.js          — loads the map client-side only (no SSR)
  globals.css      — all styling (iOS-style design system)
components/
  FriendMap.jsx    — the whole app: map, markers, popups, sheets, lists, stats
lib/
  constants.js     — colour tiers, categories, pin SVGs, geocoding helpers
  store.js         — localStorage persistence + data migration
```

## Things to know

- **Map engine**: MapLibre GL (npm package) + free CARTO Voyager basemap — no API key needed.
- **Geocoding**: OpenStreetMap Nominatim (free, no key). Be gentle: it's rate-limited to ~1 request/second.
- **Marker positioning**: never set `position` on the `.pin`/`.sq` elements in CSS. MapLibre positions marker elements itself with `position:absolute` + transform; overriding it scatters every pin on the map (this bit us once — there's a warning comment in `globals.css`).
- **Privacy**: everything stays in the browser. Nothing is uploaded anywhere.
