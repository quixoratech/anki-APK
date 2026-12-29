import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { analyzeProjectFiles } from './src/shared/analyzer.js';
import { ADAPTER_SPECS, generateAdaptedFiles } from './src/shared/adapters.js';
import type {
  AndroidConfig,
  ArtifactRecord,
  BuildJobRecord,
  BuildLogEntry,
  BuildTarget,
  DashboardSummary,
  ProjectRecord,
} from './src/shared/types.js';
import {
  sanitizeArchiveEntryPath,
  slugifyAppNameToPackageId,
  validateAISuggestedFile,
  validateAndroidConfig,
  validateGitHubUrl,
} from './src/shared/validators.js';
import {
  createZipFromDirectories,
  downloadGitHubZipball,
  safeExtractZipBuffer,
  scanDirectoryFiles,
} from './server/archive.js';
import { DOCUMENTATION_SECTIONS } from './server/docs.js';
import { runGeminiAnalysis } from './server/gemini.js';
import { runTwentyScopeQAAudit } from './server/qa.js';
import { seedInitialSamplesIfEmpty } from './server/seed.js';
import {
  cleanupExpiredArtifacts,
  computeSha256File,
  createSignedDownloadUrl,
  getBuildArtifactDir,
  getProjectDirs,
  loadStore,
  logSecurityEvent,
  safeResolveInside,
  saveStore,
  verifySignedDownloadToken,
} from './server/store.js';
import { probeEnvironment } from './server/toolchain.js';

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_MB = Math.max(1, Math.min(100, Number(process.env.MAX_UPLOAD_MB) || 50));
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

function defaultAndroidConfig(name: string, minSdk = 24, targetSdk = 35): AndroidConfig {
  const cleanName = name.replace(/\.zip$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 40) || 'My Android App';
  return {
    appName: cleanName,
    packageId: slugifyAppNameToPackageId(cleanName),
    versionName: '1.0.0',
    versionCode: 1,
    minSdk,
    targetSdk,
    orientation: 'unspecified',
    internetAccess: true,
    cleartextTraffic: false,
    themeColor: '#0F1629',
    statusBarStyle: 'light',
    splashBackgroundColor: '#080C16',
    adaptiveIconBgColor: '#0F1629',
    adaptiveIconLabel: cleanName.slice(0, 2).toUpperCase(),
    permissions: ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE'],
    signing: {
      mode: 'unsigned',
      keystoreProvided: false,
      keystoreAlias: '',
      hasPasswordSecretRef: false,
      playStoreReady: false,
      notes: 'No release keystore configured. Debug APKs use a temporary debug key and are not Play Store-ready.',
    },
  };
}

function attachSignedUrls(artifacts: ArtifactRecord[]): ArtifactRecord[] {
  return artifacts.map((art) => ({
    ...art,
    downloadUrl: art.exists ? createSignedDownloadUrl(art.id, 900) : undefined,
  }));
}

async function dispatchGitHubWorkflow(
  repoSlug: string,
  workflowFile: string,
  token: string,
  ref: string,
  inputs: Record<string, string>,
): Promise<{ ok: boolean; status: number; message: string; runUrl?: string }> {
  if (!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repoSlug)) {
    return { ok: false, status: 400, message: 'Target GitHub repository must be in owner/repo format.' };
  }
  if (!/^[a-zA-Z0-9._-]+\.ya?ml$/.test(workflowFile)) {
    return { ok: false, status: 400, message: 'Workflow filename must end in .yml or .yaml.' };
  }

  const url = `https://api.github.com/repos/${repoSlug}/actions/workflows/${encodeURIComponent(workflowFile)}/dispatches`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'ANKI-APK-Platform',
    },
    body: JSON.stringify({ ref, inputs }),
  });

  if (resp.status === 204) {
    return {
      ok: true,
      status: 204,
      message: `Dispatched GitHub Actions workflow ${workflowFile} on ${repoSlug}.`,
      runUrl: `https://github.com/${repoSlug}/actions`,
    };
  }
  return {
    ok: false,
    status: resp.status,
    message: `GitHub Actions returned HTTP ${resp.status}. Verify workflow exists, repo allows workflow_dispatch, and token has actions:write permission.`,
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

const gitHubImportSchema = z.object({
  url: z.string().min(10).max(300),
  ref: z.string().max(120).optional(),
  name: z.string().max(60).optional(),
  description: z.string().max(300).optional(),
  token: z.string().max(300).optional(),
});

const fileUploadSchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(300).optional(),
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(240),
        content: z.string().max(250_000),
      }),
    )
    .min(1)
    .max(200),
});

