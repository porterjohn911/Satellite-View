import type { LatLng } from '../types';
import { footprintAreaSqM } from './geometry';

// ---------------------------------------------------------------------------
// Building footprint lookup.
//
// US residential addresses are not well-covered by OpenStreetMap, so the
// primary source is FEMA / Oak Ridge National Lab's **USA Structures**
// feature service: ~125M US buildings extracted from imagery + LiDAR,
// includes residential subdivisions, free, no API key, CORS-enabled.
//
//   Service:    https://services2.arcgis.com/FiaPA4ga0iQKduv3/ArcGIS/rest/services/USA_Structures_View/FeatureServer/0
//   Data card:  https://gis-fema.hub.arcgis.com/datasets/usa-structures
//
// OpenStreetMap (via Overpass) is queried as a fallback. OSM has worldwide
// coverage and often higher-quality manual traces for commercial buildings,
// but is missing most US residential.
// ---------------------------------------------------------------------------

export type BuildingSource = 'usa-structures' | 'osm';

export type BuildingResult = {
  vertices: LatLng[];
  tags: Record<string, string>;
  source: BuildingSource;
};

const USA_STRUCTURES_URL =
  'https://services2.arcgis.com/FiaPA4ga0iQKduv3/ArcGIS/rest/services/USA_Structures_View/FeatureServer/0/query';
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

// Try USA Structures first (best US residential coverage), then OSM.
export async function fetchBuildingAtPoint(
  lat: number,
  lng: number,
  radiusMeters = 50,
): Promise<BuildingResult | null> {
  try {
    const usa = await fetchUsaStructureAtPoint(lat, lng, radiusMeters);
    if (usa) return usa;
  } catch (err) {
    console.warn('USA Structures lookup failed, falling back to OSM', err);
  }

  try {
    return await fetchOsmBuildingAtPoint(lat, lng, radiusMeters);
  } catch (err) {
    console.warn('OSM Overpass lookup also failed', err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// USA Structures (FEMA / ORNL hosted ArcGIS feature service)
// ---------------------------------------------------------------------------

type GeoJsonPolygon = { type: 'Polygon'; coordinates: number[][][] };
type GeoJsonMultiPolygon = { type: 'MultiPolygon'; coordinates: number[][][][] };
type GeoJsonFeature = {
  properties: Record<string, unknown>;
  geometry: GeoJsonPolygon | GeoJsonMultiPolygon;
};

async function fetchUsaStructureAtPoint(
  lat: number,
  lng: number,
  radiusMeters: number,
): Promise<BuildingResult | null> {
  const geometry = JSON.stringify({
    x: lng,
    y: lat,
    spatialReference: { wkid: 4326 },
  });
  const params = new URLSearchParams({
    where: '1=1',
    geometry,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    outSR: '4326',
    distance: radiusMeters.toString(),
    units: 'esriSRUnit_Meter',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'OBJECTID,OCC_CLS,PRIM_OCC,SEC_OCC,HEIGHT,SQMETERS,PROD_DATE',
    returnGeometry: 'true',
    f: 'geojson',
  });

  const res = await fetch(`${USA_STRUCTURES_URL}?${params.toString()}`);
  if (!res.ok) throw new Error(`USA Structures error: ${res.status}`);
  const data = (await res.json()) as { features?: GeoJsonFeature[] };

  const candidates = (data.features ?? [])
    .map((f) => {
      const ring = extractFirstRing(f.geometry);
      if (!ring) return null;
      return { ring, props: f.properties };
    })
    .filter((c): c is { ring: LatLng[]; props: Record<string, unknown> } => !!c);

  if (!candidates.length) return null;

  const chosen = pickBest(candidates, { lat, lng });

  const tags: Record<string, string> = {};
  const occ = stringOrNull(chosen.props.OCC_CLS);
  const prim = stringOrNull(chosen.props.PRIM_OCC);
  const sec = stringOrNull(chosen.props.SEC_OCC);
  const height = numberOrNull(chosen.props.HEIGHT);
  const sqm = numberOrNull(chosen.props.SQMETERS);
  if (occ) tags.occupancy_class = occ;
  if (prim) tags.primary_occupancy = prim;
  if (sec) tags.secondary_occupancy = sec;
  if (height !== null) tags.height_m = height.toFixed(1);
  if (sqm !== null) tags.footprint_sqm = sqm.toFixed(0);

  return { vertices: chosen.ring, tags, source: 'usa-structures' };
}

function extractFirstRing(geom: GeoJsonPolygon | GeoJsonMultiPolygon): LatLng[] | null {
  const ringCoords =
    geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0]?.[0];
  if (!ringCoords || ringCoords.length < 3) return null;
  const ring = ringCoords.map(([lng, latVal]) => ({ lat: latVal, lng }));
  return dropClosingPoint(ring);
}

// ---------------------------------------------------------------------------
// OpenStreetMap (Overpass) — fallback
// ---------------------------------------------------------------------------

type OverpassNode = { lat: number; lon: number };
type OverpassWay = {
  type: 'way';
  id: number;
  tags?: Record<string, string>;
  geometry?: OverpassNode[];
};
type OverpassResponse = { elements: OverpassWay[] };

async function fetchOsmBuildingAtPoint(
  lat: number,
  lng: number,
  radiusMeters: number,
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

  const candidates = (data.elements ?? [])
    .filter((e) => e.type === 'way' && Array.isArray(e.geometry) && e.geometry.length >= 3)
    .map((w) => ({
      ring: dropClosingPoint(w.geometry!.map((p) => ({ lat: p.lat, lng: p.lon }))),
      props: w.tags ?? {},
    }));

  if (!candidates.length) return null;

  const chosen = pickBest(candidates, { lat, lng });
  return {
    vertices: chosen.ring,
    tags: chosen.props as Record<string, string>,
    source: 'osm',
  };
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

type Candidate = { ring: LatLng[]; props: Record<string, unknown> };

function pickBest(candidates: Candidate[], here: LatLng): Candidate {
  // Prefer a footprint that contains the query point; otherwise pick the
  // smallest by area (proxy for "the building I'm closest to" when the
  // click/geocode landed in an overhang, driveway, or yard).
  const containing = candidates.filter((c) => pointInRing(here, c.ring));
  const pool = containing.length ? containing : candidates;
  return pool
    .map((c) => ({ c, area: footprintAreaSqM(c.ring) }))
    .sort((a, b) => a.area - b.area)[0].c;
}

function dropClosingPoint(ring: LatLng[]): LatLng[] {
  if (ring.length < 2) return ring;
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first.lat === last.lat && first.lng === last.lng ? ring.slice(0, -1) : ring;
}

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

function stringOrNull(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v : null;
}
function numberOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
