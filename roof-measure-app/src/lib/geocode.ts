import type { GeocodeResult } from '../types';

// Free geocoding via OpenStreetMap Nominatim.
// Terms: <=1 request/sec, must set a User-Agent or Referer.
// For production at scale, switch to Mapbox Geocoding, Google, or a paid provider.
//
// Docs: https://nominatim.org/release-docs/latest/api/Search/
export async function geocodeAddress(query: string): Promise<GeocodeResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', trimmed);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '1');
  url.searchParams.set('addressdetails', '0');

  const res = await fetch(url.toString(), {
    headers: { 'Accept': 'application/json' },
  });
  if (!res.ok) throw new Error(`Geocoding failed: ${res.status}`);

  const data = (await res.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
  }>;

  if (!data.length) return null;
  const first = data[0];
  return {
    displayName: first.display_name,
    lat: parseFloat(first.lat),
    lng: parseFloat(first.lon),
  };
}

// Reverse geocoding: lat/lng -> human-readable address.
// Used by the "pick on map" flow so the user can drop a pin instead of typing.
//
// Docs: https://nominatim.org/release-docs/latest/api/Reverse/
export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.searchParams.set('lat', lat.toString());
  url.searchParams.set('lon', lng.toString());
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('zoom', '18');
  url.searchParams.set('addressdetails', '0');

  const res = await fetch(url.toString(), {
    headers: { 'Accept': 'application/json' },
  });
  if (!res.ok) throw new Error(`Reverse geocoding failed: ${res.status}`);

  const data = (await res.json()) as { display_name?: string };
  return data.display_name ?? null;
}
