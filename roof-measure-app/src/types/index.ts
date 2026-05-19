// Core data model for RoofTrace.
// Every facet is a polygon traced over aerial imagery.
// A job is one address with one or more facets.

export type LatLng = {
  lat: number;
  lng: number;
};

// Edge classification matters because each type contributes to different
// material takeoffs: ridges/hips need ridge cap, valleys need valley metal,
// eaves need drip edge + gutter apron, rakes need drip edge.
export type EdgeType = 'ridge' | 'hip' | 'valley' | 'eave' | 'rake' | 'unset';

export type Edge = {
  id: string;
  type: EdgeType;
};

// A roof facet = one flat plane of the roof.
// vertices is a polygon (first point is NOT repeated at the end).
// edges[i] is the edge from vertices[i] to vertices[(i+1) % length].
export type Facet = {
  id: string;
  name: string;             // "Main", "Garage", "Porch", etc.
  color: string;            // for visual distinction on the map
  vertices: LatLng[];
  edges: Edge[];            // length === vertices.length, indexed to match
  pitchRise: number;        // X in X/12 (e.g. 6 means 6/12 pitch)
};

export type Job = {
  id: string;
  customerName: string;
  address: string;
  center: LatLng;           // map center / address location
  facets: Facet[];
  createdAt: number;
  updatedAt: number;
};

// What the AddressBar produces when a search succeeds.
export type GeocodeResult = {
  displayName: string;
  lat: number;
  lng: number;
};
