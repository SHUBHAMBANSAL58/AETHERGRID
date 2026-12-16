# AETHERGRID ∞ — V∞ OMEGA Transformation Delivery & Architecture Guide

## 1. Multi-Discipline Reconnaissance & Audit (Grounded in Codebase)

### 1.1 Product & Scientific Telemetry Audit
- **Scope Verified**: 25 navigable modules across 5 operational groups (`Observatory`, `Analysis & Decision`, `AI & Spatial Studios`, `Operations`, `Platform`) wired via React SPA + Express backend (`/api/*`) + WebSocket (`/ws/live`).
- **Real Provider Adapters (`server/providers.ts`)**: Live meteorological & hourly NWP data (`Open-Meteo Forecast API`), US EPA AQI & 6 trace gases (`Open-Meteo Air Quality API`), historical daily reanalysis (`Open-Meteo ERA5 Archive`), satellite irradiance & T2M validation (`NASA POWER`), and location search (`Open-Meteo Geocoding`).
- **Data Integrity Policy**: Missing upstream measurements remain strictly `null` (`Unavailable` / `—` in UI), never zero-coerced.
- **Concrete Gaps Closed in OMEGA**:
  1. Five `DualLineChart` instances (`CommandCenter` 24h Temp/Humidity, `AirQualityModule` 36h Chemistry, `ClimateHistoryModule` ERA5 Envelope & GHG Scenario Simulator, `MLLabModule` OLS Trend) lacked `meta={{ location, period, unit, source, limitation }}` metadata footers.
  2. `ContextGraphModule` lacked multi-hop upstream/downstream evidence chain tracing, an accessible tabular provenance view, and JSON lineage manifest export.
  3. `ObservatorySurfaceMaterial` lacked the dedicated `'presentation'` material token for `ReportsModule` executive dossiers.

### 1.2 Visual, Motion & Spatial UI Audit
- **Design System (`src/index.css`, `src/components/ui/Primitives.tsx`)**: Dual Clinical Light & Deep Space Obsidian Dark palettes (`--ag-bg-canvas`, `--ag-accent-cyan`, `--ag-accent-teal`, `--ag-accent-violet`), plus differentiated materials (`void`, `cosmos`, `atmosphere`, `observatory`, `instrument`, `holographic`, `intelligence`, `presentation`, `critical`).
- **Motion Discipline (`src/lib/motion.ts`)**: `MotionConfig` honors reduced-motion OS settings, Focus mode, and Eco graphics tier; no infinite pulsing rings on static badges (`AqiStatusBadge` uses calibrated static semantic glyphs `● ◆ ▲ ○`).

### 1.3 3D Graphics & Canvas Engine Audit
- **Omega Background Engine (`src/components/backgrounds/AtmosphericBackdrop.tsx`, `cosmicEngine.ts`)**: 6-layer adaptive environment (void radial glow, aurora curtains, FBM procedural nebula offscreen cache, drifting wisps, interactive particle constellation, geospatial SVG contour/meridian overlay locked to active station lat/lon). Automatically falls back to static rendering under `eco` quality, `focus` mode, `prefers-reduced-motion`, or software WebGL (`SwiftShader`/`llvmpipe`).
- **Planetary Reality Engine (`src/components/globe/`)**: Modular GLSL architecture across `PlanetSurfaceShader.ts` (solar terminator bloom, twilight Mie warmth, ocean specular glint, nightside emission mask), `AtmosphereShader.ts` (outer Rayleigh/Mie back-side limb, inner grazing rim, polar aurora curtains), `CloudShader.ts` (real-time atmospheric drift texture), `EnvironmentalOverlayShader.ts` (thermal IR, smoke Mie twilight scatter, ozone UV shells), `OrbitalPathShader.ts`, `OrbitalSystem.ts`, and `ParticleFieldShader.ts` (radial-glow GPU points).

