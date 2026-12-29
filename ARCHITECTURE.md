# Architecture

## Layer Overview

1. **Shared Deterministic Core (`src/shared/`)**
   - `types.ts`: Domain interfaces for projects, analyses, adapters, builds, artifacts, AI suggestions, QA reports, and settings.
   - `validators.ts`: Pure validators for Android package IDs, SDK ranges, permissions, GitHub HTTPS URLs (SSRF-safe), archive entry paths, and untrusted AI-suggested files.
   - `analyzer.ts`: Multi-framework detector inspecting file trees, manifests, dependencies, env var references, and backend hints.
   - `adapters.ts`: Deterministic conversion adapters producing `capacitor.config.json`, `AndroidManifest.xml`, `build.gradle`, `strings.xml`, `colors.xml`, `buildozer.spec`, and `.github/workflows/anki-apk-build.yml`.

2. **Server Backend (`server.ts`, `server/`)**
   - `server/store.ts`: Atomic filesystem JSON store (`data/store.json`), strict workspace path confinement, SHA-256 digests, HMAC-signed 15-minute artifact download URLs, and retention cleanup.
   - `server/archive.ts`: Safe ZIP extractor (magic bytes, size/entry limits, zip-bomb ratio, symlink skip, traversal/executable rejection), ZIP bundler, and GitHub zipball downloader.
   - `server/toolchain.ts`: Non-shell `execFileSync` probe of Node.js, Java, javac, Gradle, Android SDK, Flutter, Python 3, Git, and Godot.
   - `server/gemini.ts`: Server-side `@google/genai` Interactions API wrapper (`store: false`, rate limiting, error mapping, untrusted output validation).
   - `server/qa.ts`: Programmatic 20-scope audit runner producing honest `PASS`, `FAIL`, `BLOCKED`, and `NOT TESTED` results.
   - `server/seed.ts`: Creates a real on-disk sample PWA fixture on first boot if empty, analyzed and packaged via the real pipeline.

3. **Frontend (`src/App.tsx`, `src/components/`)**
   - Responsive dark-navy React 19 + Tailwind v4 interface with all 12 requested screens and mobile-first navigation.
