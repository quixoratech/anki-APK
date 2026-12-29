# Gemini AI Setup

Gemini is an **optional** server-side assistant in ANKI APK. It never replaces a real compiler or Android SDK. All deterministic analysis, wrapper generation, and ZIP packaging work without Gemini.

## Configuration

- Set `GEMINI_API_KEY` in your server environment variables (or AI Studio **Settings > Secrets**).
- Never prefix the key with `VITE_` and never expose it in client code, logs, or downloadable reports.
- Supported models in ANKI APK:
  - `gemini-helium` (default balanced analysis)
  - `gemini-3.5-flash-lite` (lower latency)

## Quotas, Privacy & Safety

- Uses the `@google/genai` Interactions API (`ai.interactions.create`) with `store: false` so prompts are not retained server-side.
- Protected by per-client hourly rate limits (`AI_RATE_LIMIT_PER_HOUR`, default `20`).
- Handles missing keys (`503`), rate limits/quotas (`429`), invalid keys, timeouts, and network errors cleanly.
- Every AI-suggested file is validated as untrusted input before preview or application to the adapted workspace.
