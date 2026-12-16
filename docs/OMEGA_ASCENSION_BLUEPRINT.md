# AETHERGRID ∞ — OMEGA ASCENSION Blueprint & Architectural Specification

**Product:** AETHERGRID  
**Category:** AI-Powered Planetary & Urban Environmental Intelligence Platform  
**Vision:** *Understand Our Planet. Anticipate Change. Engineer a Better Future.*  
**Architecture Standard:** Four-Team Coordinated Delivery • Zero Telemetry Fabrication • Centralized Design Tokens • Explainable Analytics • Accessible Spatial & Time-Series Visualization

---

## 1. Existing Project Inspection & Honest Baseline Audit (Phase 0)

### What Already Works Well
- **Full-Stack Gateway (`server.ts`, `server/providers.ts`, `server/security.ts`)**: Express server running on port 3000 with Vite SPA middleware in development, static `dist/` hosting in production, 5-minute TTL cache, 8s upstream `AbortSignal` timeouts, coordinate validation (`parseLocationQuery`), sliding-window rate limiting (`copilotLimiter`, `analyticsLimiter`), and health/cache telemetry (`GET /api/health`).
- **Live Key-Free Environmental Telemetry (`server/providers.ts`)**: Real-time weather, hourly/10-day forecast, US EPA AQI + 6 pollutants, ERA5 historical daily archive, global geocoding (`Open-Meteo`), and optional satellite solar irradiance cross-validation (`NASA POWER`). Missing readings remain `null` (`—` / `Unavailable`), never coerced to `0`.
- **Explainable Analytical Engine (`src/lib/analytics.ts`)**: Deterministic 5-dimension risk scoring, hypothetical what-if scenario simulation (`runHypotheticalRiskScenario`), rolling z-score anomalies, OLS linear regression, Pearson `r` correlation, 7-day holdout MAE/RMSE/MAPE evaluation, solar subpoint astronomy, geodesic distance, spherical polygon area (`km²`), and DD/DMS formatting.
- **Interactive 3D Planetary Twin (`src/components/globe/EarthGlobe.tsx`)**: Three.js WebGL sphere with Fresnel atmosphere shaders (`AtmosphereShader.ts`), orbital satellite & connection arcs (`OrbitalSystem.ts`), real UTC solar terminator alignment, raycasted station markers, software-WebGL pacing (`afterDraw`), and 2D equirectangular fallback.
- **Grounded Multi-Agent AI (`server/copilot.ts`, `src/components/modules/CopilotModule.tsx`)**: Server-side `@google/genai` integration (`GEMINI_API_KEY` isolated from browser), 10 specialist routing profiles (`NEXUS` → `ORBIT`/`ATMOS`/`AERIS`/`ATLAS`/`CHRONOS`/`PREDICT`/`SENTINEL`/`INSIGHT` → `VERITAS`), 4 live tool calls, and `VERITAS` post-response grounding audit.
- **Security & Persistence (`firestore.rules`, `src/lib/firebase.ts`)**: Owner-isolated Firestore rules checked with `@firebase/eslint-plugin-security-rules`, paired with signed-out `localStorage` fallback.

