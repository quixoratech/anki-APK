# Troubleshooting

## Local APK/AAB compilation is blocked
The web host container does not include OpenJDK 17, Gradle, or Android SDK. Download `source-project.zip`, push to GitHub, and run `.github/workflows/anki-apk-build.yml` on GitHub Actions to compile real binaries.

## ZIP upload rejected
Common causes:
- File is not a real `.zip` archive (magic byte check failed).
- Archive contains `..` path traversal, absolute paths, Unix symlinks, or blocked executable extensions (`.exe`, `.dll`, `.bat`, `.ps1`, etc.).
- Exceeds upload size (`MAX_UPLOAD_MB`), entry count (`4000`), or zip-bomb compression ratio limits.

Re-zip only your project source files without `node_modules`, `.git`, or installer executables.

## GitHub import fails (404 / 403 / timeout)
- Ensure the URL starts with `https://github.com/`.
- Check the branch/tag name.
- For private repositories, supply a fine-grained GitHub PAT with read-only Contents access.

## Next.js hybrid app marked Blocked
API routes, SSR, middleware, and server actions cannot run inside a static Android WebView APK. Deploy the server backend over HTTPS separately and point your mobile wrapper to that live origin, or refactor to static export (`output: "export"`).

## Gemini AI unavailable or rate-limited
Check `GEMINI_API_KEY` in server environment secrets or wait for the hourly rate limit window to reset. Deterministic analysis and packaging remain available without AI.
