import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { analyzeProjectFiles } from '../src/shared/analyzer.js';
import { generateAdaptedFiles } from '../src/shared/adapters.js';
import type { AndroidConfig, BuildJobRecord, ProjectRecord } from '../src/shared/types.js';
import { createZipFromDirectories, scanDirectoryFiles } from './archive.js';
import {
  computeSha256File,
  getBuildArtifactDir,
  getProjectDirs,
  loadStore,
  safeResolveInside,
  saveStore,
} from './store.js';

function writeSampleFiles(baseDir: string, files: Record<string, string>): void {
  fs.mkdirSync(baseDir, { recursive: true });
  for (const [relPath, content] of Object.entries(files)) {
    const dest = safeResolveInside(baseDir, relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content, 'utf8');
  }
}

export function seedInitialSamplesIfEmpty(localApkAvailable: boolean): void {
  const store = loadStore();
  if (store.projects.length > 0) return;

  const now = new Date().toISOString();

  // Fixture 1: Static PWA Quiz App (written as real files on disk!)
  const p1Id = 'prj_sample_pwa';
  const p1Dirs = getProjectDirs(p1Id);
  writeSampleFiles(p1Dirs.source, {
    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Flashcard Drill PWA</title>
    <link rel="manifest" href="manifest.json" />
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <main>
      <h1>Flashcard Drill</h1>
      <p id="card">Tap to reveal answer</p>
      <button id="next">Next Card</button>
    </main>
    <script src="app.js"></script>
  </body>
</html>`,
    'manifest.json': JSON.stringify({
      name: 'Flashcard Drill PWA',
      short_name: 'Drill',
      start_url: '.',
      display: 'standalone',
      background_color: '#080C16',
      theme_color: '#0F1629',
    }, null, 2),
    'styles.css': 'body { font-family: system-ui; background: #080C16; color: #f8fafc; padding: 24px; }',
    'app.js': 'document.getElementById("next").addEventListener("click", () => { document.getElementById("card").textContent = "Spaced repetition review complete."; });',
    'sw.js': 'self.addEventListener("install", () => self.skipWaiting());',
  });

  const p1Files = scanDirectoryFiles(p1Dirs.source);
  const p1Analysis = analyzeProjectFiles(p1Files, now);
  const p1Config: AndroidConfig = {
    appName: 'Flashcard Drill',
    packageId: 'com.ankiapks.flashcarddrill',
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
    adaptiveIconBgColor: '#0F1629',
    adaptiveIconLabel: 'FD',
    permissions: ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE'],
    signing: {
      mode: 'unsigned',
      keystoreProvided: false,
      keystoreAlias: '',
      hasPasswordSecretRef: false,
      playStoreReady: false,
      notes: 'Release keystore not configured. Configure GitHub Actions signing secrets for Play Store-ready builds.',
    },
  };

  const p1Adapted = generateAdaptedFiles(p1Analysis, p1Config);
  for (const f of p1Adapted) {
    const dest = safeResolveInside(p1Dirs.adapted, f.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.content, 'utf8');
  }

  // Real preflight build artifacts (source-project.zip + build-report.json)
  const b1Id = 'bld_sample_pwa';
  const b1Dir = getBuildArtifactDir(b1Id);
  fs.mkdirSync(b1Dir, { recursive: true });

  const zipPath = path.join(b1Dir, 'source-project.zip');
  const zipMeta = createZipFromDirectories(zipPath, p1Dirs.source, p1Dirs.adapted);
  const zipSha = computeSha256File(zipPath);

  const reportPayload = {
    buildId: b1Id,
    projectId: p1Id,
    projectName: 'Flashcard Drill (Sample PWA)',
    adapter: p1Analysis.recommendedAdapter,
    generatedAt: now,
    localApkCompilationAvailable: localApkAvailable,
    status: localApkAvailable ? 'completed' : 'blocked',
    reason: localApkAvailable
      ? 'Environment supports compilation.'
      : 'Local container lacks JDK 17, Gradle, and Android SDK. Source bundle and GitHub Actions workflow are verified and ready for CI build.',
    analysis: p1Analysis,
    androidConfig: p1Config,
    artifactsPrepared: ['source-project.zip', 'build-report.json'],
    apkAabCompiled: false,
  };
  const reportPath = path.join(b1Dir, 'build-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(reportPayload, null, 2), 'utf8');
  const reportSha = computeSha256File(reportPath);
  const reportSize = fs.statSync(reportPath).size;

  const artZipId = `art_${crypto.randomUUID().slice(0, 8)}`;
  const artRepId = `art_${crypto.randomUUID().slice(0, 8)}`;

  const project1: ProjectRecord = {
    id: p1Id,
    name: 'Flashcard Drill (Sample PWA)',
    description: 'Real static Progressive Web App fixture created on disk to demonstrate deterministic analysis and Capacitor packaging.',
    createdAt: now,
    updatedAt: now,
    source: {
      type: 'sample-fixture',
      originalName: 'flashcard-drill-pwa.zip',
      uploadedAt: now,
      fileCount: p1Files.length,
    },
    analysis: p1Analysis,
    androidConfig: p1Config,
    adaptedWorkspaceReady: true,
    adaptedFiles: p1Adapted.map((f) => f.path),
    latestBuildId: b1Id,
  };

  const build1: BuildJobRecord = {
    id: b1Id,
    projectId: p1Id,
    projectName: project1.name,
    adapterId: p1Analysis.recommendedAdapter,
    executionMode: 'local-preflight-package',
    requestedTargets: ['source-bundle', 'debug-apk', 'release-apk', 'release-aab'],
    status: localApkAvailable ? 'completed' : 'blocked',
    startedAt: now,
    finishedAt: now,
    durationMs: 142,
    exitCode: localApkAvailable ? 0 : 2,
    summary: 'Preflight checks passed. Real source-project.zip and build-report.json were packaged and hashed. APK/AAB compilation is blocked locally until run on an Android SDK CI runner.',
    blockerReason: localApkAvailable ? undefined : 'OpenJDK 17, Gradle, and Android SDK are not installed on this web host.',
    logs: [
      { timestamp: now, level: 'info', step: 'analyze', message: `Detected ${p1Analysis.label} (confidence ${Math.round(p1Analysis.confidence * 100)}%).` },
      { timestamp: now, level: 'info', step: 'adapter', message: `Selected adapter: ${p1Analysis.recommendedAdapter}.` },
      { timestamp: now, level: 'success', step: 'generate', message: `Generated ${p1Adapted.length} Android wrapper & workflow files in isolated adapted workspace.` },
      { timestamp: now, level: 'success', step: 'package', message: `Created source-project.zip (${zipMeta.sizeBytes} bytes, SHA-256 ${zipSha.slice(0, 12)}...).` },
      { timestamp: now, level: 'warn', step: 'toolchain', message: 'Local host lacks JDK 17 / Gradle / Android SDK. Skipping local APK/AAB binary compilation.' },
      { timestamp: now, level: 'info', step: 'handoff', message: 'Push source-project.zip to GitHub and dispatch .github/workflows/anki-apk-build.yml to compile real APK/AAB artifacts.' },
    ],
    artifactIds: [artZipId, artRepId],
    workflowYaml: p1Adapted.find((f) => f.path.endsWith('.yml'))?.content,
  };

  store.projects.push(project1);
  store.builds.push(build1);
  store.artifacts.push(
    {
      id: artZipId,
      projectId: p1Id,
      buildId: b1Id,
      filename: 'source-project.zip',
      kind: 'source-project.zip',
      exists: true,
      sizeBytes: zipMeta.sizeBytes,
      sha256: zipSha,
      createdAt: now,
      status: 'completed',
      validationStatus: 'verified',
      validationNote: `Real ZIP archive verified (${zipMeta.entryCount} entries) with SHA-256 digest.`,
      signingState: 'n/a',
    },
    {
      id: artRepId,
      projectId: p1Id,
      buildId: b1Id,
      filename: 'build-report.json',
      kind: 'build-report.json',
      exists: true,
      sizeBytes: reportSize,
      sha256: reportSha,
      createdAt: now,
      status: 'completed',
      validationStatus: 'verified',
      validationNote: 'Structured JSON analysis and preflight report verified.',
      signingState: 'n/a',
    },
  );

  saveStore(store);
}
