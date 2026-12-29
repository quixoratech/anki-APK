# Deployment

## Runtime Requirements

- Node.js 22+
- Persistent disk volume if retaining `data/` across restarts (or adapt `server/store.ts` to a hosted database + object storage for multi-instance deployments).

## Environment Variables

Copy `.env.example` and configure variables in your host's secret manager (never commit `.env`):

- `GEMINI_API_KEY`: Optional server-side key for Gemini AI assistant.
- `PORT`: Server port (default `3000`).
- `MAX_UPLOAD_MB`: ZIP upload limit (default `50`).
- `ARTIFACT_SIGNING_SECRET`: Random 32+ byte secret for stable signed download links across restarts.
- `GITHUB_ACTIONS_TOKEN`: Optional fine-grained token (`actions:write`) for triggering `workflow_dispatch`.
- `GITHUB_ACTIONS_REPO`: Optional default `owner/repo` target for CI builds.
- `ARTIFACT_RETENTION_HOURS`: Automatic cleanup threshold (default `72`).

## Build & Start

```bash
npm ci
npm run build
NODE_ENV=production npm start
```