### Weaknesses & Gaps Targeted by OMEGA ASCENSION
1. **2D Map Keyboard & Screen-Reader Accessibility (`EarthGlobe.tsx`)**: SVG station markers in `Equirectangular2DMap` lacked `role="button"`, `tabIndex={0}`, `aria-label`, and `Enter`/`Space` keyboard handlers, plus the 3D/2D viewport could expose clearer semantic layer color-scale legends.
2. **Chart Tabular Accessibility (`TelemetryCharts.tsx`)**: Time-series charts supported SVG crosshair hover, zoom presets, CSV export, and fullscreen expansion, but lacked an inline collapsible data-table toggle for screen-reader and spreadsheet inspection.
3. **Atmospheric Studio Depth (`WeatherAndAqiViews.tsx`)**: `AirQualityModule` surfaced individual pollutant cards without a unified side-by-side pollutant concentration chart or visual US EPA AQI breakpoint spectrum; `LiveWeatherModule` could integrate astronomical sunrise/sunset daylight telemetry alongside its wind vector dial.
4. **Navigation Memory (`LocationSearch.tsx`, `CommandPalette.tsx`)**: Analysts switching back and forth between cities lacked an automatic "Recently Viewed Locations" quick-recall list persisted locally.
5. **Centralized Design System Token Discipline (`src/index.css`)**: Spacing/motion curves and categorical chart/AQI semantic tokens could be formally unified into CSS custom properties and documentation.
6. **Developer Ownership Exercises (`docs/LEARNING_GUIDE.md`)**: Needed direct alignment with all 10 OMEGA practical engineering exercises covering layout, animated backgrounds, 3D scene modification, metrics, APIs, components, charts, debugging, validation, and testing.

---

## 2. Five Creative Visual Concept Evaluation (§34)

| Concept | Core Identity | Usability & Accessibility | Distinction & Performance | Decision |
| --- | --- | --- | --- | --- |
| **01. Deep-Space Planetary Observatory** | Deep obsidian canvas (`#04070e`) + clinical light mode (`#f4f7fb`), cyan/teal calibrated phosphor accents, astronomical spatial backdrop | High contrast (`4.5:1+`), clear tabular metrics, calm non-distracting motion | Strong domain fit for Earth-observation telemetry; zero GPU overhead | **Selected Primary Base** |
| **02. High-Contrast Scientific Broadsheet** | Editorial serif headlines over paper-white surfaces with hairline grids | Excellent print readability, weaker atmospheric depth for 3D Earth | Less natural fit for night/solar-terminator orbital visualization | Adopted typography/tabular discipline only |
| **03. Orbital HUD Cockpit** | Heavy neon borders, scanlines, pulse indicators, dense corner widgets | High risk of visual clutter, poor WCAG contrast, distracting animations | Feels clichéd / synthetic rather than trustworthy science | **Rejected** |
| **04. Atmospheric Aurora Research Lab** | Context-reactive multi-layered ambient starfield, aurora gradients, topographic contours modulated per active analysis module | Zero interference with charts or tables; instant CSS/Canvas compositing | Creates atmospheric identity that adapts cleanly from weather to AI lab | **Selected Atmospheric Layer** |
| **05. Urban Resilience Digital Twin** | Light gray CAD/GIS civic maps paired with flat pastel zoning badges | Clear municipal feel, less evocative of planetary/atmospheric scale | Moderate distinctiveness | Applied to Risk & City benchmarking lenses |

**Selected Direction**: **Deep-Space Planetary Observatory & Atmospheric Research Lab (Concept 01 + 04 Synthesis)** — crisp hairline cards, `Plus Jakarta Sans` + `DM Sans` + `JetBrains Mono` (`tabular-nums`), dark & clinical-light dual-theme polarity, and a restrained 4-layer reactive observatory backdrop.

---

## 3. Four-Team Execution Blueprint (§28)

1. **Team 01 — Product Strategy & Architecture Planner**: Audited codebase capabilities/gaps, maintained Requirements Traceability Register (`AG-01` through `AG-10`), preserved verified Open-Meteo/NASA POWER telemetry boundaries, and sequenced non-destructive rollout phases.
2. **Team 02 — Creative Direction, 3D & UI/UX Designer**: Formalized design tokens in `src/index.css`, verified 4-layer context-reactive `AtmosphericBackdrop`, designed 2D map keyboard markers & spatial layer legends, US EPA AQI visual breakpoint bar, and tabular chart inspection toggles.
3. **Team 03 — Full-Stack & AI Implementation Builder**: Implemented deterministic helpers + `node:test` specs (`src/lib/analytics.ts`), enhanced `EarthGlobe.tsx`, `TelemetryCharts.tsx`, `WeatherAndAqiViews.tsx`, `LocationSearch.tsx`, `CommandPalette.tsx`, and `App.tsx`, keeping `GEMINI_API_KEY` strictly server-side.
4. **Team 04 — QA, Performance & Verification Tester**: Executes unit tests (`npm test`), Firestore rules ESLint (`npm run lint:rules`), TypeScript/Vite build checks (`npm run lint`, `npm run build`), HTTP API probes (`curl`), and headless Chromium browser inspection via `playwright-cli` at desktop (`1440×900`) and mobile (`390×844`).

