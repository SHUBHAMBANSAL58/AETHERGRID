# AETHERGRID ∞ — SINGULARITY DIRECTOR'S CUT

## Planetary Intelligence Operating System — Technical Audit, Architecture & Ownership Guide

---

## 1. Project Reconnaissance Audits (Grounded in Inspected Codebase)

### Report A — Codebase Inventory Audit
- **Framework & Runtime**: React 19 (`react@^19.0.1`), TypeScript (`typescript@^7.0.2`), Vite 8 (`vite@^8.3.0`), Tailwind CSS v4 (`@tailwindcss/vite`), Express 4 custom server (`server.ts`, port 3000) mounting `vite.middlewares` in dev and static `dist` + API proxy routes in production.
- **UI Shell & Navigation**: `/src/components/shell/AppShell.tsx` + `/src/components/shell/CommandPalette.tsx` (`Cmd/Ctrl+K`) + `/src/components/shell/LocationSearch.tsx` organize **26 operational modules** across 5 domain groups (Observatory, Analysis & Decision, AI & Spatial Studios, Operations, Platform).
- **3D & Geospatial Engine**: `/src/components/globe/` houses `EarthGlobe.tsx`, `PlanetSurfaceShader.ts`, `AtmosphereShader.ts`, `CloudShader.ts`, `OrbitalPathShader.ts`, `EnvironmentalOverlayShader.ts`, `ParticleFieldShader.ts`, `OrbitalSystem.ts`, `sceneDirector.ts`, `earthData.ts`, and `Equirectangular2DMap.tsx`. Spatial diorama & Genie 4 live in `/src/components/modules/SpatialAndWorldStudio.tsx`. Real-world maps grounding runs in `/src/components/modules/MapsAndGroundingModule.tsx` via `@vis.gl/react-google-maps`.
- **Animated Cosmic Background Engine**: `/src/components/backgrounds/AtmosphericBackdrop.tsx` + `/src/components/backgrounds/cosmicEngine.ts` + `/src/index.css`.
- **Charts, Telemetry & Exports**: `/src/components/charts/TelemetryCharts.tsx`, `/src/components/charts/RechartsTemperatureChart.tsx`, `/src/components/ui/TickerValue.tsx`, `/src/components/ui/BundleExportControl.tsx`, `/src/components/ui/PdfExportDialog.tsx`, `/src/lib/exporters.ts`, `/src/lib/pdfExporter.ts`, `/src/lib/pdfAssessmentData.ts`.
- **AI Ecosystem & Context Graph**: `/server/copilot.ts`, `/server/agentRegistry.ts`, `/server/veritas.ts`, `/src/lib/contextGraph.ts`, `/src/components/modules/CopilotModule.tsx`, `/src/components/modules/IntelligenceSuiteModule.tsx`, `/src/components/modules/ResearchWorkspaceModule.tsx`, `/src/components/modules/MLAndAudioLab` modules.
- **Persistence & Security**: `/src/lib/firebase.ts`, `/firestore.rules`, `/server/security.ts`, `/server.ts`.

### Report B — Visual, UX, Motion & Spatial Quality Audit
1. **Resolved — Pulsing Status Halo Anti-Pattern**: `AqiStatusBadge` (`/src/components/ui/Primitives.tsx`) and EPA band reference cards (`/src/components/modules/WeatherAndAqiViews.tsx`) previously rendered infinite pulsing radial halo rings (`ag-aqi-pulse-halo`). Replaced with calibrated non-pulsing geometric severity glyphs (`●`, `◆`, `▲`, `○`) paired with accessible contrast borders and tabular AQI readouts.
2. **Resolved — Software-WebGL Diorama Loop Hardening**: `SpatialAndWorldStudio.tsx` previously ran continuous `requestAnimationFrame` with `enableDamping = true` even on software renderers (SwiftShader). Upgraded to `enableDamping = !isSoftwareGl` and `gl.fenceSync` `afterDraw()` pacing so 3D diorama inspection stays crisp and deadlock-free across headless and GPU contexts.
3. **Resolved — Backdrop Domain Calibration**: `cosmicEngine.ts` separated `reports` (`observatory` high-contrast editorial calibration) and `data-sources` (`science`) from `copilot` (`intelligence`), ensuring clean contrast across reporting and citation surfaces.
4. **Verified Motion & Viewport Craft**: Framer Motion widget enter/exit/reorder choreography (`AnimatePresence` + `motion.div` in `CommandCenter.tsx`), `TickerValue` count-up interpolation, and progressive disclosure controls all respect `prefers-reduced-motion` and the `motionProfile` (`calm` / `standard` / `cinematic`) + `graphicsQuality` (`eco` / `balanced` / `high` / `ultra`) settings.

