# AETHERGRID V4000 — THE SINGULARITY EXPERIENCE: Developer & Architecture Guide

**Version:** V4000 Singularity Experience  
**Platform:** Planetary Intelligence, Environmental Analytics & Geospatial AI  
**Stack:** React 19 + TypeScript + Tailwind CSS v4 + Motion + Three.js WebGL + Express/Node + `@google/genai` + Firebase Auth/Firestore

---

## 1. Architectural Overview & What Changed in V4000

AETHERGRID V4000 transforms the planetary observatory from a multi-module dashboard into a cohesive **Planetary Observatory Workstation** without breaking or replacing working telemetry, database, or AI features.

### Major V4000 Additions
1. **Surface 00–06 Elevation System (`src/index.css`, `src/components/ui/Primitives.tsx`)**:
   - Deterministic depth hierarchy (`--ag-surface-0` through `--ag-surface-6`) calibrated across both **Dark Observatory** and **Light Cartographic** modes.
   - Components opt into surface levels cleanly via `<Panel surface={2}>` or `.ag-surface-0` .. `.ag-surface-6` utility classes without opaque white boxes obscuring the living cosmic canvas.
2. **6 Experience Modes (`src/types/aethergrid.ts`, `src/lib/analytics.ts`, `src/components/shell/AppShell.tsx`)**:
   - `command` — Balanced mission control overview (`Command Center`).
   - `exploration` — Full-immersion 3D Planetary Observatory (`Planetary Explorer`).
   - `analyst` — Dense quantitative analysis with calmed background textures (`AI/ML Intelligence Lab`).
   - `research` — Quiet provenance and satellite cross-check mode (`Research Workspace`).
   - `presentation` — Wide-format stage hiding sidebar navigation chrome (`Reports & Exports`).
   - `focus` — Zero-distraction study mode with static atmospheric fallback & reduced motion (`AI Copilot`).
   - Switching Experience Modes keeps your active station (`currentLocation`), live telemetry bundle, and user session completely intact.
3. **3D Planetary Core Enhancements (`src/components/globe/OrbitalSystem.ts`, `src/components/globe/EarthGlobe.tsx`)**:
   - **Orbital Scan Sweep Arc (`scanRing`)**: Custom additive-blended ring sector sweeping around the orbital frame with clean WebGL geometry/material disposal.
   - **Camera Panning Toggle (`enablePan`)**: User-controllable OrbitControls pan toggle alongside rotation, auto-spin, satellite imagery thermal/smoke layers, day/night terminator, and atmospheric glow.
4. **Command Center Studio (`src/components/modules/CommandCenter.tsx`)**:
   - **7-Stage Observatory Workflow Strip**: One-click progression across `Discover → Explore → Compare → Analyze → Interpret → Verify → Present`.
   - **Customize Studio Drawer**: Show/hide widgets, reorder modules (`Up` / `Down`), cycle column span density (`compact` / `standard` / `wide`), and reset to default preset (`localStorage` persisted without violating Firestore strict schema rules).
   - **Planetary Watchlist**: Live pinned station cards with Haversine geodesic distance from the primary station.
   - **Environmental Fingerprint (`computeEnvironmentalFingerprint`)**: Real-time 5-axis SVG pentagon signature normalizing Thermal Departure, Aerosol Burden, Wind Kinematics, Vapor Saturation, and Composite Hazard strictly from verified telemetry (`null` values stay `Unavailable`).
5. **13-Agent AI Intelligence Core (`src/lib/agentRegistry.ts`, `server/copilot.ts`, `src/components/modules/CopilotModule.tsx`)**:
   - Expanded from 10 to **13 specialized agents** by adding:
     - **`TERRA`** (`TERRA-Geophysical`) — Station DMS geodesy & UTC solar subpoint geometry.
     - **`VECTOR`** (`VECTOR-Kinematics`) — 8-sector Beaufort wind rose & downwind advection vectors.
     - **`SYNAPSE`** (`SYNAPSE-Synthesis`) — 5-axis Environmental Fingerprint & hourly Pearson covariance.
   - Backed by a new server-side tool **`get_geophysical_and_dispersion_audit`** whose every finite numeric output feeds directly into deterministic `VERITAS` grounding verification.
   - **Save Finding to Research Notebook**: Assistant briefings in `CopilotModule` can be saved directly into `aethergrid_research_notes` (`ResearchWorkspaceModule`).

---

## 2. Core Directory Map

```text
├── server.ts                          # Express + Vite middleware dev server & API endpoints
├── server/
│   ├── copilot.ts                     # 13-agent NEXUS router, 5 Gemini FunctionDeclarations & VERITAS audit
│   ├── providers.ts                   # Open-Meteo Forecast, AQI, ERA5 Archive, Geocoding & NASA POWER adapters
│   ├── security.ts                    # Prompt sanitization, coordinate bounds & sliding-window rate limiter
│   └── security.test.ts               # Server security & agent routing tests
├── src/
│   ├── App.tsx                        # Root state orchestrator (telemetry, auth, experience mode, layout state)
│   ├── index.css                      # Surface 00–06 CSS variables, typography, light/dark observatory themes
│   ├── types/aethergrid.ts            # Shared TypeScript interfaces across frontend & backend
│   ├── lib/
│   │   ├── analytics.ts               # Pure risk, ML, wind rose, fingerprint, mode & VERITAS functions
│   │   ├── agentRegistry.ts           # 13-agent directory & automated multi-step research workflows
│   │   ├── exporters.ts               # Formula-safe CSV, JSON, & formatted 2-page jsPDF dossier generator
│   │   ├── motion.ts                  # Experience-mode & quality-aware Motion transitions
│   │   └── *.test.ts                  # Unit tests executed via `tsx --test`
│   └── components/
│       ├── backgrounds/               # 7-layer CosmicEngine & AtmosphericBackdrop
│       ├── globe/                     # EarthGlobe Three.js WebGL scene, custom shaders, OrbitalSystem & 2D SVG map
│       ├── charts/                    # Custom SVG meteorological, pollutant, wind-rose & ML charts
│       ├── shell/                     # AppShell navigation, Experience Mode popover & CommandPalette (Ctrl+K)
│       └── modules/                   # 17 interconnected observatory workspaces
└── docs/                              # Architecture, security, demo, and developer tutorials
```

