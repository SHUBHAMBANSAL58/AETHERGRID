# Changelog

All notable changes to **AETHERGRID** are documented in this file.

## [2.1.0] — 2026-12-18 — Irys Evaluation Lab, NEXUS/VERITAS Hardening & CI Release

### Added
- **Irys vs. Gemini & VERITAS Evaluation Lab (`src/lib/benchmarkCorpus.ts`, `src/lib/benchmarkEvaluator.ts`, `server/benchmarkRunner.ts`, `src/components/modules/BenchmarkLabModule.tsx`, `scripts/run-benchmark.ts`)**:
  - Added frozen **`aethergrid-eval-v1.0.0`** 12-case environmental QA & stress-test corpus partitioned across `dev` (`4`), `val` (`3`), and `test` held-out (`5`) covering contradictions, missing-sensor nulls, outdated archives, missing citations, and `SYSTEM_OVERRIDE` prompt injections.
  - Added `GET /api/benchmark/status` and rate-limited `POST /api/benchmark/run` endpoints plus standalone CLI runner persisting verified results to `docs/benchmarks/latest-benchmark-results.json`.
  - Built full **Irys & Eval Lab** (`benchmark-lab`, module `#27`) UI with `95% CI` provider scorecards, Recharts chart, filterable case/trial inspector, and `JSON` / Markdown report downloads.
- **Server-Side Irys Long-Context Adapter (`server/irysLongContext.ts`, `.env.example`)**:
  - Added fail-closed `blocked_no_credentials` status gate for waitlist-gated `https://www.irys.ai/irys-api` with `20 s` timeouts, `isSafeExternalEndpointUrl()` SSRF filtering, and `redactSensitiveText()` scrubbing. Exposed `irysLongContextConfigured` boolean on `GET /api/health`.
- **NEXUS & VERITAS Reliability Upgrades (`server/copilot.ts`, `src/lib/analytics.ts`, `src/components/modules/CopilotModule.tsx`)**:
  - Added bundle conflict detection, SHA-256 `sharedStateDigest`, correlation IDs, `22 s` timeout budget, and `buildDeterministicCopilotFallback()`.
  - Upgraded `verifyCopilotGrounding()` with calibrated `confidenceScore` / `calibrationBand`, ISO timestamp filtering, refutation-aware numeric/injection scoring, contradiction flags, and surfaced `unknowns[]`.
- **CI, Onboarding & Engineering Documentation**:
  - Added `.github/workflows/ci.yml` running Node 22 `lint`, `npm test`, Sentinel tests, `lint:rules`, offline benchmark verification, and `vite build`.
  - Added dismissible `Observatory Guide` strip on Command Center and Command Palette / navigation links.
  - Added `docs/THREAT_MODEL.md`, `docs/DATA_DICTIONARY.md`, `docs/DEPLOYMENT_GUIDE.md`, and `docs/RESEARCH_BENCHMARK_REPORT.md`; updated `docs/IRYS_INTEGRATION_ASSESSMENT.md`, `docs/SUBMISSION_PACKAGE.md`, and `README.md`.
- **Tests**:
  - Expanded automated suite to **`131`** `npm test` unit/integration tests + **`4`** Sentinel simulation tests (`src/lib/benchmarkEvaluator.test.ts`, `server/benchmarkRunner.test.ts`).

### Fixed
- Resolved `npm ERR! ERESOLVE` between `vite@^8.3.0` (`peerOptional esbuild: "^0.27.0 || ^0.28.0"`) and legacy `esbuild@^0.25.0` by upgrading `esbuild` to `^0.28.0` (aligning with `tsx` `~0.28.0`), regenerating `bun.lock`, and standardizing `.github/workflows/ci.yml` on `bun install --frozen-lockfile` with Node 22 and npm dry-run verification.
- Eliminated zero-execution empty bar gap and improved light/dark contrast and mobile link wrapping inside `BenchmarkLabModule.tsx` following live headless Chromium (`playwright-cli`) inspection.
- Prevented false-positive hallucination penalties on honest abstentions containing ISO timestamps or explicit attacker-directive refutations inside `src/lib/analytics.ts` and `src/lib/benchmarkEvaluator.ts`.

## [2.0.0] — 2026-12-18 — Challenge 02 Transformation Release

### Added
- **Flagship Environmental Decision Intelligence Engine (`src/lib/decisionIntelligence.ts`, `DecisionIntelligenceModule.tsx`)**:
  - Unified 10-stage workflow connecting station anchoring, multi-source ingestion, lineage graph, surface/AQI diagnostics, NWP forecast, ERA5 history, explainable risk, cross-dataset compatibility audit, Proposed EDRG scorecard, and governance recommendations.
  - **Canonical SHA-256 Provenance Manifest & `@irys/upload` Metadata Tag Serializer** (`aethergrid.provenance_manifest.v1`, `PREPARED_NOT_UPLOADED`).
- **Open-Source Foundation & Documentation**: Added `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `docs/ARCHITECTURE.md`, `docs/EDRG_FRAMEWORK.md`, `docs/IRYS_INTEGRATION_ASSESSMENT.md`, and `docs/SUBMISSION_PACKAGE.md`.
- **Strict Zero-Fabrication Fallback (`src/lib/providersCore.ts`)**: Replaced synthetic waves in `buildFallbackBundle` with strict `null` telemetry preservation.

## [1.0.0] — Initial Observatory Release
- 25-module React 19 + Vite + Express + WebSocket planetary observatory, Three.js Earth with Rayleigh/Mie & solar terminator shaders, Open-Meteo + ERA5 + NASA POWER adapters, Firebase Auth/Firestore sync, Gemini AI Studios, and Orbital Aether Sentinel game.
