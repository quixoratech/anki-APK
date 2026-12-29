export type ProjectFamily =
  | 'static-web'
  | 'react-vite'
  | 'vue'
  | 'angular'
  | 'svelte'
  | 'nextjs'
  | 'native-android'
  | 'flutter'
  | 'python-kivy'
  | 'python-beeware'
  | 'python-backend'
  | 'godot'
  | 'unity'
  | 'node-backend'
  | 'unknown';

export type SupportLevel = 'supported' | 'conditional' | 'blocked' | 'unsupported';

export type AdapterId =
  | 'capacitor-static'
  | 'capacitor-web-build'
  | 'native-gradle'
  | 'flutter-android'
  | 'nextjs-static-capacitor'
  | 'nextjs-hybrid-blocked'
  | 'python-buildozer'
  | 'python-briefcase'
  | 'godot-export'
  | 'unity-cloud-blocked'
  | 'unsupported-manual';

export type JobStatus = 'queued' | 'running' | 'completed' | 'blocked' | 'failed' | 'unsigned';

export type BuildTarget = 'debug-apk' | 'release-apk' | 'release-aab' | 'source-bundle';

export type QAStatus = 'PASS' | 'FAIL' | 'BLOCKED' | 'NOT TESTED';

export type QASeverity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Informational';

export interface ProjectFileSummary {
  path: string;
  size: number;
  ext: string;
}

export interface DependencyItem {
  name: string;
  version: string;
  source: 'npm' | 'gradle' | 'pubspec' | 'python' | 'unknown';
  category: 'runtime' | 'dev' | 'native';
}

export interface CompatibilityFinding {
  id: string;
  severity: QASeverity;
  title: string;
  detail: string;
  remediation: string;
}

export interface AnalysisReport {
  projectType: ProjectFamily;
  label: string;
  confidence: number; // 0..1
  framework: string;
  frameworkVersion: string | null;
  language: string;
  packageManager: string | null;
  buildSystem: string | null;
  mainEntryPoint: string | null;
  buildConfigFiles: string[];
  requiredToolchains: string[];
  dependencies: DependencyItem[];
  devDependenciesCount: number;
  assetSummary: {
    images: number;
    fonts: number;
    audio: number;
    video: number;
    scripts: number;
    styles: number;
    totalFiles: number;
    totalBytes: number;
  };
  envVarsDetected: string[];
  backendRequirements: {
    hasBackendCode: boolean;
    hasServerRoutes: boolean;
    hasSSR: boolean;
    hasDatabaseHints: boolean;
    notes: string[];
  };
  compatibilityFindings: CompatibilityFinding[];
  missingConfigs: string[];
  recommendedAdapter: AdapterId;
  supportLevel: SupportLevel;
  expectedOutputs: string[];
  warnings: string[];
  limitations: string[];
  blockers: string[];
  analyzedAt: string;
  evidence: string[];
}

export type ScreenOrientation = 'unspecified' | 'portrait' | 'landscape';

export interface AndroidPermissionOption {
  id: string;
  label: string;
  reason: string;
  dangerous: boolean;
}

export interface SigningConfig {
  mode: 'unsigned' | 'debug' | 'user-release-secrets';
  keystoreProvided: boolean;
  keystoreAlias: string;
  hasPasswordSecretRef: boolean;
  playStoreReady: boolean;
  notes: string;
}

export interface AndroidConfig {
  appName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  minSdk: number;
  targetSdk: number;
  orientation: ScreenOrientation;
  internetAccess: boolean;
  cleartextTraffic: boolean;
  themeColor: string;
  statusBarStyle: 'light' | 'dark';
  splashBackgroundColor: string;
  adaptiveIconBgColor: string;
  adaptiveIconLabel: string;
  permissions: string[];
  signing: SigningConfig;
}

