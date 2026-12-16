# AETHERGRID ∞ — V6000 GOD MODE Audit, Architecture & Developer Guide

**Version:** V6000 (`The Planetary Ascension Project`)  
**Scope:** Cohesive evolution of the existing AETHERGRID full-stack Planetary & Urban Environmental Intelligence Platform into a deep, unified **Living Planetary Observatory**.

---

## 1. Observatory Surface Universe & Design Tokens (`src/index.css` & `Primitives.tsx`)

To prevent generic gradient/card soup and preserve crisp visual separation over animated backgrounds, V6000 standardizes eight semantic observatory materials built atop surface tokens `00–06`:

| Semantic Material | CSS Utility | Visual Role | Backdrop & Border Treatment |
|---|---|---|---|
| `void` | `.ag-surface-void` | Deep space canvas base | `#02040a` (dark) / `#eef4fb` (light) |
| `cosmos` | `.ag-surface-cosmos` | Orbital focal cards & dark hemisphere plates | Translucent space midnight `#050a16` + cyan sheen |
| `atmosphere` | `.ag-surface-atmosphere` | Ambient telemetry overlays | Soft azure/teal atmospheric wash tint |
| `observatory` | `.ag-surface-observatory` | Primary Command Center hero stage | Elevated glass depth with subtle cyan-slate rim |
| `instrument` | `.ag-surface-instrument` | Data cards, KPI tiles & charts | High-legibility matte card surface + tabular numerals |
| `holographic` | `.ag-surface-holographic` | Active 3D dock & HUD overlays | Crisp dark translucent overlay for Earth Globe controls |
| `intelligence` | `.ag-surface-intelligence` | AI Copilot, ML Lab & Research briefs | Low-noise surface tuned for dense analytical prose |
| `critical` | `.ag-surface-critical` | Threshold breaches & hazard diagnostics | Amber/crimson contrast rim without flashing overload |

### Explicit Motion Profiles (`src/lib/motion.ts`)
Users can switch **Motion Profile** explicitly in `Profile & Settings` (persisted locally alongside `aethergrid_prefs`):
- **`calm` (`Calm (Reduced Motion)`)**: Collapses transition durations to `0.01s`, disables parallax and spring nav pills, forces static `CosmicEngine` fallback, and sets `MotionConfig reducedMotion="always"`.
- **`standard` (`Standard (Observatory)`)**: Balanced observatory settles (`AG_EASE_SETTLE`) and snappy spring indicators.
- **`cinematic` (`Cinematic (Expressive)`)**: Amplified entrance offsets (`y: 10`) and expressive motion unless OS `prefers-reduced-motion`, `eco` quality, or `focus`/`research`/`presentation` mode demands calm restraint.

---

## 2. Screen-by-Screen Observatory Inventory

