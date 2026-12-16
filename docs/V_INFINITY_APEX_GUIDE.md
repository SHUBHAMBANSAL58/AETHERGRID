# AETHERGRID V∞ APEX — Engineering Architecture & Developer Ownership Guide

This handbook documents the live AETHERGRID codebase as verified on disk, enabling full developer ownership, safe extension, and grounded operation.

---

## 1. System Architecture & Runtime Stack

| Layer | Technology & Role | Primary Files |
|---|---|---|
| Frontend SPA | React 19, TypeScript, Tailwind CSS v4 (`@custom-variant dark`), Motion (`motion/react`), Lucide | `src/App.tsx`, `src/index.css`, `src/components/shell/AppShell.tsx` |
| 3D Planetary Engine | Three.js `0.187.0` with custom GLSL shaders, procedural Earth textures, orbital overlays, 2D Equirectangular fallback | `src/components/globe/EarthGlobe.tsx`, `PlanetSurfaceShader.ts`, `CloudShader.ts`, `AtmosphereShader.ts`, `OrbitalSystem.ts`, `sceneDirector.ts` |
| Cosmic Background Engine | Dual-canvas multi-layer atmospheric field (8 curated presets, 4 quality tiers) | `src/components/backgrounds/AtmosphericBackdrop.tsx`, `src/components/backgrounds/cosmicEngine.ts` |
| Telemetry & Analytics | Pure deterministic risk, AQI, GHG trajectory, radar normalization, acoustic estimation, provider health, chart bounds | `src/lib/analytics.ts`, `src/lib/exporters.ts`, `src/lib/pdfAssessmentData.ts`, `src/lib/pdfExporter.ts` |
| Multi-Agent AI Orchestration | 14 specialist agents (`NEXUS`..`VERITAS`), 5 automated workflows, deterministic citation verifier, AbortController cancellation | `src/lib/agentRegistry.ts`, `src/components/modules/CopilotModule.tsx`, `server/copilot.ts` |
| Full-Stack Server | Express (`server.ts`) mounting Vite dev middleware + `/api/*` proxies + WebSocket live audio relay | `server.ts`, `server/providers.ts`, `server/aiStudios.ts`, `server/liveWs.ts`, `server/security.ts` |
| Cloud Persistence & Auth | Firebase Auth + Cloud Firestore with strict user-owned rules | `src/lib/firebase.ts`, `firebase-blueprint.json`, `firestore.rules` |

---

## 2. Frontend Design Tokens & Surface Hierarchy

AETHERGRID uses a dual-theme semantic surface system defined in `src/index.css`:

- Dark mode activates when `<html class="dark">` is present (Obsidian Navy `#03060D` background, Slate `#E2E8F0` / `#F8FAFC` foregrounds).
- Light mode removes `.dark` (Clinical Observatory Alabaster `#F4F7FB` background, Slate `#0F172A` foregrounds).
- Surface tiers (`.ag-surface-0` through `.ag-surface-6`, `.ag-surface-cosmos`, `.ag-hairline`) separate background canvas, cards, and elevated dialogs without backdrop-blur clutter over WebGL/canvas layers.
- Numeric discipline: all telemetry metrics apply `font-mono tabular-nums` and preserve unavailable upstream values as `null` rendered cleanly as `—` or `Unavailable` (never coerced to `0`).

---

## 3. 3D Earth Superengine & Shader Architecture

1. **Terrain & Biome Albedo + Masks (`src/components/globe/earthData.ts`)**:
   - Subdivided continent/island polygons (`subdivideCoastlinePolygon`), procedural topography, and bathymetry are rasterized to high-resolution equirectangular `<canvas>` textures (`earthCanvas`, `roughnessTex`, `bumpTex`, `nightTex`).
2. **Planet Surface Shader (`src/components/globe/PlanetSurfaceShader.ts`)**:
   - Extends `THREE.MeshStandardMaterial` via `onBeforeCompile` with astronomical `uSunDir` uniform (`computeSolarSubpoint(solarDate)`), soft solar terminator penumbra transition, matte ocean specular suppression (`roughness > 0.72`), day-night city light emissive masking, and mode-sensitive atmospheric tinting (`terrain`, `weather`, `aqi`, `night`).
3. **Cloud Shell & Rayleigh/Mie Limb (`CloudShader.ts`, `AtmosphereShader.ts`)**:
   - Terminator-aware cloud layer plus dual-shell Fresnel/Rayleigh atmospheric scattering and latitude-banded polar aurora ovals.
