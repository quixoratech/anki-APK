import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AIAnalysisRecord,
  AppSettings,
  ArtifactRecord,
  BuildJobRecord,
  ProjectRecord,
  QAReportRecord,
} from '../src/shared/types.js';

export const DATA_ROOT = path.resolve(process.cwd(), 'data');
export const PROJECTS_DIR = path.join(DATA_ROOT, 'projects');
export const ARTIFACTS_DIR = path.join(DATA_ROOT, 'artifacts');
export const STORE_FILE = path.join(DATA_ROOT, 'store.json');

const SIGNING_SECRET = process.env.ARTIFACT_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

export interface DatabaseSchema {
  version: number;
  projects: ProjectRecord[];
  builds: BuildJobRecord[];
  artifacts: ArtifactRecord[];
  aiHistory: AIAnalysisRecord[];
  qaReports: QAReportRecord[];
  settings: AppSettings;
  securityEvents: Array<{
    timestamp: string;
    event: string;
    detail: string;
  }>;
}

const DEFAULT_SETTINGS: AppSettings = {
  aiDefaultModel: process.env.GEMINI_DEFAULT_MODEL === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-helium',
  aiRateLimitPerHour: Math.max(1, Math.min(200, Number(process.env.AI_RATE_LIMIT_PER_HOUR) || 20)),
  retentionHours: Math.max(1, Math.min(720, Number(process.env.ARTIFACT_RETENTION_HOURS) || 72)),
  defaultMinSdk: 24,
  defaultTargetSdk: 35,
  githubActionsRepo: process.env.GITHUB_ACTIONS_REPO || '',
  githubActionsWorkflow: process.env.GITHUB_ACTIONS_WORKFLOW || 'anki-apk-build.yml',
};

function ensureDirs(): void {
  for (const dir of [DATA_ROOT, PROJECTS_DIR, ARTIFACTS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function safeResolveInside(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Resolved path escapes permitted workspace directory.');
  }
  return resolvedTarget;
}

export function getProjectDirs(projectId: string): { root: string; source: string; adapted: string } {
  if (!/^[a-zA-Z0-9_-]+$/.test(projectId)) {
    throw new Error('Invalid project identifier.');
  }
  const root = safeResolveInside(PROJECTS_DIR, projectId);
  return {
    root,
    source: safeResolveInside(root, 'source'),
    adapted: safeResolveInside(root, 'adapted'),
  };
}

export function getBuildArtifactDir(buildId: string): string {
  if (!/^[a-zA-Z0-9_-]+$/.test(buildId)) {
    throw new Error('Invalid build identifier.');
  }
  return safeResolveInside(ARTIFACTS_DIR, buildId);
}

export function loadStore(): DatabaseSchema {
  ensureDirs();
  if (!fs.existsSync(STORE_FILE)) {
    const empty: DatabaseSchema = {
      version: 1,
      projects: [],
      builds: [],
      artifacts: [],
      aiHistory: [],
      qaReports: [],
      settings: { ...DEFAULT_SETTINGS },
      securityEvents: [],
    };
    saveStore(empty);
    return empty;
  }

  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      version: 1,
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      builds: Array.isArray(parsed.builds) ? parsed.builds : [],
      artifacts: Array.isArray(parsed.artifacts) ? parsed.artifacts : [],
      aiHistory: Array.isArray(parsed.aiHistory) ? parsed.aiHistory : [],
      qaReports: Array.isArray(parsed.qaReports) ? parsed.qaReports : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      securityEvents: Array.isArray(parsed.securityEvents) ? parsed.securityEvents.slice(-200) : [],
    };
  } catch {
    const recovered: DatabaseSchema = {
      version: 1,
      projects: [],
      builds: [],
      artifacts: [],
      aiHistory: [],
      qaReports: [],
      settings: { ...DEFAULT_SETTINGS },
      securityEvents: [{ timestamp: new Date().toISOString(), event: 'store-recovery', detail: 'Initialized fresh store after read error.' }],
    };
    saveStore(recovered);
    return recovered;
  }
}

export function saveStore(data: DatabaseSchema): void {
  ensureDirs();
  const tempFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempFile, STORE_FILE);
}

export function logSecurityEvent(event: string, detail: string): void {
  const store = loadStore();
  store.securityEvents.push({
    timestamp: new Date().toISOString(),
    event,
    detail: detail.slice(0, 300),
  });
  if (store.securityEvents.length > 200) {
    store.securityEvents = store.securityEvents.slice(-200);
  }
  saveStore(store);
}

export function computeSha256File(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const buf = fs.readFileSync(filePath);
  hash.update(buf);
  return hash.digest('hex');
}

export function computeSha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function createSignedDownloadUrl(artifactId: string, ttlSeconds = 900): string {
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${artifactId}.${expires}`;
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('hex');
  return `/api/artifacts/${encodeURIComponent(artifactId)}/download?expires=${expires}&sig=${sig}`;
}

export function verifySignedDownloadToken(artifactId: string, expiresRaw: string, sigRaw: string): boolean {
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || !sigRaw || typeof sigRaw !== 'string') return false;
  if (expires < Math.floor(Date.now() / 1000)) return false;

  const payload = `${artifactId}.${expires}`;
  const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const sigBuf = Buffer.from(sigRaw, 'utf8');
  if (expectedBuf.length !== sigBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}

export function cleanupExpiredArtifacts(retentionHours: number): { removedArtifacts: number; removedDirs: number } {
  const cutoff = Date.now() - retentionHours * 60 * 60 * 1000;
  const store = loadStore();
  let removedArtifacts = 0;
  let removedDirs = 0;

  const keepArtifacts: ArtifactRecord[] = [];
  const activeBuildDirs = new Set<string>();

  for (const art of store.artifacts) {
    const createdMs = Date.parse(art.createdAt);
    if (Number.isFinite(createdMs) && createdMs < cutoff && art.exists) {
      removedArtifacts += 1;
      try {
        const dir = getBuildArtifactDir(art.buildId);
        const target = safeResolveInside(dir, path.basename(art.filename));
        if (fs.existsSync(target)) fs.unlinkSync(target);
      } catch {
        // Ignore cleanup failure on missing file
      }
      keepArtifacts.push({ ...art, exists: false, downloadUrl: undefined, validationStatus: 'missing', validationNote: 'Expired by retention policy.' });
    } else {
      keepArtifacts.push(art);
      if (art.exists) activeBuildDirs.add(art.buildId);
    }
  }

  if (fs.existsSync(ARTIFACTS_DIR)) {
    for (const entry of fs.readdirSync(ARTIFACTS_DIR)) {
      if (!activeBuildDirs.has(entry)) {
        const full = safeResolveInside(ARTIFACTS_DIR, entry);
        try {
          const stat = fs.statSync(full);
          if (stat.isDirectory() && stat.mtimeMs < cutoff) {
            fs.rmSync(full, { recursive: true, force: true });
            removedDirs += 1;
          }
        } catch {
          // Ignore race conditions during cleanup
        }
      }
    }
  }

  if (removedArtifacts > 0) {
    store.artifacts = keepArtifacts;
    saveStore(store);
  }
  return { removedArtifacts, removedDirs };
}
