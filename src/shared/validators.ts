import type { AndroidConfig, AndroidPermissionOption } from './types';

export const AVAILABLE_ANDROID_PERMISSIONS: AndroidPermissionOption[] = [
  { id: 'android.permission.INTERNET', label: 'Internet access', reason: 'Required for web content, APIs, and remote assets.', dangerous: false },
  { id: 'android.permission.ACCESS_NETWORK_STATE', label: 'Network state', reason: 'Detect offline/online connectivity gracefully.', dangerous: false },
  { id: 'android.permission.CAMERA', label: 'Camera', reason: 'Capture photos, scan QR codes, or video input.', dangerous: true },
  { id: 'android.permission.RECORD_AUDIO', label: 'Microphone', reason: 'Voice input or audio recording features.', dangerous: true },
  { id: 'android.permission.POST_NOTIFICATIONS', label: 'Notifications', reason: 'Display local or push notifications on Android 13+.', dangerous: true },
  { id: 'android.permission.ACCESS_FINE_LOCATION', label: 'Precise location', reason: 'Maps, navigation, or location-aware workflows.', dangerous: true },
  { id: 'android.permission.VIBRATE', label: 'Haptic vibration', reason: 'Tactile feedback for interactions and alerts.', dangerous: false },
];

export const ALLOWED_GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);

const BLOCKED_ARCHIVE_EXTENSIONS = new Set([
  '.exe', '.dll', '.bat', '.cmd', '.msi', '.scr', '.pif', '.com', '.vbs', '.ps1', '.dylib', '.so',
]);

const PACKAGE_ID_REGEX = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const VERSION_NAME_REGEX = /^\d+\.\d+(\.\d+)?([\-+][a-zA-Z0-9._-]+)?$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function validatePackageId(packageId: string): { valid: boolean; error?: string } {
  const trimmed = packageId.trim();
  if (!trimmed) return { valid: false, error: 'Package ID is required.' };
  if (trimmed.length > 150) return { valid: false, error: 'Package ID must be 150 characters or fewer.' };
  if (!PACKAGE_ID_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: 'Use lowercase reverse-domain format (e.g., com.example.myapp) with at least two dot-separated segments.',
    };
  }
  const reserved = new Set(['class', 'interface', 'package', 'public', 'private', 'void', 'new', 'import', 'return', 'default', 'switch', 'case', 'try', 'catch', 'int', 'long', 'boolean', 'float', 'double']);
  const parts = trimmed.split('.');
  for (const part of parts) {
    if (reserved.has(part)) {
      return { valid: false, error: `Segment "${part}" is a reserved Java keyword.` };
    }
  }
  return { valid: true };
}