---

## 3. Running, Testing & Auditing Locally

```bash
# Install dependencies
npm install

# Run full TypeScript + backend unit test suite
npm test

# Type-check entire React + Express codebase
npm run lint

# Audit Firestore security rules
npm run lint:rules

# Build production client bundle
npm run build

# Start development server on port 3000
npm run dev
```

---

## 4. Troubleshooting Common Issues

| Symptom | Root Cause | Resolution |
| --- | --- | --- |
| `PERMISSION_DENIED` on Firestore user preferences write | Adding extra UI-only fields (`experienceMode`, `widgetOrder`) into `/users/{uid}` payload that are not whitelisted in `firestore.rules` | Keep UI layout state in `localStorage` (`aethergrid_prefs`) and send only schema-whitelisted fields (`theme`, `tempUnit`, `windUnit`, `defaultLocation*`) in `saveUserPreferencesToCloud()`. |
| `WebGL` black canvas or high GPU fan speed | High DPR + volumetric passes on software rasterizers (`SwiftShader`) | `cosmicEngine.ts` and `EarthGlobe.tsx` detect software WebGL / `eco` profile / `focus` mode and cap DPR or fall back smoothly to the 2D Cartographic SVG Map. |
| `VERITAS CAUTION` badge in Copilot | Reply cited ungrounded numbers or omitted trailing `Sources:` line | Ensure every number returned by `get_geophysical_and_dispersion_audit` or other server tools is pushed into `telemetryNumbers` in `server/copilot.ts`. |
| Build fails on missing `lucide-react` icon or unused import | TypeScript strict checks | Run `npm run lint` (`tsc --noEmit`) before `npm run build` to catch icon/type issues immediately. |

---

## 5. 10 Hands-On Developer Exercises

Complete these progressive exercises to master every layer of AETHERGRID V4000:

1. **Exercise 1 — Add a Surface Elevation Token Test**: Open `src/index.css` and trace how `--ag-surface-0` through `--ag-surface-6` shift luminance between `:root` and `.dark`. Apply `surface={6}` to a modal container and verify contrast ratios stay `>= 4.5:1`.
2. **Exercise 2 — Create a Custom 7th Experience Mode**: In `src/types/aethergrid.ts` and `src/lib/analytics.ts`, trace `EXPERIENCE_MODES`. Add a hypothetical `'field-tablet'` mode with `density: 'compact'` and `calmBackdrop: true`, then extend `analytics.test.ts` to assert its defaults.
3. **Exercise 3 — Extend Environmental Fingerprint**: Inspect `computeEnvironmentalFingerprint()` in `src/lib/analytics.ts`. Add a 6th optional axis (e.g., `UV Radiation Load` using `bundle.current.uvIndex`), ensuring `null` UV inputs return `score: null` and `rawLabel: 'Unavailable'`.
4. **Exercise 4 — Customize Three.js Orbital Scan Sweep**: Read `createOrbitalSystem()` in `src/components/globe/OrbitalSystem.ts` and `EarthGlobe.tsx`. Adjust the `scanRing` angular sweep speed and verify that every `BufferGeometry` and `Material` created is pushed into `disposables` for unmount cleanup.
5. **Exercise 5 — Add a Widget Preset in Command Center**: Trace `handleResetLayout()` in `src/App.tsx` and the Customize Studio controls in `src/components/modules/CommandCenter.tsx`. Add an "Air Quality Priority" one-click preset ordering `['air-quality', 'fingerprint', 'risk-alerts', ...]`.
6. **Exercise 6 — Inspect Formula-Safe CSV Escaping**: Read `escapeCsvCell()` in `src/lib/exporters.ts` and its unit tests in `server/security.test.ts`. Test how leading `=`, `+`, `-`, `@` formulas are neutralized while preserving negative temperatures like `-12.5`.
7. **Exercise 7 — Trace 13-Agent Routing & Tool Calls**: Examine `classifyAgentTeam()` and `get_geophysical_and_dispersion_audit` in `server/copilot.ts`. Submit a question containing `"wind rose"` and `"fingerprint"` in Copilot Chat and watch both `VECTOR` and `SYNAPSE` appear in the trace badges.
8. **Exercise 8 — Author a New Automated Research Workflow**: Study `RESEARCH_WORKFLOWS` in `src/lib/agentRegistry.ts` and `handleRunWorkflow()` in `src/components/modules/CopilotModule.tsx`. Add an `AbortController`-cancellable workflow combining `TERRA` solar geometry with NASA POWER cross-validation.
9. **Exercise 9 — Verify Missing Data Discipline**: Mock an Open-Meteo upstream response returning `pm25: null` and `usAqi: null`. Confirm that `CommandCenter`, `AirQualityModule`, `computeEnvironmentalFingerprint()`, and `TelemetryCharts` render `—` / `Unavailable` instead of coercing `0`.
10. **Exercise 10 — Multi-Viewport Browser Audit**: Use headless Playwright across `1440×900`, `768×1024`, and `390×844` to assert `document.documentElement.scrollWidth <= window.innerWidth`, zero `console.error` events, and clean mobile sticky header sizing.