const androidConfigSchema = z.object({
  appName: z.string().min(2).max(50),
  packageId: z.string().min(3).max(150),
  versionName: z.string().min(1).max(40),
  versionCode: z.coerce.number().int().min(1).max(2100000000),
  minSdk: z.coerce.number().int().min(21).max(36),
  targetSdk: z.coerce.number().int().min(24).max(36),
  orientation: z.enum(['unspecified', 'portrait', 'landscape']),
  internetAccess: z.boolean(),
  cleartextTraffic: z.boolean(),
  themeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  statusBarStyle: z.enum(['light', 'dark']),
  splashBackgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  adaptiveIconBgColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  adaptiveIconLabel: z.string().max(4),
  permissions: z.array(z.string()).max(20),
  signing: z.object({
    mode: z.enum(['unsigned', 'debug', 'user-release-secrets']),
    keystoreProvided: z.boolean(),
    keystoreAlias: z.string().max(80),
    hasPasswordSecretRef: z.boolean(),
    playStoreReady: z.boolean(),
    notes: z.string().max(300),
  }),
});

const buildRequestSchema = z.object({
  targets: z.array(z.enum(['debug-apk', 'release-apk', 'release-aab', 'source-bundle'])).min(1).default(['source-bundle', 'debug-apk']),
  dispatchToGitHub: z.boolean().optional(),
  githubRepo: z.string().max(160).optional(),
  githubRef: z.string().max(120).optional(),
  githubWorkflow: z.string().max(100).optional(),
});

const aiRequestSchema = z.object({
  task: z.enum(['explain-project', 'repair-config', 'explain-log', 'summarize-qa']),
  model: z.enum(['gemini-helium', 'gemini-3.5-flash-lite']).optional(),
  extraContext: z.string().max(8000).optional(),
});

const aiApplySchema = z.object({
  path: z.string().min(1).max(200),
  content: z.string().max(200_000),
});

