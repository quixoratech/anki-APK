import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { ProjectDetailResponse } from '../api/client';
import { ADAPTER_SPECS } from '../shared/adapters';
import { formatBytes, formatDateTime, supportLevelStyle } from '../utils/format';
import type { NavView } from './Layout';

interface AnalysisViewProps {
  detail: ProjectDetailResponse | null;
  onReanalyze: () => Promise<void>;
  onNavigate: (view: NavView) => void;
}

export function AnalysisView({ detail, onReanalyze, onNavigate }: AnalysisViewProps) {
  const [busy, setBusy] = useState(false);
  const [previewPath, setPreviewPath] = useState<string | null>(null);

  if (!detail) {
    return (
      <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-10 text-center">
        <p className="text-sm font-medium text-slate-200">No project selected</p>
        <p className="text-xs text-slate-400 mt-1">Select a project from the Dashboard or import a new archive first.</p>
        <button
          type="button"
          onClick={() => onNavigate('import')}
          className="mt-4 h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer"
        >
          Import Project
        </button>
      </div>
    );
  }

  const { project, adaptedPreviews } = detail;
  const a = project.analysis;
  const support = supportLevelStyle(a.supportLevel);
  const adapter = ADAPTER_SPECS[a.recommendedAdapter];
  const selectedPreview = adaptedPreviews.find((p) => p.path === previewPath) || adaptedPreviews[0] || null;

  const handleRefresh = async () => {
    setBusy(true);
    try {
      await onReanalyze();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400">
            {project.source.type} · {project.source.originalName} · Analyzed {formatDateTime(a.analyzedAt)}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight mt-1">{project.name}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleRefresh}
            className="h-10 px-3.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            Re-analyze
          </button>
          <button
            type="button"
            onClick={() => onNavigate('config')}
            className="h-10 px-3.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 cursor-pointer"
          >
            Android Config
          </button>
          <button
            type="button"
            onClick={() => onNavigate('build')}
            className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer"
          >
            Prepare Build
          </button>
        </div>
      </div>

      {/* Blockers */}
      {a.blockers.length > 0 && (
        <div className="rounded-xl bg-rose-950/35 border border-rose-500/40 p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            Conversion Blockers Detected
          </div>
          <ul className="space-y-1 text-xs text-rose-100/90 leading-relaxed list-disc pl-5">
            {a.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Warnings */}
      {a.warnings.length > 0 && (
        <div className="rounded-xl bg-amber-950/25 border border-amber-500/35 p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            Warnings & Notes
          </div>
          <ul className="space-y-1 text-xs text-amber-100/90 leading-relaxed list-disc pl-5">
            {a.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Structured Overview */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-100">Detected Stack</h2>
          <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs">
            <div>
              <dt className="text-slate-400">Project type</dt>
              <dd className="text-slate-100 font-medium mt-0.5">{a.label}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Support level</dt>
              <dd className={`font-medium mt-0.5 ${support.color}`}>{support.text}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Framework / version</dt>
              <dd className="text-slate-100 font-medium mt-0.5">{a.framework}{a.frameworkVersion ? ` ${a.frameworkVersion}` : ''}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Detection confidence</dt>
              <dd className="font-mono text-slate-100 mt-0.5 tabular-nums">{Math.round(a.confidence * 100)}%</dd>
            </div>
            <div>
              <dt className="text-slate-400">Language</dt>
              <dd className="text-slate-200 mt-0.5">{a.language}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Entry point</dt>
              <dd className="font-mono text-slate-200 mt-0.5 truncate">{a.mainEntryPoint || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Package manager</dt>
              <dd className="text-slate-200 mt-0.5">{a.packageManager || 'None'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Build system</dt>
              <dd className="text-slate-200 mt-0.5">{a.buildSystem || 'None'}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-100">Recommended Strategy</h2>
          <div>
            <p className="text-sm font-semibold text-blue-300">{adapter.name}</p>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">{adapter.description}</p>
          </div>
          <div className="text-xs space-y-2 border-t border-slate-800/80 pt-3">
            <p>
              <span className="text-slate-400">Required toolchains: </span>
              <span className="text-slate-200">{a.requiredToolchains.length > 0 ? a.requiredToolchains.join(', ') : 'None'}</span>
            </p>
            <p>
              <span className="text-slate-400">Expected outputs: </span>
              <span className="font-mono text-slate-200">{a.expectedOutputs.join(', ')}</span>
            </p>
            <p>
              <span className="text-slate-400">Assets: </span>
              <span className="font-mono text-slate-200 tabular-nums">
                {a.assetSummary.totalFiles} files · {formatBytes(a.assetSummary.totalBytes)} ({a.assetSummary.images} images, {a.assetSummary.scripts} code, {a.assetSummary.styles} styles)
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Compatibility Findings */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-100">Compatibility Findings</h2>
        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 divide-y divide-slate-800/70">
          {a.compatibilityFindings.length === 0 ? (
            <p className="p-5 text-xs text-slate-400">No notable compatibility findings reported.</p>
          ) : (
            a.compatibilityFindings.map((item) => (
              <div key={item.id} className="p-4 sm:px-5 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-medium ${
                      item.severity === 'Critical' || item.severity === 'High'
                        ? 'text-rose-400'
                        : item.severity === 'Medium'
                          ? 'text-amber-400'
                          : 'text-blue-400'
                    }`}
                  >
                    {item.severity}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-sm font-medium text-slate-100">{item.title}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{item.detail}</p>
                <p className="text-xs text-slate-400">Remediation: {item.remediation}</p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Dependencies & Missing Configs */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Dependencies ({a.dependencies.length} runtime{a.devDependenciesCount > 0 ? `, ${a.devDependenciesCount} dev` : ''})
          </h2>
          {a.dependencies.length === 0 ? (
            <p className="text-xs text-slate-400">No external runtime dependencies detected.</p>
          ) : (
            <ul className="divide-y divide-slate-800/70 max-h-60 overflow-y-auto text-xs">
              {a.dependencies.slice(0, 40).map((dep) => (
                <li key={`${dep.source}-${dep.name}`} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-200 truncate">{dep.name}</span>
                  <span className="font-mono text-slate-400 shrink-0">{dep.version}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-100">Missing Configs & Evidence</h2>
          <div className="space-y-2 text-xs">
            <p className="text-slate-400 font-medium">Missing or recommended configuration</p>
            {a.missingConfigs.length === 0 ? (
              <p className="text-emerald-400">All baseline configs detected.</p>
            ) : (
              <ul className="list-disc pl-5 text-slate-300 space-y-1">
                {a.missingConfigs.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-2 text-xs border-t border-slate-800/80 pt-3">
            <p className="text-slate-400 font-medium">Detection evidence</p>
            <ul className="list-disc pl-5 text-slate-300 space-y-1">
              {a.evidence.map((ev) => (
                <li key={ev}>{ev}</li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Adapted Workspace File Preview */}
      {adaptedPreviews.length > 0 && (
        <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">Adapted Build Workspace</h2>
              <p className="text-xs text-slate-400">Original uploaded source remains untouched. Generated wrapper files live separately.</p>
            </div>
          </div>
          <div className="grid md:grid-cols-12">
            <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-800/80 divide-y divide-slate-800/60 max-h-80 overflow-y-auto">
              {adaptedPreviews.map((file) => {
                const active = selectedPreview?.path === file.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setPreviewPath(file.path)}
                    className={`w-full text-left px-4 py-2.5 text-xs font-mono transition-colors truncate cursor-pointer ${
                      active ? 'bg-blue-500/15 text-blue-300' : 'text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    {file.path}
                  </button>
                );
              })}
            </div>
            <div className="md:col-span-8 bg-[#080C16] p-4 max-h-80 overflow-auto">
              {selectedPreview && (
                <pre className="text-[11px] leading-relaxed text-slate-300 font-mono whitespace-pre-wrap break-words">
                  {selectedPreview.content}
                </pre>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
