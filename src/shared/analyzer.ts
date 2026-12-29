import type {
  AdapterId,
  AnalysisReport,
  CompatibilityFinding,
  DependencyItem,
  ProjectFamily,
  ProjectFileSummary,
  SupportLevel,
} from './types';

export interface ProjectInputFile extends ProjectFileSummary {
  content?: string;
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.ico', '.avif']);
const FONT_EXTS = new Set(['.ttf', '.otf', '.woff', '.woff2', '.eot']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi']);
const SCRIPT_EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.kt', '.java', '.dart', '.py', '.gd', '.cs']);
const STYLE_EXTS = new Set(['.css', '.scss', '.sass', '.less', '.xml']);

const ENV_KEY_REGEX = /process\.env\.([A-Z][A-Z0-9_]{2,})|import\.meta\.env\.([A-Z][A-Z0-9_]{2,})/g;

function getExt(filePath: string): string {
  const idx = filePath.lastIndexOf('.');
  return idx >= 0 ? filePath.slice(idx).toLowerCase() : '';
}

function safeParseJson(raw?: string): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function analyzeProjectFiles(files: ProjectInputFile[], nowIso = new Date().toISOString()): AnalysisReport {
  const byPath = new Map<string, ProjectInputFile>();
  const lowerPaths = new Map<string, string>();
  const assetSummary = {
    images: 0,
    fonts: 0,
    audio: 0,
    video: 0,
    scripts: 0,
    styles: 0,
    totalFiles: files.length,
    totalBytes: 0,
  };
  const envSet = new Set<string>();

  for (const file of files) {
    const normalized = file.path.replace(/\\/g, '/').replace(/^\/+/, '');
    const ext = file.ext || getExt(normalized);
    byPath.set(normalized, { ...file, path: normalized, ext });
    lowerPaths.set(normalized.toLowerCase(), normalized);
    assetSummary.totalBytes += file.size || 0;

    if (IMAGE_EXTS.has(ext)) assetSummary.images += 1;
    else if (FONT_EXTS.has(ext)) assetSummary.fonts += 1;
    else if (AUDIO_EXTS.has(ext)) assetSummary.audio += 1;
    else if (VIDEO_EXTS.has(ext)) assetSummary.video += 1;
    else if (SCRIPT_EXTS.has(ext)) assetSummary.scripts += 1;
    else if (STYLE_EXTS.has(ext)) assetSummary.styles += 1;

    if (file.content && (SCRIPT_EXTS.has(ext) || normalized.endsWith('.env.example'))) {
      let match: RegExpExecArray | null;
      ENV_KEY_REGEX.lastIndex = 0;
      while ((match = ENV_KEY_REGEX.exec(file.content)) !== null) {
        const key = match[1] || match[2];
        if (key && key !== 'NODE_ENV') envSet.add(key);
      }
      if (normalized.endsWith('.env.example')) {
        for (const line of file.content.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const eq = trimmed.indexOf('=');
          if (eq > 0) {
            const key = trimmed.slice(0, eq).trim();
            if (/^[A-Z][A-Z0-9_]{2,}$/.test(key)) envSet.add(key);
          }
        }
      }
    }
  }

  const hasPath = (p: string) => lowerPaths.has(p.toLowerCase());
  const getFile = (p: string) => {
    const real = lowerPaths.get(p.toLowerCase());
    return real ? byPath.get(real) : undefined;
  };
  const allPaths = Array.from(byPath.keys());
  const anyMatches = (re: RegExp) => allPaths.some((p) => re.test(p));

  const pkgJsonFile = getFile('package.json');
  const pkgJson = safeParseJson(pkgJsonFile?.content);
  const depsObj = (pkgJson?.dependencies as Record<string, string> | undefined) ?? {};
  const devDepsObj = (pkgJson?.devDependencies as Record<string, string> | undefined) ?? {};
  const scriptsObj = (pkgJson?.scripts as Record<string, string> | undefined) ?? {};

  const dependencies: DependencyItem[] = [];
  for (const [name, version] of Object.entries(depsObj)) {
    dependencies.push({ name, version: String(version), source: 'npm', category: 'runtime' });
  }

  const hasDep = (name: string) => Boolean(depsObj[name] || devDepsObj[name]);
  const getDepVersion = (name: string) => depsObj[name] || devDepsObj[name] || null;

  let projectType: ProjectFamily = 'unknown';
  let label = 'Unrecognized Project';
  let confidence = 0.25;
  let framework = 'Unknown';
  let frameworkVersion: string | null = null;
  let language = 'Unknown';
  let packageManager: string | null = null;
  let buildSystem: string | null = null;
  let mainEntryPoint: string | null = null;
  let recommendedAdapter: AdapterId = 'unsupported-manual';
  let supportLevel: SupportLevel = 'unsupported';
  const buildConfigFiles: string[] = [];
  const requiredToolchains: string[] = [];
  const expectedOutputs: string[] = ['source-project.zip', 'build-report.json'];
  const warnings: string[] = [];
  const limitations: string[] = [];
  const blockers: string[] = [];
  const missingConfigs: string[] = [];
  const evidence: string[] = [];
  const compatibilityFindings: CompatibilityFinding[] = [];
  const backendNotes: string[] = [];

  let hasBackendCode = false;
  let hasServerRoutes = false;
  let hasSSR = false;
  let hasDatabaseHints = false;

  // Detect lockfile / package manager
  if (hasPath('bun.lock') || hasPath('bun.lockb')) packageManager = 'bun';
  else if (hasPath('pnpm-lock.yaml')) packageManager = 'pnpm';
  else if (hasPath('yarn.lock')) packageManager = 'yarn';
  else if (hasPath('package-lock.json') || hasPath('package.json')) packageManager = 'npm';

  // Collect common build configs
  for (const cfg of [
    'package.json',
    'vite.config.ts',
    'vite.config.js',
    'next.config.js',
    'next.config.mjs',
    'next.config.ts',
    'angular.json',
    'svelte.config.js',
    'capacitor.config.json',
    'capacitor.config.ts',
    'AndroidManifest.xml',
    'app/src/main/AndroidManifest.xml',
    'build.gradle',
    'build.gradle.kts',
    'settings.gradle',
    'settings.gradle.kts',
    'pubspec.yaml',
    'buildozer.spec',
    'pyproject.toml',
    'requirements.txt',
    'project.godot',
    'ProjectSettings/ProjectVersion.txt',
  ]) {
    if (hasPath(cfg)) buildConfigFiles.push(lowerPaths.get(cfg.toLowerCase())!);
  }

  // Scan backend hints
  if (hasDep('express') || hasDep('fastify') || hasDep('koa') || hasDep('nestjs') || hasPath('server.ts') || hasPath('server.js')) {
    hasBackendCode = true;
    backendNotes.push('Server-side Node.js HTTP runtime detected; must be hosted separately from the Android client.');
  }
  if (anyMatches(/(^|\/)(pages\/api|app\/api|api\/routes)\//i)) {
    hasServerRoutes = true;
    backendNotes.push('Server API route directory detected.');
  }
  if (hasDep('pg') || hasDep('mysql2') || hasDep('mongoose') || hasDep('prisma') || hasDep('@prisma/client') || hasDep('drizzle-orm') || hasDep('sqlite3') || hasDep('better-sqlite3') || hasDep('firebase-admin')) {
    hasDatabaseHints = true;
    backendNotes.push('Server database driver or admin SDK detected.');
  }

  // 1. Unity Project
  if (hasPath('ProjectSettings/ProjectVersion.txt') || (anyMatches(/^Assets\//i) && anyMatches(/\.unity$/i))) {
    projectType = 'unity';
    label = 'Unity Game Project';
    confidence = 0.96;
    framework = 'Unity';
    const verFile = getFile('ProjectSettings/ProjectVersion.txt');
    const verMatch = verFile?.content?.match(/m_EditorVersion:\s*([^\r\n]+)/);
    frameworkVersion = verMatch ? verMatch[1].trim() : null;
    language = 'C#';
    buildSystem = 'Unity Editor Build Pipeline';
    mainEntryPoint = allPaths.find((p) => /\.unity$/i.test(p)) || 'Assets/';
    requiredToolchains.push('Unity Editor (licensed)', 'Unity Android Build Support', 'Android SDK / NDK', 'OpenJDK 17');
    recommendedAdapter = 'unity-cloud-blocked';
    supportLevel = 'blocked';
    blockers.push('Unity Android builds require a licensed Unity Editor with Android Build Support module installed on the build runner.');
    limitations.push('This platform cannot compile Unity projects without an authorized Unity CI runner and license secret.');
    evidence.push('Detected ProjectSettings/ProjectVersion.txt and/or Assets/*.unity scene files.');
  }
  // 2. Godot Project
  else if (hasPath('project.godot')) {
    projectType = 'godot';
    label = 'Godot Engine Project';
    confidence = 0.95;
    framework = 'Godot';
    const godotFile = getFile('project.godot');
    const cfgVer = godotFile?.content?.match(/config\/features=PackedStringArray\("([^"]+)"/);
    frameworkVersion = cfgVer ? cfgVer[1] : null;
    language = anyMatches(/\.cs$/i) ? 'C# / GDScript' : 'GDScript';
    buildSystem = 'Godot Headless Exporter';
    mainEntryPoint = 'project.godot';
    requiredToolchains.push('Godot CLI', 'Godot Android Export Templates', 'Android SDK', 'OpenJDK 17');
    recommendedAdapter = 'godot-export';
    supportLevel = 'conditional';
    if (!hasPath('export_presets.cfg')) {
      missingConfigs.push('export_presets.cfg (Android preset)');
      warnings.push('Missing export_presets.cfg; Android export requires configuring an Android preset in Godot.');
    }
    blockers.push('Local build host lacks Godot CLI and Android export templates. Configure a custom GitHub Actions runner or export manually.');
    evidence.push('Detected project.godot at repository root.');
  }
  // 3. Flutter / Dart
  else if (hasPath('pubspec.yaml')) {
    projectType = 'flutter';
    label = 'Flutter Application';
    confidence = 0.95;
    framework = 'Flutter';
    const pub = getFile('pubspec.yaml')?.content || '';
    const sdkMatch = pub.match(/sdk:\s*["']?([^"'\r\n]+)["']?/);
    frameworkVersion = sdkMatch ? `Dart ${sdkMatch[1].trim()}` : null;
    language = 'Dart';
    packageManager = 'pub';
    buildSystem = 'Flutter CLI + Gradle';
    mainEntryPoint = hasPath('lib/main.dart') ? 'lib/main.dart' : allPaths.find((p) => p.endsWith('.dart')) || 'lib/';
    requiredToolchains.push('Flutter SDK', 'OpenJDK 17', 'Android SDK', 'Gradle');
    recommendedAdapter = 'flutter-android';
    supportLevel = 'conditional';
    expectedOutputs.push('app-debug.apk', 'app-release.apk', 'app-release.aab');
    if (!hasPath('android/app/build.gradle') && !hasPath('android/app/build.gradle.kts')) {
      missingConfigs.push('android/ platform scaffold (run flutter create --platforms=android .)');
    }
    warnings.push('Requires Flutter SDK on the CI runner (GitHub Actions workflow template generated).');
    // Parse top-level dependencies block naively for inventory
    const depSection = pub.match(/^dependencies:\s*\n([\s\S]*?)(\n\S|$)/m);
    if (depSection) {
      for (const line of depSection[1].split('\n')) {
        const m = line.match(/^\s{2}([a-zA-Z0-9_]+):\s*([^\r\n#]+)?/);
        if (m && m[1] !== 'flutter' && m[1] !== 'sdk') {
          dependencies.push({ name: m[1], version: (m[2] || 'any').trim(), source: 'pubspec', category: 'runtime' });
        }
      }
    }
    evidence.push('Detected pubspec.yaml.');
  }
  // 4. Native Android (Kotlin/Java + Gradle)
  else if (
    hasPath('app/src/main/AndroidManifest.xml') ||
    hasPath('src/main/AndroidManifest.xml') ||
    ((hasPath('build.gradle') || hasPath('build.gradle.kts')) && anyMatches(/\.(kt|java)$/i))
  ) {
    projectType = 'native-android';
    label = 'Native Android Project';
    confidence = 0.96;
    const isCompose = anyMatches(/build\.gradle/i) && files.some((f) => /build\.gradle/i.test(f.path) && /compose/i.test(f.content || ''));
    const hasKotlin = anyMatches(/\.kt$/i);
    framework = isCompose ? 'Android Jetpack Compose' : 'Android Views / Gradle';
    language = hasKotlin ? 'Kotlin' : 'Java';
    packageManager = 'gradle';
    buildSystem = hasPath('gradlew') ? 'Gradle Wrapper' : 'Gradle';
    mainEntryPoint = lowerPaths.get('app/src/main/androidmanifest.xml') || lowerPaths.get('src/main/androidmanifest.xml') || 'app/build.gradle';
    requiredToolchains.push('OpenJDK 17', 'Android SDK (API 34/35)', 'Gradle');
    recommendedAdapter = 'native-gradle';
    supportLevel = 'supported';
    expectedOutputs.push('app-debug.apk', 'app-release.apk', 'app-release.aab');
    if (!hasPath('gradlew')) {
      missingConfigs.push('gradlew wrapper script');
      warnings.push('No gradlew wrapper detected; CI workflow will install Gradle explicitly or generate wrapper.');
    }
    if (!hasPath('app/src/main/AndroidManifest.xml') && !hasPath('src/main/AndroidManifest.xml')) {
      missingConfigs.push('AndroidManifest.xml');
      blockers.push('Missing AndroidManifest.xml required for APK/AAB packaging.');
    }
    evidence.push('Detected Android Gradle configuration and Kotlin/Java source files.');
  }
  // 5. Python Projects
  else if (hasPath('buildozer.spec') || hasPath('pyproject.toml') || hasPath('requirements.txt') || anyMatches(/\.py$/i)) {
    const reqs = (getFile('requirements.txt')?.content || '') + '\n' + (getFile('pyproject.toml')?.content || '');
    const isKivy = hasPath('buildozer.spec') || /\bkivy\b/i.test(reqs);
    const isBeeWare = /\bbriefcase\b|\btoga\b/i.test(reqs);
    const isWebPy = /\b(flask|fastapi|django|streamlit|tornado)\b/i.test(reqs);

    language = 'Python';
    packageManager = 'pip';
    mainEntryPoint = hasPath('main.py') ? 'main.py' : hasPath('app.py') ? 'app.py' : allPaths.find((p) => p.endsWith('.py')) || null;

    if (isKivy) {
      projectType = 'python-kivy';
      label = 'Python Kivy App';
      confidence = 0.9;
      framework = 'Kivy';
      buildSystem = 'Buildozer / python-for-android';
      requiredToolchains.push('Python 3.11', 'Buildozer', 'Android SDK & NDK', 'OpenJDK 17', 'Cython');
      recommendedAdapter = 'python-buildozer';
      supportLevel = 'conditional';
      expectedOutputs.push('app-debug.apk', 'app-release.aab');
      if (!hasPath('buildozer.spec')) missingConfigs.push('buildozer.spec');
      warnings.push('Kivy APK builds require Linux CI runners with Buildozer and Android NDK; native C extensions may fail.');
      evidence.push('Detected Kivy dependency or buildozer.spec.');
    } else if (isBeeWare) {
      projectType = 'python-beeware';
      label = 'Python BeeWare / Toga App';
      confidence = 0.88;
      framework = 'BeeWare / Briefcase';
      buildSystem = 'Briefcase Android Gradle';
      requiredToolchains.push('Python 3.11', 'Briefcase', 'Android SDK', 'OpenJDK 17');
      recommendedAdapter = 'python-briefcase';
      supportLevel = 'conditional';
      expectedOutputs.push('app-debug.apk', 'app-release.aab');
      warnings.push('BeeWare requires a configured pyproject.toml [tool.briefcase] section and CI runner with Android SDK.');
      evidence.push('Detected BeeWare/Briefcase configuration.');
    } else if (isWebPy) {
      projectType = 'python-backend';
      label = 'Python Web Backend / App';
      confidence = 0.84;
      framework = /fastapi/i.test(reqs) ? 'FastAPI' : /django/i.test(reqs) ? 'Django' : /flask/i.test(reqs) ? 'Flask' : 'Python Web';
      buildSystem = 'Server-side WSGI/ASGI';
      hasBackendCode = true;
      hasServerRoutes = true;
      backendNotes.push('Python web server cannot be executed directly inside an Android APK without a hosted backend URL.');
      recommendedAdapter = 'unsupported-manual';
      supportLevel = 'blocked';
      blockers.push('Server-side Python frameworks (Flask/FastAPI/Django/Streamlit) must be deployed to a cloud host, then wrapped as a WebView pointing to the live HTTPS URL.');
      evidence.push('Detected Python web framework in requirements/pyproject.');
    } else {
      projectType = 'python-kivy';
      label = 'Python Script Project';
      confidence = 0.55;
      framework = 'Python';
      buildSystem = 'No Android packaging config';
      recommendedAdapter = 'unsupported-manual';
      supportLevel = 'blocked';
      blockers.push('Plain Python scripts have no Android UI entry point. Adapt the UI to Kivy/BeeWare or host as a web API.');
      evidence.push('Detected .py files without Kivy or BeeWare configuration.');
    }
  }
  // 6. Next.js
  else if (hasDep('next')) {
    projectType = 'nextjs';
    label = 'Next.js Application';
    confidence = 0.94;
    framework = 'Next.js';
    frameworkVersion = getDepVersion('next');
    language = hasPath('tsconfig.json') || anyMatches(/\.tsx?$/i) ? 'TypeScript' : 'JavaScript';
    buildSystem = scriptsObj.build ? `${packageManager || 'npm'} run build` : 'next build';
    mainEntryPoint = hasPath('app/page.tsx') ? 'app/page.tsx' : hasPath('src/app/page.tsx') ? 'src/app/page.tsx' : hasPath('pages/index.tsx') ? 'pages/index.tsx' : 'package.json';
    const nextConfigContent = (getFile('next.config.js')?.content || getFile('next.config.mjs')?.content || getFile('next.config.ts')?.content || '');
    const hasStaticExport = /output\s*:\s*['"]export['"]/.test(nextConfigContent);
    const hasServerActions = files.some((f) => /['"]use server['"]/.test(f.content || ''));
    const hasMiddleware = hasPath('middleware.ts') || hasPath('src/middleware.ts');

    if (hasServerRoutes || hasServerActions || hasMiddleware || hasBackendCode || hasDatabaseHints) {
      hasSSR = true;
      recommendedAdapter = 'nextjs-hybrid-blocked';
      supportLevel = 'conditional';
      warnings.push('Server-only Next.js features detected (API routes, middleware, server actions, or DB drivers). Static export alone will break them.');
      blockers.push('Static APK packaging cannot run Next.js server routes locally. Host the backend on a server and point Capacitor/WebView to the deployed HTTPS origin, or remove server-only routes.');
      backendNotes.push('Detected Next.js hybrid/SSR features requiring hosted runtime.');
    } else {
      recommendedAdapter = 'nextjs-static-capacitor';
      supportLevel = 'supported';
      expectedOutputs.push('app-debug.apk', 'app-release.apk', 'app-release.aab');
      if (!hasStaticExport) {
        missingConfigs.push('next.config.* output: "export"');
        warnings.push('Add output: "export" to next.config so Capacitor can package the generated /out directory.');
      }
    }
    requiredToolchains.push('Node.js 20/22', 'Capacitor CLI', 'OpenJDK 17', 'Android SDK', 'Gradle');
    evidence.push('Detected "next" in package.json dependencies.');
  }
  // 7. React + Vite / Vue / Angular / Svelte
  else if (hasDep('@angular/core') || hasPath('angular.json')) {
    projectType = 'angular';
    label = 'Angular Web App';
    confidence = 0.94;
    framework = 'Angular';
    frameworkVersion = getDepVersion('@angular/core');
    language = 'TypeScript';
    buildSystem = 'Angular CLI + Capacitor';
    mainEntryPoint = hasPath('src/main.ts') ? 'src/main.ts' : 'angular.json';
    requiredToolchains.push('Node.js 20/22', 'Capacitor CLI', 'OpenJDK 17', 'Android SDK', 'Gradle');
    recommendedAdapter = 'capacitor-web-build';
    supportLevel = 'supported';
    expectedOutputs.push('app-debug.apk', 'app-release.apk', 'app-release.aab');
    evidence.push('Detected @angular/core or angular.json.');
  } else if (hasDep('svelte') || hasPath('svelte.config.js')) {
    projectType = 'svelte';
    label = 'Svelte Web App';
    confidence = 0.92;
    framework = hasDep('@sveltejs/kit') ? 'SvelteKit' : 'Svelte';
    frameworkVersion = getDepVersion('svelte');
    language = hasPath('tsconfig.json') ? 'TypeScript' : 'JavaScript';
    buildSystem = hasDep('vite') ? 'Vite + Capacitor' : 'Svelte Build + Capacitor';
    mainEntryPoint = hasPath('src/main.ts') ? 'src/main.ts' : hasPath('src/main.js') ? 'src/main.js' : 'index.html';
    requiredToolchains.push('Node.js 20/22', 'Capacitor CLI', 'OpenJDK 17', 'Android SDK', 'Gradle');
    recommendedAdapter = 'capacitor-web-build';
    supportLevel = 'supported';
    expectedOutputs.push('app-debug.apk', 'app-release.apk', 'app-release.aab');
    evidence.push('Detected svelte in package.json or svelte.config.js.');
  } else if (hasDep('vue')) {
    projectType = 'vue';
    label = 'Vue Web App';
    confidence = 0.92;
    framework = hasDep('nuxt') ? 'Nuxt' : 'Vue';
    frameworkVersion = getDepVersion('vue');
    language = hasPath('tsconfig.json') ? 'TypeScript' : 'JavaScript';
    buildSystem = hasDep('vite') ? 'Vite + Capacitor' : 'Vue CLI + Capacitor';
    mainEntryPoint = hasPath('src/main.ts') ? 'src/main.ts' : hasPath('src/main.js') ? 'src/main.js' : 'index.html';
    requiredToolchains.push('Node.js 20/22', 'Capacitor CLI', 'OpenJDK 17', 'Android SDK', 'Gradle');
    recommendedAdapter = 'capacitor-web-build';
    supportLevel = 'supported';
    expectedOutputs.push('app-debug.apk', 'app-release.apk', 'app-release.aab');
    evidence.push('Detected vue in package.json dependencies.');
  } else if (hasDep('react') || hasDep('vite')) {
    projectType = 'react-vite';
    label = hasDep('vite') ? 'React + Vite Web App' : 'React Web App';
    confidence = 0.93;
    framework = hasDep('vite') ? 'React + Vite' : 'React';
    frameworkVersion = getDepVersion('react') || getDepVersion('vite');
    language = hasPath('tsconfig.json') || anyMatches(/\.tsx?$/i) ? 'TypeScript' : 'JavaScript';
    buildSystem = hasDep('vite') ? 'Vite + Capacitor' : 'Web Bundler + Capacitor';
    mainEntryPoint = hasPath('index.html') ? 'index.html' : hasPath('src/main.tsx') ? 'src/main.tsx' : 'src/index.tsx';
    requiredToolchains.push('Node.js 20/22', 'Capacitor CLI', 'OpenJDK 17', 'Android SDK', 'Gradle');
    recommendedAdapter = 'capacitor-web-build';
    supportLevel = 'supported';
    expectedOutputs.push('app-debug.apk', 'app-release.apk', 'app-release.aab');
    if (hasBackendCode) {
      warnings.push('Full-stack backend files detected alongside React. Only the static client bundle is packaged inside the APK; deploy the API server separately.');
    }
    if (!scriptsObj.build) {
      missingConfigs.push('package.json scripts.build');
      warnings.push('No build script found in package.json.');
    }
    evidence.push('Detected React and/or Vite in package.json.');
  }
  // 8. Node Backend only
  else if (hasPath('package.json') && hasBackendCode && !hasPath('index.html')) {
    projectType = 'node-backend';
    label = 'Node.js Backend Service';
    confidence = 0.85;
    framework = hasDep('express') ? 'Express' : hasDep('fastify') ? 'Fastify' : 'Node.js';
    frameworkVersion = getDepVersion('express') || getDepVersion('fastify');
    language = hasPath('tsconfig.json') ? 'TypeScript' : 'JavaScript';
    buildSystem = 'Node.js Server';
    mainEntryPoint = String(pkgJson?.main || 'server.js');
    recommendedAdapter = 'unsupported-manual';
    supportLevel = 'blocked';
    blockers.push('Backend-only Node.js services do not have a client UI to compile into an APK.');
    evidence.push('Detected Node.js server dependencies without index.html frontend.');
  }
  // 9. Static HTML/CSS/JS / PWA
  else if (hasPath('index.html') || anyMatches(/\.html$/i)) {
    projectType = 'static-web';
    const isPwa = hasPath('manifest.json') || hasPath('manifest.webmanifest') || hasPath('sw.js') || hasPath('service-worker.js');
    label = isPwa ? 'Progressive Web App (PWA)' : 'Static HTML / CSS / JS Website';
    confidence = hasPath('index.html') ? 0.91 : 0.72;
    framework = isPwa ? 'PWA (HTML5 / Service Worker)' : 'Static HTML5';
    language = 'HTML / CSS / JavaScript';
    buildSystem = 'Capacitor WebView Wrapper';
    mainEntryPoint = lowerPaths.get('index.html') || allPaths.find((p) => p.endsWith('.html')) || 'index.html';
    requiredToolchains.push('Node.js 20/22', 'Capacitor CLI', 'OpenJDK 17', 'Android SDK', 'Gradle');
    recommendedAdapter = 'capacitor-static';
    supportLevel = 'supported';
    expectedOutputs.push('app-debug.apk', 'app-release.apk', 'app-release.aab');
    if (!hasPath('manifest.json') && !hasPath('manifest.webmanifest')) {
      missingConfigs.push('manifest.json (recommended for app icons & theme metadata)');
    }
    if (!hasPath('index.html')) {
      warnings.push('No root index.html found; ensure main entry file is placed at web root.');
    }
    evidence.push('Detected HTML entry file(s) without a JS frontend framework bundler.');
  } else {
    blockers.push('Could not identify a supported Android, web, Flutter, Python, or game-engine entry point.');
    limitations.push('Supported project roots include index.html, package.json, build.gradle, pubspec.yaml, buildozer.spec, or project.godot.');
  }

  // Compatibility findings
  if (!hasPath('capacitor.config.json') && !hasPath('capacitor.config.ts') && recommendedAdapter.startsWith('capacitor')) {
    missingConfigs.push('capacitor.config.json');
    compatibilityFindings.push({
      id: 'missing-capacitor-config',
      severity: 'Low',
      title: 'Missing Capacitor wrapper configuration',
      detail: 'No capacitor.config.json was found in the source repository.',
      remediation: 'ANKI APK will generate capacitor.config.json inside the adapted build workspace.',
    });
  }

  if (envSet.size > 0) {
    compatibilityFindings.push({
      id: 'env-vars-detected',
      severity: 'Medium',
      title: `${envSet.size} environment variable reference(s) detected`,
      detail: `Referenced keys: ${Array.from(envSet).slice(0, 8).join(', ')}${envSet.size > 8 ? '…' : ''}.`,
      remediation: 'Never bundle server-side secret keys into an APK. Keep secrets on a hosted backend API and expose only public runtime config.',
    });
  }

  if (hasBackendCode || hasServerRoutes || hasDatabaseHints) {
    compatibilityFindings.push({
      id: 'backend-separation',
      severity: 'High',
      title: 'Server-side backend detected',
      detail: backendNotes.join(' '),
      remediation: 'Deploy server routes and databases externally over HTTPS, and configure the Android client to call that API origin.',
    });
  }

  if (assetSummary.totalBytes > 40 * 1024 * 1024) {
    compatibilityFindings.push({
      id: 'large-asset-footprint',
      severity: 'Medium',
      title: 'Large project asset size',
      detail: `Source files total ${(assetSummary.totalBytes / (1024 * 1024)).toFixed(1)} MB.`,
      remediation: 'Compress media assets or use Android App Bundle (AAB) dynamic delivery to reduce install size.',
    });
  }

  if (supportLevel === 'supported') {
    compatibilityFindings.push({
      id: 'strategy-ready',
      severity: 'Informational',
      title: `Ready for ${recommendedAdapter} adapter`,
      detail: 'Preflight configuration can be generated deterministically and built on an Android CI runner (GitHub Actions).',
      remediation: 'Review Android package settings and release signing before dispatching a cloud build.',
    });
  }

  return {
    projectType,
    label,
    confidence,
    framework,
    frameworkVersion,
    language,
    packageManager,
    buildSystem,
    mainEntryPoint,
    buildConfigFiles,
    requiredToolchains,
    dependencies,
    devDependenciesCount: Object.keys(devDepsObj).length,
    assetSummary,
    envVarsDetected: Array.from(envSet),
    backendRequirements: {
      hasBackendCode,
      hasServerRoutes,
      hasSSR,
      hasDatabaseHints,
      notes: backendNotes,
    },
    compatibilityFindings,
    missingConfigs,
    recommendedAdapter,
    supportLevel,
    expectedOutputs,
    warnings,
    limitations,
    blockers,
    analyzedAt: nowIso,
    evidence,
  };
}
