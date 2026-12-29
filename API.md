# API Reference

All endpoints are served under `/api/*` by `server.ts`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Server health and integration flags (no secrets) |
| GET | `/api/dashboard` | Summary metrics, recent projects/builds, toolchain probe |
| GET | `/api/toolchain` | Live probe of local compilers and SDKs |
| GET | `/api/projects` | List analyzed projects |
| GET | `/api/projects/:id` | Full project detail, adapted file previews, builds, artifacts, AI history |
| DELETE | `/api/projects/:id` | Delete project workspace and records |
| POST | `/api/projects/upload-zip` | Multipart `.zip` upload (`file` field) |
| POST | `/api/projects/import-github` | Import public or PAT-authorized private GitHub repo |
| POST | `/api/projects/upload-files` | Quick direct source files upload |
| PUT | `/api/projects/:id/config` | Validate & save Android package config and regenerate adapted files |
| POST | `/api/projects/:id/prepare` | Re-analyze source and regenerate adapted workspace |
| POST | `/api/projects/:id/build` | Run preflight, package `source-project.zip` & `build-report.json`, optionally dispatch GitHub Actions |
| POST | `/api/projects/:id/ai` | Run optional Gemini AI analysis/repair/log explanation |
| POST | `/api/projects/:id/ai/apply` | Safely apply a validated AI-suggested file to the adapted workspace |
| GET | `/api/builds` | List build and conversion history |
| GET | `/api/artifacts` | List artifacts with fresh 15-minute HMAC-signed download URLs |
| GET | `/api/artifacts/:id/download` | Download verified artifact (`?expires=...&sig=...`) |
| GET | `/api/qa/latest` | Retrieve latest 20-scope QA report |
| POST | `/api/qa/run` | Execute live 20-scope programmatic QA audit |
| GET | `/api/settings` | Read non-secret settings, toolchain probe, and recent security events |
| PUT | `/api/settings` | Update model, rate limit, retention, SDK defaults, default CI repo |
| POST | `/api/maintenance/cleanup` | Remove expired workspaces and artifacts |
| GET | `/api/docs` | Retrieve structured documentation sections |
