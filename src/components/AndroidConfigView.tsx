import { Check, Lock, Save } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { ProjectDetailResponse } from '../api/client';
import { api } from '../api/client';
import type { AndroidConfig } from '../shared/types';
import { AVAILABLE_ANDROID_PERMISSIONS, slugifyAppNameToPackageId, validateAndroidConfig } from '../shared/validators';
import type { NavView } from './Layout';

interface AndroidConfigViewProps {
  detail: ProjectDetailResponse | null;
  onSaved: () => Promise<void>;
  onNavigate: (view: NavView) => void;
}

export function AndroidConfigView({ detail, onSaved, onNavigate }: AndroidConfigViewProps) {
  const [form, setForm] = useState<AndroidConfig | null>(detail?.project.androidConfig ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (detail) setForm(detail.project.androidConfig);
  }, [detail?.project.id]);

  if (!detail || !form) {
    return (
      <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-10 text-center">
        <p className="text-sm font-medium text-slate-200">No project selected</p>
        <p className="text-xs text-slate-400 mt-1">Select a project first to edit Android package settings.</p>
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

  const liveValidation = validateAndroidConfig(form);

  const handleAutoFill = () => {
    const cleanName = detail.project.name.replace(/\(Sample.*?\)/i, '').trim().slice(0, 40) || 'My Android App';
    setError(null);
    setSavedNotice('Recommended Android defaults filled in. Review or click Save & Regenerate.');
    setForm({
      ...form,
      appName: cleanName,
      packageId: slugifyAppNameToPackageId(cleanName),
      versionName: '1.0.0',
      versionCode: 1,
      minSdk: 24,
      targetSdk: 35,
      orientation: 'portrait',
      internetAccess: true,
      cleartextTraffic: false,
      themeColor: '#0F1629',
      statusBarStyle: 'light',
      splashBackgroundColor: '#080C16',
      adaptiveIconBgColor: '#1D4ED8',
      adaptiveIconLabel: cleanName.slice(0, 2).toUpperCase(),
      permissions: ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE'],
    });
  };

  const togglePermission = (permId: string) => {
    setForm((prev) => {
      if (!prev) return prev;
      const exists = prev.permissions.includes(permId);
      const next = exists ? prev.permissions.filter((p) => p !== permId) : [...prev.permissions, permId];
      return { ...prev, permissions: next, internetAccess: next.includes('android.permission.INTERNET') };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);
    if (!liveValidation.valid) {
      setError(liveValidation.errors.join(' '));
      return;
    }

    setBusy(true);
    try {
      const res = await api.saveAndroidConfig(detail.project.id, form);
      setSavedNotice(`Saved settings and regenerated ${res.regeneratedFiles.length} adapted workspace file(s).`);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Android configuration.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">Android Package Configuration</h1>
          <p className="text-sm text-slate-400 mt-1">
            Click Auto-Fill Defaults if you are unsure what to enter, then Save & Regenerate.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoFill}
            className="h-10 px-3.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer"
          >
            Auto-Fill Defaults
          </button>
          <button
            type="submit"
            disabled={busy || !liveValidation.valid}
            className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {busy ? 'Saving…' : 'Save & Regenerate'}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-rose-950/45 border border-rose-500/40 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/40 p-4 text-sm text-emerald-200 inline-flex items-center gap-2 w-full">
          <Check className="w-4 h-4 shrink-0" />
          {savedNotice}
        </div>
      )}
      {!liveValidation.valid && (
        <div className="rounded-lg bg-amber-950/30 border border-amber-500/35 p-4 text-xs text-amber-200 space-y-1">
          {liveValidation.errors.map((err) => (
            <p key={err}>• {err}</p>
          ))}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Main fields */}
        <div className="lg:col-span-8 space-y-6">
          <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-100">Identity & Versioning</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cfg-appname" className="block text-xs font-medium text-slate-300 mb-1.5">Application name</label>
                <input
                  id="cfg-appname"
                  type="text"
                  value={form.appName}
                  onChange={(e) => setForm({ ...form, appName: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cfg-pkgid" className="block text-xs font-medium text-slate-300 mb-1.5">Package / application ID</label>
                <input
                  id="cfg-pkgid"
                  type="text"
                  value={form.packageId}
                  onChange={(e) => setForm({ ...form, packageId: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cfg-vername" className="block text-xs font-medium text-slate-300 mb-1.5">Version name</label>
                <input
                  id="cfg-vername"
                  type="text"
                  value={form.versionName}
                  onChange={(e) => setForm({ ...form, versionName: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cfg-vercode" className="block text-xs font-medium text-slate-300 mb-1.5">Version code</label>
                <input
                  id="cfg-vercode"
                  type="number"
                  min={1}
                  value={form.versionCode}
                  onChange={(e) => setForm({ ...form, versionCode: Number(e.target.value) })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cfg-minsdk" className="block text-xs font-medium text-slate-300 mb-1.5">Minimum SDK</label>
                <input
                  id="cfg-minsdk"
                  type="number"
                  min={21}
                  max={36}
                  value={form.minSdk}
                  onChange={(e) => setForm({ ...form, minSdk: Number(e.target.value) })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cfg-targetsdk" className="block text-xs font-medium text-slate-300 mb-1.5">Target SDK</label>
                <input
                  id="cfg-targetsdk"
                  type="number"
                  min={24}
                  max={36}
                  value={form.targetSdk}
                  onChange={(e) => setForm({ ...form, targetSdk: Number(e.target.value) })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 tabular-nums focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-100">Display, Theme & Network</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cfg-orient" className="block text-xs font-medium text-slate-300 mb-1.5">Orientation</label>
                <select
                  id="cfg-orient"
                  value={form.orientation}
                  onChange={(e) => setForm({ ...form, orientation: e.target.value as AndroidConfig['orientation'] })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  <option value="unspecified">Unspecified (auto-rotate)</option>
                  <option value="portrait">Portrait locked</option>
                  <option value="landscape">Landscape locked</option>
                </select>
              </div>
              <div>
                <label htmlFor="cfg-sb" className="block text-xs font-medium text-slate-300 mb-1.5">Status bar icons</label>
                <select
                  id="cfg-sb"
                  value={form.statusBarStyle}
                  onChange={(e) => setForm({ ...form, statusBarStyle: e.target.value as 'light' | 'dark' })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  <option value="light">Light icons (for dark bar)</option>
                  <option value="dark">Dark icons (for light bar)</option>
                </select>
              </div>
              <div>
                <label htmlFor="cfg-theme" className="block text-xs font-medium text-slate-300 mb-1.5">Theme / bar color</label>
                <input
                  id="cfg-theme"
                  type="text"
                  value={form.themeColor}
                  onChange={(e) => setForm({ ...form, themeColor: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="cfg-splash" className="block text-xs font-medium text-slate-300 mb-1.5">Splash background</label>
                <input
                  id="cfg-splash"
                  type="text"
                  value={form.splashBackgroundColor}
                  onChange={(e) => setForm({ ...form, splashBackgroundColor: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100"
                />
              </div>
            </div>
            <label className="flex items-start gap-3 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={form.cleartextTraffic}
                onChange={(e) => setForm({ ...form, cleartextTraffic: e.target.checked })}
                className="mt-0.5 w-4 h-4 accent-blue-600"
              />
              <span>Allow HTTP cleartext traffic (not recommended for production; keep disabled for HTTPS-only security)</span>
            </label>
          </section>

          <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-100">Permissions (Least Privilege)</h2>
            <div className="divide-y divide-slate-800/70">
              {AVAILABLE_ANDROID_PERMISSIONS.map((perm) => {
                const checked = form.permissions.includes(perm.id);
                return (
                  <label key={perm.id} className="py-3 flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(perm.id)}
                      className="mt-0.5 w-4 h-4 accent-blue-600 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-100">
                        {perm.label}{' '}
                        {perm.dangerous && <span className="text-amber-400 font-normal">· runtime prompt</span>}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{perm.reason} ({perm.id})</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        {/* Preview & Signing */}
        <div className="lg:col-span-4 space-y-6">
          <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-100">Adaptive Icon & Splash Preview</h2>
            <div className="rounded-xl p-6 flex flex-col items-center justify-center border border-slate-800" style={{ backgroundColor: form.splashBackgroundColor }}>
              <div
                className="w-20 h-20 rounded-2xl flex items-center justify-center font-display text-2xl font-bold text-white border border-white/15"
                style={{ backgroundColor: form.adaptiveIconBgColor }}
              >
                {form.adaptiveIconLabel || form.appName.slice(0, 2).toUpperCase()}
              </div>
              <p className="mt-3 text-sm font-medium text-slate-100 truncate max-w-full">{form.appName}</p>
              <p className="text-[11px] font-mono text-slate-400 truncate max-w-full">{form.packageId}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cfg-iconbg" className="block text-xs font-medium text-slate-300 mb-1">Icon background</label>
                <input
                  id="cfg-iconbg"
                  type="text"
                  value={form.adaptiveIconBgColor}
                  onChange={(e) => setForm({ ...form, adaptiveIconBgColor: e.target.value })}
                  className="w-full h-10 px-2.5 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="cfg-iconlabel" className="block text-xs font-medium text-slate-300 mb-1">Monogram</label>
                <input
                  id="cfg-iconlabel"
                  type="text"
                  maxLength={3}
                  value={form.adaptiveIconLabel}
                  onChange={(e) => setForm({ ...form, adaptiveIconLabel: e.target.value.toUpperCase() })}
                  className="w-full h-10 px-2.5 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-violet-400" />
              <h2 className="font-display text-base font-semibold text-slate-100">Release Signing</h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Debug APKs use a temporary Gradle key for personal testing. Release APKs/AABs for Google Play require your own backed-up keystore supplied as GitHub Actions secrets — never upload passwords here.
            </p>
            <div>
              <label htmlFor="cfg-signmode" className="block text-xs font-medium text-slate-300 mb-1.5">Signing mode</label>
              <select
                id="cfg-signmode"
                value={form.signing.mode}
                onChange={(e) => {
                  const mode = e.target.value as AndroidConfig['signing']['mode'];
                  setForm({
                    ...form,
                    signing: {
                      ...form.signing,
                      mode,
                      playStoreReady: false,
                      notes:
                        mode === 'user-release-secrets'
                          ? 'Ensure ANDROID_KEYSTORE_BASE64, alias, and passwords are configured in GitHub repository secrets.'
                          : 'Not Play Store-ready without a user-owned release keystore.',
                    },
                  });
                }}
                className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100"
              >
                <option value="unsigned">Unsigned (blocked for Play Store)</option>
                <option value="debug">Debug signing (device testing only)</option>
                <option value="user-release-secrets">CI release secrets (GitHub Actions)</option>
              </select>
            </div>
            {form.signing.mode === 'user-release-secrets' && (
              <div>
                <label htmlFor="cfg-alias" className="block text-xs font-medium text-slate-300 mb-1.5">Expected key alias (reference only)</label>
                <input
                  id="cfg-alias"
                  type="text"
                  value={form.signing.keystoreAlias}
                  onChange={(e) => setForm({ ...form, signing: { ...form.signing, keystoreAlias: e.target.value } })}
                  placeholder="upload"
                  className="w-full h-10 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100"
                />
              </div>
            )}
            <p className="text-xs font-medium text-amber-400">
              Play Store status: Not verified until signed on CI with your release keystore.
            </p>
          </section>
        </div>
      </div>
    </form>
  );
}
