import { Check, RefreshCw, Save, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { SettingsResponse } from '../api/client';
import { api } from '../api/client';
import type { AppSettings } from '../shared/types';
import { formatDateTime } from '../utils/format';

interface SettingsViewProps {
  data: SettingsResponse | null;
  onRefresh: () => Promise<void>;
}

export function SettingsView({ data, onRefresh }: SettingsViewProps) {
  const [form, setForm] = useState<AppSettings | null>(data?.settings ?? null);
  const [busy, setBusy] = useState(false);
  const [cleanupMsg, setCleanupMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.settings) setForm(data.settings);
  }, [data]);

  if (!data || !form) {
    return <div className="h-72 rounded-xl bg-[#0F1629] border border-slate-800/80 animate-pulse" />;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSavedMsg(null);
    try {
      await api.saveSettings(form);
      setSavedMsg('Server settings updated.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleCleanup = async () => {
    setBusy(true);
    setCleanupMsg(null);
    try {
      const res = await api.runCleanup();
      setCleanupMsg(`Cleanup finished: removed ${res.removedArtifacts} expired artifact(s) and ${res.removedDirs} empty dir(s).`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">Settings & Integrations</h1>
          <p className="text-sm text-slate-400 mt-1">
            Server secrets (Gemini API key, GitHub Actions token) are configured exclusively in server environment variables.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="h-10 px-3.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Re-probe Toolchain
        </button>
      </div>

      {/* Preferences Form */}
      <form onSubmit={handleSave} className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-100">Pipeline & AI Defaults</h2>
          <button
            type="button"
            onClick={() => {
              setForm({
                aiDefaultModel: 'gemini-helium',
                aiRateLimitPerHour: 20,
                retentionHours: 72,
                defaultMinSdk: 24,
                defaultTargetSdk: 35,
                githubActionsRepo: form.githubActionsRepo,
                githubActionsWorkflow: 'anki-apk-build.yml',
              });
              setSavedMsg('Recommended defaults filled in. Click Save Settings to apply.');
            }}
            className="h-9 px-3 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 cursor-pointer"
          >
            Fill Recommended Defaults
          </button>
        </div>

        <p className="text-xs text-slate-300 bg-[#080C16] border border-slate-800 rounded-lg p-3">
          {data.toolchain.geminiConfigured
            ? 'Gemini AI is already active automatically on the server (no API key box needed).'
            : 'Gemini AI is not configured on this server yet; deterministic analysis still works without it.'}
        </p>

        {error && <p role="alert" className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/35 rounded-lg p-3">{error}</p>}
        {savedMsg && (
          <p className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/35 rounded-lg p-3 inline-flex items-center gap-1.5 w-full">
            <Check className="w-4 h-4" />
            {savedMsg}
          </p>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="set-model" className="block text-xs font-medium text-slate-300 mb-1.5">Default Gemini model</label>
            <select
              id="set-model"
              value={form.aiDefaultModel}
              onChange={(e) => setForm({ ...form, aiDefaultModel: e.target.value as AppSettings['aiDefaultModel'] })}
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100"
            >
              <option value="gemini-helium">gemini-helium</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-rate" className="block text-xs font-medium text-slate-300 mb-1.5">AI rate limit (req/hr)</label>
            <input
              id="set-rate"
              type="number"
              min={1}
              max={200}
              value={form.aiRateLimitPerHour}
              onChange={(e) => setForm({ ...form, aiRateLimitPerHour: Number(e.target.value) })}
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-ret" className="block text-xs font-medium text-slate-300 mb-1.5">Artifact retention (hours)</label>
            <input
              id="set-ret"
              type="number"
              min={1}
              max={720}
              value={form.retentionHours}
              onChange={(e) => setForm({ ...form, retentionHours: Number(e.target.value) })}
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-minsdk" className="block text-xs font-medium text-slate-300 mb-1.5">Default minSdk</label>
            <input
              id="set-minsdk"
              type="number"
              min={21}
              max={36}
              value={form.defaultMinSdk}
              onChange={(e) => setForm({ ...form, defaultMinSdk: Number(e.target.value) })}
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-tsdk" className="block text-xs font-medium text-slate-300 mb-1.5">Default targetSdk</label>
            <input
              id="set-tsdk"
              type="number"
              min={24}
              max={36}
              value={form.defaultTargetSdk}
              onChange={(e) => setForm({ ...form, defaultTargetSdk: Number(e.target.value) })}
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="set-ghrepo" className="block text-xs font-medium text-slate-300 mb-1.5">Default CI repo (owner/repo)</label>
            <input
              id="set-ghrepo"
              type="text"
              value={form.githubActionsRepo}
              onChange={(e) => setForm({ ...form, githubActionsRepo: e.target.value })}
              placeholder="your-org/android-builds"
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save Settings
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleCleanup}
            className="h-10 px-4 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Run Retention Cleanup
          </button>
        </div>
        {cleanupMsg && <p className="text-xs text-slate-300">{cleanupMsg}</p>}
      </form>

      {/* Toolchain Probe */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-100">Live Server Toolchain Probe</h2>
        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[540px]">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">Tool</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Version</th>
                <th className="py-3 px-4 font-medium">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-[13px]">
              {data.toolchain.tools.map((tool) => (
                <tr key={tool.name}>
                  <td className="py-3 px-4 font-medium text-slate-100">{tool.name}</td>
                  <td className={`py-3 px-4 font-medium text-xs ${tool.available ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {tool.available ? 'Installed' : 'Unavailable'}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-400 truncate max-w-[200px]">{tool.version || '—'}</td>
                  <td className="py-3 px-4 text-xs text-slate-400">{tool.requiredFor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Security Event Log */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-100">Recent Security Events</h2>
        <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 divide-y divide-slate-800/70 max-h-64 overflow-y-auto">
          {data.securityEvents.length === 0 ? (
            <p className="p-4 text-xs text-slate-400">No security events recorded yet.</p>
          ) : (
            data.securityEvents.map((ev, i) => (
              <div key={`${ev.timestamp}-${i}`} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-xs">
                <span className="font-mono text-slate-500 shrink-0 tabular-nums">{formatDateTime(ev.timestamp)}</span>
                <span className="font-mono text-violet-400 shrink-0">{ev.event}</span>
                <span className="text-slate-300 break-words">{ev.detail}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
