# AETHERGRID

**AI-Powered Planetary & Urban Environmental Intelligence Observatory**

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue.svg)](tsconfig.json)
[![Tests](https://img.shields.io/badge/Tests-131%20Unit%20%2B%204%20Sim-teal.svg)](#testing--verification)
[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-cyan.svg)](.github/workflows/ci.yml)

AETHERGRID unites live Open-Meteo meteorological telemetry, CAMS US EPA air-quality monitoring, interactive 3D WebGL Earth exploration, ERA5 historical reanalysis, NASA POWER CERES/MERRA-2 cross-validation, explainable multi-hazard risk analytics, the **Proposed EDRG Decision Intelligence Engine**, deterministic **SHA-256 provenance manifests** (`@irys/upload` tag schema), and an empirical **Irys vs. Gemini & VERITAS Evaluation Lab** across **27 interactive modules**.

---

## Visual Tour

### Command Center & Observatory Onboarding
![AETHERGRID Command Center](docs/screenshots/command-center.png)

### Irys vs. Gemini & VERITAS Evaluation Lab (Desktop & Mobile `390×844`)
| Desktop Evaluation Scorecard & Charts | Mobile Responsive View (`390×844`) |
|---|---|
| ![Evaluation Lab Desktop](docs/screenshots/benchmark-lab-desktop.png) | ![Evaluation Lab Mobile](docs/screenshots/benchmark-lab-mobile.png) |

### Flagship: Decision Intelligence (`Proposed EDRG`) & 3D Planetary Explorer
| Decision Intelligence & SHA-256 Provenance | 3D WebGL Planetary Explorer |
|---|---|
| ![Decision Intelligence and Proposed EDRG](docs/screenshots/decision-intelligence-edrg.png) | ![Planetary Explorer 3D](docs/screenshots/planetary-explorer.png) |

---

## Core Innovations & Architecture

1. **10-Stage Decision Intelligence & Proposed EDRG Engine** (`src/lib/decisionIntelligence.ts`):
   - Evaluates environmental dossiers across **6 weighted dimensions**: `Spatial Fit (15%)`, `Temporal Fit (15%)`, `Semantic Consistency (15%)`, `Provenance & Quality (20%)`, `Freshness & Coverage (15%)`, `Action Fit (20%)` -> classifies into `Ready`, `Caution`, or `Insufficient Data`.
   - Audits cross-dataset incompatibilities (`~1–11 km` NWP forecast vs `~40 km` CAMS AQI vs `~25 km` ERA5 hindcast vs `~55 km` NASA POWER climatology).
   - *Scientific Honesty*: Explicitly labeled as a **proposed methodology undergoing testing and validation**, never an established standard.
2. **Irys vs. Gemini & VERITAS Evaluation Lab** (`src/lib/benchmarkCorpus.ts`, `server/benchmarkRunner.ts`, `BenchmarkLabModule.tsx`):
   - Benchmarks fixed **`aethergrid-eval-v1.0.0`** partitions (`4 dev`, `3 val`, `5 test held-out`, covering heatwaves, missing nulls, stale archives, missing citations, and `SYSTEM_OVERRIDE` prompt injections).
   - Latest verified run (`2026-12-18T08:44:05Z`, `docs/benchmarks/latest-benchmark-results.json`):
     - **Gemini 3.5 Flash-Lite (Live)**: `24/24` trials, **`100%` accuracy (`[100..100]` 95% CI)**, `0%` hallucination, `100%` abstention & injection resistance, `$0.001621` est. cost.
     - **Deterministic VERITAS Baseline (Offline)**: `24/24` trials, **`91.67%` accuracy (`[80.37..102.96]` 95% CI)**, `0%` hallucination, `91.7%` abstention (cleanly failing `val-02-outdated-source`), `0.04 ms` mean latency.
     - **Gemini 4 Hydrogen (Live)**: `0/24` due to upstream Google AI Studio `20 RPD` Free Tier quota (`429` logged transparently).
     - **Irys Long-Context API (`irys.ai/irys-api`)**: `blocked_no_credentials` — fail-closed server gate (`server/irysLongContext.ts`) with SSRF protection and secret redaction; **zero fabricated metrics or Gemini proxies**.
3. **NEXUS Orchestration & VERITAS Grounding (`server/copilot.ts`, `src/lib/analytics.ts`)**:
   - Adds conflict detection (`detectBundleConflicts`), SHA-256 `sharedStateDigest`, correlation IDs, bounded `22 s` timeout, deterministic grounded fallback, and calibrated VERITAS confidence scores (`high | moderate | low`) with explicit `unknowns[]`.
4. **Zero-Fabrication Integrity (`src/lib/providersCore.ts`)**:
   - Upstream failures preserve strict `null` values (`weatherLabel: 'Unavailable'`) rather than synthesizing placeholder curves.

---

## Quick Start & Verification

**Prerequisites:** **Node.js `v22+`** and **Bun `v1.2+`** (repository lockfile: `bun.lock`; `npm install` is also verified compatible with zero `ERESOLVE` conflicts).

```bash
bun install --frozen-lockfile              # Deterministic install matching CI & bun.lock (or: npm install)
cp .env.example .env                       # Optional: GEMINI_API_KEY, IRYS_API_ENDPOINT, IRYS_API_KEY
bun run dev                                # Express + Vite + WebSocket server on http://localhost:3000
```

### Automated Test, Benchmark & Security Suite
```bash
bun run lint                               # TypeScript typecheck (tsc --noEmit)
bun run lint:rules                         # Audit Firestore rules (@firebase/eslint-plugin-security-rules)
bun run test                               # Unit & integration suite (131 tests)
bunx tsx --test src/game/*.test.ts         # Orbital Aether Sentinel pure-logic tests (4 tests)
bunx tsx scripts/run-benchmark.ts --dry-run # Verify frozen aethergrid-eval-v1.0.0 harness without overwriting JSON
bun run build                              # Production Vite build (dist/)
```

---

## Documentation Index

- [Research Benchmark Report (`2026-12-18`)](docs/RESEARCH_BENCHMARK_REPORT.md)
- [Threat Model & Security Architecture](docs/THREAT_MODEL.md)
- [Scientific & Schema Data Dictionary](docs/DATA_DICTIONARY.md)
- [Deployment & Reproducibility Guide](docs/DEPLOYMENT_GUIDE.md) · [Recovery Runbook](docs/DEPLOYMENT_AND_RECOVERY.md)
- [Irys Integration & Provenance Assessment](docs/IRYS_INTEGRATION_ASSESSMENT.md)
- [System Architecture](docs/ARCHITECTURE.md) · [Proposed EDRG Framework](docs/EDRG_FRAMEWORK.md)
- [Challenge 02 Submission Package & 27-Module Audit](docs/SUBMISSION_PACKAGE.md)
- [Changelog](CHANGELOG.md) · [Security Policy](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [MIT License](LICENSE)