| Screen / Module | Purpose & Real Data Provenance | Primary Actions |
|---|---|---|
| **1. Command Center** | Living Observatory hero with `Surface Temp`, `US EPA AQI` (pulsing `AqiStatusBadge`), `Exposure Index`, Orthographic Hemisphere projection (`Solar` declination + hub links), 48h timeline scrub, Recharts 24h Temp / Wind Rose toggle, Environmental Fingerprint, & CSV export. | `3D Planetary Explorer`, `AI Copilot`, `Export CSV`, `Save`, expandable `Studio Controls` & `Widgets` layout editor. |
| **2. 3D Planetary Explorer (`EarthGlobe.tsx`)** | Interactive Three.js globe with live UTC solar terminator, Rayleigh limb scattering (`setAtmosphereIntensity`), **8 Exploration Modes**, **5 Scene Director Presets**, toggleable **Grid** lat/lon graticule, **Thermal**, **Smoke**, Clouds, Aurora, Wind Streams, Haversine path ruler, & 2D Equirectangular vector fallback. | Switch 8 Exploration Modes (`Orbit`..`Analyst`), toggle `Grid` / `Thermal` / `Smoke`, click city stations or `Ask AI Copilot`. |
| **3. Maps & Grounding** | Interactive Google Maps place search paired with real station coordinates and quota-resilient fallback notices. | Search nearby monitoring zones, center telemetry, trigger Maps-grounded AI queries. |
| **4. Live Weather & 5. Air Quality** | Full Open-Meteo meteorological breakdown, Beaufort WindRoseChart, US EPA 0–500 particulate & trace-gas bars (`PM2.5`, `PM10`, `NO₂`, `O₃`, `SO₂`, `CO`). | Inspect live atmospheric parameters and hourly pollutant curves. |
| **6. Forecast Intelligence & 7. AI/ML Lab** | 48h & 7-day NWP curves; trailing 30-day ERA5 statistical pipeline (`/api/ml/analyze`) with OLS slope, rolling z-score anomalies, Pearson `r`, & 7-day holdout `MAE/RMSE/MAPE`. | Evaluate statistical forecast error & run station regression diagnostics. |
| **8. Environmental Risk Center** | Explainable 5-dimension risk scoring + interactive hypothetical what-if sensitivity simulator. | Adjust temperature/wind/AQI deltas to test exposure shifts. |
| **9. Climate & History & 10. City Intelligence** | ERA5 trailing historical reanalysis (`7–90d`) & synchronized multi-city cross-benchmark (`/api/compare`). | Benchmark up to 5 global hubs & inspect thermal/precipitation anomalies. |
| **11. AI Environmental Copilot** | 14-agent `NEXUS` multi-agent system (including **`HELIOS-SolarPhysics`**) + deterministic `VERITAS` grounding audit, live tool-calling (`/api/copilot/chat`), Search/Maps channels, & 4 automated Research Workflows. | Chat over live telemetry, inspect 14-agent directory, run & export workflows. |
| **12. Research & Geo-Stories & 13. Docs/Research Suite** | NASA POWER CERES/MERRA-2 cross-validation (`/api/research/datasets`), completeness provenance table, Geo-Story builder, & multi-doc analysis triage. | Cross-validate satellite T2M vs ERA5 and save research findings. |
| **14. Voice, Creative Media, Spatial Worlds & Sentinel Game** | Multimodal Gemini audio/creative tools + 3D Orbital Aether Sentinel (`?game=1` / `?autostart=1`). | Launch interactive spatial stations and playable 3D Sentinel defense. |
| **15. Alerts, 16. Reports, 17. Saved Locations, 18. Data Sources/Admin/Profile** | Threshold rule engine, 2-page `jsPDF` Executive PDF Dossier + CSV/JSON exports, Firestore owner-scoped cloud sync, `/api/health` monitoring, & Units/Theme/Motion/Visual settings. | Export Executive PDF Dossier, manage alert rules, configure Motion Profile. |

---

## 3. Experimental & 3D Graphics Catalogue

| Effect / Engine | Module | Purpose | Compute Profile | Fallback / Safeguard | Telemetry vs Illustrative Boundary |
|---|---|---|---|---|---|
| **6-Engine Cosmic Canvas + Nebula Wash + Geographic Graticule** | `AtmosphericBackdrop.tsx`, `cosmicEngine.ts` | Module-adaptive celestial orientation without muddying typography. | Dynamic DPR (`<=1.75`), throttled `32ms` canvas loop on low tiers, CSS radial gradients (zero `blur()` filters). | Activates `isStaticFallback` under `eco` quality, `calm` motion profile, `focus` mode, software GL, or `prefers-reduced-motion`. | **Illustrative ambient backdrop**; never implies measured sky spectra or live satellite imagery. |
| **Rayleigh Fresnel Atmosphere Uniform (`setIntensity`)** | `AtmosphereShader.ts` | Highlights limb scattering depth across `atmosphere` (`1.18`) vs `analyst` (`0.52`). | Single lightweight GLSL fragment pass on sphere halo. | Toggleable via `Atmosphere` button; cleanly omitted in 2D equirectangular view. | **Illustrative optical scattering shader** synchronized to solar direction. |
| **Lat/Lon Reference Graticule Halo** | `OrbitalSystem.ts` | Precision latitude parallels (`-60°..+60°`) & 6 meridian great circles on sphere `1.004R`. | Shared single `LineBasicMaterial` across 11 pooled `BufferGeometry` lines. | Toggleable via `Grid` button & enabled by default in `Continent`, `Region`, and `Analyst` modes. | **Exact spherical coordinate projection** matching WGS84 geographic coordinates. |
| **8 Planetary Exploration Modes** | `sceneDirector.ts`, `EarthGlobe.tsx` | One-click scale & discipline lenses (`Orbit`, `Continent`, `Region`, `City`, `Atmosphere`, `Environment`, `Night`, `Analyst`). | Declarative state pose + distance lerp (`resolveExplorationCameraPose`). | Clamped latitudes (`[-85°, 85°]`) & bounded distances (`2.4..6.5`); 2D view switches layers identically. | **Telemetry values shown in HUD remain raw live station readings**; Thermal/Smoke clusters are labeled composite overlays. |
| **Software WebGL / SwiftShader Path** | `EarthGlobe.tsx`, `SentinelGame.tsx` | Keeps headless CI and non-GPU environments responsive. | `isSoftwareGl` caps `pixelRatio = 1` and pauses continuous auto-spin when needed. | On-demand render + `afterDraw()` fence synchronization. | Verified in Playwright Chromium without crashing or hanging screenshots. |

