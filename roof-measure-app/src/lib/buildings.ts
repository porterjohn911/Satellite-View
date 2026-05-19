import type { LatLng } from '../types';
import { footprintAreaSqM } from './geometry';

// Pulls building footprints from OpenStreetMap via the Overpass API.
// Free, no API key, CORS-friendly. Coverage is excellent for commercial
// buildings and major institutions; spottier for residential subdivisions.
// When OSM has no footprint, the caller falls back to manual tracing.
//
// Overpass docs: https://wiki.openstreetmap.org/wiki/Overpass_API

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

type OverpassNode = { lat: number; lon: number };
type OverpassWay = {
  type: 'way';
  id: number;
  tags?: Record<string, string>;
  geometry?: OverpassNode[];
};
type OverpassResponse = { elements: OverpassWay[] };

export type BuildingResult = {
  vertices: LatLng[];
  tags: Record<string, string>;
  source: 'osm';
  osmId: number;
};

// Find a building footprint at (or very near) the given point.
// Tries `out:json` ways first; relations (multipolygons with holes) are
// rare for residential roofs and skipped here for simplicity.
export async function fetchBuildingAtPoint(
  lat: number,
  lng: number,
  radiusMeters = 30,
): Promise<BuildingResult | null> {
  const query =
    `[out:json][timeout:15];` +
    `way["building"](around:${radiusMeters},${lat},${lng});` +
    `out geom tags;`;

  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    body: query,
    headers: { 'Content-Type': 'text/plain' },
  });
  if (!res.ok) throw new Error(`Overpass error: ${res.status}`);

  const data = (await res.json()) as OverpassResponse;
  const candidates = (data.elements || [])
    .filter((e) => e.type === 'way' && Array.isArray(e.geometry) && e.geometry.length >= 3)
    .map((w) => ({
      id: w.id,
      tags: w.tags ?? {},
      ring: dropClosingPoint(w.geometry!.map((p) => ({ lat: p.lat, lng: p.lon }))),
    }));

  if (!candidates.length) return null;

  // Prefer a building whose polygon actually contains the point; if none,
  // take the closest candidate by smallest area (proxy for "the building
  // I'm closest to" when the click landed in an overhang or yard).
  const here: LatLng = { lat, lng };
  const containing = candidates.filter((c) => pointInRing(here, c.ring));
  const chosen = (containing.length ? containing : candidates)
    .map((c) => ({ ...c, area: footprintAreaSqM(c.ring) }))
    .sort((a, b) => a.area - b.area)[0];

  return {
    vertices: chosen.ring,
    tags: chosen.tags,
    source: 'osm',
    osmId: chosen.id,
  };
}

// OSM closes its rings by repeating the first point at the end. Our model
// does not, so strip the trailing duplicate.
function dropClosingPoint(ring: LatLng[]): LatLng[] {
  if (ring.length < 2) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first.lat === last.lat && first.lng === last.lng ? ring.slice(0, -1) : ring;
}

// Ray-cast point-in-polygon. Treats lat/lng as planar — accurate enough at
// building scale.
function pointInRing(p: LatLng, ring: LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].lng;
    const yi = ring[i].lat;
    const xj = ring[j].lng;
    const yj = ring[j].lat;
    const intersect =
      yi > p.lat !== yj > p.lat &&
      p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
