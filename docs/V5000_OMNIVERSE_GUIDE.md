# AETHERGRID V5000 — OMNIVERSE: Architecture, Audit & Developer Guide

**Version:** V5000 OMNIVERSE  
**Platform:** Planetary Intelligence, Environmental Analytics & Geospatial AI  
**Runtime Stack:** React 19 + TypeScript + Tailwind CSS v4 + Three.js WebGL + Recharts + Express/Node + `@google/genai` + Firebase Auth/Firestore

---

## 1. Pre-Upgrade Codebase Audit & Architectural Motivation

Before implementing V5000 OMNIVERSE, a repository-wide technical audit identified five concrete friction points across rendering, visualization, workflow continuity, and accessibility:

1. **Monolithic 3D + 2D Planetary View (`EarthGlobe.tsx`)**:
   - The vector 2D fallback map (`Equirectangular2DMap`) was embedded inside `EarthGlobe.tsx`, inflating file size and coupling Three.js scene lifecycle code to SVG rendering.
   - *V5000 Resolution*: Extracted `Equirectangular2DMap.tsx` as a standalone module and introduced pure camera/layer preset orchestration in `sceneDirector.ts`.
2. **Static Orbital Presentation When Idle**:
   - When `autoRotate` was toggled off on hardware WebGL GPUs, orbital clouds, aerosol smoke plumes, scan sweeps, aurora curtains, and orbital rings froze completely until mouse interaction.
   - *V5000 Resolution*: Added subtle, reduced-motion-aware ambient evolution plus zero-allocation **Atmospheric Jet-Stream & Trade-Wind Particle Flow** (`windStreams`) in `OrbitalSystem.ts`, while keeping the `isSoftwareGl` static `afterDraw()` fenceSync path safe for headless software WebGL.
3. **Charts Displayed Curves Without Quantitative Synthesis**:
   - `RechartsTemperatureChart` rendered 24h lines without pinpointing peak/trough times or summarizing diurnal swing, apparent-temperature offset, or frost/heat thresholds.
   - `WindRoseChart` rendered radial bars without summarizing directional dominance or Beaufort intensity distribution.
   - *V5000 Resolution*: Added deterministic `summarizeHourlyTemperatureInsights` and `summarizeWindRoseInsights` in `src/lib/analytics.ts`, peak/trough `ReferenceDot` markers, the 4-cell Thermal Insight Strip, and the Wind Rose summary readout.
4. **Disconnected Geo & AI Workflows**:
   - Exploring a coordinate in the 3D Globe, Google Maps Grounding, Command Center, and AI Copilot required manual re-typing of questions or manual sidebar hops.
   - *V5000 Resolution*: Wired cross-module handoffs (`CopilotModule` `draftQuery`, `Open in Google Maps`, `Inspect in 3D Globe`, quick-focus station chips with Haversine distances, and `Interpret with SYNAPSE AI`).
5. **Keyboard Navigation Gaps**:
   - Keyboard-only operators lacked a skip-to-workspace anchor and direct Experience Mode shortcuts.
   - *V5000 Resolution*: Added a `Skip to workspace` anchor targeting `main#ag-main-workspace` (`tabIndex={-1}`) and `Alt+1` .. `Alt+5` Experience Mode hotkeys inside `AppShell.tsx`.

---

## 2. V5000 Subsystem Architecture

### 2.1 Scene Director & 3D Orbital Engine (`src/components/globe/`)
- **`sceneDirector.ts`**:
  - Defines 5 deterministic presets (`Observatory Standard`, `Solar Terminator Live`, `Thermal & Aerosol Sentinel`, `Polar Aurora Oval`, `Nocturnal City Grid`).
  - `resolvePresetCameraPose(preset, activeLocation)` clamps latitude to `[-85, 85]`, wraps longitude into `[-180, 180]`, and clamps orbital distance to `[2.4, 6.5]`.
- **`OrbitalSystem.ts`**:
  - Adds `windStreams` (`160` pre-allocated spherical particles in `Float32Array` buffers updated in-place via `updateWindStreams(elapsedSec)` with zonal trade-wind/jet-stream curl speed and zero per-frame garbage allocation).
  - Cleanly disposes geometry, shader/point materials, and textures on unmount.
- **`Equirectangular2DMap.tsx`**:
  - Dedicated keyboard-accessible vector projection fallback supporting thermal anomaly ellipses, smoke plumes, waypoint distance measurement lines/polygons, hover geodesic inspection, and station switching.

