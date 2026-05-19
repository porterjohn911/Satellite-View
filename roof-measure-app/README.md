# RoofTrace

A roof measurement tool for contractors. Trace roofs on aerial imagery, get accurate area and linear footage measurements, export diagrams.

## Live demo

Pushes to `main` deploy to GitHub Pages via `.github/workflows/deploy.yml`. Once Pages is enabled (Settings → Pages → Source: **GitHub Actions**) the live URL is:

**https://porterjohn911.github.io/Satellite-View/**

## Locating a property

Two ways to start a job:

- **Address search.** Type in the address bar and press **Locate**. Uses OpenStreetMap Nominatim.
- **Pick on map.** Pan/zoom the map to the property, press **Pick on map**, then tap. The pin is reverse-geocoded to an address.

Either way, the app then tries to **auto-trace** the roof from a building footprint at that point. You get a measured facet in one click — confirm the pitch, tag the edges, done.

### Data sources for auto-trace

The fetcher in `src/lib/buildings.ts` tries two sources in order:

1. **USA Structures** (primary) — FEMA / Oak Ridge National Lab feature service hosted on ArcGIS Online. ~125M US buildings extracted from imagery and LiDAR, including residential subdivisions. Free, no API key, CORS-enabled.
2. **OpenStreetMap** via Overpass (fallback) — worldwide coverage, often higher-quality manual traces for commercial buildings, but spotty for US residential.

If neither has a building at that point, a notice tells you to trace by hand.

### What auto-trace does and doesn't do

- ✅ Reliable for US addresses (USA Structures has ~95%+ coverage).
- ✅ Free, no API key.
- ⚠️ Returns the **building footprint**, not the true roof outline. For simple gable/hip roofs the two match closely; complex multi-facet roofs still need manual splitting into planes.
- ⚠️ Pitch defaults to 6/12 (typical US residential). There's no way to derive pitch from a 2D footprint — confirm it from a site visit or the assessor record.

### Property/assessor data — what's available

The USA Structures result includes occupancy class (residential/commercial), building height, and footprint area when available. **Full parcel/assessor data** (owner, lot size, beds/baths, year built, assessed value) requires a paid API. If you want that, [Regrid](https://regrid.com/api) covers ~150M US parcels at low per-lookup pricing. Ask Claude to wire it up; you'll need to provide an API key.

## What's working in this prototype

- ✅ Address geocoding (free, via OpenStreetMap Nominatim)
- ✅ Aerial imagery display (free Esri World Imagery + OpenStreetMap basemaps)
- ✅ Polygon drawing tools — click to add vertices, double-click to close a facet
- ✅ Multi-facet support (draw multiple roof planes per job)
- ✅ Pitch entry per facet (in X/12 notation, the standard roofing format)
- ✅ Live measurements: footprint area, true roof area (pitch-corrected), perimeter
- ✅ Edge classification — tag each edge as ridge, hip, valley, eave, or rake
- ✅ Linear footage totals by edge type (critical for material takeoffs)
- ✅ Job save/load (browser localStorage for now)
- ✅ Diagram view with labeled measurements
- ✅ Mobile-friendly responsive layout

## What's not built yet (the roadmap)

These are the natural next features to add with Claude Code:

1. **AI-assisted tracing with SAM** — let the user tap the roof and have Meta's Segment Anything Model auto-trace it
2. **PDF report export** — branded report with diagram, measurements, and materials list
3. **Materials calculator** — convert sq ft → squares of shingles, bundles, underlayment rolls, drip edge, ridge cap, etc., with waste factors
4. **Cloud sync** — Supabase/Firebase backend so jobs sync across devices
5. **Photo attachments** — let the crew add ground-level photos to a job
6. **Higher-res imagery providers** — Mapbox, Bing, or Nearmap for sharper images (paid)
7. **Pitch from photo** — use phone tilt sensor or pitch-gauge photo to capture pitch in the field
8. **Multiple buildings per job** — main house + detached garage + porch as separate structures
9. **Customer/job management** — list of past jobs, customer contact info, status tracking

## Tech stack

- **React 18 + TypeScript + Vite** — fast dev loop, easy for AI tools to work with
- **Leaflet** — battle-tested map library, works great with free imagery tiles
- **Tailwind CSS** — utility classes for fast styling
- **Zustand** — tiny state management, no boilerplate
- **No backend yet** — everything runs in the browser, jobs save to localStorage

## Getting started

```bash
npm install
npm run dev
```

Then open http://localhost:5173

## File layout — start here when extending

```
src/
├── App.tsx                    # Main app shell + screen routing
├── main.tsx                   # React entry point
├── index.css                  # Tailwind imports + global styles
├── types/
│   └── index.ts               # All TypeScript types (Job, Facet, Edge, etc.)
├── lib/
│   ├── geocode.ts             # Address → lat/lon (OpenStreetMap Nominatim)
│   ├── geometry.ts            # Area, perimeter, pitch math — read this for measurement logic
│   └── storage.ts             # Save/load jobs from localStorage
├── components/
│   ├── AddressBar.tsx         # Top bar with address search
│   ├── MapView.tsx            # Leaflet map + polygon drawing — most complex file
│   ├── FacetPanel.tsx         # Sidebar showing facets, pitch entry, edge tagging
│   ├── MeasurementSummary.tsx # Totals: area, perimeter, ridge/hip/valley/eave linear ft
│   └── DiagramView.tsx        # Print-friendly labeled diagram
```

## How the measurement math works

Read `src/lib/geometry.ts` — it's commented and small. Key formulas:

- **Footprint area** from a polygon of lat/lon points uses the Shoelace formula on the points after projecting to meters (Haversine-based local projection).
- **True roof area** = `footprint_area / cos(pitch_angle)` where `pitch_angle = atan(rise / 12)` and rise comes from the X/12 pitch entry.
- **Edge length** is the Haversine distance between two lat/lon points.

## Notes for working with Claude Code

When you ask Claude Code to extend this:

- The map and polygon-drawing logic lives in `MapView.tsx` — the most fragile file. Make small targeted changes here.
- Job data flows through Zustand (`src/lib/store.ts`). Adding a new field to a Facet means updating: the type in `types/index.ts`, the default in the store, and any component that renders it.
- For AI tracing, you'll likely want a small Python backend (FastAPI + SAM via `segment-anything` package) — keep it as a separate service the frontend calls.
- For higher-res imagery, swap the tile URL in `MapView.tsx`. Mapbox docs: https://docs.mapbox.com/api/maps/static-tiles/
