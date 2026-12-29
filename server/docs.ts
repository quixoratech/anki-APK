export interface DocSection {
  id: string;
  filename: string;
  title: string;
  summary: string;
  content: string;
}

export const DOCUMENTATION_SECTIONS: DocSection[] = [
  {
    id: 'overview',
    filename: 'README.md',
    title: 'Overview & Quick Start',
    summary: 'How ANKI APK works, supported project families, and honest limitations.',
    content: `ANKI APK is a mobile-first, web-based, AI-assisted platform that analyzes source projects (ZIP upload, GitHub repository import, or direct file upload), selects the safest Android conversion adapter automatically, generates Android wrapper and CI workflow configurations, runs preflight validation, and packages downloadable source bundles and JSON build reports.

Supported Project Families:
- Static HTML / CSS / JS / PWA -> Capacitor WebView Android wrapper
- React, Vite, Vue, Angular, Svelte -> Web build + Capacitor wrapper
- Next.js -> Static export when purely client-side; honest blocker when API routes, SSR, middleware, or server actions exist
- Native Android (Kotlin/Java + Gradle) -> Gradle build workflow for JDK 17 / Android SDK CI runners
- Flutter / Dart -> Conditional Flutter CLI GitHub Actions workflow
- Python (Kivy / BeeWare) -> Conditional Buildozer/Briefcase guidance; backend Python apps (Flask/FastAPI/Django) require separate hosting
- Godot -> Conditional export requiring Godot CLI and Android export templates
- Unity -> Honestly blocked unless a licensed Unity Editor runner with Android Build Support is provided

Key Limitation:
This web host does not embed Android SDK, OpenJDK, Gradle, Flutter, or Unity Editor binaries. Real APK/AAB compilation runs on an isolated GitHub Actions runner using the generated .github/workflows/anki-apk-build.yml workflow. ANKI APK never fabricates APK or AAB binaries.`,
  },
  {
    id: 'architecture',
    filename: 'ARCHITECTURE.md',
    title: 'Architecture',
    summary: 'Separation of pure shared logic, secure Express backend, and React mobile-first UI.',
    content: `Layers:
1. Shared Deterministic Core (src/shared/)
   - types.ts: Shared TypeScript domain contracts
   - validators.ts: Package ID, Android config, GitHub URL (SSRF-safe), archive entry path, and AI output safety validators
   - analyzer.ts: Multi-framework project detector producing structured compatibility reports
   - adapters.ts: Deterministic wrapper/config and GitHub Actions YAML generators

2. Backend API & Build Orchestrator (server.ts, server/)
   - server/store.ts: Atomic JSON persistence, path-confinement helpers, SHA-256 hashing, HMAC-signed download URLs, retention cleanup
   - server/archive.ts: Strict ZIP extractor (magic bytes, zip-bomb ratio, entry/size caps, symlink rejection, traversal blocking), ZIP bundler, GitHub zipball downloader
   - server/toolchain.ts: Safe execFileSync environment probe (no shell interpolation)
   - server/gemini.ts: Server-side @google/genai Interactions API client with rate limiting and untrusted output validation
   - server/qa.ts: Programmatic 20-scope QA audit runner

3. Frontend (src/components/, src/App.tsx)
   - Responsive dark-navy mobile-first workspace with all 12 screens, accessible native controls, and tabular monospace logs/checksums.`,
  },
  {
    id: 'build-workers',
    filename: 'BUILD_WORKERS.md',
    title: 'Cloud Build Workers',
    summary: 'Why compilation runs on isolated CI runners instead of the main web server.',
    content: `Never execute arbitrary uploaded build scripts (Gradle, npm install, Python Buildozer) inside the main web server process.

Recommended Isolated Build Flow:
1. ANKI APK extracts and analyzes the source safely (read-only static inspection).
2. Generates an adapted workspace (capacitor.config.json, AndroidManifest.xml, build.gradle, .github/workflows/anki-apk-build.yml).
3. Packages source-project.zip and build-report.json with SHA-256 checksums.
4. User pushes the package to a GitHub repository (or triggers workflow_dispatch using a scoped fine-grained token).
5. GitHub Actions ubuntu-latest provisions Temurin JDK 17, Android SDK, Node 22 / Flutter / Buildozer inside an ephemeral VM, builds the real APK/AAB, verifies checksums, and deletes any decoded keystore in an always() cleanup step.

Pinned Baseline Versions:
- Node.js: 22 LTS
- OpenJDK: 17 (Temurin)
- Capacitor: 6.x
- Default Android SDK: minSdk 24 / targetSdk 35`,
  },
  {
    id: 'signing',
    filename: 'GITHUB_ACTIONS_SETUP.md',
    title: 'Signing & GitHub Actions',
    summary: 'Debug vs release signing, keystore ownership, and required repository secrets.',
    content: `Debug vs Release Signing:
- Debug APK: Signed automatically by Gradle with a temporary debug key. Suitable for testing on your own phone. NOT accepted by Google Play Store.
- Release APK / AAB: Signed with your permanent, user-owned release keystore. Required for Google Play Store uploads and app updates.

Required GitHub Repository Secrets (for Play Store-ready builds):
- ANDROID_KEYSTORE_BASE64: Base64-encoded contents of your .jks / .keystore file
- ANDROID_KEYSTORE_PASSWORD: Store password
- ANDROID_KEY_ALIAS: Key alias name
- ANDROID_KEY_PASSWORD: Key password

Ownership Rule:
ANKI APK never silently generates a hidden release keystore and never saves or logs keystore passwords. Generate your keystore locally with keytool, store an encrypted offline backup, and remember: losing your release keystore prevents publishing updates to an existing Google Play listing.`,
  },
  {
    id: 'gemini',
    filename: 'GEMINI_SETUP.md',
    title: 'Gemini AI Setup',
    summary: 'Server-side Interactions API integration, quotas, and graceful fallback.',
    content: `Gemini is an optional assistant — never a compiler. All project analysis, adapter generation, and ZIP packaging work deterministically even if Gemini is unavailable.

Configuration:
- Set GEMINI_API_KEY in server environment variables (or AI Studio Settings > Secrets).
- Never expose GEMINI_API_KEY in browser code, Vite env prefixes (VITE_*), logs, or downloadable reports.
- Supported models: gemini-helium (default balanced) and gemini-3.5-flash-lite (lightweight, lower latency).
- Rate limiting defaults to 20 requests/hour per client (configurable via AI_RATE_LIMIT_PER_HOUR).

Safety Guarantees:
- Every request passes store: false so end-user code context is not retained server-side.
- Every AI-suggested file is scanned as untrusted input: path traversal, non-config destinations, pipe-to-shell commands, destructive commands, and hardcoded secrets are automatically rejected before preview or apply.`,
  },
  {
    id: 'security',
    filename: 'SECURITY.md',
    title: 'Security & Privacy',
    summary: 'Archive extraction safety, SSRF prevention, secret boundaries, and signed downloads.',
    content: `Protections Implemented:
- ZIP Validation: Magic byte verification, 50 MB upload cap (configurable), 120 MB uncompressed cap, 4000 entry cap, single-file 20 MB cap, zip-bomb compression ratio check, Unix symlink skipping, executable extension blocking (.exe, .dll, .bat, .sh-like Windows scripts), strict path traversal & absolute path rejection.
- Filesystem Confinement: Every read/write verifies path.resolve(target).startsWith(baseDir + path.sep).
- GitHub SSRF Protection: Strictly allows HTTPS github.com repository URLs with validated owner/repo/ref slugs and blocks embedded URL credentials, private IPs, and non-GitHub hosts.
- Token Hygiene: Optional GitHub PATs submitted for private repo import are used only for the single in-memory fetch and never persisted or logged.
- Signed Artifact Downloads: Every artifact download link is signed with HMAC-SHA256 and expires after 15 minutes (900 seconds).
- Error Hygiene: API routes return structured error messages without stack traces or internal server paths.
- Rate Limiting: Express rate limiters protect general APIs, uploads, and AI endpoints.`,
  },
  {
    id: 'api',
    filename: 'API.md',
    title: 'API Reference',
    summary: 'Real REST endpoints exposed by server.ts.',
    content: `Endpoints:
- GET  /api/health                  -> Server health and environment flags (no secrets)
- GET  /api/dashboard               -> Summary metrics, recent projects/builds, toolchain probe
- GET  /api/toolchain               -> Live probe of JDK, Gradle, Android SDK, Flutter, Python, Git, Godot
- GET  /api/projects                -> List all analyzed projects
- GET  /api/projects/:id            -> Project details, analysis, adapted files, builds, artifacts
- DELETE /api/projects/:id          -> Delete project workspace and records
- POST /api/projects/upload-zip     -> Multipart ZIP upload (field: file)
- POST /api/projects/import-github  -> JSON { url, ref?, name?, token? }
- POST /api/projects/upload-files   -> JSON { name, files: [{ path, content }] }
- PUT  /api/projects/:id/config     -> Validate and save Android package configuration
- POST /api/projects/:id/prepare    -> Generate adapted Android wrapper & workflow files
- POST /api/projects/:id/build      -> Run preflight, package source-project.zip & build-report.json, optionally dispatch GitHub Actions
- POST /api/projects/:id/ai         -> Run optional Gemini AI analysis/repair/log-explanation
- POST /api/projects/:id/ai/apply   -> Safely apply a validated AI-suggested file to adapted workspace
- GET  /api/builds                  -> Build & conversion history
- GET  /api/artifacts               -> List artifacts with fresh signed download URLs
- GET  /api/artifacts/:id/download  -> Signed file download (verifies expires & sig)
- GET  /api/qa/latest               -> Latest 20-scope QA report
- POST /api/qa/run                  -> Execute live 20-scope QA audit
- GET  /api/settings                -> Read current non-secret server settings
- PUT  /api/settings                -> Update model, rate limit, retention, SDK defaults, default CI repo
- POST /api/maintenance/cleanup     -> Clean up expired workspaces and artifacts
- GET  /api/docs                    -> Structured documentation sections`,
  },
  {
    id: 'troubleshooting',
    filename: 'TROUBLESHOOTING.md',
    title: 'Troubleshooting',
    summary: 'Solutions for common import, build, signing, and AI issues.',
    content: `1. "APK compilation is blocked on this host"
   Cause: The web server container does not include OpenJDK 17, Gradle, or Android SDK.
   Fix: Download source-project.zip from the Artifacts screen, push it to GitHub, and run the generated .github/workflows/anki-apk-build.yml workflow.

2. "GitHub import returned 404 or 403"
   Cause: Repository is private, branch name is incorrect, or unauthenticated GitHub rate limit was hit.
   Fix: Verify the HTTPS URL and branch name, and supply a fine-grained GitHub PAT with read-only Contents permission for private repos.

3. "ZIP upload rejected: path traversal or suspicious ratio"
   Cause: Archive contains ../ entries, absolute paths, symlinks, blocked Windows executables, or extreme compression ratios.
   Fix: Re-archive only source files without node_modules, .git, or build binaries.

4. "Next.js hybrid app blocked for static APK"
   Cause: API routes, SSR, middleware, or server actions cannot run inside a static Android WebView bundle.
   Fix: Host the Next.js server separately over HTTPS and point your Android WebView to the live origin, or refactor to static export (output: "export").

5. "Gemini API unavailable or rate-limited"
   Cause: GEMINI_API_KEY is unset, invalid, or quota reached.
   Fix: Check Settings > Secrets for GEMINI_API_KEY. Deterministic analysis and wrapper generation continue working without AI.`,
  },
];
