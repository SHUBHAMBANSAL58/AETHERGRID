# AETHERGRID V∞ ULTIMATE — Planetary Intelligence Operating System Guide

## 1. System Architecture & Runtime Stack

AETHERGRID operates as a unified single-host Express + Vite React SPA (`server.ts` on port `3000`) backed by live meteorological/atmospheric providers, Google Maps & Gemini server-side proxies, and strict owner-scoped Firebase Firestore persistence.

- **Server Entry (`server.ts`, `server/*.ts`)**:
  - `server/providers.ts`: Proxies live Open-Meteo weather, air quality, geocoding, ERA5 reanalysis history, and NASA POWER radiative/surface cross-validation with short-lived in-memory TTL caching and honest upstream availability tracking (`getProviderStatuses()`).
  - `server/copilot.ts`: Coordinates multi-agent routing over verified tool calls (`get_current_weather`, `get_air_quality`, `compare_cities`, `get_historical_weather`, `get_forecast_summary`, `get_risk_methodology`) paired with the **VERITAS** post-generation numeric grounding auditor.
  - `server/aiStudios.ts`: Dedicated Gemini Studio API endpoints (document/image intelligence, deep research, video/audio/TTS/music, semantic embeddings) with safe error surfacing when paid models or keys are unavailable.
  - `server/security.ts`: Coordinate clamping (`parseLocationQuery`), prompt sanitization (`sanitizeUserPrompt`), tool argument cleaning (`sanitizeToolCityName`), and sliding-window rate limiters (`createSlidingWindowLimiter`).

- **Client Application (`src/App.tsx`, `src/components/`)**:
  - `src/components/shell/AppShell.tsx`: Collapsible Observatory Sidebar, sticky `< 56px` utility bar with Experience Modes (`command`, `exploration`, `analyst`, `research`, `presentation`, `focus`), Graphics Quality tiers (`eco`, `balanced`, `high`, `ultra`), Cosmic Presets (`COSMIC_PRESET_REGISTRY`), Notification Center, `Cmd/Ctrl+K` Command Palette, and Spatial Web Audio cues (`src/lib/sound.ts`).
  - `src/lib/analytics.ts`: Pure deterministic TypeScript engines for WMO weather mapping, US EPA AQI scaling, 5-dimension Explainable Risk scoring, what-if stress sensitivity, rolling Z-score anomaly detection, OLS linear trend regression, 8-sector wind rose binning, 3-hour diurnal heat matrices, unit conversions (`convertTemperature`, `convertWindSpeed`), and data completeness ratios (`computeSeriesCompleteness`).

---

## 2. Six-Layer Cosmic Background Engine (`src/components/backgrounds/`)

`AtmosphericBackdrop.tsx` paired with `cosmicEngine.ts` renders an adaptive background stack engineered to preserve foreground readability and GPU headroom:

1. **Layer 01 — Deep Space / Clinical Observatory Void**: CSS radial gradient anchored to `--ag-bg-canvas` (`#030711` dark / `#f2f6fb` light).
2. **Layer 02 & 02b — Aurora Fields & Nebula Washes**: Compositor-only transform animations (`ag-aurora-field-a/b`) without blur filters over WebGL surfaces.
3. **Layer 03 — 6-Engine Canvas Field**:
   - **Engine 1 (Starfield)**: Depth-parallaxed stars with spectral tints (`cyan`, `teal`, `gold`, `white`) and beacon diffraction crosses in `high`/`ultra`.
   - **Engine 2a & 2b (Procedural Nebula & Aurora Curtains)**: Deterministic 3-octave FBM noise (`sampleProceduralNebulaNoise`) baked once per preset/theme change onto a cached `96x54` offscreen canvas, layered beneath geomagnetic curtain sheets (`computeAuroraCurtainSample`).
   - **Engine 3 (Atmospheric Cloud Wisps)**: Modulated smoothly by live station telemetry (`computeTelemetryBackdropModulation`: wind speed, cloud cover, and US AQI).
   - **Engine 5 (Constellation Network)**: Distance-attenuated particle nodes with gentle module-transition pulse.
   - **Engine 6 (Reactive Cursor Spotlight)**: Subtle pointer-following radial cone on fine-pointer desktops.
4. **Layer 04 — Precision Geospatial Coordinate Grid**: Module-adaptive SVG/CSS grid mask (`ag-grid-pattern`).
5. **Layer 05 — Topographic Isolines & Station Meridian Reticle**: SVG elevation contours and latitude/longitude crosshairs projected onto the active station via `computeLocationBackdropProjection`.
6. **Layer 06 — Directional Observatory Vignette**: Perimeter contrast framing.

Under `eco` quality, `focus` mode, `calm` motion, `prefers-reduced-motion`, or software WebGL (`SwiftShader`/`llvmpipe`), `resolveCosmicEngineConfig()` switches automatically to static single-frame rendering with zero `requestAnimationFrame` churn.

---

## 3. Interactive 3D Planetary Observatory (`src/components/globe/`)

