import { useStore } from '../lib/store';

export default function JobsList({ onSelect }: { onSelect: () => void }) {
  const jobs = useStore((s) => s.jobs);
  const activeJobId = useStore((s) => s.activeJobId);
  const openJob = useStore((s) => s.openJob);
  const deleteJob = useStore((s) => s.deleteJob);

  if (jobs.length === 0) {
    return (
      <div className="p-6 text-sm text-chalk/60">
        No saved jobs yet.
      </div>
    );
  }

  return (
    <div className="overflow-y-auto thin-scroll h-full">
      {jobs.map((job) => (
        <div
          key={job.id}
          onClick={() => {
            openJob(job.id);
            onSelect();
          }}
          className={`p-3 border-b border-slate cursor-pointer hover:bg-steel/60 ${
            job.id === activeJobId ? 'bg-steel/80 border-l-2 border-l-amber' : ''
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="font-display text-sm text-chalk truncate">{job.customerName}</div>
              <div className="text-[11px] text-chalk/60 truncate">{job.address}</div>
              <div className="text-[10px] text-chalk/40 font-display mt-1">
                {job.facets.length} facet{job.facets.length === 1 ? '' : 's'} · {new Date(job.updatedAt).toLocaleDateString()}
              </div>
            </div>
            <button
              className="field-btn field-btn-danger !px-2 !py-1 !text-[10px]"
              onClick={(e) => {
                e.stopPropagation();
                if (confirm(`Delete job for ${job.customerName}?`)) deleteJob(job.id);
              }}
            >
              Del
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
