# AETHERGRID ∞ — V∞ NEXUS Transformation Documentation

## 1. Multi-Discipline Platform Audits

### Audit A — Product & Scientific Rigor
- **Observed vs. Forecast vs. Reanalysis Separation**: Live observations (`Open-Meteo Forecast` instantaneous conditions), 48h/7-day NWP projections, `ERA5` historical daily archives, and `NASA POWER` satellite cross-checks are tagged explicitly per module and linked inside the new **Environmental Context Graph** (`context-graph`).
- **Missing-Field Preservation**: Unreported parameters (`temperatureC`, `pm25`, `usAqi`, `no2`, `so2`, `co`, `o3`, risk sub-indices) remain strictly `null`—never coerced to `0`—and surface as explicit audit badges in `ContextGraphModule` and `PdfExportDialog`.
- **Unit & Time-Window Guards**: `buildEnvironmentalContextGraph` flags asymmetric forecast horizon lengths (e.g., Weather 48–168h vs. AQI hourly lengths) and guards against conflating short synoptic windows with 30-year climatological normals.

### Audit B — Visual & Observatory Craft
- **Obsidian-Observatory Surface Hierarchy**: Updated `html.dark` tokens in `src/index.css` (`#030711` void → `#060E1B` / `#0A1726` / `#102238` / `#172D43` surfaces; cyan `#6BEAF4`, teal `#46D9C5`, green `#63DCA1`, amber `#F2B96F`, orange `#F18B55`, red `#F16D79`; `#EFF7FC` / `#A5B8C9` / `#72899D` typography) while preserving high-contrast Light theme readability.
- **Iconography Hygiene**: Replaced raw `'✓ '` / `'○ '` text strings in `CommandCenter.tsx` Studio widget toggles with Lucide `Check` and `Circle` icons.
- **Interactive Telemetry Motion & Audio**: Smooth numeric count-ups (`TickerValue`), spatial audio chimes (`sound.ts`), and 6-engine `AtmosphericBackdrop` calibrated by graphics quality and motion profile.

