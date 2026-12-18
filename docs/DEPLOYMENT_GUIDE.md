# AETHERGRID Deployment & Reproducibility Guide

This guide covers local development, production builds, Node/Express vs. static frontend deployment nuances, Firestore rules deployment, and reproducible Irys-vs-Gemini benchmark execution. (See also [docs/DEPLOYMENT_AND_RECOVERY.md](DEPLOYMENT_AND_RECOVERY.md) for incident rollback and recovery procedures.)

---

## 1. Environment Variables (`.env.example`)

Never store private keys in client-side `VITE_*` variables or commit `.env` to git.

| Variable | Scope | Default | Required For |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Server-only (`server/`) | Unset | Live AI Copilot (`NEXUS`), Benchmark Gemini runs, Deep Research, Decisions, Multimodal Studios, Live Voice WS |
| `IRYS_API_ENDPOINT` | Server-only (`server/irysLongContext.ts`) | Unset | Waitlist-gated **Irys Long-Context API (`https://www.irys.ai/irys-api`)** adapter; must be public `https://` |
| `IRYS_API_KEY` | Server-only (`server/irysLongContext.ts`) | Unset | Bearer authentication header for Irys Long-Context API |
| `VITE_GOOGLE_MAPS_API_KEY` | Browser bundle (`MapsAndGroundingModule.tsx`) | Unset | Interactive Google Maps canvas in Maps & Grounding |
| `PORT` | Server (`server.ts`) | `3000` | Express HTTP + Vite + `/api/live-ws` port |
| `NODE_ENV` | Server (`server.ts`) | `development` | Set to `production` to serve prebuilt `dist/` assets |
| `APP_URL` | Server (`server/liveWs.ts`) | Unset | Explicit allowed browser `Origin` for WebSocket upgrades behind reverse proxies |

---

## 2. Local Development & Full-Stack Verification

Requires **Node.js v22+** and **Bun v1.2+** (matching CI and `bun.lock`; `npm install` also resolves without `ERESOLVE` errors).

```bash
bun install --frozen-lockfile
cp .env.example .env      # Populate GEMINI_API_KEY (and optional IRYS_API_ENDPOINT / IRYS_API_KEY)
bun run dev               # Runs Express + Vite SPA + WebSocket gateway on http://localhost:3000
```

Before pushing or deploying, run the full verification pipeline (matching `.github/workflows/ci.yml`):

```bash
bun run lint                               # TypeScript typecheck (tsc --noEmit)
bun run lint:rules                         # Firestore security rules lint
bun run test                               # Unit & integration suite (131 tests)
bunx tsx --test src/game/*.test.ts         # Orbital Aether Sentinel pure-logic tests (4 tests)
bun run build                              # Production Vite build into dist/
```

---

## 3. Production Hosting Topologies

### Option A: Full-Stack Node/Express Deployment (Cloud Run, Railway, Render, VM) — Recommended
Supports **all 27 modules**, live Copilot (`NEXUS`), WebSocket voice, server-side Gemini studios, and `/api/benchmark/*`:
```bash
npm ci
npm run build
NODE_ENV=production PORT=3000 npm start
```
Verify post-deploy health:
- `GET /api/health` -> HTTP `200`, `{ "status": "ok", "geminiConfigured": true, "irysLongContextConfigured": false }`
- `GET /api/benchmark/status` -> returns corpus metadata + `latestReport` from `docs/benchmarks/latest-benchmark-results.json`.

> **Cloud Run Quota Note**: If deploying to Google Cloud Run in a project with `MaxRegionsPerProject` quota limits, deploy exclusively to a single already-provisioned region rather than creating multi-region services.

### Option B: Static SPA Deployment (e.g. Vercel Static Hosting)
When deployed as a frontend-only Vite bundle (`npm run build` serving `dist/`):
- **Works Client-Side**: Live Open-Meteo telemetry, Air Quality, Forecasts, ERA5 history, NASA POWER cross-checks, ML regressions, 3D Planetary Explorer, Decision Intelligence (`EDRG`), SHA-256 provenance manifests, Offline VERITAS Baseline benchmark (`runClientOfflineBenchmark`), and PDF/CSV/JSON/HTML exports.
- **Honest Degraded Behavior**: AI Copilot (`NEXUS`) and server-gated AI Studios display `STATIC_AI_UNAVAILABLE_MESSAGE`, and `/api/benchmark/run` falls back cleanly to offline baseline evaluation without fabricating Gemini or Irys API scores.

---

## 4. Reproducible Benchmark CLI (`scripts/run-benchmark.ts`)

Execute the frozen `aethergrid-eval-v1.0.0` evaluation sweep from the command line:

```bash
npx tsx scripts/run-benchmark.ts
```

- Writes verified raw JSON results (`aethergrid.benchmark_report.v1`) directly to `docs/benchmarks/latest-benchmark-results.json`.
- Respects server `GEMINI_API_KEY` and `IRYS_API_ENDPOINT` + `IRYS_API_KEY` environment variables, enforces bounded pacing (`CONCURRENCY = 2`, `7.5 s` batch delay) to protect Free Tier quotas (`15 RPM`), and fails closed (`blocked_no_credentials`) when Irys credentials are absent.

---

## 5. Firestore Rules Deployment

Target project configuration is stored in `/firebase-applet-config.json` (database `ai-studio-d4c6f421-3447-439f-8ede-e12739b50bd4`):

```bash
npm run lint:rules
firebase deploy --only firestore:rules
```
