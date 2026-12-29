import AdmZip from 'adm-zip';
import fs from 'fs';
import path from 'path';
import type { ProjectInputFile } from '../src/shared/analyzer.js';
import { sanitizeArchiveEntryPath, stripCommonTopLevelFolder } from '../src/shared/validators.js';
import { safeResolveInside } from './store.js';

export const MAX_ENTRIES = 4000;
export const MAX_UNCOMPRESSED_BYTES = 120 * 1024 * 1024; // 120 MB
export const MAX_SINGLE_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_COMPRESSION_RATIO = 80;
const MAX_TEXT_READ_BYTES = 256 * 1024;

const TEXT_EXTENSIONS = new Set([
  '.json', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.html', '.css', '.scss',
  '.md', '.txt', '.yaml', '.yml', '.toml', '.xml', '.gradle', '.kts', '.properties',
  '.java', '.kt', '.dart', '.py', '.cfg', '.spec', '.godot', '.example', '.env', '.webmanifest',
]);

export interface SafeExtractResult {
  extractedCount: number;
  skippedCount: number;
  skippedReasons: string[];
  totalBytes: number;
  files: ProjectInputFile[];
}

export function isZipMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);
}

export function safeExtractZipBuffer(buffer: Buffer, targetDir: string): SafeExtractResult {
  if (!isZipMagicBytes(buffer)) {
    throw new Error('Uploaded file is not a valid ZIP archive.');
  }

  let zip: AdmZip;
  try {
    zip = new AdmZip(buffer);
  } catch {
    throw new Error('Unable to parse ZIP archive. Archive may be corrupted or encrypted.');
  }

  const rawEntries = zip.getEntries();
  if (rawEntries.length === 0) {
    throw new Error('ZIP archive is empty.');
  }
  if (rawEntries.length > MAX_ENTRIES) {
    throw new Error(`Archive contains too many entries (${rawEntries.length}). Maximum allowed is ${MAX_ENTRIES}.`);
  }

  const validEntries: Array<{ entry: AdmZip.IZipEntry; normalized: string }> = [];
  const skippedReasons: string[] = [];
  let totalUncompressed = 0;

  for (const entry of rawEntries) {
    if (entry.isDirectory) continue;

    // Detect Unix symlinks via external file attributes (S_IFLNK = 0o120000)
    const unixMode = (entry.header.attr >>> 16) & 0o170000;
    if (unixMode === 0o120000) {
      skippedReasons.push(`Symlink skipped: ${entry.entryName}`);
      continue;
    }

    const size = entry.header.size || 0;
    const compressedSize = Math.max(1, entry.header.compressedSize || 1);
    if (size > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`File exceeds single-file limit (${MAX_SINGLE_FILE_BYTES / (1024 * 1024)} MB): ${entry.entryName}`);
    }
    if (size > 1024 * 1024 && size / compressedSize > MAX_COMPRESSION_RATIO) {
      throw new Error(`Suspicious compression ratio detected (possible zip bomb): ${entry.entryName}`);
    }

    totalUncompressed += size;
    if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
      throw new Error(`Extracted content exceeds maximum limit of ${MAX_UNCOMPRESSED_BYTES / (1024 * 1024)} MB.`);
    }

    const sanitized = sanitizeArchiveEntryPath(entry.entryName);
    if (!sanitized.safe || !sanitized.normalized) {
      skippedReasons.push(sanitized.reason || `Skipped entry: ${entry.entryName}`);
      continue;
    }

    validEntries.push({ entry, normalized: sanitized.normalized });
  }

  if (validEntries.length === 0) {
    throw new Error('ZIP archive contains no permitted project files.');
  }

  // Strip a single wrapping folder (common for GitHub zipballs and macOS zips)
  const commonPrefix = stripCommonTopLevelFolder(validEntries.map((v) => v.normalized));
  fs.mkdirSync(targetDir, { recursive: true });

  const files: ProjectInputFile[] = [];
  let actualTotalBytes = 0;

  for (const item of validEntries) {
    const relativePath = commonPrefix && item.normalized.startsWith(commonPrefix)
      ? item.normalized.slice(commonPrefix.length)
      : item.normalized;
    if (!relativePath) continue;

    // Re-validate after prefix strip
    const recheck = sanitizeArchiveEntryPath(relativePath);
    if (!recheck.safe || !recheck.normalized) {
      skippedReasons.push(recheck.reason || `Skipped after strip: ${relativePath}`);
      continue;
    }

    // Skip node_modules and .git directories to keep storage lean and safe
    const parts = recheck.normalized.split('/');
    if (parts.some((p) => p === 'node_modules' || p === '.git')) {
      skippedReasons.push(`Excluded heavy directory entry: ${recheck.normalized}`);
      continue;
    }

    const data = item.entry.getData();
    actualTotalBytes += data.length;
    if (actualTotalBytes > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('Actual extracted byte size exceeded safety limit.');
    }

    const destPath = safeResolveInside(targetDir, recheck.normalized);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, data);

    const ext = path.extname(recheck.normalized).toLowerCase();
    const shouldReadText = (TEXT_EXTENSIONS.has(ext) || recheck.normalized.endsWith('.env.example') || recheck.normalized === 'gradlew') && data.length <= MAX_TEXT_READ_BYTES;

    files.push({
      path: recheck.normalized,
      size: data.length,
      ext,
      content: shouldReadText ? data.toString('utf8') : undefined,
    });
  }

  return {
    extractedCount: files.length,
    skippedCount: skippedReasons.length,
    skippedReasons: skippedReasons.slice(0, 20),
    totalBytes: actualTotalBytes,
    files,
  };
}

