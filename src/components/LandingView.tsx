import { ArrowRight, Check, Info, ShieldAlert } from 'lucide-react';
import type { ToolchainProbeResult } from '../shared/types';
import type { NavView } from './Layout';

interface LandingViewProps {
  toolchain: ToolchainProbeResult | null;
  onNavigate: (view: NavView) => void;
}

const SUPPORT_ROWS = [
  { family: 'Static HTML / CSS / JS / PWA', route: 'Capacitor WebView wrapper', status: 'Supported' },
  { family: 'React, Vite, Vue, Angular, Svelte', route: 'Web build + Capacitor Android', status: 'Supported' },
  { family: 'Native Android (Kotlin / Java / Compose)', route: 'Gradle build workflow', status: 'Supported' },
  { family: 'Next.js', route: 'Static export when client-only; blocked if SSR/API routes exist', status: 'Conditional' },
  { family: 'Flutter / Dart', route: 'Flutter CLI GitHub Actions workflow', status: 'Conditional' },
  { family: 'Python (Kivy / BeeWare)', route: 'Buildozer / Briefcase CI template', status: 'Conditional' },
  { family: 'Godot', route: 'Requires export presets & templates', status: 'Conditional' },
  { family: 'Unity / Server-only backends', route: 'Licensed Unity CI or hosted API required', status: 'Blocked' },
];

export function LandingView({ toolchain, onNavigate }: LandingViewProps) {
  return (
    <div className="space-y-12">
      {/* Hero */}
      <section className="pt-4 lg:pt-8 grid lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-medium text-blue-400 mb-3">
            Project-to-Android Analysis & Build Preparation
          </p>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-50 leading-[1.15] text-balance">
            Analyze any project and prepare real Android builds from your browser.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300 max-w-2xl">
            Upload a ZIP archive or import a GitHub repository. ANKI APK inspects the source deterministically, selects the safest Android conversion adapter, generates Capacitor or Gradle configuration files, validates package settings, and packages verified source bundles with GitHub Actions workflows for APK and AAB compilation.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('import')}
              className="h-11 px-5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              Import Project
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="h-11 px-5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-200 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              Open Dashboard
            </button>
          </div>
        </div>

        {/* Honest Environment Summary */}
        <div className="lg:col-span-5 rounded-xl bg-[#0F1629] border border-slate-800/90 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Info className="w-4 h-4 text-blue-400 shrink-0" />
              Current Host Capabilities
            </div>
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
              Live probe of tools available on this server. ANKI APK never fabricates APK or AAB outputs when native compilers are absent.
            </p>
            <dl className="mt-5 space-y-3 text-sm border-t border-slate-800/80 pt-4">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Analysis & ZIP packaging</dt>
                <dd className="text-emerald-400 font-medium">Available</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">GitHub Actions workflow export</dt>
                <dd className="text-emerald-400 font-medium">Available</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Local APK/AAB compilation</dt>
                <dd className={`font-medium ${toolchain?.localApkCompilationAvailable ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {toolchain?.localApkCompilationAvailable ? 'Available' : 'Blocked (use CI)'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Gemini AI assistant</dt>
                <dd className={`font-medium ${toolchain?.geminiConfigured ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {toolchain?.geminiConfigured ? 'Configured' : 'Not configured'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">GitHub CI auto-dispatch</dt>
                <dd className={`font-medium ${toolchain?.githubActionsConfigured ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {toolchain?.githubActionsConfigured ? 'Configured' : 'Manual push / export'}
                </dd>
              </div>
            </dl>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="mt-5 text-xs text-blue-400 hover:text-blue-300 text-left font-medium cursor-pointer"
          >
            View full toolchain probe in Settings →
          </button>
        </div>
      </section>

      {/* Workflow Overview */}
      <section className="border-t border-slate-800/80 pt-10">
        <h2 className="font-display text-xl font-semibold text-slate-100">How the pipeline works</h2>
        <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { num: '01', title: 'Inspect safely', body: 'ZIP archives are verified for magic bytes, traversal safety, symlink rejection, and size limits before extraction.' },
            { num: '02', title: 'Select adapter', body: 'Deterministic detectors identify frameworks, backend routes, dependencies, and blockers without guessing.' },
            { num: '03', title: 'Configure Android', body: 'Set package ID, SDK range, orientation, icons, and least-privilege permissions in a separate adapted workspace.' },
            { num: '04', title: 'Build & verify', body: 'Download real SHA-256 verified source bundles and run the pinned GitHub Actions workflow for APK/AAB binaries.' },
          ].map((step) => (
            <div key={step.num} className="space-y-2">
              <p className="font-mono text-xs text-violet-400 tabular-nums">{step.num}</p>
              <h3 className="text-sm font-semibold text-slate-100">{step.title}</h3>
              <p className="text-xs leading-relaxed text-slate-400">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Compatibility Matrix */}
      <section className="border-t border-slate-800/80 pt-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-100">Honest Compatibility Matrix</h2>
            <p className="text-sm text-slate-400 mt-1">Not every project can be converted automatically. Blockers are reported directly.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('docs')}
            className="text-xs text-blue-400 hover:text-blue-300 font-medium whitespace-nowrap cursor-pointer text-left"
          >
            Read documentation →
          </button>
        </div>

        <div className="rounded-xl bg-[#0F1629] border border-slate-800/90 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[540px]">
            <thead>
              <tr className="border-b border-slate-800/90 text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">Project family</th>
                <th className="py-3 px-4 font-medium">Conversion route</th>
                <th className="py-3 px-4 font-medium">Support</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-[13px]">
              {SUPPORT_ROWS.map((row) => (
                <tr key={row.family} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 px-4 text-slate-100 font-medium">{row.family}</td>
                  <td className="py-3 px-4 text-slate-400">{row.route}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {row.status === 'Supported' ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                        <Check className="w-3.5 h-3.5" />
                        {row.status}
                      </span>
                    ) : row.status === 'Conditional' ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                        <Info className="w-3.5 h-3.5" />
                        {row.status}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-rose-400 font-medium">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        {row.status}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
