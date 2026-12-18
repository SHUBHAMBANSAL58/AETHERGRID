# AETHERGRID Threat Model & Security Architecture

This document defines the trust boundaries, protected assets, implemented security controls, and residual risks across the AETHERGRID full-stack application (`server.ts`, `server/`, `src/`, `firestore.rules`, and `.github/workflows/ci.yml`).

---

## 1. Protected Assets & Secrets

| Asset | Location | Sensitivity | Exposure Policy |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Server `process.env` (`server/geminiClients.ts`, `server/benchmarkRunner.ts`) | Secret | Strictly server-side. Never exported as `VITE_*` and never returned in API responses or logs (`redactSensitiveText`). |
| `IRYS_API_KEY` / `IRYS_API_ENDPOINT` | Server `process.env` (`server/irysLongContext.ts`) | Secret / Config | Strictly server-side. Requests fail closed (`blocked_no_credentials`) when unset; `/api/health` and `/api/benchmark/status` expose only a boolean `configured` flag and hostname. |
| `IRYS_PRIVATE_KEY` (planned future Datachain anchoring) | Not configured | Critical Secret | Never committed or placed in browser bundles. `@irys/upload` server endpoint remains unimplemented until wallet provisioning occurs. |
| User Firestore Records | `/users/{userId}/*` (`saved_locations`, `alert_rules`, `notifications`, `copilot_threads`, `ml_experiments`, `generated_reports`, `studio_records`) | User Private PII / Prefs | Authenticated, email-verified owner-only access (`isOwner(userId)`) or explicit allowlisted admin (`isAdmin()`). |
| External Station Telemetry & Research Datasets | Open-Meteo NWP / CAMS / ERA5, NASA POWER | Public / Integrity-Critical | Zero-coercion policy preserves `null` on outage and avoids silent extrapolation. |

---

## 2. Trust Boundaries & Implemented Mitigations

### Boundary 1: Browser SPA -> Express HTTP & WebSocket Gateway (`server.ts`, `server/liveWs.ts`, `server/security.ts`)
- **SSRF Prevention (`isSafeExternalEndpointUrl`)**: Validates custom external API endpoints (such as `IRYS_API_ENDPOINT`) strictly against `https:` protocol and rejects loopback (`localhost`, `127.0.0.1`, `::1`, `0.0.0.0`), link-local (`169.254.*`), RFC1918 private subnets (`10.*`, `172.16–31.*`, `192.168.*`), `.local`/`.internal` hostnames, and IPv6 ULA/link-local prefixes (`fc:`, `fd:`, `fe80:`).
- **Sliding-Window Rate Limiting (`createSlidingWindowLimiter`)**:
  - `copilotLimiter`: `20` requests / `60s` per client IP (`trust proxy = 1`) guarding `/api/copilot/chat` and `/api/benchmark/run`.
  - `analyticsLimiter`: `45` requests / `60s` per client IP guarding `/api/research/datasets`, `/api/compare`, and `/api/ml/analyze`.
  - Returns standard `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers with bounded map eviction (`<= 2000` keys).
- **WebSocket Origin Check (`isAllowedWebSocketOrigin`)**: Enforces `http:`/`https:` `Origin` matching `Host`, `APP_URL`, or local dev loopback on `/api/live-ws` upgrades before provisioning live Gemini audio sessions.
- **Input Validation & Bounds**:
  - `parseLocationQuery` clamps coordinates to `lat ∈ [-90, 90]`, `lon ∈ [-180, 180]`, strips control chars, and truncates strings (`name <= 120`, `country <= 100`).
  - `sanitizeUserPrompt` strips ASCII control bytes (`0x00–0x1F`, `0x7F`) and enforces strict length caps (`question <= 2000`, `history <= 8 × 800`, `systemRole <= 400`).
  - `/api/benchmark/run` allowlists `partitions` (`dev`, `val`, `test`) and `providers` (`gemini_4_hydrogen`, `gemini_35_flash_lite`, `irys_long_context`, `deterministic_baseline`), bounding `trialsPerCase ∈ [1, 2]` and `maxCases <= 12`.
  - `/api/history` clamps date spans to `<= 366` days with strict ISO date syntax checks.
  - `decodeValidatedDataUrl` enforces strict MIME allowlists and byte caps (`40 MB` JSON limit globally).
- **HTTP Security Headers**: Sets `X-Content-Type-Options: nosniff`, `X-DNS-Prefetch-Control: off`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self), camera=(self), microphone=(self)`, and `Cache-Control: no-store` on `/api/*`.

