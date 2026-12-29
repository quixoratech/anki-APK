import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { QAReportRecord, QAStatus } from '../shared/types';
import { formatDateTime, qaStatusColor } from '../utils/format';

interface QAViewProps {
  report: QAReportRecord | null;
  loading: boolean;
  onRunAudit: () => Promise<void>;
}

export function QAView({ report, loading, onRunAudit }: QAViewProps) {
  const [filter, setFilter] = useState<'ALL' | QAStatus>('ALL');
  const [busy, setBusy] = useState(false);

  const handleRun = async () => {
    setBusy(true);
    try {
      await onRunAudit();
    } finally {
      setBusy(false);
    }
  };

  if (loading && !report) {
    return <div className="h-72 rounded-xl bg-[#0F1629] border border-slate-800/80 animate-pulse" />;
  }

  if (!report) {
    return (
      <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-10 text-center">
        <p className="text-sm text-slate-300">No QA report generated yet.</p>
        <button
          type="button"
          onClick={handleRun}
          className="mt-4 h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer"
        >
          Run 20-Scope Audit
        </button>
      </div>
    );
  }

  const scopes = report.scopes.filter((s) => filter === 'ALL' || s.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">20-Scope QA & Testing Report</h1>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
            {report.environmentNote} Last run {formatDateTime(report.generatedAt)}.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleRun}
          className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          {busy ? 'Running Audit…' : 'Re-run 20 Checks'}
        </button>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total scopes', value: report.summary.total, color: 'text-slate-100' },
          { label: 'PASS', value: report.summary.pass, color: 'text-emerald-400' },
          { label: 'FAIL', value: report.summary.fail, color: 'text-rose-400' },
          { label: 'BLOCKED', value: report.summary.blocked, color: 'text-amber-400' },
          { label: 'NOT TESTED', value: report.summary.notTested, color: 'text-slate-400' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-4">
            <p className="text-xs text-slate-400">{item.label}</p>
            <p className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${item.color}`}>{item.value}</p>
          </div>
        ))}
      </div>

      {/* Status Filter */}
      <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#0F1629] border border-slate-800/80 gap-1">
        {(['ALL', 'PASS', 'BLOCKED', 'FAIL', 'NOT TESTED'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`h-8 px-3 rounded-md text-xs font-medium cursor-pointer ${
              filter === st ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Scopes List */}
      <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 divide-y divide-slate-800/70">
        {scopes.map((scope) => (
          <div key={scope.id} className="p-4 sm:p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-100">
                <span className="font-mono text-xs text-slate-500 mr-2 tabular-nums">{String(scope.id).padStart(2, '0')}</span>
                {scope.scope}
              </div>
              <span className={`font-mono text-xs font-semibold ${qaStatusColor(scope.status)}`}>{scope.status}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{scope.evidence}</p>
            <p className="text-[11px] text-slate-400">
              Inspected: <span className="font-mono">{scope.filesInspected.join(', ')}</span>
            </p>
            {scope.findings.length > 0 && (
              <div className="pt-1 space-y-1">
                {scope.findings.map((f, idx) => (
                  <p key={`${scope.id}-f-${idx}`} className="text-xs text-slate-300">
                    <span
                      className={`font-medium ${
                        f.severity === 'Critical' || f.severity === 'High'
                          ? 'text-rose-400'
                          : f.severity === 'Medium'
                            ? 'text-amber-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {f.severity}:
                    </span>{' '}
                    {f.summary} <span className="text-slate-400">Fix: {f.recommendedFix}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
