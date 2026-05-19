import { useActiveJob } from '../lib/store';
import {
  totalFootprintSqFt,
  totalTrueAreaSqFt,
  edgeTotalsByType,
  squaresFromSqFt,
} from '../lib/geometry';

export default function MeasurementSummary() {
  const job = useActiveJob();
  if (!job || job.facets.length === 0) return null;

  const footprint = totalFootprintSqFt(job.facets);
  const trueArea = totalTrueAreaSqFt(job.facets);
  const squares = squaresFromSqFt(trueArea);
  const edges = edgeTotalsByType(job.facets);

  return (
    <div className="border-t border-slate bg-ink/95 px-4 py-3">
      <div className="field-label mb-2">Job Totals</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        <Metric value={trueArea.toFixed(0)} label="Roof ft²" highlight />
        <Metric value={squares.toFixed(2)} label="Squares" highlight />
        <Metric value={footprint.toFixed(0)} label="Footprint" />
        <Metric value={edges.ridge.toFixed(1)} label="Ridge LF" />
        <Metric value={edges.hip.toFixed(1)} label="Hip LF" />
        <Metric value={edges.valley.toFixed(1)} label="Valley LF" />
        <Metric value={edges.eave.toFixed(1)} label="Eave LF" />
      </div>
      {edges.rake > 0 && (
        <div className="text-[11px] text-chalk/60 font-display mt-2">
          Rake: {edges.rake.toFixed(1)} LF
          {edges.unset > 0 && ` · Untagged edges: ${edges.unset.toFixed(1)} LF`}
        </div>
      )}
    </div>
  );
}

function Metric({ value, label, highlight = false }: { value: string; label: string; highlight?: boolean }) {
  return (
    <div className={`metric-block ${highlight ? '!border-amber' : '!border-slate'}`}>
      <div className="metric-value">{value}</div>
      <div className="metric-label">{label}</div>
    </div>
  );
}
