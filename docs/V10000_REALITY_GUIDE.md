# AETHERGRID V10000 — Planetary Observatory Engineering & Reality Guide

## 1. Architecture Overview

AETHERGRID pairs live scientific APIs with a unified three-layer spatial observatory architecture:

1. **Living Cosmic Atmosphere (`src/components/backgrounds/`)**
   - `cosmicEngine.ts`: Deterministic quality scaling (`eco`, `balanced`, `high`, `ultra`), 8 theme-adaptive mood palettes (`COSMIC_PRESET_REGISTRY`), focus/software-WebGL static fallbacks, and station-locked projection helpers (`computeLocationBackdropProjection`, `computeAuroraCurtainSample`).
   - `AtmosphericBackdrop.tsx`: GPU-friendly multi-layer stack combining observatory radial gradients, volumetric geomagnetic aurora curtain sheets, drifting starfields, constellation links, and an SVG geospatial meridian reticle locked to the active station coordinates.

2. **Interactive 3D Planetary Telemetry (`src/components/globe/`)**
   - `PlanetSurfaceShader.ts`: Custom `onBeforeCompile` PBR surface shader blending an astronomical solar terminator, golden-red twilight scattering band, planetary limb fresnel halo, emissive night city-light mask, and roughness-gated Blinn-Phong **ocean specular solar glint**.
   - `earthData.ts`: Procedural equirectangular Earth canvas generator with shallow continental shelf bathymetry contours, hypsometric land relief rings, seasonal/layer modes (`terrain`, `weather`, `aqi`, `night`), and matching PBR roughness/bump/night masks.
   - `EarthGlobe.tsx`: On-demand 3D scene (`RoomEnvironment` + `PMREMGenerator`, `ACESFilmicToneMapping`, software-WebGL detection + `afterDraw` synchronization, raycasted monitoring markers, multi-waypoint spherical measure tool, and seamless 2D equirectangular fallback).

3. **Observatory Surface Material Token Stack (`src/index.css` + `src/components/ui/Primitives.tsx`)**
   - Unified CSS custom properties (`--ag-bg-canvas`, `--ag-surface-0` through `--ag-surface-6`, `--ag-hairline`, `--ag-inner-rim`) across Light and Dark modes, eliminating ad-hoc color overrides and nested card clutter.
   - Interactive accessibility standards: single-purpose EPA AQI pulse halo (`.ag-aqi-pulse-halo`), `tabular-nums` monospaced metrics, accessible chart data tables, CSV telemetry bundle exports, and PDF dossier generation.

---

## 2. Verification Commands

Run the complete test, rule-lint, compile, and static analysis suite anytime from `/app/applet`:

```bash
npm test && npx tsx --test src/game/*.test.ts && npm run lint:rules
npm run lint
npm run build
```

---

## 3. Guided Codebase Exercises (8 Hands-On Challenges)

1. **Tune Ocean Specular Sharpness**: Inspect `computeOceanSpecularGlint` and the GLSL specular term in `src/components/globe/PlanetSurfaceShader.ts`, adjust the specular exponent (`42.0`), and verify day/night mask tests in `src/lib/v9000.test.ts`.
2. **Add a Custom Observatory Mood Preset**: Extend `COSMIC_PRESET_REGISTRY` and `getCosmicPresetPalette` in `src/components/backgrounds/cosmicEngine.ts`, then verify unit test coverage in `src/lib/v7000.test.ts`.
3. **Trace Solar Terminator Declination**: Trace `computeSolarSubpoint` in `src/lib/analytics.ts` to see how UTC hour offsets drive both 3D directional lighting and HUD declination readouts.
4. **Extend Procedural Coastline Shelves**: Modify the continental shelf rings in `drawProceduralEarthCanvas` (`src/components/globe/earthData.ts`) and inspect how roughness masks (`drawProceduralEarthMasks`) keep land matte while oceans catch solar glint.
5. **Audit Accessible Chart Tables**: Toggle the data table view in `DualLineChart` and `WindRoseChart` (`src/components/charts/TelemetryCharts.tsx`) to verify semantic `<caption class="sr-only">` markup and numeric alignment.
6. **Add a Derived Risk Dimension**: Inspect the 5-dimension risk scoring model in `src/lib/analytics.ts` alongside its unit tests in `src/lib/analytics.test.ts`.
7. **Profile Software-WebGL Safety**: Inspect how `detectSoftwareWebGL()` in `EarthGlobe.tsx` and `AtmosphericBackdrop.tsx` automatically steps down continuous `requestAnimationFrame` loops on software compositors (`SwiftShader`).
8. **Verify Security & Rule Constraints**: Inspect `firestore.rules` and `DRAFT_firestore.rules` with `npm run lint:rules` to understand strict client-side access guarantees.
