# AETHERGRID Deployment, Release & Recovery Guide

## 1. Environment Variables

Configure via `.env` locally (never commit `.env`) or your hosting platform's secret manager (e.g., AI Studio **Settings -> Secrets**, Cloud Run env vars):

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Server-only (`server/geminiClients.ts`, `copilot.ts`, `aiStudios.ts`, `liveWs.ts`) | Required for AI Copilot & Studios | Authenticates server-side `@google/genai` HTTP & WebSocket requests |
| `IRYS_API_ENDPOINT` | Server-only (`server/irysLongContext.ts`) | Optional (Waitlist-Gated) | Public HTTPS URL for waitlist-gated Irys Long-Context API (`blocked_no_credentials` when unset) |
| `IRYS_API_KEY` | Server-only (`server/irysLongContext.ts`) | Optional (Waitlist-Gated) | Bearer credential for server-side Irys Long-Context API |
| `VITE_GOOGLE_MAPS_API_KEY` | Client build/runtime (`MapsAndGroundingModule.tsx`) | Optional (Maps UI) | Enables interactive Google Maps tiles in Maps & Grounding |
| `PORT` | Server | Optional (default `3000`) | Listening port for Express + Vite + `/api/live-ws` |
| `NODE_ENV` | Server | `production` in prod | Switches from Vite dev middleware to static `dist/` serving |
| `APP_URL` | Server/Platform | Optional | Public service URL for links/metadata |

> **Firebase Client Config**: `/firebase-applet-config.json` contains public Firebase Web SDK identifiers (`apiKey`, `projectId`, `firestoreDatabaseId`) intended for browser use alongside `firestore.rules` enforcement. Never place service-account private keys in the repository.

---

## 2. Pre-Deployment Checklist

Run all checks locally before promoting any build:

```bash
npm install
npm test                              # Analytics, EDRG, benchmark, motion, shader & server security tests (131 tests)
npx tsx --test src/game/*.test.ts     # Orbital Aether Sentinel pure-logic unit tests (4 tests)
npm run lint                          # TypeScript compilation check (tsc --noEmit)
npm run lint:rules                    # ESLint audit on firestore.rules
npm run build                         # Generates production code-split Vite bundle into dist/
```

---

## 3. Production Startup & Health Verification

Start the production server (requires Node.js v22+ for native TypeScript execution via `node server.ts`; Express sets `trust proxy = 1` for accurate per-client IP rate limiting behind Cloud Run):

```bash
NODE_ENV=production PORT=3000 npm start
```

Verify the running service:

1. `GET /api/health` returns `HTTP 200` with `"status": "ok"`, `"geminiConfigured": true`, and `"irysLongContextConfigured": false` (until waitlist credentials are set).
2. `GET /api/benchmark/status` returns corpus `aethergrid-eval-v1.0.0`, Irys credential gate status, and `latestReport`.
3. `GET /api/environment/bundle?lat=28.6139&lon=77.209` returns live Open-Meteo weather + AQI telemetry (`isFallback: false` when upstream reachable).
4. `GET /api/research/datasets?lat=28.6139&lon=77.209` returns JSON comparing NASA POWER solar/temperature metrics against Open-Meteo ERA5 (gracefully reporting `status: "unavailable"` if upstream NASA POWER times out).
4. `GET /api/does-not-exist` returns `HTTP 404` JSON (`{"error":"API endpoint not found"}`) rather than `index.html`.
5. `GET /aethergrid-standalone.html` serves the standalone offline HTML preview cleanly.

---

## 4. Firestore Rules Deployment

Whenever `firestore.rules` or `firebase-blueprint.json` changes:

1. Lint rules first: `npm run lint:rules` (must exit `0` with zero warnings).
2. Deploy rules to project `animated-bucksaw-sfx4d` (database `ai-studio-d4c6f421-3447-439f-8ede-e12739b50bd4`) via the AI Studio Firebase `DeployRules` workflow or Firebase CLI (`firebase deploy --only firestore:rules`).

---

## 5. Backup, Rollback & Incident Recovery

- **Firestore Backups**: Enable scheduled Cloud Firestore managed exports in Google Cloud (`gcloud firestore export gs://<backup-bucket>`) before any breaking schema migration.
- **Application Rollback**: Keep the previous `dist/` release artifact or container image revision tagged in Cloud Run so traffic can be routed back immediately if `/api/health` or telemetry adapters degrade.
- **Credential Rotation**: If `GEMINI_API_KEY` is ever suspected exposed, revoke the key in Google AI Studio / GCP Console immediately, generate a replacement key, update `GEMINI_API_KEY` in hosting secrets, and restart the server. (Simply deleting a line from `.env` does not invalidate an exposed key.)
- **Upstream Outages**: If Open-Meteo is temporarily unreachable, `server/providers.ts` retries once after 350 ms, serves cached responses up to 5 minutes, and falls back only with explicit `isFallback: true` attribution so operators know telemetry is offline-estimated.
