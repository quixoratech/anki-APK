# Security

## Implemented Safeguards

- **Archive Safety (`server/archive.ts`)**: Verifies ZIP magic bytes, caps uploads (default 50 MB), caps uncompressed output (120 MB) and single files (20 MB), caps entry count (4000), rejects suspicious compression ratios (zip bombs), skips Unix symlinks, blocks executable extensions (`.exe`, `.dll`, `.bat`, `.cmd`, `.ps1`, etc.), rejects absolute paths and `..` traversal segments, and skips `node_modules` / `.git`.
- **Filesystem Confinement (`server/store.ts`)**: Every workspace and artifact path is resolved with `path.resolve` and checked with a trailing `path.sep` boundary assertion.
- **GitHub SSRF Protection (`src/shared/validators.ts`)**: Strictly accepts `https://github.com/<owner>/<repo>` URLs with safe slug patterns, rejects embedded credentials, HTTP schemes, loopback/private hosts, and traversal refs. Private repo PATs are held only in memory during the single zipball fetch.
- **Command & AI Output Safety**: Zero shell interpolation (`execFileSync` argument arrays only). All Gemini outputs are treated as untrusted input and scanned for path traversal, non-config destinations, pipe-to-shell patterns, destructive commands, and hardcoded API keys/tokens/private keys.
- **Signed Artifact Downloads**: Download links use HMAC-SHA256 tokens expiring after 15 minutes with timing-safe verification.
- **Secret Hygiene**: `GEMINI_API_KEY` and `GITHUB_ACTIONS_TOKEN` stay strictly server-side in `process.env`. No UI input fields exist for server API keys.
- **Rate Limiting & Error Hygiene**: Express rate limiters guard `/api` and upload routes. Error responses never return stack traces or internal filesystem paths.

## Production Recommendations

For public multi-tenant deployments, add user authentication (OAuth or Firebase Auth), per-user database ownership checks, and cloud object storage with short-lived pre-signed URLs.