### Report C — Functionality, Scientific & Full-Stack Completeness Audit
- **Real Telemetry Grounding**: Surface weather, hourly horizons, air quality, and historical climate series are retrieved server-side from Open-Meteo and NASA POWER endpoints (`/api/environment`, `/api/compare`, `/api/history`, `/api/ai/climate/cross-check`). Missing sensor readings remain explicitly `null` / `—` without synthetic interpolation.
- **Scientific Distinctions**: All modules clearly separate verified observations, forecast horizons, reanalysis anomalies, ML statistical estimates (ordinary least squares, anomaly detection, PCA), and user-driven hypothetical sensitivity sandboxes.
- **Server-Side Secret Isolation**: `@google/genai` SDK and `GEMINI_API_KEY` operate strictly inside Express server routes (`/server/copilot.ts` and `/server.ts`), protected by sliding-window rate limiters and input sanitization (`/server/security.ts`).

### Report D — Technical Health, Performance & Security Audit
- **TypeScript & Tests**: Zero `tsc --noEmit` diagnostics, ESLint Firestore security rules verification (`npm run lint:rules`), and `node:test` coverage across analytics, forecast physics, ML math, exporters, security parsing, backdrop heuristics, 3D scene director, and shaders.
- **WebGL Resource Management**: All procedural textures, geometries, shaders, `OrbitControls`, `PMREMGenerator`, and event listeners are explicitly disposed on unmount in `EarthGlobe.tsx`, `OrbitalSystem.ts`, `SpatialAndWorldStudio.tsx`, and shader helpers.

---

## 2. Requirements Traceability Register (`SD-01`..`SD-24`)

