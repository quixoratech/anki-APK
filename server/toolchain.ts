import { execFileSync } from 'child_process';
import type { AppSettings, ToolchainProbeResult } from '../src/shared/types.js';

function probeCommand(cmd: string, args: string[]): { available: boolean; version: string | null } {
  try {
    const output = execFileSync(cmd, args, {
      encoding: 'utf8',
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const firstLine = (output || '').split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() || 'installed';
    return { available: true, version: firstLine.slice(0, 80) };
  } catch (err: unknown) {
    // Java writes -version to stderr on older JDKs, handle cleanly
    if (err && typeof err === 'object' && 'stderr' in err && typeof (err as { stderr: unknown }).stderr === 'string') {
      const stderr = (err as { stderr: string }).stderr;
      if (stderr && /version/i.test(stderr) && !/not found/i.test(stderr)) {
        const line = stderr.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim() || null;
        if (line) return { available: true, version: line.slice(0, 80) };
      }
    }
    return { available: false, version: null };
  }
}

export function probeEnvironment(settings: AppSettings): ToolchainProbeResult {
  const java = probeCommand('java', ['-version']);
  const javac = probeCommand('javac', ['-version']);
  const gradle = probeCommand('gradle', ['-v']);
  const sdkmanager = probeCommand('sdkmanager', ['--version']);
  const flutter = probeCommand('flutter', ['--version']);
  const python3 = probeCommand('python3', ['--version']);
  const git = probeCommand('git', ['--version']);
  const godot = probeCommand('godot', ['--version']);

  const androidHomeSet = Boolean(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT);

  const tools = [
    { name: 'Node.js', available: true, version: process.version, requiredFor: 'Web builds, Capacitor CLI, server runtime' },
    { name: 'OpenJDK (java)', available: java.available, version: java.version, requiredFor: 'Gradle, APK/AAB compilation, signing tools' },
    { name: 'Java Compiler (javac)', available: javac.available, version: javac.version, requiredFor: 'Native Android Java/Kotlin builds' },
    { name: 'Gradle', available: gradle.available, version: gradle.version, requiredFor: 'Android project build automation' },
    { name: 'Android SDK', available: sdkmanager.available || androidHomeSet, version: sdkmanager.version || (androidHomeSet ? 'ANDROID_HOME configured' : null), requiredFor: 'Android API targets, aapt2, apksigner' },
    { name: 'Flutter SDK', available: flutter.available, version: flutter.version, requiredFor: 'Dart / Flutter APK & AAB builds' },
    { name: 'Python 3', available: python3.available, version: python3.version, requiredFor: 'Buildozer / BeeWare preflight tooling' },
    { name: 'Git', available: git.available, version: git.version, requiredFor: 'Repository inspection and CI workflows' },
    { name: 'Godot CLI', available: godot.available, version: godot.version, requiredFor: 'Headless Godot Android exports' },
  ];

  const localApkCompilationAvailable = java.available && (gradle.available || false) && (sdkmanager.available || androidHomeSet);

  return {
    checkedAt: new Date().toISOString(),
    nodeVersion: process.version,
    platform: `${process.platform}/${process.arch}`,
    tools,
    localApkCompilationAvailable,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    githubActionsConfigured: Boolean(process.env.GITHUB_ACTIONS_TOKEN && (process.env.GITHUB_ACTIONS_REPO || settings.githubActionsRepo)),
    maxUploadMb: Math.max(1, Number(process.env.MAX_UPLOAD_MB) || 50),
    retentionHours: settings.retentionHours,
    aiDefaultModel: settings.aiDefaultModel,
    aiRateLimitPerHour: settings.aiRateLimitPerHour,
  };
}
