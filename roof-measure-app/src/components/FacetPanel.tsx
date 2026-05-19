import { useState } from 'react';
import { useStore, useActiveJob, useActiveFacet } from '../lib/store';
import type { EdgeType, Facet } from '../types';
import {
  footprintAreaSqFt,
  trueAreaSqFt,
  distanceFeet,
  pitchMultiplier,
} from '../lib/geometry';

const EDGE_TYPES: { value: EdgeType; label: string; hint: string }[] = [
  { value: 'unset', label: '—', hint: 'unclassified' },
  { value: 'eave', label: 'Eave', hint: 'horizontal bottom edge' },
  { value: 'rake', label: 'Rake', hint: 'sloped gable edge' },
  { value: 'ridge', label: 'Ridge', hint: 'horizontal peak' },
  { value: 'hip', label: 'Hip', hint: 'sloped peak corner' },
  { value: 'valley', label: 'Valley', hint: 'sloped inner corner' },
];

export default function FacetPanel() {
  const activeJob = useActiveJob();
  const activeFacet = useActiveFacet();
  const startNewFacet = useStore((s) => s.startNewFacet);
  const cancelDrawing = useStore((s) => s.cancelDrawing);
  const finishActiveFacet = useStore((s) => s.finishActiveFacet);
  const isDrawing = useStore((s) => s.isDrawing);
  const setActiveFacet = useStore((s) => s.setActiveFacet);
  const deleteFacet = useStore((s) => s.deleteFacet);
  const setFacetPitch = useStore((s) => s.setFacetPitch);
  const setEdgeType = useStore((s) => s.setEdgeType);
  const renameFacet = useStore((s) => s.renameFacet);
  const autoTraceAtPoint = useStore((s) => s.autoTraceAtPoint);
  const autoTracing = useStore((s) => s.autoTracing);
  const setNotice = useStore((s) => s.setNotice);

  async function retryAutoTrace() {
    if (!activeJob) return;
    const trace = await autoTraceAtPoint(activeJob.center);
    if (!trace.ok) {
      if (trace.reason === 'not-found') {
        setNotice('Still no building footprint at the job center — trace by hand.', 'info');
      } else if (trace.reason === 'error') {
        setNotice('Auto-trace failed. Check your connection.', 'error');
      }
    } else {
      const src = trace.source === 'usa-structures' ? 'USA Structures' : 'OSM';
      setNotice(`Auto-traced from ${src}. Confirm pitch and tag edges.`, 'info');
    }
  }

  if (!activeJob) {
    return (
      <div className="p-6 text-sm text-chalk/60">
        Locate a property to start a job.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate flex items-center justify-between gap-2">
        <div className="field-label">Facets</div>
        {isDrawing ? (
          <div className="flex gap-2">
            <button onClick={cancelDrawing} className="field-btn">
              Cancel
            </button>
            <button onClick={finishActiveFacet} className="field-btn field-btn-primary">
              Finish
            </button>
          </div>
        ) : (
          <button onClick={startNewFacet} className="field-btn field-btn-primary">
            + New Facet
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll">
        {activeJob.facets.length === 0 && (
          <div className="p-6 text-sm text-chalk/60 space-y-3">
            <div>
              No facets yet. Try <span className="text-amber">Auto-trace</span> to pull the
              building footprint from OpenStreetMap, or use{' '}
              <span className="text-amber">+ New Facet</span> to trace by hand.
            </div>
            <button
              onClick={retryAutoTrace}
              disabled={autoTracing}
              className="field-btn field-btn-primary"
            >
              {autoTracing ? 'Looking up…' : 'Auto-trace building'}
            </button>
          </div>
        )}

        {activeJob.facets.map((facet) => (
          <FacetCard
            key={facet.id}
            facet={facet}
            isActive={facet.id === activeFacet?.id}
            onSelect={() => setActiveFacet(facet.id)}
            onDelete={() => deleteFacet(facet.id)}
            onRename={(name) => renameFacet(facet.id, name)}
            onPitchChange={(rise) => setFacetPitch(facet.id, rise)}
            onEdgeChange={(idx, type) => setEdgeType(facet.id, idx, type)}
          />
        ))}
      </div>
    </div>
  );
}

function FacetCard(props: {
  facet: Facet;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onRename: (name: string) => void;
  onPitchChange: (rise: number) => void;
  onEdgeChange: (idx: number, type: EdgeType) => void;
}) {
  const { facet, isActive, onSelect, onDelete, onRename, onPitchChange, onEdgeChange } = props;
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(facet.name);

  const footprint = footprintAreaSqFt(facet.vertices);
  const trueArea = trueAreaSqFt(facet);
  const mult = pitchMultiplier(facet.pitchRise);

  return (
    <div
      className={`border-b border-slate ${isActive ? 'bg-steel/60' : 'bg-transparent'}`}
    >
      <div
        className="p-3 cursor-pointer flex items-center gap-3"
        onClick={onSelect}
      >
        <div
          className="w-3 h-3 flex-shrink-0"
          style={{ background: facet.color }}
        />
        <div className="flex-1 min-w-0">
          {editingName ? (
            <input
              autoFocus
              className="field-input w-full text-sm"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => {
                onRename(nameDraft.trim() || facet.name);
                setEditingName(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onRename(nameDraft.trim() || facet.name);
                  setEditingName(false);
                }
              }}
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <div
              className="font-display text-sm text-chalk truncate"
              onDoubleClick={(e) => {
                e.stopPropagation();
                setEditingName(true);
                setNameDraft(facet.name);
              }}
            >
              {facet.name}
            </div>
          )}
          <div className="text-[11px] text-chalk/50 font-display">
            {facet.vertices.length} pts · {trueArea.toFixed(0)} sq ft
          </div>
        </div>
        <button
          className="field-btn field-btn-danger !px-2 !py-1 !text-[10px]"
          onClick={(e) => {
            e.stopPropagation();
            if (confirm(`Delete ${facet.name}?`)) onDelete();
          }}
        >
          Del
        </button>
      </div>

      {isActive && facet.vertices.length >= 3 && (
        <div className="px-3 pb-4 space-y-4">
          {/* Pitch */}
          <div>
            <div className="field-label mb-1">Pitch</div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={24}
                step={1}
                value={facet.pitchRise}
                onChange={(e) => onPitchChange(parseInt(e.target.value || '0', 10))}
                className="field-input w-16 text-center"
              />
              <span className="text-chalk/60 font-display text-sm">/ 12</span>
              <span className="text-[11px] text-chalk/40 font-display ml-auto">
                ×{mult.toFixed(3)}
              </span>
            </div>
          </div>

          {/* Measurements */}
          <div className="grid grid-cols-2 gap-2">
            <div className="metric-block">
              <div className="metric-value">{footprint.toFixed(0)}</div>
              <div className="metric-label">Footprint ft²</div>
            </div>
            <div className="metric-block">
              <div className="metric-value">{trueArea.toFixed(0)}</div>
              <div className="metric-label">Roof ft²</div>
            </div>
          </div>

          {/* Edges */}
          <div>
            <div className="field-label mb-1">Edges</div>
            <div className="space-y-1">
              {facet.vertices.map((v, i) => {
                const next = facet.vertices[(i + 1) % facet.vertices.length];
                const len = distanceFeet(v, next);
                const edge = facet.edges[i];
                return (
                  <div key={edge?.id ?? i} className="flex items-center gap-2 text-xs">
                    <span className="font-display text-chalk/50 w-6">#{i + 1}</span>
                    <span className="font-display text-chalk w-14">{len.toFixed(1)}′</span>
                    <select
                      className="field-input !py-1 !px-2 !text-xs flex-1"
                      value={edge?.type ?? 'unset'}
                      onChange={(e) => onEdgeChange(i, e.target.value as EdgeType)}
                    >
                      {EDGE_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