| ID | Capability / Directive | Implementation Anchor |
|---|---|---|
| SD-01 | Original Planetary Identity & Multi-Theme Precision | `/src/index.css`, `/src/components/shell/AppShell.tsx` |
| SD-02 | 6-Engine Animated Cosmic Backdrop & 8 Presets | `/src/components/backgrounds/AtmosphericBackdrop.tsx`, `/src/components/backgrounds/cosmicEngine.ts` |
| SD-03 | 3D EarthGlobe SuperEngine (Terminator, Night Lights, Specular Ocean) | `/src/components/globe/EarthGlobe.tsx`, `/src/components/globe/PlanetSurfaceShader.ts` |
| SD-04 | Modular Atmospheric, Cloud, Overlay & Particle Shaders | `AtmosphereShader.ts`, `CloudShader.ts`, `EnvironmentalOverlayShader.ts`, `ParticleFieldShader.ts`, `OrbitalPathShader.ts` |
| SD-05 | 9 Exploration Modes & 5 Scene Director Camera Presets | `/src/components/globe/sceneDirector.ts` |
| SD-06 | `3D / Split / 2D` Synchronized Viewport Modes | `/src/components/globe/EarthGlobe.tsx`, `/src/components/globe/Equirectangular2DMap.tsx` |
| SD-07 | 4D Spatio-Temporal Timeline Scrubber (`0..47h`) | `/src/components/globe/EarthGlobe.tsx` |
| SD-08 | Thermal, Smoke, Ozone/AOD, Particulates & Tropospheric Fronts | `/src/lib/globeOverlays.ts`, `/src/components/globe/OrbitalSystem.ts` |
| SD-09 | Animated Telemetry Metrics (`TickerValue`) & Non-Pulsing AQI Badges | `/src/components/ui/TickerValue.tsx`, `/src/components/ui/Primitives.tsx` |
| SD-10 | Command Center Hero Stage + Progressive Disclosure + Widget Choreography | `/src/components/modules/CommandCenter.tsx` |
| SD-11 | 19 Specialist AI Agents + VERITAS Epistemic Audit | `/server/agentRegistry.ts`, `/server/veritas.ts`, `/server/copilot.ts` |
| SD-12 | Environmental Context Graph (Curved Bezier Edges & Node Inspector) | `/src/lib/contextGraph.ts`, `/src/components/modules/ContextGraphModule.tsx` |
| SD-13 | Historical Climate & Multi-Horizon Scenario Analogies | `/src/components/modules/ClimateAndCityModules.tsx`, `/src/lib/climateProjections.ts` |
| SD-14 | Multi-Station 6-Pollutant Radar & Comparative Urban Intelligence | `/src/components/modules/WeatherAndAqiViews.tsx`, `/src/components/charts/TelemetryCharts.tsx` |
| SD-15 | 3D Observatory Diorama (Fence-Sync Software WebGL Safe) | `/src/components/modules/SpatialAndWorldStudio.tsx` |
| SD-16 | Orbital Aether Sentinel Minigame | `/src/components/game/SentinelGame.tsx`, `/src/game/` |
| SD-17 | Global & Module CSV, JSON, and Executive PDF Bundle Exports | `/src/components/ui/BundleExportControl.tsx`, `/src/components/ui/PdfExportDialog.tsx`, `/src/lib/pdfExporter.ts` |
| SD-18 | Firebase Auth + Firestore Security Rules & User Profiles | `/src/lib/firebase.ts`, `/firestore.rules` |
| SD-19 | Server Rate Limiting, Input Sanitization & Prompt Hygiene | `/server/security.ts` |
| SD-20 | Accessibility, Reduced Motion & Multi-Viewport Responsive Reflow | `/src/lib/motion.ts`, `/src/components/shell/AppShell.tsx` |
| SD-21 | Google Maps Grounding & Live Ambient Soundscape | `/src/components/modules/MapsAndGroundingModule.tsx`, `/src/lib/sound.ts` |
| SD-22 | Statistical ML Lab & NASA POWER Cross-Validation | `/src/components/modules/ForecastAndMLModule.tsx`, `/src/components/modules/ResearchWorkspaceModule.tsx` |
| SD-23 | Automated Test Suites (`node:test` + ESLint Security Rules) | `/src/lib/*.test.ts`, `/server/*.test.ts`, `/src/game/*.test.ts` |
| SD-24 | Multi-Viewport Visual Verification & Ownership Guide | `/docs/SINGULARITY_DIRECTORS_CUT.md` |

---

## 3. Modular Shader & Rendering Architecture

```
EarthGlobe.tsx
 ├── PlanetSurfaceShader.ts         (onBeforeCompile ocean Fresnel specular + terminator night lights)
 ├── CloudShader.ts                 (drifting cloud deck + twilight Mie scattering)
 ├── AtmosphereShader.ts            (inner grazing Fresnel + outer Rayleigh rim + polar aurora ovals)
 ├── EnvironmentalOverlayShader.ts  (thermal nightside IR boost + smoke Mie twilight + ozone UV tint)
 └── OrbitalSystem.ts
      ├── OrbitalPathShader.ts      (bezier signal arc pulse packets)
      └── ParticleFieldShader.ts    (distance-attenuated circular radial glow sprites for wind, PM2.5, pulses)
```

---

## 4. 12 Developer Ownership Exercises

