# AETHERGRID ∞ — V2000 OMEGA PRIME: Master Audit, Design System & Traceability

**Classification**: Production-Grade Planetary Intelligence & Geospatial AI Workstation Transformation  
**Audit Date**: 2026-12-11  
**Tagline**: *Understand Our Planet. Anticipate Change. Engineer a Better Future.*

---

## 1. TEAM 01 — Existing Project Inspection & Capability Inventory

An exhaustive inspection of `/app/applet` verified the following operational foundation (zero modules deleted or replaced):

| Layer | Existing Modules & Assets | Current Strengths | Identified V2000 Gaps |
| --- | --- | --- | --- |
| **Shell & Tokens** | `AppShell.tsx`, `CommandPalette.tsx`, `LocationSearch.tsx`, `index.css` | 5-group 23-route observatory sidebar, sticky 56px topbar (`<15%` mobile height), `Cmd/Ctrl+K` palette, dark/light dual theme. | Inline Framer Motion durations/easings scattered across views rather than unified `motion.ts` tokens synced to `graphicsQuality`. |
| **Living Background** | `AtmosphericBackdrop.tsx` | Radial light fields (zero `backdrop-filter`), particle starfield canvas, SwiftShader software-WebGL fallback, section-aware moods. | Particle canvas lacked subtle high-altitude jet-stream / aurora flow ribbons reacting meaningfully to telemetry views (`eco`/reduced-motion gated). |
| **3D Planetary Earth** | `EarthGlobe.tsx`, `OrbitalSystem.ts`, `globeOverlays.ts`, `earthData.ts` | Three.js Earth with UTC solar terminator, Fresnel limb shader, Thermal Anomalies & Smoke Dispersion overlays, DMS coords, Haversine & spherical area measurement, 2D SVG fallback. | Strong baseline; keep protected and ensure clean disposal + high-contrast legends. |
| **Charts & Viz** | `TelemetryCharts.tsx`, `WeatherAndAqiViews.tsx`, `ForecastAndMLModule.tsx` | `DualLineChart` (crosshair, zoom presets, CSV export, a11y table, fullscreen), `BarSeriesChart`, `RadarRiskChart`, `CalendarHeatmapChart`, `ScatterRegressionChart`, `DistributionHistogramChart`. | Missing a meteorological **8-Sector Wind Rose (`WindRoseChart`)** computed from real hourly speed/direction series, and an **Hourly Diurnal Intensity Heatmap (`HourlyHeatmapChart`)** for 48h thermal/rain/AQI cycles. |
| **AI Multi-Agent & Copilot** | `CopilotModule.tsx`, `IntelligenceSuiteModule.tsx`, `server/copilot.ts` | `NEXUS` routing (`ORBIT`, `ATMOS`, `AERIS`, `ATLAS`, `CHRONOS`, `PREDICT`, `SENTINEL`, `INSIGHT`), 4 Gemini tool functions, deterministic `VERITAS` evidence verifier, Search/Maps grounding, cloud/local threads. | No inspectable **AI Agent Observatory & Multi-Step Research Workflows** panel documenting authorized agent tools, honest boundaries, and cancellable real-API multi-step workflows (`Location Brief`, `Station Benchmark`, `Data Quality Audit`, `30d Anomaly Brief`). |
| **Security & Persistence** | `server.ts`, `server/security.ts`, `firestore.rules`, `src/lib/firebase.ts` | Rate-limited Express API, server-only `GEMINI_API_KEY`, owner-scoped Firestore rules validated via ESLint, `localStorage` fallback. | Maintain strict parity; avoid touching Firestore rules unless required. |

---

## 2. TEAM 02 — Design & Motion System Architecture

### 2.1 MotionToken Specification (`src/lib/motion.ts`)
| Token | Duration (Balanced/High/Ultra) | Eco / Reduced Motion | Easing / Physics | Usage |
| --- | --- | --- | --- | --- |
| `instant` | `100ms` | `0ms` | `[0.2, 0, 0, 1]` | Hover highlights, toggle buttons, crosshair snap |
| `fast` | `150ms` | `0ms` | `[0.16, 1, 0.3, 1]` | Nav pills, badge reveals, inline notices |
| `standard` | `220ms` | `0ms` | `[0.16, 1, 0.3, 1]` | Module transitions, chat message entrance |
| `slow` | `320ms` | `0ms` | `[0.16, 1, 0.3, 1]` | Observatory Hero card settlement |
| `springNav` | `stiffness: 420, damping: 34` | Instant snap | Spring | Active sidebar indicator (`layoutId`) |

### 2.2 Graphic Experiment Matrix
| Experiment | Implementation | Purpose | Perf Budget & Safeguards | Accessibility Fallback |
| --- | --- | --- | --- | --- |
| **G1: Atmospheric Streamlines & Particle Drift** | 2D `<canvas>` in `AtmosphericBackdrop.tsx` (20fps throttled `now - lastDraw >= 50ms`) | Communicates upper-air circulation & deep-space observatory depth without competing with foreground telemetry. | Auto-pauses when `document.hidden`; disabled under `eco`, software WebGL, or `prefers-reduced-motion`. Zero `backdrop-filter`. | Crisp static gradient + coordinate grid (`aria-hidden="true"`). |
| **G2: 8-Sector Wind Rose SVG** | `WindRoseChart` + `computeWindRoseBins` | Visualizes real hourly 48h wind direction predominance + Beaufort speed tiers for urban dispersion and aviation planning. | Pure deterministic SVG (<20ms compute, zero heavy WebGL). | Inline text breakdown + `Show Table` accessible numeric grid. |
| **G3: Diurnal 48h Intensity Heatmap** | `HourlyHeatmapChart` + `buildHourlyHeatGrid` | Exposes diurnal thermal crests, rainfall bursts, and boundary-layer AQI accumulation by hour block & day. | Pure SVG/DOM matrix with keyboard-focusable cells & tabular summary. | Explicitly displays units, min/max bounds, and `Unavailable` for `null` cells. |
| **G4: Inspectable Agent Observatory** | `AgentDirectoryPanel` + `agentRegistry.ts` | Clarifies exact tool scope, dataset permissions, and cancellable `AbortController` research workflows. | Runs over existing cached `/api/*` routes; no polling storms or fake progress tickers. | Clear step states (`idle`, `running`, `completed`, `cancelled`, `error`). |

---

## 3. P0–P3 V2000 Requirements Traceability Register

- **P0 — Motion Design System & Living Background**: `src/lib/motion.ts`, `src/components/backgrounds/AtmosphericBackdrop.tsx`, `src/components/shell/AppShell.tsx`, `src/components/modules/CommandCenter.tsx`.
- **P1 — Meteorological Visualization Studio (`WindRoseChart` + `HourlyHeatmapChart`)**: `src/lib/analytics.ts`, `src/lib/analytics.test.ts`, `src/components/charts/TelemetryCharts.tsx`, `src/components/modules/WeatherAndAqiViews.tsx`.
- **P2 — AI Agent Observatory & Verifiable Research Workflows**: `src/lib/agentRegistry.ts`, `src/lib/agentRegistry.test.ts`, `src/components/modules/CopilotModule.tsx`.
- **P3 — Documentation & Verification Discipline**: `README.md`, `docs/LEARNING_GUIDE.md`, Playwright visual & mobile checks, unit tests, `compile_applet`, `lint_applet`.
