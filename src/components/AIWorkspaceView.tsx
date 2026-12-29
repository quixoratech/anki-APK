import { Check, ShieldAlert, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { ProjectDetailResponse } from '../api/client';
import { api } from '../api/client';
import type { AIAnalysisRecord, ToolchainProbeResult } from '../shared/types';
import { formatDateTime } from '../utils/format';
import type { NavView } from './Layout';

interface AIWorkspaceViewProps {
  detail: ProjectDetailResponse | null;
  toolchain: ToolchainProbeResult | null;
  onRefreshProject: () => Promise<void>;
  onNavigate: (view: NavView) => void;
}

export function AIWorkspaceView({ detail, toolchain, onRefreshProject, onNavigate }: AIWorkspaceViewProps) {
  const [task, setTask] = useState<AIAnalysisRecord['task']>('explain-project');
  const [model, setModel] = useState<'gemini-helium' | 'gemini-3.5-flash-lite'>(
    toolchain?.aiDefaultModel === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-helium',
  );
  const [extraContext, setExtraContext] = useState('');
  const [busy, setBusy] = useState(false);
  const [applyingPath, setApplyingPath] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<AIAnalysisRecord | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!detail) {
    return (
      <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-10 text-center">
        <p className="text-sm font-medium text-slate-200">No project selected</p>
        <p className="text-xs text-slate-400 mt-1">Select a project from the Dashboard before running AI analysis.</p>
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

  const displayedResult = latestResult || detail.aiHistory[0] || null;

  const handleRun = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api.runAI(detail.project.id, {
        task,
        model,
        extraContext: extraContext.trim() || undefined,
      });
      setLatestResult(result);
      await onRefreshProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI service.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyFile = async (filePath: string, content: string) => {
    setApplyingPath(filePath);
    setError(null);
    setMessage(null);
    try {
      const res = await api.applyAIFile(detail.project.id, { path: filePath, content });
      setMessage(`Applied "${res.appliedPath}" safely to the adapted workspace.`);
      await onRefreshProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply suggested file.');
    } finally {
      setApplyingPath(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">AI Analysis & Repair Workspace</h1>
        <p className="text-sm text-slate-400 mt-1">
          Optional server-side Gemini assistant · Gemini explains and proposes configs; real compilation always runs on build toolchains.
        </p>
      </div>

      {toolchain?.geminiConfigured ? (
        <div className="rounded-xl bg-emerald-950/30 border border-emerald-500/35 p-4 text-xs text-emerald-200 leading-relaxed">
          Gemini AI is already active automatically on the server — you do not need to enter or create any API key. Just click Run AI Assistant below.
        </div>
      ) : (
        <div className="rounded-xl bg-amber-950/30 border border-amber-500/35 p-4 text-xs text-amber-200 leading-relaxed">
          GEMINI_API_KEY is not configured on the server. Deterministic analysis, adapter generation, and ZIP packaging remain fully operational. Configure the secret on your server environment to enable live AI suggestions.
        </div>
      )}

      {/* Controls */}
      <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ai-task" className="block text-xs font-medium text-slate-300 mb-1.5">
              Analysis task
            </label>
            <select
              id="ai-task"
              value={task}
              onChange={(e) => setTask(e.target.value as AIAnalysisRecord['task'])}
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
            >
              <option value="explain-project">Explain structure & Android strategy</option>
              <option value="repair-config">Propose config/wrapper repairs</option>
              <option value="explain-log">Explain build or preflight errors</option>
              <option value="summarize-qa">Summarize QA & release readiness</option>
            </select>
          </div>
          <div>
            <label htmlFor="ai-model" className="block text-xs font-medium text-slate-300 mb-1.5">
              Server model
            </label>
            <select
              id="ai-model"
              value={model}
              onChange={(e) => setModel(e.target.value as 'gemini-helium' | 'gemini-3.5-flash-lite')}
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
            >
              <option value="gemini-helium">gemini-helium (balanced default)</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (lightweight)</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="ai-context" className="block text-xs font-medium text-slate-300 mb-1.5">
            Optional context or pasted build log excerpt
          </label>
          <textarea
            id="ai-context"
            rows={4}
            value={extraContext}
            onChange={(e) => setExtraContext(e.target.value)}
            placeholder="Paste a Gradle/Capacitor error message or specific question (never paste passwords or private keys)."
            className="w-full p-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-200 placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleRun}
            className="h-11 px-5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {busy ? 'Running AI Analysis…' : 'Run AI Assistant'}
          </button>
          <span className="text-xs text-slate-400">
            Rate limit: {toolchain?.aiRateLimitPerHour ?? 20} requests/hour · Every generated file is safety-checked before apply
          </span>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-rose-950/45 border border-rose-500/40 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/40 p-4 text-sm text-emerald-200">
          {message}
        </div>
      )}

      {/* Result */}
      {displayedResult && (
        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="text-xs text-slate-400">
              <span
                className={`font-semibold ${
                  displayedResult.status === 'completed'
                    ? 'text-emerald-400'
                    : displayedResult.status === 'rate-limited' || displayedResult.status === 'unavailable'
                      ? 'text-amber-400'
                      : 'text-rose-400'
                }`}
              >
                {displayedResult.status}
              </span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono">{displayedResult.model}</span>
              <span aria-hidden="true"> · </span>
              <span>{displayedResult.task}</span>
              <span aria-hidden="true"> · </span>
              <span>{formatDateTime(displayedResult.createdAt)}</span>
            </div>
            {displayedResult.latencyMs !== undefined && (
              <span className="font-mono text-xs text-slate-400 tabular-nums">{displayedResult.latencyMs} ms</span>
            )}
          </div>

          <p className="text-sm text-slate-200 leading-relaxed">{displayedResult.summary}</p>

          {displayedResult.errorMessage && (
            <p className="text-xs font-mono text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded-lg p-3">
              {displayedResult.errorMessage}
            </p>
          )}

          {displayedResult.recommendations.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-300">Recommendations</h3>
              <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1.5 leading-relaxed">
                {displayedResult.recommendations.map((rec) => (
                  <li key={rec}>{rec}</li>
                ))}
              </ul>
            </div>
          )}

          {displayedResult.suggestedFiles.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-300">Safety-Checked File Suggestions</h3>
              {displayedResult.suggestedFiles.map((file) => (
                <div key={file.path} className="rounded-lg bg-[#080C16] border border-slate-800 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-slate-100 truncate">{file.path}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{file.reason}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {file.safetyStatus === 'safe' ? (
                        <>
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                            <Check className="w-3.5 h-3.5" />
                            Passed safety check
                          </span>
                          <button
                            type="button"
                            disabled={applyingPath === file.path}
                            onClick={() => handleApplyFile(file.path, file.content)}
                            className="h-8 px-3 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                          >
                            {applyingPath === file.path ? 'Applying…' : 'Apply to Workspace'}
                          </button>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-rose-400 font-medium">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Rejected by safety check
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="px-4 py-2 text-[11px] text-slate-400 border-b border-slate-800/60">
                    {file.safetyNotes.join(' ')}
                  </p>
                  <pre className="p-4 text-[11px] font-mono text-slate-300 max-h-60 overflow-auto whitespace-pre-wrap">
                    {file.content}
                  </pre>
                </div>
              ))}
            </div>
          )}

          {displayedResult.limitations.length > 0 && (
            <div className="border-t border-slate-800/80 pt-3">
              <p className="text-xs font-medium text-slate-400 mb-1">Limitations</p>
              <ul className="list-disc pl-5 text-xs text-slate-400 space-y-1">
                {displayedResult.limitations.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
