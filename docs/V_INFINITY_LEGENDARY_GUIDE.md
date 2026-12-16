# AETHERGRID ∞ — V∞ LEGENDARY
## Planetary Intelligence Operating System: Architecture, Subsystems & Learning Guide

Welcome to the engineering and learning reference for **AETHERGRID ∞ (V∞ LEGENDARY)**. This document maps the real files, algorithms, WebGL shaders, telemetry pipelines, multi-agent registry, security controls, and hands-on developer exercises across the codebase.

---

## 1. High-Level System Architecture

AETHERGRID is built as a full-stack TypeScript web application pairing an Express backend with a React + Vite SPA frontend, Three.js WebGL planetary visualization, Firebase Firestore user persistence, and live upstream atmospheric data APIs.

### Directory Topology
- `server.ts` — Express server entry point (port `3000`), Vite middleware in dev, static `dist/` hosting in production, security headers, API caching, and proxy routes (`/api/weather-bundle`, `/api/geocode`, `/api/history`, `/api/climate-normals`, `/api/copilot`, and specialized Gemini studio routes).
- `server/` — Backend utilities including telemetry normalization, caching, retry/timeout policies, and strict origin/input/SSRF security validation (`server/security.ts`).
- `src/components/shell/` — Persistent observatory layout (`AppShell.tsx`), Global Command Palette (`Cmd/Ctrl+K`, `CommandPalette.tsx`), Station Search (`LocationSearch.tsx`), and Keyboard Shortcuts dialog (`?`).
- `src/components/backgrounds/` — Six-layer atmospheric backdrop renderer (`AtmosphericBackdrop.tsx`) driven by deterministic pure engine configuration (`cosmicEngine.ts`).
- `src/components/globe/` — Interactive 3D Earth (`EarthGlobe.tsx`) with custom GLSL shaders (`PlanetSurfaceShader.ts`, `AtmosphereShader.ts`, `CloudShader.ts`, `OrbitalPathShader.ts`), orbital rigs (`OrbitalSystem.ts`), procedural biome & coastline geometry (`earthData.ts`), and 2D equirectangular fallback (`Equirectangular2DMap.tsx`).
- `src/components/charts/` — Custom accessible SVG data visualizations (`TelemetryCharts.tsx`) plus smooth Recharts comparison curves (`RechartsTemperatureChart.tsx`).
- `src/components/modules/` — Domain workspaces: `CommandCenter.tsx`, `WeatherAndAqiViews.tsx`, `ForecastAndMLModule.tsx`, `ClimateAndCityModules.tsx`, `CopilotModule.tsx`, `ResearchWorkspaceModule.tsx`, `OperationsModules.tsx`, `MapsAndGroundingModule.tsx`, `IntelligenceSuiteModule.tsx`, `VoiceAndAudioStudio.tsx`, `CreativeMediaStudio.tsx`, and `SpatialAndWorldStudio.tsx`.
- `src/lib/` — Deterministic pure computation engine (`analytics.ts`), multi-agent orchestration registry (`agentRegistry.ts`), CSV/JSON/PDF report exporters (`exporters.ts`, `pdfExporter.ts`), motion profiles (`motion.ts`), Web Audio spatial feedback (`sound.ts`), number ticker utilities (`ticker.ts`), and Node.js unit test suites (`*.test.ts`).

---

## 2. Experience Modes, Theme Tokens & Motion Discipline

### Observatory Experience Modes (`src/lib/analytics.ts`)
Six tailored workspace modes adjust navigation chrome, backdrop calmness, density, and focus targets via `EXPERIENCE_MODES`:
1. **Command (`command`)** — Standard mission-control cockpit (`Alt+1`).
2. **Explore (`exploration`)** — Full-viewport 3D Planetary Observatory (`Alt+2`).
3. **Analyst (`analyst`)** — Compact, dense ML & timeseries layout with calmed backdrop (`Alt+3`).
4. **Research (`research`)** — Provenance, NASA cross-checks, and Geo-Stories notebook (`Alt+4`).
5. **Present (`presentation`)** — Hides navigation sidebar for briefing walkthroughs and PDF export (`Alt+5`).
6. **Focus (`focus`)** — Single-module Zen study workspace with static background.

### Visual Tokens & Surfaces (`src/index.css`)
- **Dark Space Theme** (`#03060E` canvas) and **Clinical Light Theme** (`#F1F5F9` canvas) enforce readable contrast across every chart, card, and popover.
- Custom elevation utilities (`.ag-surface`, `.ag-surface-1`, `.ag-surface-elevated`, `.ag-surface-cosmos`, `.ag-hairline`) deliberately avoid placing expensive `backdrop-filter` blur over live `<canvas>` / WebGL viewports to eliminate compositor flicker.
- Number changes inside KPI tiles animate deterministically through `TickerValue` (`src/components/ui/TickerValue.tsx` + `src/lib/ticker.ts`), automatically snapping instantly when `prefers-reduced-motion` is enabled.

