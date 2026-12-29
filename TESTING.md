# Testing

## Unit Tests

Run pure logic tests covering ZIP path sanitization, GitHub URL SSRF checks, Android package ID/config validation, AI safety filtering, multi-framework detection, and conversion adapter generation:

```bash
npm test
```

Underlying command: `tsx --test src/shared/*.test.ts`.

## Type Checking & Production Build

```bash
npm run lint
npm run build
```

## Live 20-Scope QA Matrix

Open the **QA Report** screen in the app (or call `POST /api/qa/run`) to run the programmatic 20-scope audit against live validators, analyzer fixtures, adapter output, documentation presence, and the server toolchain probe. Scopes requiring unavailable Android SDK, JDK, Gradle, or physical device installation are honestly reported as `BLOCKED`.
