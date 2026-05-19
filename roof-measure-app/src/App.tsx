import { useState } from 'react';
import AddressBar from './components/AddressBar';
import MapView from './components/MapView';
import FacetPanel from './components/FacetPanel';
import MeasurementSummary from './components/MeasurementSummary';
import DiagramView from './components/DiagramView';
import JobsList from './components/JobsList';
import { useActiveJob } from './lib/store';

type SidebarTab = 'facets' | 'jobs';

export default function App() {
  const activeJob = useActiveJob();
  const [showDiagram, setShowDiagram] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('facets');

  return (
    <div className="h-full w-full flex flex-col bg-ink">
      {/* Top bar */}
      <header className="border-b border-slate bg-steel/80 backdrop-blur">
        <div className="px-3 py-2 flex items-center gap-3">
          <button
            className="md:hidden field-btn !px-2 !py-1"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label="Toggle sidebar"
          >
            ☰
          </button>
          <div className="flex items-baseline gap-2 mr-2">
            <span className="font-display text-amber font-bold text-lg tracking-tight">ROOF</span>
            <span className="font-display text-chalk font-bold text-lg tracking-tight">TRACE</span>
            <span className="font-display text-[10px] text-chalk/40 uppercase tracking-widest hidden sm:inline">
              v0.1
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <AddressBar />
          </div>
          <button
            className="field-btn whitespace-nowrap hidden sm:inline-block"
            onClick={() => setShowDiagram(true)}
            disabled={!activeJob || activeJob.facets.length === 0}
          >
            Diagram
          </button>
        </div>
        {activeJob && (
          <div className="px-3 pb-2 flex items-center gap-2 text-xs text-chalk/70">
            <span className="font-display text-amber">●</span>
            <span className="font-display truncate">{activeJob.customerName}</span>
            <span className="text-chalk/40 truncate">— {activeJob.address}</span>
          </div>
        )}
      </header>

      {/* Main area: map + sidebar */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Map */}
        <div className="flex-1 relative">
          <MapView />
        </div>

        {/* Sidebar — drawer on mobile, fixed column on desktop */}
        <aside
          className={`
            ${sidebarOpen ? 'translate-x-0' : 'translate-x-full'}
            md:translate-x-0
            fixed md:relative inset-y-0 right-0 z-30
            w-80 md:w-96 max-w-full
            bg-steel border-l border-slate flex flex-col
            transition-transform duration-200
          `}
        >
          <div className="flex border-b border-slate">
            <TabButton active={sidebarTab === 'facets'} onClick={() => setSidebarTab('facets')}>
              Current Job
            </TabButton>
            <TabButton active={sidebarTab === 'jobs'} onClick={() => setSidebarTab('jobs')}>
              All Jobs
            </TabButton>
            <button
              className="md:hidden field-btn !border-0 !px-3 !py-2 ml-auto"
              onClick={() => setSidebarOpen(false)}
            >
              ✕
            </button>
          </div>
          <div className="flex-1 overflow-hidden flex flex-col">
            {sidebarTab === 'facets' ? (
              <FacetPanel />
            ) : (
              <JobsList onSelect={() => setSidebarOpen(false)} />
            )}
          </div>
        </aside>

        {/* Backdrop for mobile drawer */}
        {sidebarOpen && (
          <div
            className="md:hidden fixed inset-0 z-20 bg-ink/60"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </div>

      {/* Bottom summary */}
      <MeasurementSummary />

      {/* Mobile diagram trigger */}
      {activeJob && activeJob.facets.length > 0 && (
        <button
          className="sm:hidden fixed bottom-20 right-4 z-20 field-btn field-btn-primary shadow-lg"
          onClick={() => setShowDiagram(true)}
        >
          Diagram
        </button>
      )}

      {/* Diagram overlay */}
      {showDiagram && <DiagramView onClose={() => setShowDiagram(false)} />}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`
        flex-1 px-4 py-3 font-display text-[11px] uppercase tracking-widest transition-colors
        ${active ? 'text-amber border-b-2 border-amber' : 'text-chalk/60 hover:text-chalk'}
      `}
    >
      {children}
    </button>
  );
}
