# AETHERGRID V1000 — Product Strategy, Competitor Analysis & Requirements Traceability Register

**Platform Vision:** *Understand Our Planet. Anticipate Change. Engineer a Better Future.*  
**Architecture Standard:** Verified Environmental Telemetry • Explainable Analytics • Grounded Multi-Agent AI • Spatial Visualization • Honest Uncertainty Disclosure

---

## 1. Baseline Architecture Audit

### Verified Core Strengths
- **Full-Stack Gateway (`server.ts`, `server/providers.ts`, `server/security.ts`)**: Express backend serving Vite SPA in dev and `dist/` in prod on port 3000 with 5-minute TTL caching, 8s upstream fetch timeouts + single retry, coordinate boundary validation (`[-90, 90]`, `[-180, 180]`), CSV formula neutralization, and sliding-window rate limiters.
- **Zero-Fabrication Telemetry Policy**: Live weather, air quality (US EPA AQI + 6 pollutants), 10-day forecast, and ERA5 historical archive are retrieved strictly from Open-Meteo APIs; missing sensors stay `null` (`—` / `Unavailable`), never coerced to `0`.
- **Explainable Analytical Engine (`src/lib/analytics.ts`)**: Deterministic 5-dimension risk scoring, rolling 7-day z-score anomalies, OLS linear regression, Pearson `r`, 7-day holdout `MAE/RMSE/MAPE`, astronomical solar subpoint (`computeSolarSubpoint`), and hypothetical scenario deltas (`runHypotheticalRiskScenario`).
- **3D Planetary Twin (`src/components/globe/EarthGlobe.tsx`)**: Interactive Three.js WebGL Earth with Fresnel atmosphere shaders, procedural PBR masks, orbital telemetry satellite, raycasted monitoring markers, adaptive SwiftShader pacing, and an interactive 2D SVG map fallback.
- **Security & Persistence (`firestore.rules`, `src/lib/firebase.ts`)**: Server-side `@google/genai` isolation plus owner-scoped Firebase Auth + Firestore rules audited via `@firebase/eslint-plugin-security-rules`.

### V1000 Upgrade Opportunities Identified
1. **Multi-Agent Orchestration & Evidence Verification**: Expand the single-prompt AI Copilot into specialized routed agent roles (`ORBIT`, `ATMOS`, `AERIS`, `ATLAS`, `CHRONOS`, `PREDICT`, `SENTINEL`, `INSIGHT`, `VERITAS`, `NEXUS`) with additional risk/completeness tools and deterministic `VERITAS` citation & claim verification.
2. **Spatial Area Measurement & Coordinate Precision**: Add multi-waypoint distance, spherical polygon area calculation (`km²`), DD/DMS formatting, and Geographic Story composition linking pinned stations to live telemetry snapshots.
3. **Calibrated Visual Profiles & Role Presets**: Standardize visual performance settings to **ULTRA**, **HIGH**, **BALANCED**, and **ECO** (`prefers-reduced-motion` aware) and add user role presets (**Researcher**, **Climate Scientist**, **Urban Planner**, **Operations**).
4. **Scientific Chart Depth**: Add range/zoom inspection inside time-series charts, a real **Scatter / Regression Correlation Plot**, **Frequency Histogram** distribution, and **7-Day Holdout Actual-vs-Predicted** comparison ribbon.
5. **Cross-Provider Research Validation & Workspace**: Integrate a key-free NASA POWER solar/meteorology cross-check endpoint (`/api/research/datasets`) alongside a dedicated **Research & Geo-Stories** module for provenance inspection, field notebooks, and saved comparison/Copilot sessions.

---

## 2. Ecosystem & Competitor Benchmark

| Platform | Core Strength | Limitation AETHERGRID Addresses |
| --- | --- | --- |
| **Google Earth Engine** | Petabyte-scale planetary geospatial scripting & satellite rasters | Steep coding barrier; not an integrated real-time urban weather/AQI + conversational decision workspace |
| **NASA Earthdata / POWER** | Authoritative satellite observations & agro-climatology archives | Fragmented catalogs/formats requiring domain tooling to correlate with live urban air quality |
| **Copernicus (ECMWF/CAMS)** | Gold-standard ERA5 reanalysis & atmospheric composition models | Raw NetCDF/GRIB scientific portals lack instant city-level UX & explainable consumer risk indices |
| **Esri ArcGIS** | Enterprise GIS mapping & spatial asset governance | Heavy licensing & complexity; lacks lightweight open-data environmental risk & Gemini reasoning |
| **Windy** | High-frame-rate wind/pressure animations & NWP model switching | Forecast-centric; minimal statistical ML validation, explainable composite risk, or research notebooks |
| **IQAir / OpenAQ** | Real-time PM2.5 station networks & consumer AQI rankings | Focused on air quality alone without meteorological trend modeling, scenario sandboxes, or geospatial storytelling |
| **Tomorrow.io / Open-Meteo** | Clean developer weather APIs & operational alerting | Pure API/weather-ops platforms without interactive 3D digital-twin exploration or grounded multi-agent AI briefings |

### AETHERGRID Differentiation
1. **Unified Observation → Analytics → Action Loop**: Combines open live telemetry, historical reanalysis, statistical ML validation, and threshold alerts in one interface.
2. **Explainable-First Risk & Scenarios**: Every composite score publishes exact input values, formula weights, uncertainty bounds, and disclaimers—plus a non-destructive hypothetical stress-test sandbox.
3. **Veritas-Audited Multi-Agent AI**: Specialist agent routing runs server-side over verified tool calls and runs a post-generation deterministic verification pass (`VERITAS`) rather than trusting unverified LLM prose.
4. **Full Graceful Degradation**: Software-WebGL fallback (`2D Map`), `GEMINI_API_KEY` graceful error surfacing, NASA POWER optional cross-check fallback, and signed-out `localStorage` continuity alongside Firebase Firestore cloud sync.

