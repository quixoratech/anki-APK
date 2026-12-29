import { useState } from 'react';
import type { BuildJobRecord, JobStatus } from '../shared/types';
import { formatDateTime, jobStatusColor, jobStatusLabel } from '../utils/format';

interface HistoryViewProps {
  builds: BuildJobRecord[];
  onOpenProjectBuild: (projectId: string) => void;
}

export function HistoryView({ builds, onOpenProjectBuild }: HistoryViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | JobStatus>('all');
  const [query, setQuery] = useState('');

  const filtered = builds.filter((b) => {
    if (statusFilter !== 'all' && b.status !== statusFilter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return b.projectName.toLowerCase().includes(q) || b.id.toLowerCase().includes(q) || b.adapterId.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">Build & Conversion History</h1>
        <p className="text-sm text-slate-400 mt-1">Chronological audit trail of preflight packaging runs and CI dispatches.</p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <input
          type="search"
          aria-label="Filter build history"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search project, job ID, or adapter…"
          className="h-10 px-3 rounded-lg bg-[#0F1629] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 sm:w-72 focus:border-blue-500 focus:outline-none"
        />
        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#0F1629] border border-slate-800/80">
          {(['all', 'completed', 'blocked', 'queued', 'failed'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`h-8 px-3 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                statusFilter === s ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-10 text-center text-sm text-slate-400">
          No build records match your filter.
        </div>
      ) : (
        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">Job</th>
                <th className="py-3 px-4 font-medium">Project</th>
                <th className="py-3 px-4 font-medium">Adapter</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Exit</th>
                <th className="py-3 px-4 font-medium text-right">Started</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-[13px]">
              {filtered.map((build) => (
                <tr key={build.id} className="hover:bg-slate-800/25">
                  <td className="py-3 px-4 font-mono text-xs text-slate-400">{build.id}</td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onOpenProjectBuild(build.projectId)}
                      className="text-slate-100 hover:text-blue-300 font-medium cursor-pointer text-left"
                    >
                      {build.projectName}
                    </button>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-400">{build.adapterId}</td>
                  <td className={`py-3 px-4 font-medium ${jobStatusColor(build.status)}`}>{jobStatusLabel(build.status)}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-400 tabular-nums">{build.exitCode ?? '—'}</td>
                  <td className="py-3 px-4 text-right text-xs text-slate-400 whitespace-nowrap">{formatDateTime(build.startedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