---

## 3. Six-Layer Atmospheric Backdrop (`cosmicEngine.ts` + `AtmosphericBackdrop.tsx`)

The living space canvas renders behind the workspace without blocking mouse events (`pointer-events: none`), adapting smoothly to the active module, weather/AQI telemetry, graphics quality tier (`eco`, `balanced`, `high`, `ultra`), and atmospheric preset (`auto`, `cosmos`, `aurora`, `planetary`, `atmospheric`, `intelligence`, `science`, `focus`):
1. **Deep Space Backdrop**: Theme-aware celestial base gradient (`03060E`–`0B1730` in dark mode).
2. **Nebula Clouds**: Soft drifting chromatic cloud gradients modulated by module mood palettes.
3. **Aurora Curtains**: Sinusoidal curtain ribbons (`computeAuroraCurtainSample`) visible in `aurora`/`high`/`ultra` profiles.
4. **Starfield & Constellations**: Deterministic stars with scintillation and inter-star constellation links on high tiers.
5. **Horizon Atmospheric Glow**: Lower-edge Rayleigh twilight tint calibrated to live solar elevation.
6. **Graticule & Telemetry Projection**: Subtle meridian/parallel arcs (`computeLocationBackdropProjection`) anchored to the active station's latitude and longitude.

---

## 4. 3D Planetary Engine & Custom GLSL Shaders

`EarthGlobe.tsx` mounts a full Three.js WebGL scene using `ACESFilmicToneMapping`, `SRGBColorSpace` color management, 3-point astronomical solar lighting, and a clean 2D `Equirectangular2DMap` fallback when WebGL is disabled or lost.

### Key Shader & Texture Modules
- **`earthData.ts`**:
  - `subdivideCoastlinePolygon(poly, iterations, roughnessDeg)`: Deterministically refines continental outlines via corner-cutting subdivision and coastal perturbation while protecting Antarctic antimeridian seams (`±180°`).
  - `drawProceduralEarthCanvas`: Paints bathymetric depth bands, latitude-graded terrestrial biomes (polar frost, boreal taiga, temperate forest, subtropical belt, equatorial rainforest), highland cordillera shading, and subtle continental shelf rims onto a `1536x768` canvas.
  - `drawProceduralEarthMasks`: Generates matched `1024x512` roughness, elevation bump, and urban night-lights emissive masks. Ocean roughness is balanced (`~0.40`) alongside restrained `envMapIntensity` (`0.24`) so oceans remain deep blue without harsh circular glare.
- **`PlanetSurfaceShader.ts`**:
  - Injects custom GLSL into `MeshStandardMaterial` via `onBeforeCompile` (`aethergrid_planet_surface_v11000`).
  - Computes real-time astronomical solar terminator (`computeTerminatorBlend`), soft penumbra terminator shadows (`agTerminatorShadow`), warm amber twilight/limb bloom (`agTerminatorBloom`), balanced ocean solar specular (`metalness: 0.0`, high ocean roughness to prevent glare circles), and emissive city lights masked strictly to the night hemisphere.
- **`AtmosphereShader.ts`, `CloudShader.ts` & `globeOverlays.ts`**:
  - Dual inner/outer Fresnel atmospheric halos + polar aurora oval curtains (`auroraMesh`) synchronized with `solarSubpoint`.
  - Independent rotating `cloudShell` plus toggleable **Stratospheric Ozone & Aerosol Optical Depth (`Ozone/AOD`)** sphere (`drawOzoneAndAodCanvas`).
- **`OrbitalSystem.ts` & `OrbitalPathShader.ts`**:
  - Equatorial and polar satellite orbit rings, rotating telemetry sweep ring (`scanRing`), animated jet-stream wind particle streams (`windStreams`), toggleable **3D Particulate Density** aerosol cloud (`particulateCloud`), **Tropospheric Pressure Fronts & Wind Vectors** (`frontVectorGroup`), and glowing pulse arcs between the selected monitoring hub and global peer cities.

---

## 5. Telemetry Ingestion, Analytics & Honest Error States

