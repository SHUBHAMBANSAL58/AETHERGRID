# AETHERGRID Developer Ownership & Learning Guide

This guide explains how **AETHERGRID** works end-to-end so you can confidently read, debug, modify, and extend every layer independently.

---

## 1. How the Application Is Organized

```text
/
├── index.html                    # HTML entry point, SVG favicon, font imports, SEO/OG/JSON-LD metadata
├── server.ts                     # Express server on port 3000 (trust proxy, security headers, API + benchmark routes, SPA)
├── server/
│   ├── providers.ts              # Open-Meteo & NASA POWER adapters, bounded TTL cache (300 max), ML runner
│   ├── copilot.ts                # 19-agent NEXUS + VERITAS Copilot, conflict detection, digest, 22s timeout fallback
│   ├── irysLongContext.ts        # Fail-closed server adapter for waitlist-gated Irys Long-Context API (SSRF + redaction)
│   ├── benchmarkRunner.ts        # Reproducible experiment runner saving docs/benchmarks/latest-benchmark-results.json
│   ├── benchmarkRunner.test.ts   # SSRF, fail-closed Irys, conflict detection & runner integration tests
│   ├── aiStudios.ts              # 10 /api/ai/* routes with MIME/byte caps & high-cost AI rate limits
│   ├── geminiClients.ts          # Shared server-side @google/genai clients + secret-redacting error normalizer
│   ├── liveWs.ts                 # Bidirectional WebSocket bridge (/api/live-ws, Origin CSWSH check, 2 MB frame limit)
│   ├── security.ts               # Coordinate bounds, URL/SSRF/ID/MIME validators, prompt sanitization, rate limiter
│   └── security.test.ts          # Backend security, validation, and prompt-isolation unit tests
├── scripts/
│   └── run-benchmark.ts          # CLI runner for aethergrid-eval-v1.0.0 (--dry-run supported for CI)
├── src/
│   ├── App.tsx                   # Top-level app state, Firebase Auth listener, code-split 27-module router
│   ├── types/aethergrid.ts       # Shared TypeScript interfaces for telemetry, EDRG, VERITAS, NEXUS & benchmarks
│   ├── lib/
│   │   ├── providersCore.ts      # Isomorphic Open-Meteo / ERA5 / NASA POWER adapters with strict null fallbacks
│   │   ├── decisionIntelligence.ts # 10-stage pipeline, Proposed EDRG 6-dim scorer & SHA-256 Irys provenance manifest
│   │   ├── benchmarkCorpus.ts    # Frozen 12-case corpus across dev / val / test held-out partitions
│   │   ├── benchmarkEvaluator.ts # CI95 stats, deterministic regex baseline & hallucination/injection grader
│   │   ├── analytics.ts          # WMO codes, US EPA AQI, risk scoring, wind rose, ML regressions, calibrated VERITAS
│   │   ├── agentRegistry.ts      # 19-agent NEXUS directory & research workflow definitions
│   │   ├── motion.ts             # Centralized Framer Motion tokens synced to graphics quality & reduced motion
│   │   ├── firebase.ts           # Firebase Auth & Firestore CRUD helpers (owner-scoped)
│   │   ├── exporters.ts          # CSV (formula-safe), JSON & Markdown report exporters
│   │   └── pdfExporter.ts        # Multi-page jsPDF Executive Assessment dossier generator
│   └── components/
│       ├── backgrounds/          # AtmosphericBackdrop + cosmicEngine presets + visibility-aware rAF
│       ├── shell/                # AppShell sidebar/topbar (27 modules), CommandPalette + LocationSearch
│       ├── globe/                # Three.js 3D Earth (GLSL shaders) + accessible 2D SVG map
│       ├── charts/               # Interactive SVG + Recharts visualizations
│       ├── ui/                   # Reusable Panel, MetricTile, SectionHeader, BundleExportControl, PdfExportDialog
│       └── modules/              # 27 feature modules incl. DecisionIntelligence, BenchmarkLab, Copilot, CommandCenter
├── public/
│   └── aethergrid-standalone.html # Offline single-file preview edition (sample data only)
├── firebase-blueprint.json       # Firestore data schema blueprint
├── firestore.rules               # Owner-scoped Cloud Firestore security rules (ESLint audited)
└── docs/                         # Architecture, Threat Model, Data Dictionary, Research Report, Learning & Interview guides
```

---

## 2. How Data Flows Through Major Features

1. **Fetching Weather, AQI, and Risk (`Command Center`, `Live Weather`, `Air Quality`, `Risk Center`)**:
   - Browser selects a city via `LocationSearch` or `EarthGlobe` -> `src/App.tsx` calls `GET /api/environment/bundle?lat=...&lon=...`.
   - `server.ts` validates coordinates with `parseLocationQuery` (preventing false country inheritance), calls `fetchEnvironmentBundle` in `server/providers.ts`.
   - `providers.ts` checks its bounded 5-minute TTL cache (max 300 entries); if cold, it queries Open-Meteo Forecast & Air Quality APIs in parallel with an 8s timeout + 1 retry, computes explainable risk via `computeExplainableRisk` in `src/lib/analytics.ts`, and returns a normalized `EnvironmentBundle` (preserving missing sensors as `null`).
