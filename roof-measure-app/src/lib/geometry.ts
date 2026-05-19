import type { LatLng, Facet, EdgeType } from '../types';

// ----- Distance & projection helpers ---------------------------------------

const EARTH_RADIUS_M = 6_371_000;
const M_TO_FT = 3.28084;
const SQM_TO_SQFT = 10.7639;

const toRad = (deg: number) => (deg * Math.PI) / 180;

// Haversine distance between two lat/lng points, in meters.
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export const distanceFeet = (a: LatLng, b: LatLng) => distanceMeters(a, b) * M_TO_FT;

// Project lat/lng to a local meters-based XY plane centered on `origin`.
// Accurate enough for any single roof (sub-cm error within a few hundred meters).
function project(point: LatLng, origin: LatLng): { x: number; y: number } {
  const x = toRad(point.lng - origin.lng) * Math.cos(toRad(origin.lat)) * EARTH_RADIUS_M;
  const y = toRad(point.lat - origin.lat) * EARTH_RADIUS_M;
  return { x, y };
}

// ----- Area (Shoelace formula) ---------------------------------------------

// Footprint area in square meters from a polygon of lat/lng vertices.
// Polygon does NOT need to repeat the first point at the end.
export function footprintAreaSqM(vertices: LatLng[]): number {
  if (vertices.length < 3) return 0;
  const origin = vertices[0];
  const pts = vertices.map((v) => project(v, origin));
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export const footprintAreaSqFt = (vertices: LatLng[]) =>
  footprintAreaSqM(vertices) * SQM_TO_SQFT;

// ----- Pitch math ----------------------------------------------------------

// Convert X/12 pitch to angle in radians.
//   rise=6  -> 6/12 pitch -> atan(6/12) ≈ 26.57°
//   rise=12 -> 12/12      -> 45°
export const pitchAngleRad = (rise: number) => Math.atan(rise / 12);

// Multiplier applied to footprint area to get true roof surface area.
//   true_area = footprint / cos(pitch_angle)
//   At 6/12 pitch the multiplier is ~1.118.
//   At 12/12 pitch the multiplier is ~1.414.
export const pitchMultiplier = (rise: number) => 1 / Math.cos(pitchAngleRad(rise));

// True (slope-corrected) roof area for a facet, in square feet.
export function trueAreaSqFt(facet: Facet): number {
  return footprintAreaSqFt(facet.vertices) * pitchMultiplier(facet.pitchRise);
}

// ----- Perimeter & edge totals ---------------------------------------------

// Total perimeter of a facet in feet (sum of all edges).
export function perimeterFt(facet: Facet): number {
  if (facet.vertices.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < facet.vertices.length; i++) {
    const a = facet.vertices[i];
    const b = facet.vertices[(i + 1) % facet.vertices.length];
    total += distanceFeet(a, b);
  }
  return total;
}

// Edges are in the plane of the roof, so their actual length is longer than
// the footprint distance — EXCEPT for ridge and eave edges, which are
// horizontal. Rakes, hips, and valleys travel up the slope.
//
// For rakes (along the slope from eave to ridge):
//   true_length = footprint_length / cos(pitch_angle)
//
// For hips/valleys (diagonal across two pitched planes):
//   These are more complex — we approximate using the pitch multiplier
//   of the facet they belong to. Good enough for material takeoffs at v1.
//
// For ridges/eaves: true_length === footprint_length.
function edgeMultiplier(type: EdgeType, pitchRise: number): number {
  switch (type) {
    case 'ridge':
    case 'eave':
      return 1;
    case 'rake':
    case 'hip':
    case 'valley':
      return pitchMultiplier(pitchRise);
    default:
      return 1;
  }
}

export type EdgeTotals = Record<EdgeType, number>;

// Sum linear footage by edge type across all facets.
// Note: hips/valleys are shared between two facets in reality. The user is
// expected to draw each shared edge once on whichever facet they tag it on.
export function edgeTotalsByType(facets: Facet[]): EdgeTotals {
  const totals: EdgeTotals = {
    ridge: 0,
    hip: 0,
    valley: 0,
    eave: 0,
    rake: 0,
    unset: 0,
  };
  for (const facet of facets) {
    for (let i = 0; i < facet.vertices.length; i++) {
      const a = facet.vertices[i];
      const b = facet.vertices[(i + 1) % facet.vertices.length];
      const type = facet.edges[i]?.type ?? 'unset';
      const footprintLen = distanceFeet(a, b);
      totals[type] += footprintLen * edgeMultiplier(type, facet.pitchRise);
    }
  }
  return totals;
}

// ----- Job totals ----------------------------------------------------------

export function totalFootprintSqFt(facets: Facet[]): number {
  return facets.reduce((s, f) => s + footprintAreaSqFt(f.vertices), 0);
}

export function totalTrueAreaSqFt(facets: Facet[]): number {
  return facets.reduce((s, f) => s + trueAreaSqFt(f), 0);
}

// Roofing "square" = 100 sq ft of roof.
export const squaresFromSqFt = (sqft: number) => sqft / 100;