export function validateAndroidConfig(config: Partial<AndroidConfig>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!config.appName || config.appName.trim().length < 2) {
    errors.push('Application name must be at least 2 characters.');
  } else if (config.appName.trim().length > 50) {
    errors.push('Application name must be 50 characters or fewer.');
  }

  const pkgCheck = validatePackageId(config.packageId ?? '');
  if (!pkgCheck.valid) errors.push(pkgCheck.error!);

  if (!config.versionName || !VERSION_NAME_REGEX.test(config.versionName.trim())) {
    errors.push('Version name must follow semantic format (e.g., 1.0.0).');
  }

  const versionCode = Number(config.versionCode);
  if (!Number.isInteger(versionCode) || versionCode < 1 || versionCode > 2100000000) {
    errors.push('Version code must be an integer between 1 and 2,100,000,000.');
  }

  const minSdk = Number(config.minSdk);
  const targetSdk = Number(config.targetSdk);
  if (!Number.isInteger(minSdk) || minSdk < 21 || minSdk > 36) {
    errors.push('Minimum SDK must be an integer between 21 and 36.');
  }
  if (!Number.isInteger(targetSdk) || targetSdk < 24 || targetSdk > 36) {
    errors.push('Target SDK must be an integer between 24 and 36.');
  }
  if (Number.isInteger(minSdk) && Number.isInteger(targetSdk) && minSdk > targetSdk) {
    errors.push('Minimum SDK cannot exceed target SDK.');
  }

  if (config.themeColor && !HEX_COLOR_REGEX.test(config.themeColor)) {
    errors.push('Theme color must be a 6-digit hex code (e.g., #0F1629).');
  }
  if (config.splashBackgroundColor && !HEX_COLOR_REGEX.test(config.splashBackgroundColor)) {
    errors.push('Splash background color must be a 6-digit hex code.');
  }
  if (config.adaptiveIconBgColor && !HEX_COLOR_REGEX.test(config.adaptiveIconBgColor)) {
    errors.push('Adaptive icon background color must be a 6-digit hex code.');
  }

  const allowedPerms = new Set(AVAILABLE_ANDROID_PERMISSIONS.map((p) => p.id));
  if (config.permissions) {
    for (const perm of config.permissions) {
      if (!allowedPerms.has(perm)) {
        errors.push(`Unsupported permission requested: ${perm}`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export interface ParsedGitHubRepo {
  valid: boolean;
  owner?: string;
  repo?: string;
  ref?: string;
  canonicalUrl?: string;
  error?: string;
}

export function validateGitHubUrl(rawUrl: string, refInput?: string): ParsedGitHubRepo {
  const input = (rawUrl || '').trim();
  if (!input) return { valid: false, error: 'GitHub repository URL is required.' };

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return { valid: false, error: 'Enter a valid HTTPS GitHub repository URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTPS GitHub URLs are permitted.' };
  }

  if (!ALLOWED_GITHUB_HOSTS.has(parsed.hostname.toLowerCase())) {
    return { valid: false, error: 'Only github.com repository URLs are accepted.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Do not embed credentials inside the repository URL.' };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    return { valid: false, error: 'URL must include both owner and repository name (github.com/owner/repo).' };
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');

  const safeSlug = /^[a-zA-Z0-9._-]+$/;
  if (!safeSlug.test(owner) || !safeSlug.test(repo) || owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    return { valid: false, error: 'Invalid GitHub owner or repository name.' };
  }

  let ref = (refInput || '').trim();
  if (!ref && segments.length >= 4 && segments[2] === 'tree') {
    ref = segments.slice(3).join('/');
  }
  if (ref && !/^[a-zA-Z0-9._/\-]+$/.test(ref)) {
    return { valid: false, error: 'Invalid branch, tag, or commit reference.' };
  }
  if (ref.includes('..')) {
    return { valid: false, error: 'Branch or ref cannot contain path traversal sequences.' };
  }

  return {
    valid: true,
    owner,
    repo,
    ref: ref || undefined,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
  };
}

export function sanitizeArchiveEntryPath(rawPath: string): { safe: boolean; normalized?: string; reason?: string } {
  if (!rawPath || typeof rawPath !== 'string') {
    return { safe: false, reason: 'Empty archive entry path.' };
  }
  if (rawPath.includes('\0')) {
    return { safe: false, reason: 'Null byte detected in archive entry path.' };
  }

  // Convert Windows separators consistently
  const slashPath = rawPath.replace(/\\/g, '/');

  if (slashPath.startsWith('/') || /^[a-zA-Z]:/.test(slashPath)) {
    return { safe: false, reason: `Absolute path rejected: ${rawPath}` };
  }

  const parts = slashPath.split('/').filter((segment) => segment.length > 0);
  if (parts.length === 0) {
    return { safe: false, reason: 'Root directory entry skipped.' };
  }

  for (const part of parts) {
    if (part === '..' || part === '.') {
      return { safe: false, reason: `Path traversal segment rejected: ${rawPath}` };
    }
    if (part.toLowerCase() === '__macosx') {
      return { safe: false, reason: 'macOS metadata entry skipped.' };
    }
  }

  const normalized = parts.join('/');
  const dotIdx = normalized.lastIndexOf('.');
  if (dotIdx >= 0) {
    const ext = normalized.slice(dotIdx).toLowerCase();
    if (BLOCKED_ARCHIVE_EXTENSIONS.has(ext)) {
      return { safe: false, reason: `Executable/binary extension blocked for safety: ${ext}` };
    }
  }

  return { safe: true, normalized };
}

export function stripCommonTopLevelFolder(paths: string[]): string {
  if (paths.length === 0) return '';
  const firstParts = paths.map((p) => p.split('/')[0]);
  const candidate = firstParts[0];
  if (!candidate) return '';
  const allHavePrefix = paths.every((p) => p.startsWith(candidate + '/'));
  return allHavePrefix ? candidate + '/' : '';
}

export function validateAISuggestedFile(filePath: string, content: string): { safe: boolean; notes: string[] } {
  const notes: string[] = [];
  const pathCheck = sanitizeArchiveEntryPath(filePath);
  if (!pathCheck.safe || !pathCheck.normalized) {
    return { safe: false, notes: [pathCheck.reason || 'Unsafe file path rejected.'] };
  }

  const lower = pathCheck.normalized.toLowerCase();
  const allowedPrefixes = [
    'android/',
    'capacitor.config.',
    '.github/workflows/',
    'public/manifest.json',
    'manifest.json',
    'next.config.',
    'vite.config.',
    'res/',
    'docs/',
    'anki-apk-',
  ];
  const allowedMatch = allowedPrefixes.some((prefix) => lower.startsWith(prefix) || lower.includes('/' + prefix));
  if (!allowedMatch) {
    notes.push(`Path "${pathCheck.normalized}" is outside the recommended configuration/wrapper directories.`);
    return { safe: false, notes };
  }

  if (content.length > 200_000) {
    notes.push('Suggested file exceeds 200 KB safety threshold.');
    return { safe: false, notes };
  }

  const dangerousPatterns: Array<{ pattern: RegExp; reason: string }> = [
    { pattern: /\b(curl|wget)\b[^|\n]*\|\s*(sh|bash|zsh)\b/i, reason: 'Pipe-to-shell command detected.' },
    { pattern: /\brm\s+-rf\s+\/(\s|$)/i, reason: 'Destructive root deletion pattern detected.' },
    { pattern: /AIza[0-9A-Za-z\-_]{30,}/, reason: 'Possible hardcoded Google API key detected.' },
    { pattern: /ghp_[0-9A-Za-z]{25,}/, reason: 'Possible hardcoded GitHub token detected.' },
    { pattern: /sk-[0-9A-Za-z]{20,}/, reason: 'Possible hardcoded API secret detected.' },
    { pattern: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/, reason: 'Private key material detected in generated output.' },
  ];

  for (const check of dangerousPatterns) {
    if (check.pattern.test(content)) {
      notes.push(check.reason);
      return { safe: false, notes };
    }
  }

  notes.push('Passed path boundary, extension, and secret/command safety checks.');
  return { safe: true, notes };
}

export function slugifyAppNameToPackageId(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 24);
  const suffix = cleaned && /^[a-z]/.test(cleaned) ? cleaned : `app${cleaned || 'project'}`;
  return `com.ankiapks.${suffix}`;
}
