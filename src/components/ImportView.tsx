import { FileCode2, FolderArchive, GitBranch, UploadCloud } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { api } from '../api/client';
import type { ProjectRecord } from '../shared/types';

interface ImportViewProps {
  onImported: (project: ProjectRecord) => void;
}

type ImportMode = 'zip' | 'github' | 'files';

export function ImportView({ onImported }: ImportViewProps) {
  const [mode, setMode] = useState<ImportMode>('zip');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // ZIP state
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipName, setZipName] = useState('');
  const [zipDesc, setZipDesc] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // GitHub state
  const [ghUrl, setGhUrl] = useState('');
  const [ghRef, setGhRef] = useState('');
  const [ghName, setGhName] = useState('');
  const [ghToken, setGhToken] = useState('');

  // Quick source files state
  const [srcName, setSrcName] = useState('');
  const [entryHtml, setEntryHtml] = useState(
    `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8" />\n  <meta name="viewport" content="width=device-width,initial-scale=1" />\n  <title>My Mobile App</title>\n</head>\n<body>\n  <h1>Hello Android</h1>\n  <p>Edit or replace this file before importing.</p>\n</body>\n</html>`,
  );
  const [extraFilename, setExtraFilename] = useState('app.js');
  const [extraContent, setExtraContent] = useState('console.log("ANKI APK project loaded");');

  const handleZipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!zipFile) {
      setError('Select a .zip project archive to upload.');
      return;
    }
    if (!zipFile.name.toLowerCase().endsWith('.zip')) {
      setError('Only .zip archives are accepted.');
      return;
    }

    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('file', zipFile);
      if (zipName.trim()) formData.append('name', zipName.trim());
      if (zipDesc.trim()) formData.append('description', zipDesc.trim());
      const res = await api.uploadZip(formData);
      setNotice(`Extracted ${res.extraction.extractedCount} file(s) safely (${res.extraction.skippedCount} skipped).`);
      onImported(res.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGitHubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!ghUrl.trim()) {
      setError('Enter an HTTPS GitHub repository URL.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.importGitHub({
        url: ghUrl.trim(),
        ref: ghRef.trim() || undefined,
        name: ghName.trim() || undefined,
        token: ghToken.trim() || undefined,
      });
      setGhToken(''); // clear token from React memory immediately
      setNotice(`Imported ${res.extraction.extractedCount} file(s) from GitHub.`);
      onImported(res.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleFilesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (srcName.trim().length < 2) {
      setError('Enter a project name (at least 2 characters).');
      return;
    }
    const files = [{ path: 'index.html', content: entryHtml }];
    if (extraFilename.trim() && extraContent.trim()) {
      files.push({ path: extraFilename.trim(), content: extraContent });
    }

    setBusy(true);
    try {
      const res = await api.uploadFiles({ name: srcName.trim(), files });
      onImported(res.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Source upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickTemplate = async (kind: 'pwa' | 'react-vite') => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const payload =
        kind === 'pwa'
          ? {
              name: 'Daily Study PWA',
              description: 'Ready-to-run Progressive Web App starter created with one click.',
              files: [
                {
                  path: 'index.html',
                  content: `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8" />\n  <meta name="viewport" content="width=device-width,initial-scale=1" />\n  <title>Daily Study PWA</title>\n  <link rel="manifest" href="manifest.json" />\n</head>\n<body style="background:#080C16;color:#f8fafc;font-family:system-ui;padding:24px">\n  <h1>Daily Study PWA</h1>\n  <p>Ready for Capacitor Android wrapping.</p>\n</body>\n</html>`,
                },
                {
                  path: 'manifest.json',
                  content: JSON.stringify(
                    {
                      name: 'Daily Study PWA',
                      short_name: 'Study',
                      start_url: '.',
                      display: 'standalone',
                      background_color: '#080C16',
                      theme_color: '#0F1629',
                    },
                    null,
                    2,
                  ),
                },
                { path: 'sw.js', content: 'self.addEventListener("install", () => self.skipWaiting());' },
              ],
            }
          : {
              name: 'Mobile Tracker Vite App',
              description: 'Ready-to-run React + Vite starter created with one click.',
              files: [
                {
                  path: 'package.json',
                  content: JSON.stringify(
                    {
                      name: 'mobile-tracker-vite',
                      private: true,
                      scripts: { dev: 'vite', build: 'vite build' },
                      dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
                      devDependencies: { vite: '^6.0.0' },
                    },
                    null,
                    2,
                  ),
                },
                {
                  path: 'index.html',
                  content: `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>Mobile Tracker</title></head>\n<body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body>\n</html>`,
                },
                {
                  path: 'src/main.jsx',
                  content: `import { createRoot } from 'react-dom/client';\ncreateRoot(document.getElementById('root')).render(<h1>Mobile Tracker Ready</h1>);`,
                },
              ],
            };

      const res = await api.uploadFiles(payload);
      onImported(res.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create starter project.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">New Project</h1>
        <p className="text-sm text-slate-400 mt-1">
          Not sure what to fill in? Leave optional boxes blank or start with a one-click template below.
        </p>
      </div>

      {/* One-Click Auto-Fill Starters */}
      <div className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-5 space-y-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-100">Quick Start (no form filling required)</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Automatically fills in project files, analyzes compatibility, and prepares Android wrapper configs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleQuickTemplate('pwa')}
            className="h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            Create Sample PWA
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleQuickTemplate('react-vite')}
            className="h-10 px-4 rounded-lg border border-slate-700 hover:border-slate-500 disabled:opacity-50 text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            Create Sample React + Vite
          </button>
        </div>
      </div>

      {/* Mode Selector */}
      <div className="inline-flex p-1 rounded-lg bg-[#0F1629] border border-slate-800/80 gap-1 flex-wrap">
        {[
          { id: 'zip' as const, label: 'Upload ZIP', icon: FolderArchive },
          { id: 'github' as const, label: 'GitHub Repository', icon: GitBranch },
          { id: 'files' as const, label: 'Quick Source Files', icon: FileCode2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                setError(null);
                setNotice(null);
              }}
              className={`min-h-[40px] px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                active ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-rose-950/50 border border-rose-500/40 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/40 p-4 text-sm text-emerald-200">
          {notice}
        </div>
      )}

      {/* ZIP Form */}
      {mode === 'zip' && (
        <form onSubmit={handleZipSubmit} className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-6 space-y-5">
          <div>
            <label htmlFor="zip-file-input" className="block text-sm font-medium text-slate-200 mb-2">
              Project ZIP archive
            </label>
            <input
              ref={fileInputRef}
              id="zip-file-input"
              type="file"
              accept=".zip,application/zip"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setZipFile(f);
                if (f && !zipName) setZipName(f.name.replace(/\.zip$/i, ''));
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[132px] rounded-xl border border-dashed border-slate-600 hover:border-blue-500 bg-[#0B101E] transition-colors flex flex-col items-center justify-center p-6 text-center cursor-pointer"
            >
              <UploadCloud className="w-7 h-7 text-blue-400 mb-2" />
              <span className="text-sm font-medium text-slate-100">
                {zipFile ? zipFile.name : 'Tap to choose a .zip file'}
              </span>
              <span className="text-xs text-slate-400 mt-1">
                {zipFile ? `${(zipFile.size / 1024).toFixed(1)} KB selected` : 'Traversal, symlinks, node_modules, and executables are filtered automatically'}
              </span>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="zip-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Project name (optional)
              </label>
              <input
                id="zip-name"
                type="text"
                value={zipName}
                onChange={(e) => setZipName(e.target.value)}
                placeholder="My Android Project"
                className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="zip-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
                Description (optional)
              </label>
              <input
                id="zip-desc"
                type="text"
                value={zipDesc}
                onChange={(e) => setZipDesc(e.target.value)}
                placeholder="Brief note about this app"
                className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="h-11 px-5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            {busy ? 'Uploading & Analyzing…' : 'Upload & Analyze Project'}
          </button>
        </form>
      )}

      {/* GitHub Form */}
      {mode === 'github' && (
        <form onSubmit={handleGitHubSubmit} className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-6 space-y-5">
          <div>
            <label htmlFor="gh-url" className="block text-xs font-medium text-slate-300 mb-1.5">
              HTTPS GitHub repository URL
            </label>
            <input
              id="gh-url"
              type="url"
              required
              value={ghUrl}
              onChange={(e) => setGhUrl(e.target.value)}
              placeholder="https://github.com/owner/repository"
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="gh-ref" className="block text-xs font-medium text-slate-300 mb-1.5">
                Branch, tag, or commit (optional)
              </label>
              <input
                id="gh-ref"
                type="text"
                value={ghRef}
                onChange={(e) => setGhRef(e.target.value)}
                placeholder="main"
                className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="gh-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Display name (optional)
              </label>
              <input
                id="gh-name"
                type="text"
                value={ghName}
                onChange={(e) => setGhName(e.target.value)}
                placeholder="Defaults to repo name"
                className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="gh-token" className="block text-xs font-medium text-slate-300 mb-1.5">
              Personal access token for private repos (optional)
            </label>
            <input
              id="gh-token"
              type="password"
              autoComplete="off"
              value={ghToken}
              onChange={(e) => setGhToken(e.target.value)}
              placeholder="github_pat_... (read-only Contents permission recommended)"
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-400 mt-1.5">
              Used solely for this single archive fetch in server memory and never stored or logged.
            </p>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="h-11 px-5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            {busy ? 'Importing Repository…' : 'Import & Analyze Repository'}
          </button>
        </form>
      )}

      {/* Quick Source Files Form */}
      {mode === 'files' && (
        <form onSubmit={handleFilesSubmit} className="rounded-xl bg-[#0F1629] border border-slate-800/80 p-6 space-y-5">
          <div>
            <label htmlFor="src-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Project name
            </label>
            <input
              id="src-name"
              type="text"
              required
              value={srcName}
              onChange={(e) => setSrcName(e.target.value)}
              placeholder="Quick Web App"
              className="w-full h-11 px-3 rounded-lg bg-[#080C16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="entry-html" className="block text-xs font-medium text-slate-300 mb-1.5">
              index.html
            </label>
            <textarea
              id="entry-html"
              rows={8}
              value={entryHtml}
              onChange={(e) => setEntryHtml(e.target.value)}
              className="w-full p-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="extra-name" className="block text-xs font-medium text-slate-300">
              Additional file (optional)
            </label>
            <input
              id="extra-name"
              type="text"
              value={extraFilename}
              onChange={(e) => setExtraFilename(e.target.value)}
              placeholder="app.js"
              className="w-full h-10 px-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <textarea
              aria-label="Additional file contents"
              rows={4}
              value={extraContent}
              onChange={(e) => setExtraContent(e.target.value)}
              className="w-full p-3 rounded-lg bg-[#080C16] border border-slate-700 font-mono text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="h-11 px-5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            {busy ? 'Creating & Analyzing…' : 'Create & Analyze Project'}
          </button>
        </form>
      )}
    </div>
  );
}