export function scanDirectoryFiles(rootDir: string, maxFiles = MAX_ENTRIES): ProjectInputFile[] {
  const results: ProjectInputFile[] = [];
  if (!fs.existsSync(rootDir)) return results;

  const walk = (dir: string) => {
    if (results.length >= maxFiles) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (results.length >= maxFiles) return;
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.isSymbolicLink()) continue;
      const fullPath = safeResolveInside(rootDir, path.relative(rootDir, path.join(dir, entry.name)));
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const stat = fs.statSync(fullPath);
        const rel = path.relative(rootDir, fullPath).replace(/\\/g, '/');
        const ext = path.extname(rel).toLowerCase();
        const shouldReadText = (TEXT_EXTENSIONS.has(ext) || rel.endsWith('.env.example')) && stat.size <= MAX_TEXT_READ_BYTES;
        results.push({
          path: rel,
          size: stat.size,
          ext,
          content: shouldReadText ? fs.readFileSync(fullPath, 'utf8') : undefined,
        });
      }
    }
  };

  walk(rootDir);
  return results;
}

export function createZipFromDirectories(
  outputZipPath: string,
  sourceDir: string,
  adaptedDir?: string,
): { sizeBytes: number; entryCount: number } {
  const zip = new AdmZip();
  let entryCount = 0;

  const addDir = (dir: string, prefix: string) => {
    if (!fs.existsSync(dir)) return;
    const walk = (current: string) => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git' || entry.isSymbolicLink()) continue;
        const full = safeResolveInside(dir, path.relative(dir, path.join(current, entry.name)));
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const rel = path.relative(dir, full).replace(/\\/g, '/');
          const zipFolder = prefix ? path.posix.dirname(path.posix.join(prefix, rel)) : path.posix.dirname(rel);
          zip.addLocalFile(full, zipFolder === '.' ? '' : zipFolder, path.basename(full));
          entryCount += 1;
        }
      }
    };
    walk(dir);
  };

  addDir(sourceDir, '');
  if (adaptedDir && fs.existsSync(adaptedDir)) {
    addDir(adaptedDir, 'anki-apk-adapted');
  }

  fs.mkdirSync(path.dirname(outputZipPath), { recursive: true });
  zip.writeZip(outputZipPath);
  const stat = fs.statSync(outputZipPath);
  return { sizeBytes: stat.size, entryCount };
}

export async function downloadGitHubZipball(
  owner: string,
  repo: string,
  ref?: string,
  token?: string,
  maxBytes = 50 * 1024 * 1024,
): Promise<{ buffer: Buffer; resolvedRef: string }> {
  const safeOwner = encodeURIComponent(owner);
  const safeRepo = encodeURIComponent(repo);
  const refPath = ref ? `/${encodeURIComponent(ref)}` : '';
  const apiUrl = `https://api.github.com/repos/${safeOwner}/${safeRepo}/zipball${refPath}`;

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ANKI-APK-Platform',
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const response = await fetch(apiUrl, { headers, redirect: 'follow', signal: controller.signal });
    if (response.status === 404) {
      throw new Error('GitHub repository or branch not found. For private repos, supply an authorized access token.');
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('GitHub denied access (invalid token, missing repo permission, or API rate limit reached).');
    }
    if (!response.ok) {
      throw new Error(`GitHub returned HTTP ${response.status} while downloading the repository archive.`);
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > maxBytes) {
      throw new Error(`Repository archive exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`);
    }

    const arrayBuf = await response.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length > maxBytes) {
      throw new Error(`Downloaded repository archive exceeds maximum allowed size.`);
    }

    return { buffer: buf, resolvedRef: ref || 'default-branch' };
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('GitHub download timed out after 25 seconds.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