---

## 3. Five Original Product Concepts Implemented in V1000

1. **Veritas Grounding Auditor (`VERITAS`)**: A deterministic backend check paired with Gemini tool calls that verifies source citation presence, cross-checks cited metrics against actual fetched Open-Meteo/ERA5 numbers, and flags unverified claims transparently.
2. **Spherical Multi-Waypoint Area & Great-Circle Tool**: Inside the 3D Planetary Explorer, analysts can toggle Measurement Mode, click any sequence of global monitoring nodes or coordinates, and compute total geodesic distance (`km`) plus enclosed spherical polygon area (`km²`) via Girard's spherical excess theorem.
3. **Interactive Geographic Storytelling Studio**: Inside the new **Research & Geo-Stories** workspace, users assemble structured geospatial narratives linking verified location snapshots, DD/DMS coordinates, risk dimensions, and personal field annotations—exportable as clean Markdown dossiers or JSON packages.
4. **Role-Calibrated Briefing Lenses**: Switching between **Researcher**, **Climate Scientist**, **Urban Planner**, and **Operations** re-orients Command Center focus highlights, Copilot system context, and quick-action prompts without hiding underlying raw measurements.
5. **Cross-Provider Solar & Data Provenance Pipeline Inspector**: Combines Open-Meteo weather/AQ telemetry with optional NASA POWER daily irradiance/temperature cross-validation and an explicit step-by-step provenance ledger (`retrievedAt`, `observationTime`, `completenessPct`, `units`, `limitations`).

---

## 4. Requirements Traceability Register

| Req ID | Domain | Requirement Summary | Target File(s) | Verification | Status |
| --- | --- | --- | --- | --- | --- |
| `AG-01` | A. Planetary | Interactive 3D Earth with Fresnel atmosphere, solar terminator, raycasted cities, 2D SVG fallback | `src/components/globe/EarthGlobe.tsx`, `AtmosphereShader.ts` | Live Playwright check + math tests | Implemented |
| `AG-02` | D. Geospatial | Multi-waypoint geodesic distance, spherical polygon area (`km²`), DD/DMS converter | `src/lib/analytics.ts`, `EarthGlobe.tsx` | `analytics.test.ts` + Browser UI check | Implemented in V1000 |
| `AG-03` | B/C. Atmos & AQ | Live Open-Meteo weather + US EPA AQI (6 pollutants), zero fake `0` for `null` sensors | `server/providers.ts`, `WeatherAndAqiViews.tsx` | `curl /api/environment/bundle` + tests | Implemented |
| `AG-04` | E. Historical | ERA5 historical time-series, rainy day counts, seasonal note preventing climate-normal confusion | `server/providers.ts`, `ClimateAndCityModules.tsx` | API check + UI check | Implemented |
| `AG-05` | F. Predictive/ML | Rolling z-score anomalies, OLS trend, Pearson `r`, 7-day holdout MAE/RMSE/MAPE, scatter & histogram | `src/lib/analytics.ts`, `TelemetryCharts.tsx`, `ForecastAndMLModule.tsx` | `analytics.test.ts` + UI check | Upgraded in V1000 |
| `AG-06` | G. Multi-Agent AI | Deterministic routing across 10 agents (`ORBIT`..`NEXUS`), 4 grounded tools, `VERITAS` check, cloud threads | `server/copilot.ts`, `CopilotModule.tsx`, `src/lib/firebase.ts` | Unit tests + Playwright Copilot check | Upgraded in V1000 |
| `AG-07` | H. Digital Twin | 5-dimension explainable risk index + hypothetical scenario deltas isolated from observed telemetry | `src/lib/analytics.ts`, `WeatherAndAqiViews.tsx` | `analytics.test.ts` + UI check | Implemented |
| `AG-08` | I. Research | Provenance ledger, NASA POWER cross-check route, Research Notes & Geo-Stories builder | `server.ts`, `providers.ts`, `ResearchWorkspaceModule.tsx` | Unit test + Browser UI check | Implemented in V1000 |
| `AG-09` | J. Enterprise/Trust | 4 Graphics profiles (`ULTRA`/`HIGH`/`BALANCED`/`ECO`), role presets, Firestore rules lint, rate limits | `server/security.ts`, `firestore.rules`, `OperationsModules.tsx` | `npm test`, `npm run lint:rules`, Playwright | Upgraded in V1000 |

---

## 5. Technical & Operational Risk Register

| Risk | Likelihood | Impact | Mitigation in AETHERGRID |
| --- | --- | --- | --- |
| Upstream API timeout / outage (Open-Meteo or NASA POWER) | Medium | High | 8s `AbortSignal` timeout, 1 retry (350ms), 5-min server cache, explicit `isFallback`/`unavailable` disclosure (`isFallback: true`) |
| LLM hallucination or prompt injection in Copilot | Medium | High | Untrusted `<untrusted_user_question>` delimiter, tool-only lookups, `VERITAS` post-check comparing response against cited sources/telemetry |
| Secret exposure (`GEMINI_API_KEY`) | Low | Critical | Server-only `process.env.GEMINI_API_KEY` read inside `server/copilot.ts`; never referenced in `src/` client bundle |
| Software WebGL frame stall on low-end GPUs / CI headless browsers | High | Medium | Renderer detection, MSAA/shadow disable on SwiftShader, on-demand `requestRender`, 2D SVG map toggle, `ECO` graphics profile |
| Firestore unauthorized read/write or schema drift | Low | Critical | `firestore.rules` owner-scoped UID checks + `hasOnly` field validation linted via `@firebase/eslint-plugin-security-rules` |