1. **Add a Custom Atmospheric Exploration Mode**: Add a preset entry to `PLANETARY_EXPLORATION_MODES` in `/src/components/globe/sceneDirector.ts` and test camera pose determinism in `src/lib/v6000.test.ts`.
2. **Tune Night-Lights Terminator Bloom**: Adjust the solar smoothstep curve in `PlanetSurfaceShader.ts` and inspect at dusk (`Solar UTC` slider in Planetary Explorer).
3. **Add a 4th Environmental Overlay Mode**: Extend `EnvironmentalOverlayKind` in `EnvironmentalOverlayShader.ts` and add a matching default configuration test in `singularity.test.ts`.
4. **Calibrate Particle Sprite Softness**: Adjust `uSoftness` thresholds in `ParticleFieldShader.ts` and verify high-PM2.5 hue shifts against `resolveParticleFieldUniformConfig`.
5. **Create a New Cosmic Backdrop Domain Mood**: Extend `COSMIC_PRESET_REGISTRY` in `cosmicEngine.ts` and add parity checks in `cosmicMotion.test.ts`.
6. **Build a Custom Command Center Telemetry Widget**: Register a widget ID in `DEFAULT_COMMAND_WIDGET_ORDER` (`/src/lib/analytics.ts`) and wrap its card in `motion.section` inside `CommandCenter.tsx`.
7. **Author a Specialized AI Copilot Persona**: Register an agent profile in `/server/agentRegistry.ts` and enforce output citation checks through `/server/veritas.ts`.
8. **Extend Multi-Station Pollutant Comparison**: Add an atmospheric tracer axis to `normalizePollutantComparisonAxes` in `/src/lib/analytics.ts` and update `MultiStationPollutantRadar`.
9. **Add a New Executive PDF Section**: Extend `buildExecutiveAssessmentModel` (`/src/lib/pdfAssessmentData.ts`) and verify PDF table rendering via `pdfExporter.ts`.
10. **Harden a New API Query Route**: Validate coordinates and prompts with `parseLocationQuery` and `sanitizeUserPrompt` from `/server/security.ts`.
11. **Inspect Diorama Contact Shadows & Lighting**: Modify `sunAzimuth` and procedural `createMicroReliefTexture` frequency in `SpatialAndWorldStudio.tsx` while verifying software-WebGL frame pacing.
12. **Run Full Verification Pipeline**: Execute `npm test && npx --yes tsx --test src/game/*.test.ts && npm run lint:rules && npm run lint && npm run build`.

---

## 5. Acceptance Verification Scorecard

| Verification Gate | Command / Tool | Status | Measured Result |
|---|---|---|---|
| Unit & Pure Logic Suite | `npm test` | **PASS** | 97/97 passing (`src/lib/*.test.ts`, `server/*.test.ts`) |
| Sentinel Game Loop Suite | `npx --yes tsx --test src/game/*.test.ts` | **PASS** | 4/4 passing (`src/game/sentinelEngine.test.ts`) |
| Firestore Security Rules Lint | `npm run lint:rules` | **PASS** | 0 errors (`DRAFT_firestore.rules`, `firestore.rules`) |
| TypeScript Type Check | `tsc --noEmit` | **PASS** | 0 diagnostics |
| Production Bundle Build | `vite build` | **PASS** | Clean production build |
| Desktop Inspection (`1440×900`) | `playwright-cli` (Chromium) | **PASS** | Command Center, Planetary Explorer (Split + Sentinel + Particulates + Wind & Fronts), 3D Diorama; `scrollWidth === 1440`; 0 console errors |
| Tablet Inspection (`1024×768`) | `playwright-cli` (Chromium) | **PASS** | Header & 3D Diorama fit cleanly; `scrollWidth === 1024`; 0 console errors |
| Mobile Inspection (`390×844`) | `playwright-cli` (Chromium) | **PASS** | Mobile nav drawer + Command Center stack cleanly; `scrollWidth === 390`; 56px header (`6.6%` height); 0 console errors |
| Live Gemini / Genie 4 / Maps / Auth | External keys & OAuth sessions | **NOT VERIFIED LIVE** | Code paths and server validation verified; live runtime execution depends on configured `GEMINI_API_KEY`, Google Maps API key, and Firebase Auth sign-in |

