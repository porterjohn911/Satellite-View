import { useActiveJob } from '../lib/store';
import {
  trueAreaSqFt,
  distanceFeet,
  totalTrueAreaSqFt,
  squaresFromSqFt,
  edgeTotalsByType,
} from '../lib/geometry';
import type { LatLng } from '../types';

// Renders a clean, print-friendly SVG diagram of all facets.
// Uses a simple local equirectangular projection so shapes are correct
// at any single property (sub-cm error at this scale).

const PAD = 40;
const W = 800;
const H = 560;

export default function DiagramView({ onClose }: { onClose: () => void }) {
  const job = useActiveJob();
  if (!job) return null;

  // Gather all vertices to compute bounding box
  const allPoints = job.facets.flatMap((f) => f.vertices);
  if (allPoints.length === 0) {
    return (
      <Overlay onClose={onClose}>
        <div className="p-8 text-center text-chalk/60">
          No facets drawn yet.
        </div>
      </Overlay>
    );
  }

  const minLat = Math.min(...allPoints.map((p) => p.lat));
  const maxLat = Math.max(...allPoints.map((p) => p.lat));
  const minLng = Math.min(...allPoints.map((p) => p.lng));
  const maxLng = Math.max(...allPoints.map((p) => p.lng));
  const centerLat = (minLat + maxLat) / 2;

  // Meters per degree approximations at this latitude
  const mPerDegLat = 111_320;
  const mPerDegLng = 111_320 * Math.cos((centerLat * Math.PI) / 180);

  const widthM = (maxLng - minLng) * mPerDegLng;
  const heightM = (maxLat - minLat) * mPerDegLat;
  const span = Math.max(widthM, heightM, 1);
  const scale = (Math.min(W, H) - 2 * PAD) / span;

  const project = (p: LatLng) => {
    const x = ((p.lng - minLng) * mPerDegLng) * scale + PAD;
    // Flip Y so north is up
    const y = H - (((p.lat - minLat) * mPerDegLat) * scale + PAD);
    return { x, y };
  };

  const totalArea = totalTrueAreaSqFt(job.facets);
  const squares = squaresFromSqFt(totalArea);
  const edges = edgeTotalsByType(job.facets);

  const exportSvg = () => {
    const svgEl = document.getElementById('diagram-svg') as SVGSVGElement | null;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(job.customerName || 'roof').replace(/\s+/g, '_')}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Overlay onClose={onClose}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate">
        <div>
          <div className="field-label">Diagram</div>
          <div className="text-sm text-chalk">{job.customerName}</div>
          <div className="text-xs text-chalk/60 truncate max-w-md">{job.address}</div>
        </div>
        <div className="flex gap-2">
          <button onClick={exportSvg} className="field-btn field-btn-primary">Export SVG</button>
          <button onClick={onClose} className="field-btn">Close</button>
        </div>
      </div>

      <div className="flex-1 overflow-auto thin-scroll bg-chalk text-ink p-4">
        <svg
          id="diagram-svg"
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${W} ${H}`}
          className="w-full max-w-4xl mx-auto bg-chalk"
          style={{ fontFamily: '"IBM Plex Sans", sans-serif' }}
        >
          {/* North indicator */}
          <g transform={`translate(${W - 60}, 50)`}>
            <line x1="0" y1="20" x2="0" y2="-15" stroke="#0d1117" strokeWidth="2" />
            <polygon points="0,-22 -6,-10 6,-10" fill="#0d1117" />
            <text x="0" y="35" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0d1117">N</text>
          </g>

          {/* Facets */}
          {job.facets.map((facet) => {
            if (facet.vertices.length < 3) return null;
            const pts = facet.vertices.map(project);
            const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';
            const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
            const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;

            return (
              <g key={facet.id}>
                <path d={d} fill={facet.color} fillOpacity="0.18" stroke={facet.color} strokeWidth="2" />

                {/* Edge length labels */}
                {pts.map((p, i) => {
                  const next = pts[(i + 1) % pts.length];
                  const mx = (p.x + next.x) / 2;
                  const my = (p.y + next.y) / 2;
                  const len = distanceFeet(facet.vertices[i], facet.vertices[(i + 1) % facet.vertices.length]);
                  const edgeType = facet.edges[i]?.type ?? 'unset';
                  return (
                    <g key={i}>
                      <rect
                        x={mx - 22}
                        y={my - 9}
                        width="44"
                        height="14"
                        fill="#f4f1e8"
                        stroke={facet.color}
                        strokeWidth="0.5"
                        rx="2"
                      />
                      <text x={mx} y={my + 1} textAnchor="middle" fontSize="9" fontWeight="600" fill="#0d1117">
                        {len.toFixed(1)}′
                      </text>
                      {edgeType !== 'unset' && (
                        <text x={mx} y={my + 18} textAnchor="middle" fontSize="7" fill="#0d1117" opacity="0.6">
                          {edgeType}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Facet label */}
                <g>
                  <rect x={cx - 40} y={cy - 18} width="80" height="36" fill="#0d1117" rx="2" />
                  <text x={cx} y={cy - 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#f4f1e8">
                    {facet.name}
                  </text>
                  <text x={cx} y={cy + 10} textAnchor="middle" fontSize="9" fill="#f5a623">
                    {trueAreaSqFt(facet).toFixed(0)} ft² · {facet.pitchRise}/12
                  </text>
                </g>
              </g>
            );
          })}

          {/* Title block */}
          <g transform={`translate(20, ${H - 90})`}>
            <rect x="0" y="0" width="320" height="76" fill="#0d1117" />
            <text x="12" y="20" fontSize="11" fontWeight="700" fill="#f5a623" letterSpacing="2">
              ROOFTRACE · MEASUREMENT REPORT
            </text>
            <text x="12" y="38" fontSize="10" fill="#f4f1e8">
              Total roof area: {totalArea.toFixed(0)} ft² ({squares.toFixed(2)} squares)
            </text>
            <text x="12" y="52" fontSize="9" fill="#f4f1e8" opacity="0.7">
              Ridge {edges.ridge.toFixed(1)} · Hip {edges.hip.toFixed(1)} · Valley {edges.valley.toFixed(1)} LF
            </text>
            <text x="12" y="66" fontSize="9" fill="#f4f1e8" opacity="0.7">
              Eave {edges.eave.toFixed(1)} · Rake {edges.rake.toFixed(1)} LF
            </text>
          </g>
        </svg>
      </div>
    </Overlay>
  );
}

function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-ink/95 flex flex-col">
      <div className="flex-1 flex flex-col" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
      <div
        className="absolute inset-0 -z-10"
        onClick={onClose}
      />
    </div>
  );
}