4. **Orbital System & Scientific Overlays (`OrbitalSystem.ts`, `globeOverlays.ts`)**:
   - Toggleable **Thermal Anomalies** (VIIRS-style hotspots), **Wildfire Smoke Dispersion**, **Stratospheric Ozone Column & Aerosol Optical Depth (AOD)**, **3D Suspended Particulates**, **Tropospheric Fronts & Stratospheric Wind Vectors**, **Geographic Graticule**, and **Satellite Telemetry Arcs**.
5. **Software-WebGL Safety**:
   - `detectSoftwareWebGL()` routes SwiftShader/headless renderers to capped pixel ratio `1`, on-demand `requestRender()`, and `afterDraw()` fence-sync pacing; `Equirectangular2DMap.tsx` provides an automatic/toggleable 2D geographic projection fallback.

---

## 4. Backend API Proxy, Rate Limiting & Data Classification

Every module distinguishes clearly between truth tiers:
- **Live Observations & Forecasts**: Open-Meteo Forecast (`/v1/forecast`), Air Quality (`/v1/air-quality`), and Geocoding via `/api/environment/bundle` and `/api/geocode`.
- **Historical & Satellite Cross-Validation**: Open-Meteo ERA5 Historical Archive (`/api/history`, `/api/ml/analyze`) and NASA Langley POWER (`/api/research/datasets`).
- **Statistical / ML Models**: OLS linear slope, rolling z-score (`|z| >= 1.8`), 7-day holdout MAE/RMSE/MAPE, and Pearson correlation in `server/providers.ts` & `src/lib/analytics.ts`.
- **Hypothetical Simulations**: What-If Risk Sandbox and GHG 2025–2100 SSP1-2.6 / SSP2-4.5 / SSP5-8.5 trajectory simulator (`simulateGhgTemperatureAnomalies`).
- **Security Controls (`server/security.ts`)**: Coordinate clamping (`parseLocationQuery`), prompt length sanitization (`sanitizeUserPrompt`), sliding-window rate limits (`createSlidingWindowLimiter`), security headers, and zero server-key exposure to client bundles.

---

## 5. Developer Ownership Mode — 12 Practical Tutorials

### 1. Add a New Application Module
1. Add a literal ID to `ModuleId` in `src/types/aethergrid.ts`.
2. Register the navigation entry (`id`, `label`, `icon`) inside `NAV_GROUPS` in `src/components/shell/AppShell.tsx` and optionally inside `EXPERIENCE_MODES` in `src/lib/analytics.ts`.
3. Create the React module component under `src/components/modules/` using `SectionHeader`, `Panel`, `MetricTile`, and `AttributionLine` from `src/components/ui/Primitives.tsx`.
4. Mount the lazy or direct route branch in `src/App.tsx` and add keyboard/palette visibility if applicable.

### 2. Add a New 3D Globe Data Layer
1. Add a pure canvas generator or vertex builder in `src/lib/globeOverlays.ts` (keeping pure seed/normalization math unit-testable in `src/lib/globeOverlays.test.ts`).
2. Construct the `THREE.Mesh` or `THREE.Points` object in `src/components/globe/EarthGlobe.tsx` (or `OrbitalSystem.ts`), attach `transparent: true`, `depthWrite: false`, and dispose geometry/material/texture inside the `useEffect` cleanup.
3. Wire a boolean toggle state, ref (`useRef`), dock button with `aria-pressed`, and legend entry in `EarthGlobe.tsx`.

### 3. Customize or Extend a Three.js GLSL Shader Uniform
1. Open `src/components/globe/PlanetSurfaceShader.ts` (or `AtmosphereShader.ts` / `CloudShader.ts`).
2. Declare the uniform in the material's `uniforms` object and inside the GLSL header injected via `onBeforeCompile`.
3. Return a setter helper (for example `setSunDirection` or `setAtmosphereIntensity`) from the shader factory and invoke it from `sceneRefs.current` in `EarthGlobe.tsx` followed by `requestRender()`.

### 4. Add a New Environmental Visualization Chart
1. Place pure bounding/binning math in `src/lib/analytics.ts` and test it in `src/lib/analytics.test.ts` (preserve `null` gaps cleanly; never coerce missing sensor points to `0`).
2. Add or reuse a responsive SVG/Recharts component in `src/components/charts/TelemetryCharts.tsx` (providing `DualLineChart` `meta={{ location, period, unit, source, limitation }}`, CSV/SVG export, and accessible `role="img"` / data table toggle).

### 5. Connect a New Environmental Data API Endpoint
1. Register a provider status tracker and cached fetcher inside `server/providers.ts` using `Promise.allSettled` / `AbortController` timeouts so partial upstream outages degrade gracefully.
2. Expose the route in `server.ts` wrapped with `analyticsLimiter.middleware` and `parseLocationQuery`.
3. Add a TypeScript response interface in `src/types/aethergrid.ts` and consume it in the relevant module with explicit `LoadingSkeleton` + `ErrorBanner` states.

