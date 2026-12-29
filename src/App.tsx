import { useCallback, useEffect, useState } from 'react';
import { api, type DocSection, type ProjectDetailResponse, type SettingsResponse } from './api/client';
import { AIWorkspaceView } from './components/AIWorkspaceView';
import { AnalysisView } from './components/AnalysisView';
import { AndroidConfigView } from './components/AndroidConfigView';
import { ArtifactsView } from './components/ArtifactsView';
import { BuildConsoleView } from './components/BuildConsoleView';
import { DashboardView } from './components/DashboardView';
import { DocsView } from './components/DocsView';
import { HistoryView } from './components/HistoryView';
import { ImportView } from './components/ImportView';
import { LandingView } from './components/LandingView';
import { Layout, type NavView } from './components/Layout';
import { QAView } from './components/QAView';
import { SettingsView } from './components/SettingsView';
import type {
  ArtifactRecord,
  BuildJobRecord,
  DashboardSummary,
  ProjectRecord,
  QAReportRecord,
} from './shared/types';

export default function App() {
  const [activeView, setActiveView] = useState<NavView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'dashboard';
    return 'landing';
  });

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectDetail, setProjectDetail] = useState<ProjectDetailResponse | null>(null);

  const [builds, setBuilds] = useState<BuildJobRecord[]>([]);
  const [artifacts, setArtifacts] = useState<ArtifactRecord[]>([]);
  const [artifactsLoading, setArtifactsLoading] = useState(false);

  const [qaReport, setQaReport] = useState<QAReportRecord | null>(null);
  const [qaLoading, setQaLoading] = useState(false);

  const [settingsData, setSettingsData] = useState<SettingsResponse | null>(null);
  const [docs, setDocs] = useState<DocSection[]>([]);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const data = await api.getDashboard();
      setDashboard(data);
      if (!selectedProjectId && data.recentProjects.length > 0) {
        setSelectedProjectId(data.recentProjects[0].id);
      }
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Unable to fetch dashboard data.');
    } finally {
      setDashboardLoading(false);
    }
  }, [selectedProjectId]);

  const loadProjectDetail = useCallback(async (id: string) => {
    try {
      const data = await api.getProjectDetail(id);
      setProjectDetail(data);
    } catch {
      setProjectDetail(null);
    }
  }, []);

  const loadArtifacts = useCallback(async () => {
    setArtifactsLoading(true);
    try {
      setArtifacts(await api.getArtifacts());
    } finally {
      setArtifactsLoading(false);
    }
  }, []);

  const loadBuilds = useCallback(async () => {
    setBuilds(await api.getBuilds());
  }, []);

  const loadQA = useCallback(async () => {
    setQaLoading(true);
    try {
      setQaReport(await api.getQALatest());
    } finally {
      setQaLoading(false);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    setSettingsData(await api.getSettings());
  }, []);

  useEffect(() => {
    void loadDashboard();
    void api.getDocs().then(setDocs).catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      void loadProjectDetail(selectedProjectId);
    }
  }, [selectedProjectId, loadProjectDetail]);

  useEffect(() => {
    if (activeView === 'history') void loadBuilds();
    if (activeView === 'artifacts') void loadArtifacts();
    if (activeView === 'qa' && !qaReport) void loadQA();
    if (activeView === 'settings' && !settingsData) void loadSettings();
  }, [activeView, loadBuilds, loadArtifacts, loadQA, loadSettings, qaReport, settingsData]);

  const handleSelectProject = (projectId: string, goTo: NavView = 'analysis') => {
    setSelectedProjectId(projectId);
    setActiveView(goTo);
  };

  const handleImported = async (project: ProjectRecord) => {
    setSelectedProjectId(project.id);
    await loadDashboard();
    await loadProjectDetail(project.id);
    setActiveView('analysis');
  };

  const handleDeleteProject = async (projectId: string) => {
    await api.deleteProject(projectId);
    if (selectedProjectId === projectId) {
      setSelectedProjectId(null);
      setProjectDetail(null);
    }
    await loadDashboard();
    await loadArtifacts();
    await loadBuilds();
  };

  const handleRefreshAfterBuild = async () => {
    if (selectedProjectId) await loadProjectDetail(selectedProjectId);
    await Promise.all([loadDashboard(), loadBuilds(), loadArtifacts()]);
  };

  const handleReanalyze = async () => {
    if (!selectedProjectId) return;
    await api.prepareProject(selectedProjectId);
    await loadProjectDetail(selectedProjectId);
    await loadDashboard();
  };

  const handleRunQAAudit = async () => {
    const next = await api.runQA();
    setQaReport(next);
  };

  return (
    <Layout
      activeView={activeView}
      onNavigate={setActiveView}
      activeProjectName={
        ['analysis', 'ai', 'config', 'build'].includes(activeView)
          ? projectDetail?.project.name
          : undefined
      }
    >
      {activeView === 'landing' && (
        <LandingView toolchain={dashboard?.toolchain ?? null} onNavigate={setActiveView} />
      )}
      {activeView === 'dashboard' && (
        <DashboardView
          data={dashboard}
          loading={dashboardLoading}
          error={dashboardError}
          onRefresh={() => void loadDashboard()}
          onSelectProject={handleSelectProject}
          onDeleteProject={(id) => void handleDeleteProject(id)}
          onNavigate={setActiveView}
        />
      )}
      {activeView === 'import' && <ImportView onImported={(p) => void handleImported(p)} />}
      {activeView === 'analysis' && (
        <AnalysisView detail={projectDetail} onReanalyze={handleReanalyze} onNavigate={setActiveView} />
      )}
      {activeView === 'ai' && (
        <AIWorkspaceView
          detail={projectDetail}
          toolchain={dashboard?.toolchain ?? null}
          onRefreshProject={() => (selectedProjectId ? loadProjectDetail(selectedProjectId) : Promise.resolve())}
          onNavigate={setActiveView}
        />
      )}
      {activeView === 'config' && (
        <AndroidConfigView
          detail={projectDetail}
          onSaved={handleRefreshAfterBuild}
          onNavigate={setActiveView}
        />
      )}
      {activeView === 'build' && (
        <BuildConsoleView
          detail={projectDetail}
          toolchain={dashboard?.toolchain ?? null}
          onBuildCompleted={handleRefreshAfterBuild}
          onNavigate={setActiveView}
        />
      )}
      {activeView === 'artifacts' && (
        <ArtifactsView artifacts={artifacts} loading={artifactsLoading} onRefresh={() => void loadArtifacts()} />
      )}
      {activeView === 'history' && (
        <HistoryView
          builds={builds}
          onOpenProjectBuild={(projectId) => handleSelectProject(projectId, 'build')}
        />
      )}
      {activeView === 'qa' && (
        <QAView report={qaReport} loading={qaLoading} onRunAudit={handleRunQAAudit} />
      )}
      {activeView === 'settings' && (
        <SettingsView data={settingsData} onRefresh={loadSettings} />
      )}
      {activeView === 'docs' && <DocsView docs={docs} />}
    </Layout>
  );
}