- **`PlanetSurfaceShader.ts`**: Custom `onBeforeCompile` PBR shader on `MeshStandardMaterial` computing astronomical solar terminator blending (`computeTerminatorBlend`), golden-red atmospheric twilight scattering, view-dependent Fresnel limb glow, night-side city light emissive masking, and roughness-gated Blinn-Phong **ocean specular glint** (`computeOceanSpecularGlint`).
- **`CloudShader.ts`**: Alpha-masked translucent cloud veil modulated by solar incidence and slow zonal drift.
- **`AtmosphereShader.ts`**: Inner Rayleigh rim glow, outer Mie scattering shell, and polar aurora oval curtain shader.
- **`OrbitalSystem.ts`**: Great-circle station telemetry arcs, animated transfer pulses, zonal wind streams, scan sweep ring, latitude/longitude graticule, and instanced background stars.
- **`EarthGlobe.tsx`**:
  - `RoomEnvironment` + `PMREMGenerator` ambient IBL + `ACESFilmicToneMapping`.
  - Astronomical solar subpoint tracking + interactive UTC `-12h .. +12h` terminator scrubber.
  - Responsive portrait-aspect FOV scaling (`computeResponsiveFov`) keeping full globe and orbital rings framed on narrow viewports (`390x844`) alongside desktop (`1440x900`).
  - Software-WebGL `afterDraw` fence synchronization (`gl.fenceSync`) and a complete 2D equirectangular SVG fallback (`Equirectangular2DMap`) with Haversine path & spherical polygon area measurement.

---

## 4. 14-Agent NEXUS + VERITAS Orchestration (`src/lib/agentRegistry.ts`)

| Codename | Specialty | Verification / Grounding Role |
| :--- | :--- | :--- |
| **NEXUS** | Master Coordinator | Routes user intent and assembles tool calls |
| **ORBIT** | Orbital & Spatial Geometry | Solar declination, arcs, and Haversine distances |
| **ATMOS** | Surface Meteorology | Temperature, pressure, wind vectors, precipitation |
| **AERIS** | Atmospheric Chemistry | US EPA AQI, PM2.5, PM10, NO₂, O₃, SO₂, CO |
| **ATLAS** | Geospatial Intelligence | Multi-city station comparison and regional context |
| **CHRONOS** | Paleoclimate & ERA5 History | Historical anomaly ranges and climate windows |
| **PREDICT** | Statistical ML Lab | OLS trends, holdout MAE/RMSE, Pearson `r` |
| **SENTINEL** | Multi-Hazard Risk Engine | Explainable 0–100 thermal/cold/runoff/wind/AQI index |
| **INSIGHT** | Executive Briefing Writer | Audience-tailored summaries and PDF/CSV reports |
| **HELIOS** | Solar Physics & Radiative | Diurnal insolation, UV peaks, NASA POWER irradiance |
| **TERRA** | Land & Basin Hydrology | Coastal bathymetry, soil/runoff risk interpretation |
| **VECTOR** | Wind & Dispersion Dynamics | 8-sector wind rose corridors and gust regimes |
| **SYNAPSE** | Multimodal Research Studio | Document, audio, SVG, and world synthesis |
| **VERITAS** | Grounding & Numeric Auditor | Audits assistant numbers against live tool outputs |

---

## 5. Scientific Data Honesty, Security & Performance Guarantees

- **Missing-Value Fidelity**: Missing upstream readings remain `null` in arrays and render as `—` or `Unavailable`—never coerced to `0`. Every hourly/historical chart surfaces explicit coverage ratios via `computeSeriesCompleteness`.
- **Category Separation**: Live Open-Meteo surface observations, 48h/10-day NWP forecasts, statistical OLS/Z-score diagnostics, hypothetical scenario sliders, and procedural 3D textures are explicitly labeled in UI copy and `AttributionLine` footers.
- **Security & Rules (`firestore.rules`, `server/security.ts`)**:
  - Strict owner-only Firestore rules (`isOwner(userId)` + verified email + immutable `uid`/`createdAt` + field whitelisting), validated continuously via `npm run lint:rules`.
  - Express headers (`X-Content-Type-Options: nosniff`, `X-DNS-Prefetch-Control: off`, `Referrer-Policy`, `Permissions-Policy`), sliding-window rate limiting on `/api/copilot/chat` and analytics routes, and server-side API key isolation.

---

## 6. Developer Extension Recipes

1. **Adding a New Atmospheric Telemetry Variable**:
   - Extend `CurrentWeather` or `HourlyForecastPoint` in `src/types/aethergrid.ts`.
   - Map the Open-Meteo field (preserving `null` when missing) inside `server/providers.ts`.
   - Export unit conversions & completeness checks in `src/lib/analytics.ts`, add deterministic unit tests in `src/lib/analytics.test.ts`, and render in `WeatherAndAqiViews.tsx` or `TelemetryCharts.tsx`.
2. **Adding a Planetary Scene Director Preset or Exploration Mode**:
   - Append a preset entry to `SCENE_DIRECTOR_PRESETS` or `PLANETARY_EXPLORATION_MODES` in `src/components/globe/sceneDirector.ts`.
   - Verify camera bounds (`lat` clamped `[-85, 85]`, `distance` `[2.4, 6.5]`) via `src/lib/v6000.test.ts` and `src/lib/v7000.test.ts`.
3. **Verification Checklist Before Shipping Changes**:
   ```bash
   npm test && npx tsx --test src/game/*.test.ts && npm run lint:rules
   npm run lint
   npm run build
   ```