---

## 4. Requirements Traceability Register (OMEGA ASCENSION)

| ID | OMEGA § Reference | Scope & Enhancement | Files Modified | Verification Method |
| --- | --- | --- | --- | --- |
| `OM-01` | §01, §28, §34 | Project audit, 5-concept matrix, 4-team blueprint | `docs/OMEGA_ASCENSION_BLUEPRINT.md` | Document review |
| `OM-02` | §02, §05 | Centralized semantic CSS tokens (`--ag-*` colors, curves, radii, chart ramps) | `src/index.css` | CSS/Vite build + light/dark UI inspection |
| `OM-03` | §03, §21 | 4-Layer Observatory Backdrop reactive across all modules & graphics modes | `src/components/backgrounds/AtmosphericBackdrop.tsx` | Desktop/Mobile visual inspection |
| `OM-04` | §04, §06, §25 | Keyboard-accessible 2D SVG map pins + explicit spatial layer color-scale legends | `src/components/globe/EarthGlobe.tsx` | Keyboard navigation & Playwright verification |
| `OM-05` | §07, §24 | Inline accessible CSV/data-table toggle on `DualLineChart` time-series charts | `src/components/charts/TelemetryCharts.tsx` | Playwright toggle check |
| `OM-06` | §08, §09 | Weather Studio Sunrise/Sunset daylight context + AQI 6-pollutant bar comparison & US EPA spectrum bar | `src/components/modules/WeatherAndAqiViews.tsx`, `src/lib/analytics.ts` | Unit tests + Playwright inspection |
| `OM-07` | §16 | Recently viewed locations persistence (`localStorage`) in Search & Command Palette | `src/lib/analytics.ts`, `src/App.tsx`, `src/components/shell/LocationSearch.tsx`, `CommandPalette.tsx`, `AppShell.tsx` | Unit test + interactive UI search check |
| `OM-08` | §31, §32 | All 10 Developer Ownership learning exercises + final quality gate report | `docs/LEARNING_GUIDE.md`, `README.md`, `docs/INTERVIEW_AND_DEMO.md` | Exercise trace & final verification |

---

## 5. Phased Implementation Plan (§29)
- **Phase 1**: Inspection + Blueprint (`docs/OMEGA_ASCENSION_BLUEPRINT.md`)
- **Phase 2**: Design Tokens & 4-Layer Atmospheric Background (`src/index.css`, `AtmosphericBackdrop.tsx`)
- **Phase 3**: Pure Analytics Helpers + Unit Tests (`src/lib/analytics.ts`, `src/lib/analytics.test.ts`)
- **Phase 4**: Accessible Map & Chart Engine (`EarthGlobe.tsx`, `TelemetryCharts.tsx`)
- **Phase 5**: Weather/AQI Studio Upgrades & Recent Locations Memory (`WeatherAndAqiViews.tsx`, `LocationSearch.tsx`, `CommandPalette.tsx`, `AppShell.tsx`, `App.tsx`)
- **Phase 6**: Documentation & 10 Ownership Exercises (`docs/LEARNING_GUIDE.md`, `README.md`, `docs/INTERVIEW_AND_DEMO.md`)
- **Phase 7**: Automated Verification (`npm test`, `npm run lint:rules`, `compile_applet`, `lint_applet`, `restart_dev_server`, `curl` API checks, headless Chromium `playwright-cli`)
- **Phase 8**: Final 20-Point Delivery & Readiness Assessment
