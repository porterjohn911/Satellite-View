# Instructions for Claude Code

This is **RoofTrace** — a roof measurement tool for a contractor's personal/business use. The owner is vibe-coding with AI assistance. Keep the codebase readable, the data model honest, and the user experience tuned for someone tapping on a phone screen at a job site in sunlight.

## Read this before making changes

1. **Read `src/types/index.ts` first.** It's the data model. Everything else flows from it. If you add a new feature that needs new state, update types first.
2. **Read `src/lib/geometry.ts`.** Don't rewrite the math without understanding it. Pitch math, edge multipliers, and the shoelace formula are all here.
3. **State is centralized in `src/lib/store.ts`** (Zustand). Avoid passing state through props more than one level deep — prefer reading from the store.
4. **Persistence is `localStorage` only right now.** When you add cloud sync, write the cloud adapter alongside the existing localStorage adapter and let users opt in.

## Design principles

- **Field-tool aesthetic.** High contrast, monospace display font (JetBrains Mono), warm amber/rust accents on near-black. Don't drift toward consumer SaaS pastels.
- **Tap targets are large.** Never make a tap target smaller than ~36px on mobile.
- **No purple gradients. No glassmorphism. No emoji icons.** This is a tool, not a toy.
- **Numbers are the hero.** Measurement values use the display font and amber color so they pop.

## Common tasks and where to do them

| Task | Files to touch |
| --- | --- |
| Change the aerial imagery provider | `src/components/MapView.tsx` (AERIAL_URL constant) |
| Add a new edge type (e.g. "step flashing") | `src/types/index.ts`, `src/lib/geometry.ts` (edgeMultiplier), `src/components/FacetPanel.tsx` (EDGE_TYPES) |
| Add materials calculator | New file `src/lib/materials.ts` + new component `src/components/MaterialsPanel.tsx` |
| Add PDF export | Install `jspdf` + `jspdf-autotable`, create `src/lib/pdfExport.ts`, call from `DiagramView.tsx` |
| Add cloud sync | New `src/lib/cloudStorage.ts`, refactor `src/lib/store.ts` to call both adapters |

## AI-assisted tracing (the big upcoming feature)

The plan: integrate Meta's **Segment Anything Model (SAM)**. Two ways to do it:

**Option A — Browser-side (ONNX).** Use `@huggingface/transformers` or onnxruntime-web to run SAM in the browser. Pros: no backend. Cons: ~100MB model download, slow on phones.

**Option B — Tiny Python backend.** FastAPI service running SAM via `segment-anything` package on a small GPU. Frontend sends the current map tile image + the user's click coordinate, backend returns a polygon mask, frontend converts mask outline to lat/lng vertices via the map's projection.

Option B is more practical. Suggest hosting on Modal or RunPod for cheap GPU.

The integration point in the frontend: a new "AI Trace" button in `FacetPanel.tsx` that, when active, captures the next map click, sends `{imageUrl, clickX, clickY, bounds}` to the backend, receives polygon vertices in lat/lng, and creates a facet from them. **Do not replace manual tracing** — keep both available. The user should be able to refine an AI-generated trace by dragging vertices.

## Things to keep in mind

- The Nominatim geocoder used in `src/lib/geocode.ts` is rate-limited (1 req/sec) and not suitable for production scale. Replace with Mapbox or Google when needed.
- Esri World Imagery is free but **must be attributed**. Don't strip the attribution.
- All measurements assume the user has correctly identified the pitch. There's no way to validate this without an additional data source.
- Hips and valleys are shared edges between two facets in reality. The current model expects the user to draw each one only once. A more rigorous model would treat edges as first-class shared entities — worth doing if you add automatic seaming between facets.

## Don't do these things

- Don't add a "freemium" or paywall layer. This is the owner's tool.
- Don't add analytics or telemetry without asking.
- Don't switch frameworks. This is React + Vite. If it gets slow, profile first.
- Don't introduce a UI library that ships its own design system (Material UI, Chakra, etc.). The look is bespoke on purpose. Headless component libraries like Radix are fine.
