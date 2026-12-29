import { Copy, Play, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { ProjectDetailResponse } from '../api/client';
import { api } from '../api/client';
import type { BuildTarget, ToolchainProbeResult } from '../shared/types';
import { formatDateTime, jobStatusColor, jobStatusLabel } from '../utils/format';
import type { NavView } from './Layout';

interface BuildConsoleViewProps {
  detail: ProjectDetailResponse | null;
  toolchain: ToolchainProbeResult | null;
  onBuildCompleted: () => Promise<void>;
  onNavigate: (view: NavView) => void;
}

export function BuildConsoleView({ detail, toolchain, onBuildCompleted, onNavigate }: BuildConsoleViewProps) {
  const [targets, setTargets] = useState<BuildTarget[]>(['source-bundle', 'debug-apk', 'release-apk', 'release-aab']);
  const [dispatchToGitHub, setDispatchToGitHub] = useState(false);
  const [githubRepo, setGithubRepo] = useState('');
  const [githubRef, setGithubRef] = useState('main');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!detail) {
    return (
      <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-10 text-center">
        <p className="text-sm font-medium text-slate-200">No project selected</p>
        <p className="text-xs text-slate-400 mt-1">Select a project from the Dashboard to run preflight packaging or cloud CI builds.</p>
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="mt-4 h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer"
        >
          Open Dashboard
        </button>
      </div>
    );
  }

  const latestBuild = detail.builds[0] || null;
  const workflowPreview =
    latestBuild?.workflowYaml ||
    detail.adaptedPreviews.find((f) => f.path.endsWith('.yml'))?.content ||
    '';

  const toggleTarget = (t: BuildTarget) => {
    setTargets((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handleRunBuild = async () => {
    setError(null);
    if (targets.length === 0) {
      setError('Select at least one output target.');
      return;
    }
    setBusy(true);
    try {
      await api.runBuild(detail.project.id, {
        targets,
        dispatchToGitHub,
        githubRepo: githubRepo.trim() || undefined,
        githubRef: githubRef.trim() || 'main',
      });
      await onBuildCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Build request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyWorkflow = async () => {
    if (!workflowPreview) return;
    await navigator.clipboard.writeText(workflowPreview).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">Build Console</h1>
          <p className="text-sm text-slate-400 mt-1">
            {detail.project.name} · Adapter <span className="font-mono text-slate-300">{detail.project.analysis.recommendedAdapter}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('artifacts')}
          className="h-10 px-3.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer"
        >
          View Artifacts →
        </button>
      </div>

      {/* Controls */}
      <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-5">
        <div>
          <p className="text-xs font-medium text-slate-300 mb-2">Output targets</p>
          <div className="flex flex-wrap gap-3">
            {[
              { id: 'source-bundle' as const, label: 'source-project.zip + build-report.json' },
              { id: 'debug-apk' as const, label: 'app-debug.apk (CI)' },
              { id: 'release-apk' as const, label: 'app-release.apk (CI + signing)' },
              { id: 'release-aab' as const, label: 'app-release.aab (CI + signing)' },
            ].map((item) => (
              <label
                key={item.id}
                className="min-h-[40px] px-3 rounded-lg bg-[#080C16] border border-slate-700 inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={targets.includes(item.id)}
                  onChange={() => toggleTarget(item.id)}
                  className="accent-blue-600 w-3.5 h-3.5"
                />
                {item.label}
              </label>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-800/80 pt-4 space-y-3">
          <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={dispatchToGitHub}
              onChange={(e) => setDispatchToGitHub(e.target.checked)}
              className="mt-0.5 accent-blue-600 w-4 h-4"
            />
            <span>
              Dispatch build to GitHub Actions workflow ({toolchain?.githubActionsConfigured ? 'server token configured' : 'requires server GITHUB_ACTIONS_TOKEN'})
            </span>
          </label>
          {dispatchToGitHub && (
            <div className="grid sm:grid-cols-2 gap-3 max-w-xl">
              <input
                type="text"
                aria-label="Target GitHub repository"
                value={githubRepo}
                onChange={(e) => setGithubRepo(e.target.value)}
                placeholder="owner/repo"
                className="h-10 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100"
              />
              <input
                type="text"
                aria-label="Target Git branch"
                value={githubRef}
                onChange={(e) => setGithubRef(e.target.value)}
                placeholder="main"
                className="h-10 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleRunBuild}
            className="h-11 px-5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {busy ? 'Running Preflight & Packaging…' : 'Run Preflight & Package Build'}
          </button>
          <span className="text-xs text-slate-400">
            {toolchain?.localApkCompilationAvailable
              ? 'Local compilation available.'
              : 'Local host produces real ZIP/JSON bundles; APK/AAB targets are honestly marked Blocked until run on CI.'}
          </span>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-rose-950/45 border border-rose-500/40 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Real Log Output */}
      <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              {latestBuild ? `Job ${latestBuild.id}` : 'Build Log Output'}
            </h2>
            {latestBuild && (
              <p className="text-xs text-slate-400 mt-0.5">
                <span className={`font-medium ${jobStatusColor(latestBuild.status)}`}>{jobStatusLabel(latestBuild.status)}</span>
                <span aria-hidden="true"> · </span>
                <span>exit {latestBuild.exitCode ?? '—'}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">{latestBuild.durationMs ?? 0} ms</span>
                <span aria-hidden="true"> · </span>
                <span>{formatDateTime(latestBuild.startedAt)}</span>
              </p>
            )}
          </div>
          {latestBuild?.githubRunUrl && (
            <a
              href={latestBuild.githubRunUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-blue-400 hover:text-blue-300 font-medium"
            >
              Open GitHub Actions →
            </a>
          )}
        </div>

        <div className="bg-[#080C16] p-4 max-h-80 overflow-y-auto font-mono text-[11px] leading-relaxed space-y-1.5">
          {!latestBuild ? (
            <p className="text-slate-500">No build run executed for this project yet.</p>
          ) : (
            latestBuild.logs.map((entry, idx) => (
              <div key={`${entry.timestamp}-${idx}`} className="flex flex-col sm:flex-row sm:gap-3">
                <span className="text-slate-500 shrink-0 tabular-nums">{entry.timestamp.slice(11, 19)}</span>
                <span
                  className={`shrink-0 uppercase w-14 ${
                    entry.level === 'success'
                      ? 'text-emerald-400'
                      : entry.level === 'warn'
                        ? 'text-amber-400'
                        : entry.level === 'error'
                          ? 'text-rose-400'
                          : 'text-blue-400'
                  }`}
                >
                  {entry.level}
                </span>
                <span className="text-violet-400 shrink-0">[{entry.step}]</span>
                <span className="text-slate-200 break-words">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Workflow YAML */}
      {workflowPreview && (
        <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">Generated GitHub Actions Workflow</h2>
              <p className="text-xs text-slate-400 font-mono">.github/workflows/anki-apk-build.yml</p>
            </div>
            <button
              type="button"
              onClick={handleCopyWorkflow}
              className="h-9 px-3 rounded-lg border border-slate-700 hover:border-slate-500 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied' : 'Copy YAML'}
            </button>
          </div>
          <pre className="bg-[#080C16] p-4 text-[11px] font-mono text-slate-300 max-h-72 overflow-auto whitespace-pre-wrap">
            {workflowPreview}
          </pre>
        </section>
      )}
    </div>
  );
}
