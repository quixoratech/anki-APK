import { ArrowRight, Trash2 } from 'lucide-react';
import type { DashboardSummary } from '../shared/types';
import { formatDateTime, jobStatusColor, jobStatusLabel, supportLevelStyle } from '../utils/format';
import type { NavView } from './Layout';

interface DashboardViewProps {
  data: DashboardSummary | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSelectProject: (projectId: string, goTo?: NavView) => void;
  onDeleteProject: (projectId: string) => void;
  onNavigate: (view: NavView) => void;
}

export function DashboardView({
  data,
  loading,
  error,
  onRefresh,
  onSelectProject,
  onDeleteProject,
  onNavigate,
}: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 bg-slate-800/60 rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-[#0F1629] border border-slate-800/80 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-[#0F1629] border border-slate-800/80 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl bg-[#0F1629] border border-rose-500/40 p-6">
        <h2 className="font-display text-lg font-semibold text-rose-300">Unable to load dashboard</h2>
        <p className="mt-1 text-sm text-slate-300">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="mt-4 h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-slate-100 cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const stats = [
    { label: 'Projects analyzed', value: data.projectCount },
    { label: 'Build jobs', value: data.buildCount },
    { label: 'Verified artifacts', value: data.packagedArtifactsCount },
    { label: 'Blocked (CI)', value: data.blockedBuildsCount },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Workspace overview · Node {data.toolchain.nodeVersion} · {data.toolchain.localApkCompilationAvailable ? 'Local Android SDK ready' : 'Cloud CI required for APK/AAB binaries'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="h-10 px-3.5 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 flex flex-col justify-between">
            <p className="text-xs text-slate-400 truncate">{s.label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-slate-50 tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Projects */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-100">Projects</h2>
          <button
            type="button"
            onClick={() => onNavigate('qa')}
            className="text-xs text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
          >
            Open 20-scope QA report →
          </button>
        </div>

        {data.recentProjects.length === 0 ? (
          <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-10 text-center">
            <p className="text-sm text-slate-300 font-medium">No projects imported yet</p>
            <p className="text-xs text-slate-400 mt-1">Upload a ZIP archive or import a GitHub repository to run your first analysis.</p>
            <button
              type="button"
              onClick={() => onNavigate('import')}
              className="mt-4 h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer"
            >
              Import First Project
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 divide-y divide-slate-800/70">
            {data.recentProjects.map((project) => {
              const support = supportLevelStyle(project.analysis.supportLevel);
              return (
                <div key={project.id} className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/25 transition-colors">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectProject(project.id, 'analysis')}
                      className="text-left text-sm font-semibold text-slate-100 hover:text-blue-300 transition-colors cursor-pointer truncate block max-w-full"
                    >
                      {project.name}
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <span>{project.analysis.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className={support.color}>{support.text}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{project.source.fileCount} files</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(project.updatedAt)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectProject(project.id, 'analysis')}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      Analyze
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectProject(project.id, 'build')}
                      className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap"
                    >
                      Build
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(project.id)}
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      aria-label={`Delete project ${project.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Builds */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-100">Recent Builds</h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
          >
            View all history →
          </button>
        </div>

        {data.recentBuilds.length === 0 ? (
          <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-8 text-center text-sm text-slate-400">
            No build jobs yet. Open a project and run a preflight package.
          </div>
        ) : (
          <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                  <th className="py-3 px-4 font-medium">Project</th>
                  <th className="py-3 px-4 font-medium">Adapter</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Duration</th>
                  <th className="py-3 px-4 font-medium text-right">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-[13px]">
                {data.recentBuilds.map((build) => (
                  <tr key={build.id} className="hover:bg-slate-800/25">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectProject(build.projectId, 'build')}
                        className="text-slate-100 hover:text-blue-300 font-medium cursor-pointer text-left"
                      >
                        {build.projectName}
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">{build.adapterId}</td>
                    <td className={`py-3 px-4 font-medium ${jobStatusColor(build.status)}`}>{jobStatusLabel(build.status)}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-400 tabular-nums">
                      {build.durationMs !== null ? `${build.durationMs} ms` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-400 whitespace-nowrap">{formatDateTime(build.startedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