const settingsSchema = z.object({
  aiDefaultModel: z.enum(['gemini-helium', 'gemini-3.5-flash-lite']),
  aiRateLimitPerHour: z.coerce.number().int().min(1).max(200),
  retentionHours: z.coerce.number().int().min(1).max(720),
  defaultMinSdk: z.coerce.number().int().min(21).max(36),
  defaultTargetSdk: z.coerce.number().int().min(24).max(36),
  githubActionsRepo: z.string().max(160),
  githubActionsWorkflow: z.string().max(100),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers compatible with AI Studio iframe embedding (never send X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '0');
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again shortly.' },
  });
  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Upload rate limit reached. Please wait before uploading another project.' },
  });

  app.use('/api', apiLimiter);

  // Initial seed & startup cleanup
  const initialStore = loadStore();
  const initialToolchain = probeEnvironment(initialStore.settings);
  seedInitialSamplesIfEmpty(initialToolchain.localApkCompilationAvailable);
  cleanupExpiredArtifacts(initialStore.settings.retentionHours);

  // Health
  app.get('/api/health', (_req, res) => {
    const store = loadStore();
    const tc = probeEnvironment(store.settings);
    res.json({
      status: 'ok',
      service: 'ANKI APK',
      nodeVersion: process.version,
      geminiConfigured: tc.geminiConfigured,
      localApkCompilationAvailable: tc.localApkCompilationAvailable,
      githubActionsConfigured: tc.githubActionsConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  // Toolchain probe
  app.get('/api/toolchain', (_req, res) => {
    const store = loadStore();
    res.json(probeEnvironment(store.settings));
  });

  // Dashboard summary
  app.get('/api/dashboard', (_req, res) => {
    const store = loadStore();
    const toolchain = probeEnvironment(store.settings);
    const summary: DashboardSummary = {
      projectCount: store.projects.length,
      buildCount: store.builds.length,
      packagedArtifactsCount: store.artifacts.filter((a) => a.exists).length,
      blockedBuildsCount: store.builds.filter((b) => b.status === 'blocked').length,
      aiRequestsCount: store.aiHistory.length,
      recentProjects: [...store.projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6),
      recentBuilds: [...store.builds].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 6),
      toolchain,
    };
    res.json(summary);
  });

  // List projects
  app.get('/api/projects', (_req, res) => {
    const store = loadStore();
    res.json([...store.projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  });

  // Project detail
  app.get('/api/projects/:id', (req, res) => {
    const store = loadStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    const builds = store.builds
      .filter((b) => b.projectId === project.id)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    const artifacts = attachSignedUrls(
      store.artifacts.filter((a) => a.projectId === project.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
    const aiHistory = store.aiHistory
      .filter((h) => h.projectId === project.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    let adaptedPreviews: Array<{ path: string; content: string }> = [];
    try {
      const dirs = getProjectDirs(project.id);
      const adaptedFiles = scanDirectoryFiles(dirs.adapted, 40);
      adaptedPreviews = adaptedFiles
        .filter((f) => typeof f.content === 'string')
        .map((f) => ({ path: f.path, content: f.content!.slice(0, 12_000) }));
    } catch {
      adaptedPreviews = [];
    }

    res.json({ project, builds, artifacts, aiHistory, adaptedPreviews });
  });

  // Delete project
  app.delete('/api/projects/:id', (req, res) => {
    const store = loadStore();
    const idx = store.projects.findIndex((p) => p.id === req.params.id);
    if (idx < 0) return res.status(404).json({ error: 'Project not found.' });
    const [removed] = store.projects.splice(idx, 1);

    const removedBuilds = store.builds.filter((b) => b.projectId === removed.id);
    store.builds = store.builds.filter((b) => b.projectId !== removed.id);
    store.artifacts = store.artifacts.filter((a) => a.projectId !== removed.id);
    store.aiHistory = store.aiHistory.filter((h) => h.projectId !== removed.id);
    saveStore(store);

    try {
      fs.rmSync(getProjectDirs(removed.id).root, { recursive: true, force: true });
      for (const b of removedBuilds) {
        fs.rmSync(getBuildArtifactDir(b.id), { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup errors
    }

    logSecurityEvent('project-deleted', `Deleted project ${removed.id}`);
    res.json({ ok: true, id: removed.id });
  });

  // Upload ZIP project
  app.post('/api/projects/upload-zip', uploadLimiter, (req, res) => {
    upload.single('file')(req, res, (uploadErr) => {
      if (uploadErr) {
        const msg = uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE'
          ? `ZIP upload exceeds the ${MAX_UPLOAD_MB} MB limit.`
          : 'Failed to process uploaded file.';
        return res.status(400).json({ error: msg });
      }

      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'Attach a .zip file using form field "file".' });
      }

      const projectId = `prj_${crypto.randomUUID().slice(0, 10)}`;
      const dirs = getProjectDirs(projectId);

      try {
        const extracted = safeExtractZipBuffer(req.file.buffer, dirs.source);
        const analysis = analyzeProjectFiles(extracted.files);
        const store = loadStore();
        const projectName = String(req.body?.name || req.file.originalname.replace(/\.zip$/i, '') || 'Uploaded Project')
          .trim()
          .slice(0, 60);
        const description = String(req.body?.description || `Imported from ${req.file.originalname}`).trim().slice(0, 300);
        const androidConfig = defaultAndroidConfig(projectName, store.settings.defaultMinSdk, store.settings.defaultTargetSdk);

        const generated = generateAdaptedFiles(analysis, androidConfig);
        for (const f of generated) {
          const dest = safeResolveInside(dirs.adapted, f.path);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, f.content, 'utf8');
        }

        const now = new Date().toISOString();
        const project: ProjectRecord = {
          id: projectId,
          name: projectName,
          description,
          createdAt: now,
          updatedAt: now,
          source: {
            type: 'zip-upload',
            originalName: path.basename(req.file.originalname),
            uploadedAt: now,
            archiveSizeBytes: req.file.size,
            fileCount: extracted.extractedCount,
          },
          analysis,
          androidConfig,
          adaptedWorkspaceReady: true,
          adaptedFiles: generated.map((f) => f.path),
        };

        store.projects.push(project);
        saveStore(store);
        logSecurityEvent('zip-imported', `Project ${projectId}: extracted ${extracted.extractedCount}, skipped ${extracted.skippedCount}`);

        return res.status(201).json({
          project,
          extraction: {
            extractedCount: extracted.extractedCount,
            skippedCount: extracted.skippedCount,
            skippedReasons: extracted.skippedReasons,
            totalBytes: extracted.totalBytes,
          },
        });
      } catch (err: unknown) {
        try {
          fs.rmSync(dirs.root, { recursive: true, force: true });
        } catch {
          // Ignore cleanup
        }
        const message = err instanceof Error ? err.message : 'Unable to extract uploaded ZIP archive.';
        logSecurityEvent('zip-rejected', message);
        return res.status(400).json({ error: message });
      }
    });
  });

  // Import GitHub repository
  app.post('/api/projects/import-github', uploadLimiter, async (req, res) => {
    const parsedBody = gitHubImportSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: 'Invalid GitHub import payload.', issues: parsedBody.error.flatten() });
    }

    const repoCheck = validateGitHubUrl(parsedBody.data.url, parsedBody.data.ref);
    if (!repoCheck.valid || !repoCheck.owner || !repoCheck.repo || !repoCheck.canonicalUrl) {
      return res.status(400).json({ error: repoCheck.error || 'Invalid GitHub URL.' });
    }

    const projectId = `prj_${crypto.randomUUID().slice(0, 10)}`;
    const dirs = getProjectDirs(projectId);

    try {
      const { buffer, resolvedRef } = await downloadGitHubZipball(
        repoCheck.owner,
        repoCheck.repo,
        repoCheck.ref,
        parsedBody.data.token,
        MAX_UPLOAD_BYTES,
      );

      const extracted = safeExtractZipBuffer(buffer, dirs.source);
      const analysis = analyzeProjectFiles(extracted.files);
      const store = loadStore();
      const projectName = (parsedBody.data.name || repoCheck.repo).trim().slice(0, 60);
      const description = (parsedBody.data.description || `Imported from ${repoCheck.canonicalUrl}`).trim().slice(0, 300);
      const androidConfig = defaultAndroidConfig(projectName, store.settings.defaultMinSdk, store.settings.defaultTargetSdk);

      const generated = generateAdaptedFiles(analysis, androidConfig);
      for (const f of generated) {
        const dest = safeResolveInside(dirs.adapted, f.path);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, f.content, 'utf8');
      }

      const now = new Date().toISOString();
      const project: ProjectRecord = {
        id: projectId,
        name: projectName,
        description,
        createdAt: now,
        updatedAt: now,
        source: {
          type: 'github-import',
          originalName: `${repoCheck.owner}/${repoCheck.repo}`,
          githubUrl: repoCheck.canonicalUrl,
          githubRef: resolvedRef,
          uploadedAt: now,
          archiveSizeBytes: buffer.length,
          fileCount: extracted.extractedCount,
          isPrivateRepo: Boolean(parsedBody.data.token),
        },
        analysis,
        androidConfig,
        adaptedWorkspaceReady: true,
        adaptedFiles: generated.map((f) => f.path),
      };

      store.projects.push(project);
      saveStore(store);
      logSecurityEvent('github-imported', `Project ${projectId} from ${repoCheck.owner}/${repoCheck.repo} (${resolvedRef})`);

      return res.status(201).json({
        project,
        extraction: {
          extractedCount: extracted.extractedCount,
          skippedCount: extracted.skippedCount,
          skippedReasons: extracted.skippedReasons,
        },
      });
    } catch (err: unknown) {
      try {
        fs.rmSync(dirs.root, { recursive: true, force: true });
      } catch {
        // Ignore cleanup
      }
      const message = err instanceof Error ? err.message : 'GitHub repository import failed.';
      logSecurityEvent('github-import-failed', message);
      return res.status(400).json({ error: message });
    }
  });

  // Upload direct source files (mobile-friendly quick import)
  app.post('/api/projects/upload-files', uploadLimiter, (req, res) => {
    const parsedBody = fileUploadSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: 'Provide a project name and 1–200 valid source files.' });
    }

    const projectId = `prj_${crypto.randomUUID().slice(0, 10)}`;
    const dirs = getProjectDirs(projectId);

    try {
      fs.mkdirSync(dirs.source, { recursive: true });
      let written = 0;

      for (const f of parsedBody.data.files) {
        const sanitized = sanitizeArchiveEntryPath(f.path);
        if (!sanitized.safe || !sanitized.normalized) {
          throw new Error(sanitized.reason || `Rejected path: ${f.path}`);
        }
        const dest = safeResolveInside(dirs.source, sanitized.normalized);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, f.content, 'utf8');
        written += 1;
      }

      if (written === 0) throw new Error('No permitted files were supplied.');

      const scanned = scanDirectoryFiles(dirs.source);
      const analysis = analyzeProjectFiles(scanned);
      const store = loadStore();
      const androidConfig = defaultAndroidConfig(parsedBody.data.name, store.settings.defaultMinSdk, store.settings.defaultTargetSdk);

      const generated = generateAdaptedFiles(analysis, androidConfig);
      for (const f of generated) {
        const dest = safeResolveInside(dirs.adapted, f.path);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, f.content, 'utf8');
      }

      const now = new Date().toISOString();
      const project: ProjectRecord = {
        id: projectId,
        name: parsedBody.data.name.trim(),
        description: (parsedBody.data.description || `Uploaded ${written} source file(s).`).trim(),
        createdAt: now,
        updatedAt: now,
        source: {
          type: 'file-upload',
          originalName: `${written}-source-files`,
          uploadedAt: now,
          fileCount: written,
        },
        analysis,
        androidConfig,
        adaptedWorkspaceReady: true,
        adaptedFiles: generated.map((f) => f.path),
      };

      store.projects.push(project);
      saveStore(store);
      return res.status(201).json({ project });
    } catch (err: unknown) {
      try {
        fs.rmSync(dirs.root, { recursive: true, force: true });
      } catch {
        // Ignore cleanup
      }
      const message = err instanceof Error ? err.message : 'Unable to save source files.';
      return res.status(400).json({ error: message });
    }
  });

  // Update Android configuration
  app.put('/api/projects/:id/config', (req, res) => {
    const parsed = androidConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Android configuration fields.', issues: parsed.error.flatten() });
    }
    const semantic = validateAndroidConfig(parsed.data);
    if (!semantic.valid) {
      return res.status(400).json({ error: semantic.errors.join(' '), errors: semantic.errors });
    }

    const store = loadStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    // Enforce honesty: Play Store ready cannot be true if no keystore or secret reference exists
    const signing = { ...parsed.data.signing };
    if (signing.mode !== 'user-release-secrets' || !signing.keystoreProvided) {
      signing.playStoreReady = false;
    }

    project.androidConfig = {
      ...parsed.data,
      signing,
    };
    project.updatedAt = new Date().toISOString();

    // Regenerate adapted workspace keeping original source completely untouched
    const dirs = getProjectDirs(project.id);
    fs.rmSync(dirs.adapted, { recursive: true, force: true });
    const generated = generateAdaptedFiles(project.analysis, project.androidConfig);
    for (const f of generated) {
      const dest = safeResolveInside(dirs.adapted, f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.content, 'utf8');
    }
    project.adaptedWorkspaceReady = true;
    project.adaptedFiles = generated.map((f) => f.path);
    saveStore(store);

    res.json({ project, regeneratedFiles: project.adaptedFiles });
  });

  // Re-run analysis & regenerate adapted workspace
  app.post('/api/projects/:id/prepare', (req, res) => {
    const store = loadStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    const dirs = getProjectDirs(project.id);
    const scanned = scanDirectoryFiles(dirs.source);
    project.analysis = analyzeProjectFiles(scanned);
    project.updatedAt = new Date().toISOString();

    fs.rmSync(dirs.adapted, { recursive: true, force: true });
    const generated = generateAdaptedFiles(project.analysis, project.androidConfig);
    for (const f of generated) {
      const dest = safeResolveInside(dirs.adapted, f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.content, 'utf8');
    }
    project.adaptedWorkspaceReady = true;
    project.adaptedFiles = generated.map((f) => f.path);
    saveStore(store);

    res.json({ project, generatedFiles: generated.map((f) => ({ path: f.path, description: f.description })) });
  });

  // Run build preflight, package REAL source-project.zip & build-report.json, optionally dispatch GitHub Actions
  app.post('/api/projects/:id/build', async (req, res) => {
    const parsed = buildRequestSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid build request options.' });
    }

    const store = loadStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    const startedMs = Date.now();
    const startedAt = new Date(startedMs).toISOString();
    const buildId = `bld_${crypto.randomUUID().slice(0, 10)}`;
    const logs: BuildLogEntry[] = [];
    const log = (level: BuildLogEntry['level'], step: string, message: string) => {
      logs.push({ timestamp: new Date().toISOString(), level, step, message });
    };

    const tc = probeEnvironment(store.settings);
    const dirs = getProjectDirs(project.id);
    const adapterSpec = ADAPTER_SPECS[project.analysis.recommendedAdapter];

    log('info', 'preflight', `Starting ANKI APK build job ${buildId} for "${project.name}".`);
    log('info', 'adapter', `Using adapter: ${adapterSpec.name} (${adapterSpec.id}).`);

    const cfgCheck = validateAndroidConfig(project.androidConfig);
    if (!cfgCheck.valid) {
      log('error', 'config', `Android config validation failed: ${cfgCheck.errors.join(' ')}`);
    } else {
      log('success', 'config', `Validated package ID ${project.androidConfig.packageId} (minSdk ${project.androidConfig.minSdk}, targetSdk ${project.androidConfig.targetSdk}).`);
    }

    // Ensure adapted workspace reflects latest configuration
    const generated = generateAdaptedFiles(project.analysis, project.androidConfig);
    for (const f of generated) {
      const dest = safeResolveInside(dirs.adapted, f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.content, 'utf8');
    }
    project.adaptedWorkspaceReady = true;
    project.adaptedFiles = generated.map((f) => f.path);
    log('success', 'workspace', `Prepared ${generated.length} adapted wrapper/CI file(s) without modifying original source.`);

    // Create REAL downloadable artifacts: source-project.zip & build-report.json
    const buildDir = getBuildArtifactDir(buildId);
    fs.mkdirSync(buildDir, { recursive: true });

    const zipPath = path.join(buildDir, 'source-project.zip');
    const zipMeta = createZipFromDirectories(zipPath, dirs.source, dirs.adapted);
    const zipSha = computeSha256File(zipPath);
    log('success', 'package', `Packaged source-project.zip (${zipMeta.entryCount} files, ${zipMeta.sizeBytes} bytes, SHA-256 ${zipSha.slice(0, 12)}...).`);

    const workflowFile = generated.find((f) => f.path.endsWith('.yml'))?.content || '';
    const wantsBinaryBuild = parsed.data.targets.some((t: BuildTarget) => t !== 'source-bundle');

    let executionMode: BuildJobRecord['executionMode'] = 'local-preflight-package';
    let finalStatus: BuildJobRecord['status'] = 'completed';
    let blockerReason: string | undefined;
    let githubRunUrl: string | undefined;
    let exitCode = 0;

    if (!cfgCheck.valid) {
      finalStatus = 'failed';
      exitCode = 1;
      blockerReason = cfgCheck.errors.join(' ');
    } else if (parsed.data.dispatchToGitHub) {
      const targetRepo = (parsed.data.githubRepo || store.settings.githubActionsRepo || process.env.GITHUB_ACTIONS_REPO || '').trim();
      const targetWorkflow = (parsed.data.githubWorkflow || store.settings.githubActionsWorkflow || 'anki-apk-build.yml').trim();
      const targetRef = (parsed.data.githubRef || 'main').trim();
      const ghToken = process.env.GITHUB_ACTIONS_TOKEN;

      if (!ghToken || !targetRepo) {
        executionMode = 'local-preflight-package';
        finalStatus = 'blocked';
        exitCode = 2;
        blockerReason = 'GitHub Actions dispatch requires server-side GITHUB_ACTIONS_TOKEN and a target owner/repo.';
        log('warn', 'github-ci', blockerReason);
      } else {
        executionMode = 'github-actions-dispatch';
        const dispatch = await dispatchGitHubWorkflow(targetRepo, targetWorkflow, ghToken, targetRef, {
          package_id: project.androidConfig.packageId,
          version_name: project.androidConfig.versionName,
        });
        if (dispatch.ok) {
          finalStatus = 'queued';
          exitCode = 0;
          githubRunUrl = dispatch.runUrl;
          log('success', 'github-ci', dispatch.message);
        } else {
          finalStatus = 'failed';
          exitCode = 1;
          blockerReason = dispatch.message;
          log('error', 'github-ci', dispatch.message);
        }
      }
    } else if (wantsBinaryBuild) {
      if (project.analysis.supportLevel === 'blocked' || project.analysis.supportLevel === 'unsupported') {
        executionMode = 'local-native-blocked';
        finalStatus = 'blocked';
        exitCode = 2;
        blockerReason = project.analysis.blockers.join(' ') || 'Project type requires external licensed tooling or architecture changes.';
        log('error', 'blocker', blockerReason);
      } else if (!tc.localApkCompilationAvailable) {
        executionMode = 'local-preflight-package';
        finalStatus = 'blocked';
        exitCode = 2;
        blockerReason = 'Local host does not have OpenJDK 17, Gradle, and Android SDK installed. APK/AAB compilation must run on a GitHub Actions CI runner.';
        log('warn', 'toolchain', blockerReason);
        log('info', 'next-step', 'Download source-project.zip, push to GitHub, and run .github/workflows/anki-apk-build.yml to compile real APK/AAB artifacts.');
      } else {
        finalStatus = 'blocked';
        exitCode = 2;
        blockerReason = 'Arbitrary project compilation inside the main web server is disabled for security isolation. Dispatch to an isolated CI runner.';
        log('warn', 'security', blockerReason);
      }
    }

    if (project.androidConfig.signing.mode !== 'user-release-secrets' && parsed.data.targets.includes('release-aab')) {
      log('warn', 'signing', 'Release keystore not provided: release AAB cannot be labeled Play Store-ready until signed with your own keystore on CI.');
    }

    const reportPath = path.join(buildDir, 'build-report.json');
    const reportJson = {
      buildId,
      projectId: project.id,
      projectName: project.name,
      adapter: project.analysis.recommendedAdapter,
      executionMode,
      requestedTargets: parsed.data.targets,
      status: finalStatus,
      blockerReason: blockerReason || null,
      toolchainProbe: tc,
      androidConfig: project.androidConfig,
      analysis: project.analysis,
      logs,
      apkAabCompiledLocally: false,
      generatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(reportPath, JSON.stringify(reportJson, null, 2), 'utf8');
    const reportSha = computeSha256File(reportPath);
    const reportSize = fs.statSync(reportPath).size;

    const workflowPath = path.join(buildDir, 'anki-apk-build.yml');
    fs.writeFileSync(workflowPath, workflowFile, 'utf8');
    const workflowSha = computeSha256File(workflowPath);
    const workflowSize = fs.statSync(workflowPath).size;

    const now = new Date().toISOString();
    const artZipId = `art_${crypto.randomUUID().slice(0, 8)}`;
    const artRepId = `art_${crypto.randomUUID().slice(0, 8)}`;
    const artWfId = `art_${crypto.randomUUID().slice(0, 8)}`;

    const newArtifacts: ArtifactRecord[] = [
      {
        id: artZipId,
        projectId: project.id,
        buildId,
        filename: 'source-project.zip',
        kind: 'source-project.zip',
        exists: true,
        sizeBytes: zipMeta.sizeBytes,
        sha256: zipSha,
        createdAt: now,
        status: 'completed',
        validationStatus: 'verified',
        validationNote: `Real ZIP archive verified (${zipMeta.entryCount} files) including adapted Android workspace.`,
        signingState: 'n/a',
      },
      {
        id: artRepId,
        projectId: project.id,
        buildId,
        filename: 'build-report.json',
        kind: 'build-report.json',
        exists: true,
        sizeBytes: reportSize,
        sha256: reportSha,
        createdAt: now,
        status: 'completed',
        validationStatus: 'verified',
        validationNote: 'Complete structured analysis, preflight logs, and toolchain probe report.',
        signingState: 'n/a',
      },
      {
        id: artWfId,
        projectId: project.id,
        buildId,
        filename: 'anki-apk-build.yml',
        kind: 'workflow-yaml',
        exists: true,
        sizeBytes: workflowSize,
        sha256: workflowSha,
        createdAt: now,
        status: 'completed',
        validationStatus: 'verified',
        validationNote: 'Ready-to-run GitHub Actions workflow with pinned JDK 17 & Android SDK setup.',
        signingState: 'n/a',
      },
    ];

    // Honestly record unbuilt binary targets as blocked (exists: false) — never fabricate files!
    for (const target of parsed.data.targets) {
      if (target === 'source-bundle') continue;
      const filename = target === 'debug-apk' ? 'app-debug.apk' : target === 'release-apk' ? 'app-release.apk' : 'app-release.aab';
      const isRelease = target !== 'debug-apk';
      const unsigned = isRelease && !project.androidConfig.signing.keystoreProvided;
      newArtifacts.push({
        id: `art_${crypto.randomUUID().slice(0, 8)}`,
        projectId: project.id,
        buildId,
        filename,
        kind: filename,
        exists: false,
        sizeBytes: 0,
        sha256: null,
        createdAt: now,
        status: unsigned ? 'unsigned' : 'blocked',
        validationStatus: unsigned ? 'unsigned' : 'blocked',
        validationNote: unsigned
          ? 'Release signing keystore not configured AND local Android SDK unavailable. Not Play Store-ready.'
          : 'Not compiled in this container (requires GitHub Actions CI runner with JDK 17 & Android SDK).',
        signingState: target === 'debug-apk' ? 'debug-signed' : 'unsigned',
      });
    }

    const summaryText =
      finalStatus === 'completed'
        ? `Packaged source-project.zip, build-report.json, and GitHub Actions workflow.`
        : finalStatus === 'queued'
          ? `Dispatched build to GitHub Actions and packaged local preflight bundle.`
          : blockerReason || 'Build preflight finished with blockers.';

    const buildJob: BuildJobRecord = {
      id: buildId,
      projectId: project.id,
      projectName: project.name,
      adapterId: project.analysis.recommendedAdapter,
      executionMode,
      requestedTargets: parsed.data.targets,
      status: finalStatus,
      startedAt,
      finishedAt: now,
      durationMs: Date.now() - startedMs,
      exitCode,
      summary: summaryText,
      blockerReason,
      githubRunUrl,
      logs,
      artifactIds: newArtifacts.map((a) => a.id),
      workflowYaml: workflowFile,
    };

    project.latestBuildId = buildId;
    project.updatedAt = now;
    store.builds.push(buildJob);
    store.artifacts.push(...newArtifacts);
    saveStore(store);

    res.status(201).json({ build: buildJob, artifacts: attachSignedUrls(newArtifacts) });
  });

  // Gemini AI analysis/repair endpoint
  app.post('/api/projects/:id/ai', async (req, res) => {
    const parsed = aiRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid AI request payload.' });
    }

    const store = loadStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    const clientKey = req.ip || 'local-client';
    const result = await runGeminiAnalysis({
      project,
      task: parsed.data.task,
      model: parsed.data.model || store.settings.aiDefaultModel,
      extraContext: parsed.data.extraContext,
      clientKey,
      rateLimitPerHour: store.settings.aiRateLimitPerHour,
    });

    store.aiHistory.push(result);
    saveStore(store);

    const status = result.status === 'rate-limited' ? 429 : result.status === 'unavailable' ? 503 : result.status === 'error' ? 502 : 200;
    res.status(status).json(result);
  });

  // Apply validated AI-suggested file to adapted workspace ONLY (never original source!)
  app.post('/api/projects/:id/ai/apply', (req, res) => {
    const parsed = aiApplySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid file apply payload.' });
    }

    const safety = validateAISuggestedFile(parsed.data.path, parsed.data.content);
    if (!safety.safe) {
      logSecurityEvent('ai-file-rejected', `${parsed.data.path}: ${safety.notes.join(' ')}`);
      return res.status(400).json({ error: 'Suggested file failed safety checks.', notes: safety.notes });
    }

    const store = loadStore();
    const project = store.projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    const dirs = getProjectDirs(project.id);
    const dest = safeResolveInside(dirs.adapted, parsed.data.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, parsed.data.content, 'utf8');

    if (!project.adaptedFiles.includes(parsed.data.path)) {
      project.adaptedFiles.push(parsed.data.path);
    }
    project.updatedAt = new Date().toISOString();
    saveStore(store);

    res.json({ ok: true, appliedPath: parsed.data.path, safetyNotes: safety.notes });
  });

  // Builds list
  app.get('/api/builds', (_req, res) => {
    const store = loadStore();
    res.json([...store.builds].sort((a, b) => b.startedAt.localeCompare(a.startedAt)));
  });

  // Artifacts list
  app.get('/api/artifacts', (_req, res) => {
    const store = loadStore();
    res.json(
      attachSignedUrls([...store.artifacts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
    );
  });

  // Signed artifact download
  app.get('/api/artifacts/:id/download', (req, res) => {
    const { expires, sig } = req.query;
    if (typeof expires !== 'string' || typeof sig !== 'string') {
      return res.status(403).json({ error: 'Missing signed download token.' });
    }
    if (!verifySignedDownloadToken(req.params.id, expires, sig)) {
      return res.status(403).json({ error: 'Download link is invalid or has expired. Refresh the Artifacts page for a new link.' });
    }

    const store = loadStore();
    const art = store.artifacts.find((a) => a.id === req.params.id);
    if (!art || !art.exists) {
      return res.status(404).json({ error: 'Artifact file does not exist on disk.' });
    }

    try {
      const dir = getBuildArtifactDir(art.buildId);
      const target = safeResolveInside(dir, path.basename(art.filename));
      if (!fs.existsSync(target)) {
        return res.status(404).json({ error: 'Artifact file is missing or expired.' });
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.download(target, art.filename);
    } catch {
      return res.status(400).json({ error: 'Unable to serve requested artifact.' });
    }
  });

  // QA 20-scope audit
  app.get('/api/qa/latest', (_req, res) => {
    const store = loadStore();
    if (store.qaReports.length === 0) {
      const tc = probeEnvironment(store.settings);
      const report = runTwentyScopeQAAudit(store, tc);
      store.qaReports.push(report);
      saveStore(store);
      return res.json(report);
    }
    res.json(store.qaReports[store.qaReports.length - 1]);
  });

  app.post('/api/qa/run', (_req, res) => {
    const store = loadStore();
    const tc = probeEnvironment(store.settings);
    const report = runTwentyScopeQAAudit(store, tc);
    store.qaReports.push(report);
    if (store.qaReports.length > 20) {
      store.qaReports = store.qaReports.slice(-20);
    }
    saveStore(store);
    res.status(201).json(report);
  });

  // Settings
  app.get('/api/settings', (_req, res) => {
    const store = loadStore();
    res.json({
      settings: store.settings,
      toolchain: probeEnvironment(store.settings),
      securityEvents: store.securityEvents.slice(-20).reverse(),
    });
  });

  app.put('/api/settings', (req, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid settings payload.' });
    }
    if (parsed.data.defaultMinSdk > parsed.data.defaultTargetSdk) {
      return res.status(400).json({ error: 'Default minimum SDK cannot exceed target SDK.' });
    }
    const store = loadStore();
    store.settings = parsed.data;
    saveStore(store);
    res.json({ settings: store.settings, toolchain: probeEnvironment(store.settings) });
  });

  // Maintenance cleanup
  app.post('/api/maintenance/cleanup', (_req, res) => {
    const store = loadStore();
    const result = cleanupExpiredArtifacts(store.settings.retentionHours);
    logSecurityEvent('retention-cleanup', `Removed ${result.removedArtifacts} artifact(s), ${result.removedDirs} dir(s).`);
    res.json(result);
  });

  // Docs
  app.get('/api/docs', (_req, res) => {
    res.json(DOCUMENTATION_SECTIONS);
  });

  // Global error handler — never leak stack traces or internal paths
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[ANKI APK API Error]', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
  });

  // Serve Vite dev middleware in development, static dist in production
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ANKI APK server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ANKI APK server:', err);
  process.exit(1);
});