- **Weather & Air Quality**: Queried via `/api/weather-bundle` and `/api/history` from Open-Meteo Forecast, Air Quality, and ERA5 Archive endpoints. Missing upstream fields stay strictly `null` (`'—'` or `'Unavailable'` in UI—never silently zeroed).
- **Explainable Multi-Hazard Risk (`computeExplainableRisk`)**: Derives 5 bounded `0–100` indices (Thermal Heat, Cold Stress, Precipitation & Runoff, Wind Hazard, Air Quality) with explicit equations, input lists, uncertainty notes, and decision-support disclaimers.
- **Environmental Fingerprint (`computeEnvironmentalFingerprint`) & Multi-Station Pollutant Radar (`normalizePollutantComparisonAxes`)**: Normalizes both 5-axis local telemetry signatures and 6-pollutant cross-station profiles (`PM2.5`, `PM10`, `NO₂`, `SO₂`, `CO`, `O₃`) inside `AirQualityModule` and `CityIntelligenceModule`.
- **GHG Trajectory Simulator (`simulateGhgTemperatureAnomalies`)**: Models 2025–2100 latitude-weighted temperature anomalies across `SSP1-2.6`, `SSP2-4.5`, and `SSP5-8.5` pathways inside `ClimateHistoryModule` alongside high-resolution SVG/CSV chart export (`DualLineChart`).
- **Acoustic & Weather-Reactive Soundscape (`estimateUrbanAcousticProfile`, `ambientSoundscape`)**: Combines an honest aerodynamic/precipitation dBA proxy + opt-in live hardware mic `AnalyserNode` meter in `CommandCenter`, paired with an opt-in continuous Web Audio weather bed in `AppShell`.
- **ML & Statistical Tools (`src/lib/analytics.ts`)**: Rolling Z-score anomaly detection (`detectRollingAnomalies`), ordinary least squares linear trend fitting (`fitLinearTrendOLS`), Pearson correlation (`pearsonCorrelation`), forecast MAE/RMSE/MAPE evaluation (`evaluateForecastAccuracy`), and unit-aware `computeChartBounds` (ensuring non-negative indices like Rain `%` or AQI never plot negative axis ticks).
- **Bundle Exports (`exporters.ts`, `pdfExporter.ts`)**: Generates downloadable CSV, structured JSON, high-resolution SVG time-series charts, and multi-section executive PDF risk dossiers directly from the current station bundle and historical window.

---

## 6. Multi-Agent Intelligence Architecture (`agentRegistry.ts`)

`AGENT_REGISTRY` coordinates **14 specialist logical personas** led by **NEXUS** (Mission Orchestrator) and verified by **VERITAS** (`verifyCopilotGrounding`):
- Atmospheric & Forecast Specialists: `ATMOS`, `AERIS`, `CHRONOS`, `PREDICT`, `INSIGHT`
- Operations & Spatial Leads: `SENTINEL`, `ORBIT`, `TERRAIN`, `VIGIL`, `STRATUM`
- Interface & Output Curators: `LUMINA`, `SCRIBE`

When server-side Gemini API credentials are absent or declined, `/api/copilot` and studio routes return honest structured errors rather than fabricated AI outputs, while deterministic analytics, Open-Meteo tool grounding, 3D exploration, and exports remain 100% functional.

---

## 7. Security, Privacy & Verification Checklist

- **Server Hardening (`server/security.ts`)**: Helmet-compatible CSP/HSTS/XSS headers, express rate limiting, origin checking, input sanitization, and zero raw API keys in client code.
- **Firestore Security (`firestore.rules`)**: Validated statically with `npm run lint:rules` to protect user-owned saved locations, alert rules, and research notes.
- **Automated Test Commands**:
  - Core & V6000–V10000 unit tests: `npm test`
  - Game simulation logic tests: `npx tsx --test src/game/*.test.ts`
  - Firestore rules syntax/lint check: `npm run lint:rules`
  - Production type-check & bundle build: `npm run build`

---

## 8. Hands-On Developer Learning Exercises

Try these small, safe exercises to deepen your mastery of the AETHERGRID codebase:

1. **Customize a Planet Biome Gradient (`src/components/globe/earthData.ts`)**:
   - Locate `biomeGrad` inside `drawProceduralEarthCanvas`. Adjust the subtropical belt stop (`0.42`) or Arctic frost color (`0.0`), reload the app, and toggle `Terrain` vs `Night` in **Planetary Explorer** to observe how the diffuse albedo interacts with `PlanetSurfaceShader.ts`.
2. **Add a Deterministic Unit Test for Chart Scaling (`src/lib/analytics.ts` & `src/lib/v10000.test.ts`)**:
   - Inspect `computeChartBounds` in `src/lib/analytics.ts`. Add a test case for an irregular wind-speed array with intermittent `null` gaps (`[null, 12, 48, null]`) and run `npm test` to verify `lo >= 0` and clean upper headroom.
3. **Create a Custom Scene Director Preset (`src/components/globe/sceneDirector.ts`)**:
   - Add a 5th preset targeting high-latitude aurora & wind streams (`showAurora: true`, `showWindStreams: true`, `layer: 'night'`), wire its button label cleanly, and verify camera framing across desktop and mobile viewports.
4. **Trace a Telemetry Bundle to PDF Export (`src/lib/pdfExporter.ts`)**:
   - Read how `exportExecutiveAssessmentPdf` converts `bundle.risk.dimensions` and hourly metrics into formatted PDF pages without external browser popups, then trigger **Export PDF** from the **Command Center** hero strip.
