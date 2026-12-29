import type {
  AIAnalysisRecord,
  AndroidConfig,
  AppSettings,
  ArtifactRecord,
  BuildJobRecord,
  BuildTarget,
  DashboardSummary,
  ProjectRecord,
  QAReportRecord,
  ToolchainProbeResult,
} from '../shared/types';

export interface ProjectDetailResponse {
  project: ProjectRecord;
  builds: BuildJobRecord[];
  artifacts: ArtifactRecord[];
  aiHistory: AIAnalysisRecord[];
  adaptedPreviews: Array<{ path: string; content: string }>;
}

export interface DocSection {
  id: string;
  filename: string;
  title: string;
  summary: string;
  content: string;
}

export interface SettingsResponse {
  settings: AppSettings;
  toolchain: ToolchainProbeResult;
  securityEvents: Array<{ timestamp: string; event: string; detail: string }>;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, init);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const errMsg = typeof data?.error === 'string' ? data.error : `Request failed (HTTP ${resp.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  getDashboard: () => request<DashboardSummary>('/api/dashboard'),
  getProjects: () => request<ProjectRecord[]>('/api/projects'),
  getProjectDetail: (id: string) => request<ProjectDetailResponse>(`/api/projects/${encodeURIComponent(id)}`),
  deleteProject: (id: string) => request<{ ok: boolean; id: string }>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  uploadZip: (formData: FormData) =>
    request<{ project: ProjectRecord; extraction: { extractedCount: number; skippedCount: number; skippedReasons: string[]; totalBytes: number } }>(
      '/api/projects/upload-zip',
      { method: 'POST', body: formData },
    ),
  importGitHub: (payload: { url: string; ref?: string; name?: string; description?: string; token?: string }) =>
    request<{ project: ProjectRecord; extraction: { extractedCount: number; skippedCount: number } }>(
      '/api/projects/import-github',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
    ),
  uploadFiles: (payload: { name: string; description?: string; files: Array<{ path: string; content: string }> }) =>
    request<{ project: ProjectRecord }>(
      '/api/projects/upload-files',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
    ),
  saveAndroidConfig: (id: string, config: AndroidConfig) =>
    request<{ project: ProjectRecord; regeneratedFiles: string[] }>(
      `/api/projects/${encodeURIComponent(id)}/config`,
      { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) },
    ),
  prepareProject: (id: string) =>
    request<{ project: ProjectRecord; generatedFiles: Array<{ path: string; description: string }> }>(
      `/api/projects/${encodeURIComponent(id)}/prepare`,
      { method: 'POST' },
    ),
  runBuild: (
    id: string,
    payload: {
      targets: BuildTarget[];
      dispatchToGitHub?: boolean;
      githubRepo?: string;
      githubRef?: string;
      githubWorkflow?: string;
    },
  ) =>
    request<{ build: BuildJobRecord; artifacts: ArtifactRecord[] }>(
      `/api/projects/${encodeURIComponent(id)}/build`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
    ),
  runAI: async (
    id: string,
    payload: { task: AIAnalysisRecord['task']; model?: 'gemini-helium' | 'gemini-3.5-flash-lite'; extraContext?: string },
  ): Promise<AIAnalysisRecord> => {
    const resp = await fetch(`/api/projects/${encodeURIComponent(id)}/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => null)) as AIAnalysisRecord | null;
    if (data && typeof data === 'object' && 'status' in data && 'summary' in data) {
      return data;
    }
    throw new Error(`AI request failed (HTTP ${resp.status})`);
  },
  applyAIFile: (id: string, payload: { path: string; content: string }) =>
    request<{ ok: boolean; appliedPath: string; safetyNotes: string[] }>(
      `/api/projects/${encodeURIComponent(id)}/ai/apply`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
    ),
  getBuilds: () => request<BuildJobRecord[]>('/api/builds'),
  getArtifacts: () => request<ArtifactRecord[]>('/api/artifacts'),
  getQALatest: () => request<QAReportRecord>('/api/qa/latest'),
  runQA: () => request<QAReportRecord>('/api/qa/run', { method: 'POST' }),
  getSettings: () => request<SettingsResponse>('/api/settings'),
  saveSettings: (settings: AppSettings) =>
    request<{ settings: AppSettings; toolchain: ToolchainProbeResult }>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    }),
  runCleanup: () => request<{ removedArtifacts: number; removedDirs: number }>('/api/maintenance/cleanup', { method: 'POST' }),
  getDocs: () => request<DocSection[]>('/api/docs'),
};