2. **AI Environmental Copilot (`CopilotModule.tsx` -> `server/copilot.ts`)**:
   - User submits a question -> `POST /api/copilot/chat` passes through `copilotLimiter` (20 req/min) and `sanitizeUserPrompt`, runs `detectBundleConflicts`, builds a SHA-256 `sharedStateDigest`, and isolates context inside `<environmental_document>` boundaries outside `systemInstruction`.
   - Wraps `@google/genai` calls in a `22 s` timeout with bounded fallback; if Gemini times out or fails, `buildDeterministicCopilotFallback` returns a grounded summary without pretending live Gemini succeeded, while `VERITAS` (`verifyCopilotGrounding`) scores calibrated confidence, contradiction flags, injection signals, and explicit `unknowns[]`.
3. **Decision Intelligence & Evaluation Lab (`DecisionIntelligenceModule.tsx`, `BenchmarkLabModule.tsx`)**:
   - `buildDecisionIntelligenceReport` unites 10 analytical stages, scores the 6-dimension **Proposed EDRG** framework, and serializes canonical `SHA-256` manifests formatted with `@irys/upload` tags (`PREPARED_NOT_UPLOADED`).
   - `BenchmarkLabModule.tsx` loads `/api/benchmark/status` (or runs offline `runClientOfflineBenchmark` in static builds) to compare live Gemini runs, fail-closed `irysLongContext` waitlist status, and the non-LLM Deterministic VERITAS baseline across frozen `dev`/`val`/`test` partitions.
4. **AI Studios & Live WebSocket (`server/aiStudios.ts`, `server/liveWs.ts`)**:
   - Studio modules (`Docs, Research & Triage`, `Voice, Translate & Audio`, `SVG, Video & Match`, `3D Station & Worlds`, `Maps & Grounding`) call `/api/ai/*` or connect via `WS /api/live-ws` with MIME/byte caps and CSWSH `Origin` validation.
5. **3D Planetary Explorer, Alerts & Exports (`EarthGlobe.tsx`, `pdfExporter.ts`, `firebase.ts`)**:
   - `EarthGlobe` uses `Three.js` on-demand rendering + keyboard-accessible **2D Map Fallback**; users export CSV/JSON/MD/Executive PDF dossiers; signed-in Google users sync preferences and alert rules to owner-scoped Cloud Firestore (`firestore.rules`).

---

## 3. Twelve Hands-On Ownership Exercises

Complete these exercises yourself (without asking AI to write the solution first) to build genuine ownership across every layer of AETHERGRID:

1. **Customize a Dashboard Layout**: In `src/App.tsx` (`DEFAULT_PREFS`) and `src/components/modules/CommandCenter.tsx`, add a toggleable 6th widget (`'solar-summary'`) inside the Command Center grid showing `sunrise`, `sunset`, and peak daily UV index from `bundle.daily[0]`.
2. **Modify an Animated Background**: In `src/components/backgrounds/AtmosphericBackdrop.tsx`, inspect `getModuleMood(activeModule, theme)` and adjust the atmospheric flow ribbon amplitude or SVG contour opacity for `'planetary-explorer'` without introducing `backdrop-filter: blur`. Test both `dark` and `light` themes plus `ECO` mode.
3. **Inspect or Enhance a 3D Object**: In `src/components/globe/OrbitalSystem.ts`, examine `satGroup` (our 5-part observatory satellite mesh) and adjust the secondary polar orbit torus inclination (`polarOrbit.rotation.x`) or antenna mast material roughness, confirming cleanup in `dispose()`.
4. **Add a New Environmental Metric**: Thread `daily[0].uvIndexMax` (already fetched by `fetchEnvironmentBundle` in `server/providers.ts`) into `LiveWeatherModule` (`src/components/modules/WeatherAndAqiViews.tsx`) so daytime peak UV appears alongside current UV.
5. **Connect or Extend an API Endpoint**: In `server.ts`, add `GET /api/version` returning `{ platform: 'AETHERGRID', buildMode: process.env.NODE_ENV || 'development', timestamp: new Date().toISOString() }`, and verify it with `curl http://localhost:3000/api/version`.
6. **Create a Reusable UI Component**: In `src/components/ui/Primitives.tsx`, add an optional `footerAction?: React.ReactNode` prop to `MetricTile` and wire a one-click navigation shortcut inside `CommandCenter.tsx`.
7. **Modify an Environmental Chart**: In `src/components/charts/TelemetryCharts.tsx`, inspect `WindRoseChart` (8-sector wind direction + speed distribution) and extend `BarSeriesChart` with an optional reference threshold dashed horizontal line.
8. **Debug a Frontend UI Issue**: Open Planetary Explorer and switch to **2D Map Fallback** (`Equirectangular2DMap` in `src/components/globe/EarthGlobe.tsx`). Tab through the `<g role="button">` city pins using your keyboard and inspect DevTools Accessibility tree properties (`role`, `tabIndex`, `aria-label`).
9. **Add Backend Validation**: Inspect `parseLocationQuery` and `sanitizeToolCityName` in `server/security.ts`, then add a regression test in `server/security.test.ts` verifying out-of-bounds coordinates (`lat=999`, `lon=-400`) fall back cleanly.
10. **Write and Execute a Test**: Add a unit test in `src/lib/analytics.test.ts` verifying `computeExplainableRisk` preserves `overallLevel === 'Unavailable'` when all weather and AQI values are `null`, then run `npm test`.
11. **Inspect & Tune Motion Tokens**: Open `src/lib/motion.ts` and adjust `AG_DURATIONS.standard` or inspect how `AppShell.tsx` disables spring movement automatically when `graphicsQuality === 'eco'`.
12. **Extend an Automated Agent Workflow**: In `src/lib/agentRegistry.ts` and `src/components/modules/CopilotModule.tsx`, add a 5th `ResearchWorkflowDefinition` combining `/api/history` and `/api/environment/bundle` with `AbortController` cancellation support.