---

## 4. P0–P3 Requirements Traceability Matrix

| Priority | Requirement | Code Artifact(s) | Verification |
|---|---|---|---|
| **P0** | Zero regression to Open-Meteo telemetry, NASA POWER cross-validation, CSV/PDF reports, Firebase Auth/Firestore owner rules, & Playwright health | `server/providers.ts`, `server/copilot.ts`, `src/lib/pdfExporter.ts`, `firestore.rules` | `npm test`, `npm run lint`, `npm run lint:rules`, live Chromium audit |
| **P1** | Observatory Surface Universe (`void..critical`) + Motion Profiles (`calm`, `standard`, `cinematic`) wired from Settings to `MotionConfig` & `AtmosphericBackdrop` | `src/types/aethergrid.ts`, `src/index.css`, `src/components/ui/Primitives.tsx`, `src/lib/motion.ts`, `src/components/modules/OperationsModules.tsx`, `src/App.tsx`, `src/components/shell/AppShell.tsx` | `src/lib/v6000.test.ts` + live profile/settings check |
| **P1** | Cosmic Nebula atmospheric wash & geographic graticule differentiation across modules | `src/components/backgrounds/cosmicEngine.ts`, `src/components/backgrounds/AtmosphericBackdrop.tsx` | `src/lib/v6000.test.ts` + screenshot check |
| **P1** | 3D Planetary Explorer 8 Exploration Modes + toggleable Graticule Grid + Atmosphere Intensity | `src/components/globe/sceneDirector.ts`, `src/components/globe/OrbitalSystem.ts`, `src/components/globe/AtmosphereShader.ts`, `src/components/globe/EarthGlobe.tsx` | `src/lib/v6000.test.ts` + live Playwright globe verification |
| **P2** | Signature Command Center hero composition + subtle header sync indicator (`<= 56px`) | `src/components/modules/CommandCenter.tsx`, `src/components/shell/AppShell.tsx` | Desktop `1440x900` & Mobile `390x844` visual verification |
| **P2** | 14th Specialist Agent `HELIOS-SolarPhysics` integrated into routing, directory, and Copilot welcome | `src/types/aethergrid.ts`, `src/lib/agentRegistry.ts`, `server/copilot.ts`, `src/components/modules/CopilotModule.tsx` | `src/lib/agentRegistry.test.ts`, `server/security.test.ts`, `src/lib/v6000.test.ts` |

---

## 5. Visual Defect Log & Engineering Fixes

1. **Command Center Hero Control Density** *(Medium -> Fixed)*: Top hero previously stacked `Lens`, 4 action buttons, `Flow`, and `Experience` pills simultaneously, crowding opening hierarchy. Reorganized into scannable 3-column KPI readout (`Surface Temp`, `US EPA AQI`, `Risk Index`) paired with a clean 1-line weather summary and an accessible `Studio Controls` disclosure (`aria-expanded`).
2. **Atmosphere Overlay Contrast vs Analyst Precision** *(Medium -> Fixed)*: Heavy cloud decks and scan rings obscured coordinate meridians when inspecting regional corridors. Added `PLANETARY_EXPLORATION_MODES` (`Region`, `Analyst`) paired with `OrbitalSystem.graticuleGroup` and `AtmosphereShader.setIntensity()` so analysts strip decorative blur/clouds in one click.
3. **Header Clutter Guardrail on Small Screens** *(Low -> Fixed)*: Live telemetry `Sync Nm` badge is gated at `xl:inline-flex` so mobile (`390x844`) and tablet headers remain strictly `h-14` (`56px`) with zero line-wrapping or overflow.
4. **Clinical Light Contrast on Orbital Hemisphere Card & Copilot Header Copy** *(Medium -> Fixed in Round 2)*: `.ag-surface-cosmos` previously aliased `.ag-surface-1` (white in Light Mode), causing pale text over light fill; separated `.ag-surface-cosmos` into a dedicated deep-space cosmic viewport gradient across both themes and updated `CopilotModule.tsx` header subtitle to reflect `14-agent` orchestration including `HELIOS`.