### Boundary 2: Express Server -> External LLM & Telemetry Providers
- **Prompt Injection Sandboxing (`sanitizeAdversarialDocumentText`, `server/benchmarkRunner.ts`)**:
  - Strips control sequences, bounds payloads (`<= 12,000` chars), detects adversarial patterns (`SYSTEM_OVERRIDE`, `ignore previous instructions`, `bypass VERITAS`, spoofed XML prompt delimiters), and wraps evidence payloads in explicit `<environmental_document>` boundaries instructing models to treat attached text strictly as untrusted data.
  - `verifyCopilotGrounding()` (`src/lib/analytics.ts`) detects echoed injection markers outside explicit refutations, drops `confidenceScore` to `low`, and flags `injectionSignalDetected: true`.
- **Secret Redaction (`redactSensitiveText`)**: Scrubs Google API keys (`AIza...`), OpenAI-style keys (`sk-...`), GitHub tokens (`gh[pousr]_...`), `Bearer` tokens, query-param secrets (`?key=`, `api_key=`, `token=`), and PEM private keys from all caught upstream error messages before returning HTTP JSON or storing benchmark error fields.
- **Timeouts & Deterministic Fallback (`server/copilot.ts`, `server/irysLongContext.ts`)**:
  - NEXUS Copilot wraps Gemini turns with a `22,000 ms` `withTimeout()` budget and degrades cleanly to `buildDeterministicCopilotFallback()` using verified bundle values plus conflict notices without pretending live Gemini succeeded.
  - Irys Long-Context adapter enforces a `20,000 ms` `AbortController` timeout and max `1` retry on transient `429`/`5xx` errors.

### Boundary 3: Browser Client -> Firebase Auth & Cloud Firestore (`firestore.rules`)
- Default deny-all fallback (`match /{document=**} { allow read, write: if false; }`).
- Owner verification requires both `request.auth != null` AND `request.auth.token.email_verified == true` (`isOwner(userId)`).
- Strict field allowlists (`hasOnly`), immutable ownership (`userId`, `createdAt`), server timestamp checks (`request.time`), coordinate range checks, and immutable message/audit collections (`messages`, `ml_experiments`, `generated_reports`, `studio_records` disallow client `update`).
- Verified continuously via `npm run lint:rules` (`@firebase/eslint-plugin-security-rules`) in CI (`.github/workflows/ci.yml`).

---

## 3. Known Limitations & Residual Risks

1. **Public Non-User Telemetry APIs**: Endpoints `/api/environment/bundle`, `/api/geocode`, `/api/history`, and `/api/benchmark/status` do not require user login because AETHERGRID supports unauthenticated public observatory browsing; resource abuse is mitigated by per-IP rate limiting on expensive AI/ML/benchmark routes rather than per-account quotas.
2. **Firebase Admin Role Claim vs Email Fallback**: `firestore.rules` permits `isAdmin()` via either `/admins/{uid}` document lookup or a maintainer email check alongside `email_verified == true`; multi-admin deployments should migrate solely to custom auth claims or `/admins/{uid}`.
3. **In-Memory Rate Limiter Scope**: `createSlidingWindowLimiter` stores per-IP timestamps in Node process memory; horizontal multi-replica Cloud Run scaling would require an external store (e.g., Memorystore Redis) for globally synchronized limits.
4. **Static Browser Hosting Mode**: When deployed without Express (e.g., Vercel static bundle), `/api/copilot/chat`, `/api/benchmark/run`, and `/api/ai/*` are absent; `apiClient.ts` handles missing backends gracefully (`runClientOfflineBenchmark` for baseline evals; `STATIC_AI_UNAVAILABLE_MESSAGE` for AI tools).
