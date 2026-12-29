import { Download, RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { ArtifactRecord } from '../shared/types';
import { formatBytes, formatDateTime, jobStatusColor, jobStatusLabel, shortHash } from '../utils/format';

interface ArtifactsViewProps {
  artifacts: ArtifactRecord[];
  loading: boolean;
  onRefresh: () => void;
}

export function ArtifactsView({ artifacts, loading, onRefresh }: ArtifactsViewProps) {
  const [filter, setFilter] = useState<'all' | 'verified' | 'blocked'>('all');

  const filtered = artifacts.filter((a) => {
    if (filter === 'verified') return a.exists && a.validationStatus === 'verified';
    if (filter === 'blocked') return !a.exists || a.validationStatus === 'blocked' || a.validationStatus === 'unsigned';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">Artifacts & Downloads</h1>
          <p className="text-sm text-slate-400 mt-1">
            Download links are HMAC-signed and expire after 15 minutes. Unbuilt APK/AAB binaries are never fabricated.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="h-10 px-3.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Signed URLs
        </button>
      </div>

      {/* Filter */}
      <div className="inline-flex p-1 rounded-lg bg-[#0F1629] border border-slate-800/80 gap-1">
        {[
          { id: 'all' as const, label: `All (${artifacts.length})` },
          { id: 'verified' as const, label: `Downloadable (${artifacts.filter((a) => a.exists).length})` },
          { id: 'blocked' as const, label: `Blocked / Unsigned (${artifacts.filter((a) => !a.exists).length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`h-9 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              filter === tab.id ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-10 text-center text-sm text-slate-400">
          No matching artifacts found. Run a preflight package from the Build Console to generate real source bundles and reports.
        </div>
      ) : (
        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 divide-y divide-slate-800/70">
          {filtered.map((art) => (
            <div key={art.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono text-sm font-semibold text-slate-100">{art.filename}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className={`text-xs font-medium ${jobStatusColor(art.status)}`}>{jobStatusLabel(art.status)}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">{art.exists ? formatBytes(art.sizeBytes) : '0 B (not built)'}</span>
                </div>
                <p className="text-xs text-slate-300">{art.validationNote}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 font-mono">
                  <span>build {art.buildId}</span>
                  <span>signing: {art.signingState}</span>
                  <span title={art.sha256 || undefined}>sha256: {shortHash(art.sha256)}</span>
                  <span>{formatDateTime(art.createdAt)}</span>
                </div>
              </div>

              <div className="shrink-0">
                {art.exists && art.downloadUrl ? (
                  <a
                    href={art.downloadUrl}
                    download={art.filename}
                    className="min-h-[42px] px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    Download
                  </a>
                ) : (
                  <span className="min-h-[42px] px-3.5 rounded-lg border border-amber-500/35 bg-amber-950/25 text-amber-300 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap">
                    <ShieldAlert className="w-4 h-4" />
                    CI Build Required
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
