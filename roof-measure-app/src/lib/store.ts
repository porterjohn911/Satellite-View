import { create } from 'zustand';
import type { Job, Facet, LatLng, EdgeType } from '../types';
import { loadJobs, saveJobs } from './storage';
import { fetchBuildingAtPoint, type BuildingSource } from './buildings';

// Color palette for distinguishing facets visually on the map.
const FACET_COLORS = [
  '#f5a623', // amber
  '#d2691e', // rust
  '#5dade2', // sky
  '#27ae60', // green
  '#c0392b', // red
  '#9b59b6', // purple
  '#16a085', // teal
  '#e67e22', // orange
];

const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

type State = {
  jobs: Job[];
  activeJobId: string | null;
  activeFacetId: string | null;
  isDrawing: boolean;
  pickingLocation: boolean;
  autoTracing: boolean;
  notice: { message: string; tone: 'info' | 'error' } | null;
};

export type AutoTraceResult =
  | { ok: true; facetId: string; source: BuildingSource; tags: Record<string, string> }
  | { ok: false; reason: 'no-job' | 'not-found' | 'error' };

type Actions = {
  // Job-level
  createJob: (input: { customerName: string; address: string; center: LatLng }) => string;
  openJob: (id: string) => void;
  deleteJob: (id: string) => void;
  updateActiveJob: (patch: Partial<Pick<Job, 'customerName' | 'address'>>) => void;

  // Facet-level
  startNewFacet: () => void;
  cancelDrawing: () => void;
  addVertexToActiveFacet: (point: LatLng) => void;
  finishActiveFacet: () => void;
  setActiveFacet: (id: string | null) => void;
  deleteFacet: (id: string) => void;
  updateFacet: (id: string, patch: Partial<Facet>) => void;
  setEdgeType: (facetId: string, edgeIndex: number, type: EdgeType) => void;
  setFacetPitch: (facetId: string, rise: number) => void;
  renameFacet: (id: string, name: string) => void;

  // Pick-from-map flow
  setPickingLocation: (on: boolean) => void;

  // Auto-trace from OSM building footprints
  autoTraceAtPoint: (point: LatLng) => Promise<AutoTraceResult>;

  // Transient toast notices (auto-clear after a few seconds)
  setNotice: (message: string, tone?: 'info' | 'error') => void;
  clearNotice: () => void;
};