### 2.2 Telemetry Intelligence & Chart Readouts (`src/lib/analytics.ts`, `src/components/charts/`)
- **`summarizeHourlyTemperatureInsights(hourly, tempUnit, limit = 24)`**:
  - Computes diurnal swing (`peakTemp - troughTemp`), peak/trough hour labels, maximum apparent-temperature divergence, freezing crossings (`<= 0°C` / `<= 32°F`), heat threshold hours (`>= 32°C` / `>= 89.6°F`), and peak rain probability while preserving `null` when upstream fields are missing.
- **`summarizeWindRoseInsights(hourly, windUnit)`**:
  - Synthesizes primary directional corridor share (`% of hours`), light flow (`<15 km/h`), fresh/strong bursts (`>=30 km/h`), and peak gust speed/sector.

### 2.3 Cross-Module Handoffs & Accessibility (`src/App.tsx`, `src/components/shell/AppShell.tsx`)
- **`handleAskCopilot(prompt)`**: Pre-populates `CopilotModule` (`draftQuery`) and opens the AI Environmental Copilot directly from the Command Center, 3D Planetary Explorer, or Maps & Grounding workspace.
- **Experience Mode Hotkeys**: `Alt+1` (`command`), `Alt+2` (`exploration`), `Alt+3` (`analyst`), `Alt+4` (`research`), `Alt+5` (`presentation`), safely suppressed when typing inside form inputs or `contentEditable` nodes.

---

## 3. Software vs. Hardware WebGL Guarantees

- **Hardware GPU (`!isSoftwareGl`)**: Enables smooth ambient rotation of cloud veil, smoke dispersion layer, polar aurora shader time (`uTime`), scan sweep arc, and `windStreams` when `graphicsQuality !== 'eco'`, `!prefersReducedMotion`, and `!document.hidden`.
- **Headless / Software WebGL (`isSoftwareGl === true`)**: Disables continuous background rAF churn, locks `pixelRatio = 1`, disables CSS `backdrop-filter` glass blurs above the WebGL viewport, and routes frames through deterministic `afterDraw()` sync polling so automated captures and low-GPU machines never stall.

---

## 4. Hands-On Developer Exercises (10 Practical Labs)

1. **Add a 6th Scene Director Preset**: Add a `monsoon-corridor` preset to `SCENE_DIRECTOR_PRESETS` in `src/components/globe/sceneDirector.ts` (layer `'weather'`, `showWindStreams: true`, `solarOffsetHours: -2`) and assert its count and fields in `src/lib/omniverse.test.ts`.
2. **Customize Camera Distance Clamp**: Inspect `resolvePresetCameraPose` in `sceneDirector.ts`, lower the minimum orbital clamp from `2.4` to `2.1` for close coastal zoom, and add a unit test verifying extreme zoom-in clamps at `2.1`.
3. **Add Mean Apparent Offset to Temperature Insights**: Extend `HourlyTemperatureInsights` in `src/lib/analytics.ts` with `meanApparentSpread` across valid hours and display it inside `RechartsTemperatureChart.tsx`.
4. **Expose Peak Gust Threshold in Wind Rose**: Adjust `summarizeWindRoseInsights` to also report severe gale hours (`>= 50 km/h`) and verify unit formatting under `'mph'` and `'ms'`.
5. **Color-Blind Safe Reference Dots**: Inspect `RechartsTemperatureChart.tsx` and add distinct `shape` or label formatting on peak vs. trough `ReferenceDot` markers so dark and light modes maintain strong contrast.
6. **Add a Copilot Prompt Shortcut on Air Quality**: Wire `onAskCopilot` into `AirQualityModule` using a button that pre-fills a PM2.5 + O₃ breakpoint diagnostic question for the active station.
7. **Adjust Particle Jet-Stream Speed by Quality Tier**: Pass `graphicsQuality` into `updateWindStreams(elapsedSec)` in `EarthGlobe.tsx` to slow stream advection cleanly under `balanced` mode.
8. **Extend Keyboard Mode Shortcuts**: Add `Alt+6` in `AppShell.tsx` to switch into `'focus'` mode and update the navigation shortcut aria hint.
9. **Audit Missing Data Handling**: Add a test case in `src/lib/omniverse.test.ts` where `hourly` contains mixed valid temperatures and `null` gaps, verifying `diurnalSwing` ignores `null`s instead of coercing them to `0°C`.
10. **Run Full Verification Suite**: Execute `npm test && npm run lint && npm run lint:rules && npm run build` after any modification to validate unit tests, TypeScript strictness, Firestore security rules, and Vite bundling.