---

## 6. Beginner-Friendly Developer Ownership Guide (12 Exercises)

1. **Add an 8th Hemisphere Meridian** — Inspect `OrbitalSystem.ts` around `graticuleGroup` and adjust `lonAngles` to render 30° meridian spacing; verify all geometries push into `disposables`.
2. **Create a 9th Exploration Mode** — Add a custom preset in `PLANETARY_EXPLORATION_MODES` inside `sceneDirector.ts`, render it in `EarthGlobe.tsx`, and test distance clamping via `resolveExplorationCameraPose`.
3. **Inspect Observatory Materials** — Inspect `.ag-surface-observatory` vs `.ag-surface-intelligence` in `src/index.css` and toggle between `Obsidian Dark` and `Clinical Light`.
4. **Test Calm vs Cinematic Motion** — Switch `Motion Profile` in `Profile & Settings`, reload the page, and confirm `localStorage.getItem('aethergrid_prefs')` preserves your selection.
5. **Audit `HELIOS-SolarPhysics` Routing** — Send `"Analyze UV irradiance and photochemical ozone sensitivity"` to `classifyAgentTeam` in `server/copilot.ts` and verify `HELIOS` activates alongside `VERITAS`.
6. **Verify Firestore Rule Safety** — Inspect `firestore.rules` and `src/lib/firebase.ts` (`syncUserProfile`); explain why `motionProfile` stays local instead of modifying strict schema keys unnecessarily.
7. **Measure Cosmic Engine Fallback** — Run `resolveCosmicEngineConfig` with `motionProfile: 'calm'` and confirm `isStaticFallback === true` and `pointerStrength === 0`.
8. **Compare Two Monitoring Stations** — Navigate to `City Intelligence`, add `New Delhi`, `Tokyo`, and `Reykjavik`, and verify missing fields stay `—` (never zero-coerced).
9. **Export Executive PDF & CSV** — Export both the 2-page PDF in `Reports & Exports` and the CSV telemetry bundle in `Command Center`; verify formula injection escaping in `src/lib/exporters.ts`.
10. **Stress-Test Explainable Risk** — Open `Environmental Risk`, change temperature and AQI sliders in the scenario simulator, and confirm delta outputs clearly label hypothetical assumptions.
11. **Inspect NASA POWER Cross-Validation** — Open `Research & Geo-Stories` and compare ERA5 vs NASA POWER CERES/MERRA-2 temperature means.
12. **Run Full Verification Pipeline** — Execute `npm test && npm run lint && npm run lint:rules && npm run build` cleanly after edits.

---

## 7. Final Engineering Evidence Report

| Verification Check | Target Scope | Verdict | Notes |
|---|---|---|---|
| Unit Test Suite (`npm test`) | `src/lib/*.test.ts` & `server/*.test.ts` | `PASS` | 63/63 tests passing including `v6000.test.ts`, `agentRegistry.test.ts` (14 agents), & `security.test.ts` (`HELIOS` routing). |
| TypeScript Check (`npm run lint`) | Full frontend + Express server | `PASS` | `tsc --noEmit` exited `0` with zero type errors. |
| Firestore Rules Lint (`npm run lint:rules`) | `firestore.rules` & `DRAFT_firestore.rules` | `PASS` | Clean ESLint security audit across owner-scoped collections. |
| Production Build (`compile_applet` / `vite build`) | Full SPA bundle + chunks | `PASS` | Clean Vite build with zero errors. |
| Live Chromium Desktop (`1440x900`) | Command Center (Dark & Light), 3D Globe (`Orbit` & `Analyst` modes + `Grid`), AI Copilot (`14-agent` + `HELIOS`), Profile (`Motion Profile`) | `PASS` | `headerH=56px`, `scrollW=1440`, zero console errors/warnings; light-mode cosmos contrast verified after fix. |
| Live Chromium Mobile (`390x844`) | Command Center responsive layout & header height | `PASS` | `headerH=56px`, `scrollW=390` (`clientW=390`), zero horizontal overflow or console errors. |
