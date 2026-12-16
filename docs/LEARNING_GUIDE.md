# AETHERGRID Developer Ownership & Learning Guide

This guide explains how **AETHERGRID** works end-to-end so you can confidently read, debug, modify, and extend every layer independently.

---

## 1. How the Application Is Organized

```text
/
├── index.html                    # HTML entry point, SVG favicon, font imports, SEO/OG/JSON-LD metadata
├── server.ts                     # Express server on port 3000 (trust proxy, security headers, API routes, JSON errors, SPA)
├── server/
│   ├── providers.ts              # Open-Meteo & NASA POWER adapters, bounded TTL cache (300 max), ML runner
│   ├── copilot.ts                # Server-side 19-agent NEXUS + VERITAS Copilot, boundary-isolated prompts & 5 tools
│   ├── aiStudios.ts              # 10 /api/ai/* routes with MIME/byte caps & high-cost AI rate limits
│   ├── geminiClients.ts          # Shared server-side @google/genai clients + secret-redacting error normalizer
│   ├── liveWs.ts                 # Bidirectional WebSocket bridge (/api/live-ws, Origin CSWSH check, 2 MB frame limit)
│   ├── security.ts               # Coordinate bounds, URL/ID/MIME validators, redaction, sliding-window rate limiter
│   └── security.test.ts          # Backend security, validation, and prompt-isolation unit tests
├── src/
│   ├── App.tsx                   # Top-level app state, Firebase Auth listener, code-split 25-module router
│   ├── types/aethergrid.ts       # Shared TypeScript interfaces for weather, AQI, risk, ML, agents, alerts
│   ├── lib/
│   │   ├── analytics.ts          # Pure math: WMO codes, US EPA AQI, risk scoring, wind rose, heat grid, ML
│   │   ├── analytics.test.ts     # Pure-logic unit tests (node:test)
│   │   ├── agentRegistry.ts      # 19-agent NEXUS directory & 5 research workflow definitions
│   │   ├── motion.ts             # Centralized Framer Motion tokens synced to graphics quality & reduced motion
│   │   ├── firebase.ts           # Firebase Auth & Firestore CRUD helpers (owner-scoped)
│   │   ├── exporters.ts          # CSV (formula-safe) & JSON environmental bundle export builders
│   │   ├── pdfExporter.ts        # Multi-page jsPDF Executive Assessment dossier generator
│   │   └── studioUtils.ts        # Multimodal cosine similarity & studio helper utilities
│   └── components/
│       ├── backgrounds/          # AtmosphericBackdrop + cosmicEngine presets + visibility-aware rAF
│       ├── shell/                # AppShell sidebar/topbar, CommandPalette + LocationSearch
│       ├── globe/                # Three.js 3D Earth (PlanetSurfaceShader, CloudShader, OrbitalPathShader) + 2D SVG map
│       ├── charts/               # Interactive SVG DualLine, WindRose, HourlyHeatmap, Scatter, Histogram & Recharts
│       ├── ui/                   # Reusable Panel, MetricTile, SectionHeader, BundleExportControl, PdfExportDialog
│       ├── game/                 # Orbital Aether Sentinel playable HTML5 canvas defense game + pure logic tests
│       └── modules/              # 25 feature modules incl. CommandCenter, Copilot, AI Studios, Research & Reports
├── public/
│   └── aethergrid-standalone.html # Offline single-file preview edition (sample data only)
├── firebase-blueprint.json       # Firestore data schema blueprint
├── firestore.rules               # Owner-scoped Cloud Firestore security rules (ESLint audited)
└── docs/                         # Architecture, deployment, learning, and interview guides
```

---

## 2. How Data Flows Through Major Features

1. **Fetching Weather, AQI, and Risk (`Command Center`, `Live Weather`, `Air Quality`, `Risk Center`)**:
   - Browser selects a city via `LocationSearch` or `EarthGlobe` -> `src/App.tsx` calls `GET /api/environment/bundle?lat=...&lon=...`.
   - `server.ts` validates coordinates with `parseLocationQuery` (preventing false country inheritance), calls `fetchEnvironmentBundle` in `server/providers.ts`.
   - `providers.ts` checks its bounded 5-minute TTL cache (max 300 entries); if cold, it queries Open-Meteo Forecast & Air Quality APIs in parallel with an 8s timeout + 1 retry, computes explainable risk via `computeExplainableRisk` in `src/lib/analytics.ts`, and returns a normalized `EnvironmentBundle` (preserving missing sensors as `null`).
2. **AI Environmental Copilot (`CopilotModule.tsx` -> `server/copilot.ts`)**:
   - User submits a question -> `POST /api/copilot/chat` passes through `copilotLimiter` (20 req/min) and `sanitizeUserPrompt`, then `buildCopilotPrompts` isolates workspace context and chat history in non-authoritative tags outside `systemInstruction`.
   - `server/copilot.ts` runs `classifyAgentTeam` across 19 specialist agents (`NEXUS` through `VERITAS`), executes grounded station tools (`get_city_telemetry`, `get_historical_summary`, `get_risk_and_scenario_audit`, `get_data_completeness_audit`, `get_geophysical_and_dispersion_audit`) or Search/Maps grounding via `@google/genai`, filters citations with `isSafeHttpUrl`, and audits the reply with `VERITAS` (`verifyCopilotGrounding`).
3. **AI Studios & Live WebSocket (`server/aiStudios.ts`, `server/liveWs.ts`)**:
   - Studio modules (`Docs, Research & Triage`, `Voice, Translate & Audio`, `SVG, Video & Match`, `3D Station & Worlds`, `Maps & Grounding`) call `/api/ai/*` or connect via `WS /api/live-ws`. Uploaded payloads pass `decodeValidatedDataUrl` MIME/byte ceilings, high-cost generation routes enforce 8 req/min caps, and WebSocket upgrades verify `Origin` via `isAllowedWebSocketOrigin`.
4. **3D Planetary Explorer & Exports (`EarthGlobe.tsx`, `BundleExportControl.tsx`, `pdfExporter.ts`)**:
   - `EarthGlobe` uses `Three.js` with modular GLSL shaders, a 4-tab collapsible Explorer dock (`Layers | Atmosphere | Camera | Presets`), on-demand rendering (`requestRender`), and keyboard-accessible **2D Map Fallback**.
   - Users export CSV, JSON, or multi-page **Executive PDF Dossiers** (`jsPDF` + rendered charts) from the topbar `Export` dialog, `CommandCenter`, or `Reports & Exports`, while `CommandCenter` widget cards animate smoothly via Framer Motion `AnimatePresence`.
5. **Alerts & Persistence (`AlertsModule`, `firebase.ts`, `firestore.rules`)**:
   - When `bundle` or `alertRules` change in `App.tsx`, `evaluateAlertRules` checks active rules with duplicate suppression (`suppressedTriggersRef`).
   - Signed-out users persist locally in `localStorage`; signed-in Google users sync directly to Cloud Firestore under `/users/{uid}/...` governed by `firestore.rules`.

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