export const useStore = create<State & Actions>((set, get) => ({
  jobs: loadJobs(),
  activeJobId: null,
  activeFacetId: null,
  isDrawing: false,
  pickingLocation: false,
  autoTracing: false,
  notice: null,

  createJob: ({ customerName, address, center }) => {
    const id = newId();
    const job: Job = {
      id,
      customerName: customerName || 'Untitled Job',
      address,
      center,
      facets: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const jobs = [job, ...get().jobs];
    saveJobs(jobs);
    set({ jobs, activeJobId: id, activeFacetId: null, isDrawing: false });
    return id;
  },

  openJob: (id) => set({ activeJobId: id, activeFacetId: null, isDrawing: false }),

  deleteJob: (id) => {
    const jobs = get().jobs.filter((j) => j.id !== id);
    saveJobs(jobs);
    set((s) => ({
      jobs,
      activeJobId: s.activeJobId === id ? null : s.activeJobId,
    }));
  },

  updateActiveJob: (patch) => {
    const { jobs, activeJobId } = get();
    if (!activeJobId) return;
    const next = jobs.map((j) =>
      j.id === activeJobId ? { ...j, ...patch, updatedAt: Date.now() } : j
    );
    saveJobs(next);
    set({ jobs: next });
  },

  startNewFacet: () => {
    const { jobs, activeJobId } = get();
    if (!activeJobId) return;
    const job = jobs.find((j) => j.id === activeJobId);
    if (!job) return;
    const id = newId();
    const color = FACET_COLORS[job.facets.length % FACET_COLORS.length];
    const facet: Facet = {
      id,
      name: `Facet ${job.facets.length + 1}`,
      color,
      vertices: [],
      edges: [],
      pitchRise: 6,
    };
    const next = jobs.map((j) =>
      j.id === activeJobId ? { ...j, facets: [...j.facets, facet], updatedAt: Date.now() } : j
    );
    saveJobs(next);
    set({ jobs: next, activeFacetId: id, isDrawing: true });
  },

  cancelDrawing: () => {
    // If the active facet has fewer than 3 vertices, discard it.
    const { jobs, activeJobId, activeFacetId } = get();
    if (!activeJobId || !activeFacetId) {
      set({ isDrawing: false });
      return;
    }
    const next = jobs.map((j) => {
      if (j.id !== activeJobId) return j;
      const f = j.facets.find((x) => x.id === activeFacetId);
      if (f && f.vertices.length < 3) {
        return { ...j, facets: j.facets.filter((x) => x.id !== activeFacetId) };
      }
      return j;
    });
    saveJobs(next);
    set({ jobs: next, isDrawing: false });
  },

  addVertexToActiveFacet: (point) => {
    const { jobs, activeJobId, activeFacetId } = get();
    if (!activeJobId || !activeFacetId) return;
    const next = jobs.map((j) => {
      if (j.id !== activeJobId) return j;
      return {
        ...j,
        facets: j.facets.map((f) => {
          if (f.id !== activeFacetId) return f;
          const vertices = [...f.vertices, point];
          const edges = vertices.map(
            (_, i) => f.edges[i] ?? { id: newId(), type: 'unset' as EdgeType }
          );
          return { ...f, vertices, edges };
        }),
        updatedAt: Date.now(),
      };
    });
    saveJobs(next);
    set({ jobs: next });
  },

  finishActiveFacet: () => {
    const { jobs, activeJobId, activeFacetId } = get();
    if (!activeJobId || !activeFacetId) {
      set({ isDrawing: false });
      return;
    }
    // If too few vertices, discard the facet.
    const next = jobs.map((j) => {
      if (j.id !== activeJobId) return j;
      const f = j.facets.find((x) => x.id === activeFacetId);
      if (f && f.vertices.length < 3) {
        return { ...j, facets: j.facets.filter((x) => x.id !== activeFacetId) };
      }
      return j;
    });
    saveJobs(next);
    set({ jobs: next, isDrawing: false });
  },

  setActiveFacet: (id) => set({ activeFacetId: id }),

  deleteFacet: (id) => {
    const { jobs, activeJobId } = get();
    if (!activeJobId) return;
    const next = jobs.map((j) =>
      j.id === activeJobId
        ? { ...j, facets: j.facets.filter((f) => f.id !== id), updatedAt: Date.now() }
        : j
    );
    saveJobs(next);
    set((s) => ({
      jobs: next,
      activeFacetId: s.activeFacetId === id ? null : s.activeFacetId,
    }));
  },

  updateFacet: (id, patch) => {
    const { jobs, activeJobId } = get();
    if (!activeJobId) return;
    const next = jobs.map((j) =>
      j.id === activeJobId
        ? {
            ...j,
            facets: j.facets.map((f) => (f.id === id ? { ...f, ...patch } : f)),
            updatedAt: Date.now(),
          }
        : j
    );
    saveJobs(next);
    set({ jobs: next });
  },

  setEdgeType: (facetId, edgeIndex, type) => {
    const { jobs, activeJobId } = get();
    if (!activeJobId) return;
    const next = jobs.map((j) =>
      j.id === activeJobId
        ? {
            ...j,
            facets: j.facets.map((f) => {
              if (f.id !== facetId) return f;
              const edges = f.edges.map((e, i) => (i === edgeIndex ? { ...e, type } : e));
              return { ...f, edges };
            }),
            updatedAt: Date.now(),
          }
        : j
    );
    saveJobs(next);
    set({ jobs: next });
  },

  setFacetPitch: (facetId, rise) => {
    const clamped = Math.max(0, Math.min(24, Math.round(rise)));
    get().updateFacet(facetId, { pitchRise: clamped });
  },

  renameFacet: (id, name) => {
    get().updateFacet(id, { name });
  },

  setPickingLocation: (on) => set({ pickingLocation: on }),

  autoTraceAtPoint: async (point) => {
    const { activeJobId, jobs } = get();
    if (!activeJobId) return { ok: false, reason: 'no-job' };
    set({ autoTracing: true });
    try {
      const building = await fetchBuildingAtPoint(point.lat, point.lng);
      if (!building) return { ok: false, reason: 'not-found' };

      const job = jobs.find((j) => j.id === activeJobId);
      if (!job) return { ok: false, reason: 'no-job' };

      const facetId = newId();
      const color = FACET_COLORS[job.facets.length % FACET_COLORS.length];
      const facet: Facet = {
        id: facetId,
        name: building.tags.name || `Facet ${job.facets.length + 1}`,
        color,
        vertices: building.vertices,
        edges: building.vertices.map(() => ({ id: newId(), type: 'unset' as EdgeType })),
        pitchRise: 6,
      };

      const next = jobs.map((j) =>
        j.id === activeJobId
          ? { ...j, facets: [...j.facets, facet], updatedAt: Date.now() }
          : j,
      );
      saveJobs(next);
      set({ jobs: next, activeFacetId: facetId, isDrawing: false });
      return { ok: true, facetId, source: building.source, tags: building.tags };
    } catch {
      return { ok: false, reason: 'error' };
    } finally {
      set({ autoTracing: false });
    }
  },

  setNotice: (message, tone = 'info') => {
    set({ notice: { message, tone } });
    // Auto-clear after 6s. Using window.setTimeout to avoid Node typings here.
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        const current = get().notice;
        if (current && current.message === message) set({ notice: null });
      }, 6000);
    }
  },

  clearNotice: () => set({ notice: null }),
}));

// Convenience selectors
export const useActiveJob = () => {
  const { jobs, activeJobId } = useStore();
  return jobs.find((j) => j.id === activeJobId) || null;
};

export const useActiveFacet = () => {
  const job = useActiveJob();
  const activeFacetId = useStore((s) => s.activeFacetId);
  return job?.facets.find((f) => f.id === activeFacetId) || null;
};