### 6. Add a New Statistical or ML Diagnostic
1. Write deterministic math (e.g., rolling quantile, Spearman correlation, anomaly detector) as a pure function in `src/lib/analytics.ts` or `server/providers.ts`.
2. Add edge-case unit tests in `src/lib/analytics.test.ts` (`null` handling, small sample sizes, flat series).
3. Include results in `/api/ml/analyze` and render with explicit model version, sample count `n`, and methodological limitations in `src/components/modules/ForecastAndMLModule.tsx`.

### 7. Add an AI Agent Specialty or Server Tool
1. Define the new agent profile (`codename`, `role`, `specialty`, `authorizedTools`, `dataBoundary`) in `src/lib/agentRegistry.ts` and update routing keywords in `routeAgentsForQuery()`.
2. Register the corresponding server function tool declaration and verified execution handler in `server/copilot.ts` (`runEnvironmentalCopilot`), and enforce VERITAS numeric verification against tool outputs.
3. Update `src/lib/agentRegistry.test.ts` to assert deterministic routing and boundary compliance.

### 8. Customize Animation & Motion Presets
1. Edit spring/tween configs and duration scales in `src/lib/motion.ts`.
2. Pass `graphicsQuality` and `motionProfile` (`calm` | `standard` | `cinematic`) into `getEnterTransition()` or `getNavPillTransition()` so `prefers-reduced-motion: reduce` and `eco` mode automatically fall back to zero-drift transitions.

### 9. Add a New Color / Theme Token
1. Define custom CSS variables in both `:root` (Light Mode) and `.dark` (Obsidian Dark Mode) blocks inside `src/index.css`.
2. Map utility surface classes (`.ag-surface-*`) or Tailwind `dark:` variants using WCAG AA contrast ratios and verify both themes in headless Chromium.

### 10. Add a Cosmic Background Preset
1. Add the preset ID to `CosmicPresetId` in `src/types/aethergrid.ts`.
2. Register palette colors, star density, nebula turbulence, and parallax weights in `COSMIC_PRESET_REGISTRY` inside `src/components/backgrounds/cosmicEngine.ts`.
3. Add unit verification in `src/lib/cosmicMotion.test.ts` and expose it in `AppShell.tsx` and `OperationsModules.tsx`.

### 11. Extend Alert Rules & Audio Notifications
1. Add the metric key to `AlertMetric` in `src/types/aethergrid.ts` and `evaluateAlertRules()` in `src/lib/analytics.ts`.
2. Add the select option in `AlertsModule` (`src/components/modules/OperationsModules.tsx`) and map alert tone triggers cleanly through `playUiTone('alert', soundEnabled)` in `src/lib/sound.ts`.

### 12. Extend Firebase Firestore Collections & Security Rules
1. Document the new collection schema under `firestore.collections` in `firebase-blueprint.json` before changing rules.
2. Add strict `request.auth != null && request.auth.uid == userId` validation rules in `firestore.rules` (and `DRAFT_firestore.rules`), validating field types and required keys.
3. Run `npm run lint:rules` to validate ESLint Firebase security rules compliance, then deploy via `deploy_firebase` (`DeployRules`).

---

## 6. Verification & Troubleshooting Commands

| Command | Purpose |
|---|---|
| `npm test` | Runs core unit tests across `src/lib/*.test.ts` and `server/*.test.ts` |
| `npx tsx --test src/game/*.test.ts` | Runs Orbital Aether Sentinel deterministic game loop tests |
| `npm run lint` | Runs TypeScript `tsc --noEmit` across the entire full-stack workspace |
| `npm run lint:rules` | Validates `firestore.rules` and `DRAFT_firestore.rules` against security ESLint rules |
| `npm run build` | Produces Vite production bundle in `dist/` |
| `npm run dev` | Starts Express + Vite SSR/SPA dev server on port `3000` (managed automatically by container runtime) |

### Common Troubleshooting
- **503 on `/api/copilot/chat` or Studio routes**: Expected when optional `GEMINI_API_KEY` is not set or paid API key setup was declined; telemetry, weather, AQI, ML analytics, 3D Earth, and PDF/CSV exports remain 100% operational.
- **WebGL fallback to 2D Map**: Triggered automatically when GPU context initialization fails or `webglcontextlost` fires; users can also switch manually via the `2D` / `3D` button in the globe dock.
- **Light Mode Surface Override Issues**: Verify Tailwind v4 `@custom-variant dark (&:where(.dark, .dark *));` remains intact at the top of `src/index.css`.
