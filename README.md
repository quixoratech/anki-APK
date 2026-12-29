# ANKI APK

ANKI APK is a mobile-first, web-based, AI-assisted platform for uploading project ZIPs or importing GitHub repositories, analyzing Android compatibility deterministically, configuring Android packages, generating Capacitor/Gradle wrapper workspaces, and preparing real cloud APK/AAB builds via GitHub Actions.

## Quick Start

```bash
npm install
npm run dev
```

The Express + Vite server listens on `http://localhost:3000`.

## Running Tests & Verification

```bash
npm test
npm run lint
npm run build
```

## Honest Capabilities & Limitations

- **Available on this web host**: Safe ZIP extraction, GitHub repository import, deterministic multi-framework analysis, Android package validation, adapted wrapper workspace generation, real `source-project.zip` and `build-report.json` packaging with SHA-256 checksums, HMAC-signed download URLs, and optional server-side Gemini AI explanations.
- **Requires isolated CI runner (GitHub Actions)**: Compiling `app-debug.apk`, `app-release.apk`, and `app-release.aab` requires OpenJDK 17, Gradle, Android SDK (and Flutter/Buildozer/Godot/Unity where applicable). ANKI APK never fabricates binary APK or AAB artifacts.
- **Documentation index**: See `ARCHITECTURE.md`, `API.md`, `BUILD_WORKERS.md`, `DEPLOYMENT.md`, `GEMINI_SETUP.md`, `GITHUB_ACTIONS_SETUP.md`, `SECURITY.md`, `TESTING.md`, and `TROUBLESHOOTING.md`.