### Audit C — Principal Engineering & Architecture
- **4D Spatio-Temporal Globe Sync**: `EarthGlobe` accepts synchronized `timelineHour` / `onTimelineHourChange` props (driven from `CommandCenter` in stage mode or via Explorer's 4D timeline scrubber) that simultaneously project telemetry (`projectedBundle`), astronomical solar terminator UTC offset, 3D particulates, and wind/pressure front vectors.
- **Split 3D + 2D Spatial Mode**: Planetary Explorer supports `3D | Split | 2D` view switching with automatic `ResizeObserver` / `requestResize` updates and resilient WebGL context-loss fallback.
- **Expanded AI Agent Ecosystem**: Expanded from 14 to **19 specialist agents** across `src/lib/agentRegistry.ts` and `server/copilot.ts` (`ORBIT`, `ATMOS`, `AERIS`, `ATLAS`, `CHRONOS`, `PREDICT`, `SENTINEL`, `INSIGHT`, `HELIOS`, `VERITAS`, `TERRA`, `VECTOR`, `SYNAPSE`, `SPECTRA`, `ARCHIVIST`, `NAVIGATOR`, `OBSERVER`, `SYNTHESIS`, `NEXUS`).
- **Developer Platform (`developer-platform`)**: Documents verified Express routes (`/api/environment/bundle`, `/api/history`, `/api/research/datasets`, `/api/compare`, `/api/ml/analyze`, `/api/copilot/chat`, `/api/providers/status`) with copyable cURL/TypeScript snippets and live GET endpoint testing.

### Audit D — Security & Performance
- **API Key Isolation**: All Gemini calls execute exclusively server-side (`server/copilot.ts`, `server/aiStudios.ts`); no secrets are bundled to Vite client code.
- **Performance Discipline**: Paced WebGL rendering (`on-demand` + software-GL `fenceSync` guard), explicit Three.js geometry/material/texture disposal on unmount, and pure logic separated cleanly for `node:test` verification.

---

## 2. Requirements Traceability Register

| ID | Priority | Existing State | Desired State | Engineering Approach | Acceptance Criteria | Affected Files | Verification | Status |
|---|---|---|---|---|---|---|---|---|
| `NX-01` | P0 | Dark tokens used older slate stops; widget list used `'✓'`/`'○'` strings | Unified Obsidian-Observatory palette + clean Lucide icons | Update `html.dark` tokens in `src/index.css`; swap text glyphs for Lucide `Check`/`Circle` | WCAG AA contrast; zero emoji/glyph slop | `src/index.css`, `src/components/modules/CommandCenter.tsx` | Chromium visual audit + lint | Done |
| `NX-02` | P0 | No interactive provenance/lineage graph module | Interactive Environmental Context Graph with missing-field & period guards | Implement pure `buildEnvironmentalContextGraph` + `ContextGraphModule` SVG topology & inspector | 9 nodes, 10 edges, null fields preserved, live NASA POWER cross-check | `src/lib/contextGraph.ts`, `src/lib/contextGraph.test.ts`, `src/components/modules/ContextGraphModule.tsx` | `npm test` + Playwright | Done |
| `NX-03` | P0 | `EarthGlobe` static `bundle` snapshot + binary 3D/2D toggle | Synchronized 4D timeline (`0..47h`) + Split `3D \| Split \| 2D` viewport | Add `timelineHour` projection, solar offset coupling, and responsive grid Split layout | Slider/Play updates solar terminator, HUD, wind fronts & KPIs; Split shows 3D+2D side-by-side | `src/components/globe/EarthGlobe.tsx`, `src/components/modules/CommandCenter.tsx` | Build + Playwright Split capture | Done |
| `NX-04` | P1 | 14 specialist AI agents | 19 specialist AI agents (`SPECTRA`, `ARCHIVIST`, `NAVIGATOR`, `OBSERVER`, `SYNTHESIS`) | Extend `AgentId`, `AETHERGRID_AGENT_DIRECTORY`, `RESEARCH_WORKFLOWS`, and `classifyAgentTeam` | 19 agents registered and keyword-routed cleanly | `src/types/aethergrid.ts`, `src/lib/agentRegistry.ts`, `server/copilot.ts`, `src/components/modules/CopilotModule.tsx` | `npm test` (agentRegistry & v6000 tests) | Done |
| `NX-05` | P1 | No dedicated API/Architecture developer console | `DeveloperPlatformModule` with verified endpoint schemas & live test runner | Create `DeveloperPlatformModule` wired under Platform nav & CommandPalette | Accurate live routes, cURL/TS snippets, live GET tester, 12 exercises | `src/components/modules/DeveloperPlatformModule.tsx`, `src/components/shell/AppShell.tsx`, `src/components/shell/CommandPalette.tsx`, `src/App.tsx` | Build + Playwright verification | Done |

---

## 3. Architecture & Developer Guide

- **Frontend Shell**: `src/App.tsx` -> `src/components/shell/AppShell.tsx` -> `AtmosphericBackdrop` (6-layer canvas/SVG ambient observatory) + `CommandPalette` (`Cmd/Ctrl+K`).
- **3D WebGL Engine**: `src/components/globe/EarthGlobe.tsx` + `PlanetSurfaceShader.ts` + `CloudShader.ts` + `AtmosphereShader.ts` + `OrbitalSystem.ts` + `Equirectangular2DMap.tsx`.
- **Pure Domain Logic**: `src/lib/analytics.ts`, `src/lib/contextGraph.ts`, `src/lib/globeOverlays.ts`, `src/lib/exporters.ts`, `src/lib/pdfExporter.ts`, `src/lib/sound.ts`, `src/lib/agentRegistry.ts`.
- **Express Backend**: `server.ts`, `server/providers.ts`, `server/copilot.ts`, `server/aiStudios.ts`, `server/geminiClients.ts`, `server/liveWs.ts`, `server/security.ts`.

---

## 4. Twelve Developer Ownership Exercises

1. Calibrate risk weights & sub-indices in `src/lib/analytics.ts` and `server/providers.ts`.
2. Add custom lineage rules in `src/lib/contextGraph.ts` & `src/lib/contextGraph.test.ts`.
3. Tune twilight scattering & ocean specular uniforms in `src/components/globe/PlanetSurfaceShader.ts`.
4. Extend wind/front geometry in `src/components/globe/OrbitalSystem.ts` & `src/lib/globeOverlays.ts`.
5. Configure graphics-tier presets in `src/components/backgrounds/cosmicEngine.ts`.
6. Register new specialist domains in `src/lib/agentRegistry.ts` & `server/copilot.ts`.
7. Add statistical models in `src/lib/analytics.ts` and `server/providers.ts`.
8. Customize PDF/CSV report layouts in `src/lib/pdfExporter.ts` & `src/lib/exporters.ts`.
9. Refine spatial Web Audio synthesis in `src/lib/sound.ts`.
10. Audit Firebase sync & security rules in `src/lib/firebase.ts` & `firestore.rules`.
11. Extend Command Palette intent matching in `src/components/shell/CommandPalette.tsx`.
12. Run `npm test`, `npm run lint:rules`, `npm run build`, and Playwright browser audits after every change.
