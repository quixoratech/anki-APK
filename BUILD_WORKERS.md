# Build Workers

Arbitrary uploaded project code (Gradle scripts, `npm install`, Buildozer, Flutter builds) is **never** executed inside the main web server process.

## Recommended Worker Strategy: GitHub Actions

1. ANKI APK analyzes the project statically and creates an isolated adapted workspace.
2. ANKI APK packages `source-project.zip`, `build-report.json`, and `.github/workflows/anki-apk-build.yml`.
3. The workflow runs inside an ephemeral `ubuntu-latest` VM with Temurin JDK 17, Android SDK, and pinned Capacitor 6 / Node 22 (or Flutter / Python Buildozer where applicable).
4. Generated `.apk` and `.aab` files are hashed with `sha256sum` and uploaded as GitHub Actions artifacts.
5. Any decoded release keystore is removed in an `always()` cleanup step.

## Pinned Baseline Versions

- Node.js: `22`
- OpenJDK: `17` (Temurin)
- Capacitor: `@capacitor/core@6`, `@capacitor/cli@6`, `@capacitor/android@6`
- Gradle fallback wrapper: `8.9`
- Default Android SDK: `minSdk 24` / `targetSdk 35`

Note on quotas: GitHub Actions provides a free allowance for public repositories and limited free minutes for private repositories. Never assume unlimited free build minutes.