### 1.4 Security, Persistence & Architecture Audit
- **Secrets & API Boundaries (`server.ts`, `server/copilot.ts`, `server/security.ts`)**: `GEMINI_API_KEY` stays strictly server-side; all user prompts pass `sanitizeUserPrompt`; sliding-window rate limiters protect `/api/copilot/chat`, `/api/compare`, `/api/ml/analyze`, and `/api/research/datasets`; security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control`) active on all responses.
- **Firebase & Rules (`src/lib/firebase.ts`, `firestore.rules`)**: Requires verified Firebase Auth + strict `isOwner(userId)` or `isAdmin()` checks, explicit schema validation on all 9 user subcollections, and bounded `limit(...)` queries.

---

## 2. Requirements Register (Verified)

| ID | Requirement | Target Subsystem | Status |
| :--- | :--- | :--- | :--- |
| OMG-01 | Dedicated `.ag-surface-presentation` material token & Executive Dossier surface | `index.css`, `types/aethergrid.ts`, `OperationsModules.tsx` | Implemented & Verified |
| OMG-02 | Self-documenting `meta` provenance on all `DualLineChart` instances | `CommandCenter`, `WeatherAndAqiViews`, `ClimateAndCityModules`, `ForecastAndMLModule` | Implemented & Verified |
| OMG-03 | Multi-hop BFS evidence chain tracer (`traceContextNodeLineage`) + cycle protection | `src/lib/contextGraph.ts`, `omega.test.ts` | Implemented & Verified |
| OMG-04 | Context Graph Diagram/Table toggle & JSON lineage manifest export | `ContextGraphModule.tsx` | Implemented & Verified |
| OMG-05 | `PlanetSurfaceShader` `uTerminatorWarmth` uniform + solar elevation classifier | `PlanetSurfaceShader.ts`, `omega.test.ts` | Implemented & Verified |
| OMG-06 | Reduced-motion safeguard on `.ag-spotlight-card` hover beam | `index.css` | Implemented & Verified |

---

## 3. Selected Concept Direction & Evaluation Matrix

**Selected Concept: The Infinite Planetary Observatory** (synthesizing Living Earth + Deep Space Command + Quantum Environmental Lab).

| Dimension | Score (1–10) | Rationale |
| :--- | :---: | :--- |
| Brand Uniqueness | 9.5 | Distinct observatory coordinate grammar, terminator shaders, and material hierarchy |
| 3D Spatial Integration | 9.2 | Multi-shell GLSL planet + orthographic hemisphere focal + software-WebGL safe diorama |
| Readability & Data Clarity | 9.4 | Clinical tabular numerals, non-zero-coerced nulls, chart provenance footers, table fallbacks |
| Engineering Maintainability | 9.3 | Pure TypeScript analytics/shaders decoupled cleanly from React UI and unit-tested |

---

## 4. Curated 6-Domain Feature Catalog

| Domain | Representative Features in AETHERGRID |
| :--- | :--- |
| **A. Atmosphere & Shaders** | 6-engine adaptive `AtmosphericBackdrop`, `PlanetSurfaceShader` twilight/ocean glint, `AtmosphereShader` aurora ovals, `EnvironmentalOverlayShader` shells |
| **B. 3D Exploration & GIS** | Interactive 3D Earth (`EarthGlobe.tsx`) + 2D Equirectangular fallback (`Equirectangular2DMap`), corridor Haversine/polygon measurements, Google Maps grounding |
| **C. Scientific Analytics** | 5-axis explainable risk engine, what-if stress simulator, IPCC SSP1-2.6/2-4.5/5-8.5 radiative pathways, 8-sector wind rose, 6-pollutant peer station radar |
| **D. AI & Multi-Agent** | 19-agent NEXUS orchestration (`ORBIT`..`SYNTHESIS`) + deterministic `VERITAS` numeric/citation auditor + automated multi-step research workflows |
| **E. Intelligence & Lineage** | `ContextGraphModule` multi-hop evidence chain tracer, missing-field warnings, NASA POWER cross-validation, table view, JSON lineage manifest |
| **F. Operations & Export** | Multi-page PDF Executive Dossier generator (`jspdf`), CSV/JSON bundle & historical exporters, custom PDF studio dialog, alert rule engine |

---

## 5. Developer Ownership & Practical Exercises

### Architecture Map
- `src/types/aethergrid.ts` — Canonical TypeScript interfaces (`EnvironmentBundle`, `ObservatorySurfaceMaterial`, `CopilotReplyPayload`).
- `src/lib/` — Pure TypeScript engines (`analytics.ts`, `contextGraph.ts`, `exporters.ts`, `pdfExporter.ts`, `motion.ts`, `firebase.ts`).
- `src/components/globe/` — Three.js globe (`EarthGlobe.tsx`) and modular GLSL shader factories (`*Shader.ts`, `OrbitalSystem.ts`).
- `src/components/backgrounds/` — Adaptive atmospheric canvas (`AtmosphericBackdrop.tsx`, `cosmicEngine.ts`).
- `server/` — Express API adapters (`providers.ts`), 19-agent Gemini Copilot (`copilot.ts`), security & rate limiters (`security.ts`).

### Practical Developer Exercises
1. **Add a New Globe Overlay Shell**: Define default uniform values in `resolveEnvironmentalOverlayDefaults()` inside `src/components/globe/EnvironmentalOverlayShader.ts`, add a unit test in `src/lib/singularity.test.ts`, and toggle visibility in `EarthGlobe.tsx`.
2. **Extend Context Graph Provenance**: Add a node/edge inside `buildEnvironmentalContextGraph()` (`src/lib/contextGraph.ts`), confirm `traceContextNodeLineage()` traverses it cleanly via `npm test`, and inspect the Table View in `ContextGraphModule.tsx`.
3. **Add a Verified Copilot Tool**: Declare a `FunctionDeclaration` in `server/copilot.ts`, push extracted telemetry metrics into `telemetryNumbers` so `VERITAS` can verify numeric grounding, and register the agent specialist in `src/lib/agentRegistry.ts`.

---

## 6. 17-Category OMEGA Scorecard & Honest Verification Notes

- **Architecture, Material System, Typography, Interactive Clarity, Data Honesty, Motion Discipline, Accessibility, Security**: Verified via source inspection, automated tests (`node:test`), TypeScript compilation (`tsc --noEmit`), Vite bundle (`npm run build`), Firestore rules linting (`npm run lint:rules`), and headless Chromium multi-viewport verification (`1440×900`, `1024×768`, `390×844`).
- **External Credential Caveat**: Full end-to-end Google Sign-In/Firestore persistence and live Gemini API execution require runtime user sign-in and server `GEMINI_API_KEY` configuration in the deployment environment.