export interface ProjectSourceMeta {
  type: 'zip-upload' | 'github-import' | 'file-upload' | 'sample-fixture';
  originalName: string;
  githubUrl?: string;
  githubRef?: string;
  uploadedAt: string;
  archiveSizeBytes?: number;
  fileCount: number;
  isPrivateRepo?: boolean;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  source: ProjectSourceMeta;
  analysis: AnalysisReport;
  androidConfig: AndroidConfig;
  adaptedWorkspaceReady: boolean;
  adaptedFiles: string[];
  latestBuildId?: string;
}

export interface BuildLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  step: string;
  message: string;
}

export interface ArtifactRecord {
  id: string;
  projectId: string;
  buildId: string;
  filename: string;
  kind: 'source-project.zip' | 'build-report.json' | 'workflow-yaml' | 'app-debug.apk' | 'app-release.apk' | 'app-release.aab';
  exists: boolean;
  sizeBytes: number;
  sha256: string | null;
  createdAt: string;
  status: JobStatus;
  validationStatus: 'verified' | 'blocked' | 'unsigned' | 'missing';
  validationNote: string;
  signingState: 'unsigned' | 'debug-signed' | 'release-signed' | 'n/a';
  downloadUrl?: string;
}

export interface BuildJobRecord {
  id: string;
  projectId: string;
  projectName: string;
  adapterId: AdapterId;
  executionMode: 'local-preflight-package' | 'github-actions-dispatch' | 'local-native-blocked';
  requestedTargets: BuildTarget[];
  status: JobStatus;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  exitCode: number | null;
  summary: string;
  blockerReason?: string;
  githubRunUrl?: string;
  logs: BuildLogEntry[];
  artifactIds: string[];
  workflowYaml?: string;
}

export interface AISuggestionFile {
  path: string;
  reason: string;
  content: string;
  safetyStatus: 'safe' | 'rejected';
  safetyNotes: string[];
}

export interface AIAnalysisRecord {
  id: string;
  projectId: string;
  task: 'explain-project' | 'repair-config' | 'explain-log' | 'summarize-qa';
  model: string;
  status: 'completed' | 'unavailable' | 'rate-limited' | 'error';
  createdAt: string;
  summary: string;
  recommendations: string[];
  suggestedFiles: AISuggestionFile[];
  limitations: string[];
  errorMessage?: string;
  latencyMs?: number;
}

export interface QAScopeResult {
  id: number;
  scope: string;
  filesInspected: string[];
  testsExecuted: string[];
  evidence: string;
  findings: Array<{
    severity: QASeverity;
    summary: string;
    recommendedFix: string;
  }>;
  status: QAStatus;
}

export interface QAReportRecord {
  id: string;
  generatedAt: string;
  environmentNote: string;
  summary: {
    total: number;
    pass: number;
    fail: number;
    blocked: number;
    notTested: number;
  };
  scopes: QAScopeResult[];
}

export interface ToolchainProbeResult {
  checkedAt: string;
  nodeVersion: string;
  platform: string;
  tools: Array<{
    name: string;
    available: boolean;
    version: string | null;
    requiredFor: string;
  }>;
  localApkCompilationAvailable: boolean;
  geminiConfigured: boolean;
  githubActionsConfigured: boolean;
  maxUploadMb: number;
  retentionHours: number;
  aiDefaultModel: string;
  aiRateLimitPerHour: number;
}

export interface AppSettings {
  aiDefaultModel: 'gemini-helium' | 'gemini-3.5-flash-lite';
  aiRateLimitPerHour: number;
  retentionHours: number;
  defaultMinSdk: number;
  defaultTargetSdk: number;
  githubActionsRepo: string;
  githubActionsWorkflow: string;
}

export interface DashboardSummary {
  projectCount: number;
  buildCount: number;
  packagedArtifactsCount: number;
  blockedBuildsCount: number;
  aiRequestsCount: number;
  recentProjects: ProjectRecord[];
  recentBuilds: BuildJobRecord[];
  toolchain: ToolchainProbeResult;
}
