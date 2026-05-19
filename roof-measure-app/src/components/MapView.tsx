import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { useStore, useActiveJob, useActiveFacet } from '../lib/store';
import { reverseGeocode } from '../lib/geocode';
import type { Facet } from '../types';

// ---- Tile layer choices ----
// Esri World Imagery: free, no API key, high-res aerial in most US areas.
// Attribution required.
const AERIAL_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const AERIAL_ATTRIB =
  'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, USDA FSA, USGS, AeroGRID, IGN';

// Overlay: street labels so users can find the property by road name.
const LABELS_URL =
  'https://stamen-tiles.a.ssl.fastly.net/toner-labels/{z}/{x}/{y}.png';

// ---- Component -----------------------------------------------------------

export default function MapView() {
  const mapRef = useRef<L.Map | null>(null);
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const layersRef = useRef<{
    facets: L.LayerGroup;
    activeMarkers: L.LayerGroup;
  } | null>(null);

  const activeJob = useActiveJob();
  const activeFacet = useActiveFacet();
  const isDrawing = useStore((s) => s.isDrawing);
  const addVertex = useStore((s) => s.addVertexToActiveFacet);
  const finishFacet = useStore((s) => s.finishActiveFacet);
  const setActiveFacet = useStore((s) => s.setActiveFacet);
  const pickingLocation = useStore((s) => s.pickingLocation);
  const setPickingLocation = useStore((s) => s.setPickingLocation);
  const createJob = useStore((s) => s.createJob);
  const autoTraceAtPoint = useStore((s) => s.autoTraceAtPoint);
  const setNotice = useStore((s) => s.setNotice);
  const notice = useStore((s) => s.notice);
  const clearNotice = useStore((s) => s.clearNotice);
  const autoTracing = useStore((s) => s.autoTracing);
  const [pickBusy, setPickBusy] = useState(false);

  // Initialize the map once.
  useEffect(() => {
    if (!mapDivRef.current || mapRef.current) return;

    const map = L.map(mapDivRef.current, {
      center: [39.8283, -98.5795], // continental US center
      zoom: 4,
      zoomControl: true,
      attributionControl: true,
      preferCanvas: true,
    });

    L.tileLayer(AERIAL_URL, {
      attribution: AERIAL_ATTRIB,
      maxZoom: 22,
      maxNativeZoom: 19,
    }).addTo(map);

    // Optional street-label overlay — comment out if you prefer pure aerial.
    L.tileLayer(LABELS_URL, {
      maxZoom: 22,
      maxNativeZoom: 18,
      opacity: 0.55,
    }).addTo(map);

    const facets = L.layerGroup().addTo(map);
    const activeMarkers = L.layerGroup().addTo(map);
    layersRef.current = { facets, activeMarkers };

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
  }, []);

  // Re-bind click handler whenever drawing mode changes (closure captures state).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const onClick = (e: L.LeafletMouseEvent) => {
      if (pickingLocation) {
        void handlePickClick(e.latlng.lat, e.latlng.lng);
        return;
      }
      if (isDrawing) {
        addVertex({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    };
    const onDblClick = () => {
      if (isDrawing) finishFacet();
    };

    async function handlePickClick(lat: number, lng: number) {
      if (pickBusy) return;
      setPickBusy(true);
      try {
        let address: string;
        try {
          const result = await reverseGeocode(lat, lng);
          address = result ?? `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        } catch {
          address = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        }
        createJob({
          customerName: 'New Job',
          address,
          center: { lat, lng },
        });
        setPickingLocation(false);

        const trace = await autoTraceAtPoint({ lat, lng });
        if (!trace.ok) {
          if (trace.reason === 'not-found') {
            setNotice('No building footprint found at this point — trace by hand.', 'info');
          } else if (trace.reason === 'error') {
            setNotice('Auto-trace failed. Check your connection and try again.', 'error');
          }
        } else {
          const src = trace.source === 'usa-structures' ? 'USA Structures' : 'OSM';
          setNotice(`Auto-traced from ${src}. Confirm pitch and tag edges.`, 'info');
        }
      } finally {
        setPickBusy(false);
      }
    }

    map.on('click', onClick);
    map.on('dblclick', onDblClick);
    // Disable map's default double-click zoom while drawing so it doesn't fight finishing the polygon.
    if (isDrawing) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();

    // Crosshair cursor while picking a location.
    const container = map.getContainer();
    if (pickingLocation) container.style.cursor = 'crosshair';
    else container.style.cursor = '';

    return () => {
      map.off('click', onClick);
      map.off('dblclick', onDblClick);
      container.style.cursor = '';
    };
  }, [
    isDrawing,
    addVertex,
    finishFacet,
    pickingLocation,
    pickBusy,
    createJob,
    setPickingLocation,
    autoTraceAtPoint,
    setNotice,
  ]);

  // Fly to the active job's location when it changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !activeJob) return;
    map.setView([activeJob.center.lat, activeJob.center.lng], 20, { animate: true });
  }, [activeJob?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-render facet layers whenever facets, active facet, or drawing state change.
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers || !activeJob) {
      layersRef.current?.facets.clearLayers();
      layersRef.current?.activeMarkers.clearLayers();
      return;
    }
    layers.facets.clearLayers();
    layers.activeMarkers.clearLayers();

    for (const facet of activeJob.facets) {
      renderFacet(facet, layers.facets, layers.activeMarkers, {
        isActive: facet.id === activeFacet?.id,
        isDrawing: isDrawing && facet.id === activeFacet?.id,
        onClickFacet: () => setActiveFacet(facet.id),
      });
    }
  }, [activeJob, activeFacet?.id, isDrawing, setActiveFacet]);

  return (
    <div className="relative w-full h-full">
      <div ref={mapDivRef} className="absolute inset-0" />
      {!activeJob && !pickingLocation && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-ink/80 border border-slate px-6 py-4 text-center max-w-sm">
            <div className="field-label mb-2">No active job</div>
            <div className="text-sm text-chalk/80">
              Type an address above and press <span className="text-amber">Locate</span>, or zoom in and use{' '}
              <span className="text-amber">Pick on map</span> to drop a pin.
            </div>
          </div>
        </div>
      )}
      {isDrawing && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-amber text-ink px-4 py-2 font-display text-xs uppercase tracking-wider shadow-lg pointer-events-none">
          Tap to add points · Double-tap to finish
        </div>
      )}
      {pickingLocation && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-amber text-ink px-4 py-2 font-display text-xs uppercase tracking-wider shadow-lg pointer-events-none">
          {pickBusy ? 'Resolving address…' : 'Tap the map to drop a pin'}
        </div>
      )}
      {autoTracing && !pickingLocation && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-amber text-ink px-4 py-2 font-display text-xs uppercase tracking-wider shadow-lg pointer-events-none">
          Looking up building footprint…
        </div>
      )}
      {notice && (
        <div
          className={`absolute bottom-3 left-1/2 -translate-x-1/2 max-w-md px-4 py-2 font-display text-xs uppercase tracking-wider shadow-lg cursor-pointer ${
            notice.tone === 'error'
              ? 'bg-red-900 text-chalk border border-red-700'
              : 'bg-steel text-chalk border border-amber'
          }`}
          onClick={clearNotice}
          title="Dismiss"
        >
          {notice.message}
        </div>
      )}
    </div>
  );
}

// ---- Render helpers ------------------------------------------------------

function renderFacet(
  facet: Facet,
  facetLayer: L.LayerGroup,
  markerLayer: L.LayerGroup,
  opts: { isActive: boolean; isDrawing: boolean; onClickFacet: () => void }
) {
  const { isActive, isDrawing, onClickFacet } = opts;
  const latlngs = facet.vertices.map((v) => [v.lat, v.lng] as [number, number]);

  // Polygon fill (only if 3+ vertices)
  if (facet.vertices.length >= 3) {
    const poly = L.polygon(latlngs, {
      color: facet.color,
      weight: isActive ? 3 : 2,
      opacity: 1,
      fillColor: facet.color,
      fillOpacity: isActive ? 0.25 : 0.12,
    });
    poly.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      onClickFacet();
    });
    poly.addTo(facetLayer);
  } else if (facet.vertices.length === 2) {
    // Show a line while drawing the first segment.
    L.polyline(latlngs, { color: facet.color, weight: 2, dashArray: '4 4' }).addTo(facetLayer);
  }

  // Vertex markers (always show for the active facet; small dots for others)
  facet.vertices.forEach((v) => {
    const marker = L.circleMarker([v.lat, v.lng], {
      radius: isActive ? 5 : 3,
      color: facet.color,
      weight: 2,
      fillColor: '#0d1117',
      fillOpacity: 1,
    });
    marker.addTo(markerLayer);
  });

  // Live "rubber band" line from last vertex to cursor while drawing? Skipped for simplicity in v1.
  void isDrawing;
}
