# AETHERGRID System Architecture

AETHERGRID is a dual-runtime React 19 + TypeScript environmental intelligence observatory backed by an Express + WebSocket (`ws`) API gateway, deterministic scientific analytics, Firebase Auth/Firestore persistence, and optional Google Gemini server-side orchestration.

---

## 1. End-to-End Architecture

```mermaid
flowchart TB
  subgraph Client["Browser Client (React 19 + TypeScript + Vite 8)"]
    Shell["AppShell (27 Modules · 5 Nav Groups · Command Palette)"]
    Three["Three.js WebGL Planetary Explorer & 3D Station"]
    EDRG["Decision Intelligence & Proposed EDRG Engine"]
    EvalLab["Irys vs. Gemini & VERITAS Evaluation Lab"]
    Charts["Recharts Telemetry, History & ML Lab"]
    ApiAdapter["src/lib/apiClient.ts (Backend Probe + Static Client Fallback)"]
  end

  subgraph Core["Shared Pure Scientific Core (src/lib/)"]
    Providers["providersCore.ts (Open-Meteo, ERA5, NASA POWER, Cache, Zero-Fabrication Fallbacks)"]
    Risk["analytics.ts (Multi-Hazard Risk, OLS, Z-Score, Pearson r, Holdout, Calibrated VERITAS)"]
    Graph["contextGraph.ts (Lineage & Compatibility Graph)"]
    Decision["decisionIntelligence.ts (10-Stage Dossier, EDRG, SHA-256 Manifest)"]
    BenchCore["benchmarkCorpus.ts & benchmarkEvaluator.ts (aethergrid-eval-v1.0.0 · CI95)"]
  end

  subgraph Server["Node.js Backend (server.ts · Optional for Static Builds)"]
    Gateway["Express API Gateway (/api/* · Rate Limits · Trust Proxy · Security Headers)"]
    Copilot["server/copilot.ts (NEXUS + Conflicts + Digest + 5 Tools + Timeout Fallback)"]
    BenchRunner["server/benchmarkRunner.ts & irysLongContext.ts (Waitlist Fail-Closed Adapter)"]
    Studios["server/aiStudios.ts (Gemini Docs, Deep Research, Decisions, Media)"]
    LiveWS["server/liveWs.ts (/api/live-ws Gemini Live Audio Bridge)"]
  end

  subgraph External["External APIs & Persistence"]
    OpenMeteo["Open-Meteo (Weather NWP, CAMS US EPA AQI, Geocoding, ERA5 Archive)"]
    NasaPower["NASA POWER (CERES / MERRA-2 Cross-Validation)"]
    Gemini["Google Gemini API (@google/genai · Server-Side Only)"]
    IrysAPI["Irys Long-Context API (irys.ai/irys-api · Waitlist-Gated · Fail-Closed)"]
    Firebase["Firebase Auth + Cloud Firestore (Owner-Scoped via firestore.rules)"]
  end

  Shell --> Three
  Shell --> EDRG
  Shell --> EvalLab
  Shell --> Charts
  Shell --> ApiAdapter
  Shell --> Firebase

  ApiAdapter -->|"JSON /api/* available"| Gateway
  ApiAdapter -->|"Static Mode (404 / file://)"| Providers
  ApiAdapter -->|"Offline Baseline Fallback"| BenchCore

  EDRG --> Decision
  EvalLab --> BenchCore
  Decision --> Graph
  Decision --> Risk
  Gateway --> Providers
  Gateway --> Copilot
  Gateway --> BenchRunner
  Gateway --> Studios
  Server --> LiveWS

  Providers --> OpenMeteo
  Providers --> NasaPower
  Copilot --> Gemini
  BenchRunner --> Gemini
  BenchRunner --> IrysAPI
  Studios --> Gemini
  LiveWS --> Gemini
```

---

## 2. 10-Stage Decision Intelligence & Proposed EDRG Flow

```mermaid
flowchart LR
  S1["1. Location & WGS84 Anchor"] --> S2["2. Multi-Source Ingestion"]
  S2 --> S3["3. Context & Lineage Graph"]
  S3 --> S4["4. Live Weather & US EPA AQI"]
  S4 --> S5["5. NWP 72h/10d Forecast"]
  S5 --> S6["6. ERA5 Archive & NASA POWER Parity"]
  S6 --> S7["7. Explainable 5-Dim Hazard Risk"]
  S7 --> S8["8. Cross-Dataset Compatibility Audit"]
  S8 --> S9["9. Proposed EDRG 6-Dim Score"]
  S9 --> S10["10. Action Guidance & SHA-256 Provenance Manifest"]
```

---

## 3. Dual-Runtime Architecture (`Backend` vs `Static Client Mode`)

AETHERGRID supports two execution topologies without diverging core scientific math:

1. **Full-Stack Express + WebSocket (`npm run dev` / `NODE_ENV=production npm start`)**:
   - Serves the SPA and `/api/*` + `WS /api/live-ws` on port `3000`.
   - Keeps `GEMINI_API_KEY` strictly on the server inside `server/copilot.ts`, `server/aiStudios.ts`, and `server/liveWs.ts`.
   - Shares the exact same `src/lib/providersCore.ts` telemetry parser, TTL cache (`5 min`), and `src/lib/analytics.ts` calculators used on the client.
2. **Static Client Mode (`src/lib/apiClient.ts` automatic fallback)**:
   - Triggered when `/api/*` returns `404`/`405`/non-JSON (for example on a static edge host without Express) or under `file://` Offline Edition exports.
   - Weather, US EPA AQI, 72h/10d forecasts, ERA5 history, NASA POWER cross-checks, city comparisons, ML statistical analysis, Decision Intelligence (`EDRG`), 3D WebGL, and PDF/CSV/JSON exports continue working directly in the browser via CORS-enabled Open-Meteo and NASA POWER endpoints.
   - AI Copilot and Gemini AI Studios surface an explicit `STATIC_AI_UNAVAILABLE_MESSAGE` notice instead of fabricating answers.

---

## 4. Scientific Data-Integrity Guarantees

- **Zero Synthetic Telemetry Fabrication (`src/lib/providersCore.ts`)**: When an upstream provider times out (`8s` request timeout) or errors, `buildFallbackBundle()` emits `isFallback: true` with strict `null` values (`hourly: []`, `daily: []`, `temperatureC: null`, `usAqi: null`, `risk.overallScore: null`). If only weather fails while air quality succeeds, live AQI observations are preserved alongside `null` weather fields.
- **Explicit Evidence Tier Separation**: Current analyses, NWP guidance (`~1–11 km`), CAMS regional chemistry (`~40 km`), ERA5 reanalysis (`~25 km`), NASA POWER MERRA-2/CERES climatology (`~55 km`), explainable composite indicators, and ML projections are tagged and audited rather than merged invisibly.
- **UI Honesty**: `VERITAS` grounding (`src/lib/analytics.ts`) is documented as deterministic source-attribution and numeric-match auditing against tool context, not peer-reviewed scientific verification. `EDRG` is explicitly labeled as a *"Proposed framework developed for further testing and validation (not an established scientific standard)"*.

---

## 5. Module Organization (27 Interactive Modules)

Located in `src/components/shell/AppShell.tsx` and `src/App.tsx`:

- **Observatory (6)**: `command-center`, `planetary-explorer`, `maps-grounding`, `weather`, `air-quality`, `forecast`.
- **Analysis & Decision (10)**: `decision-intelligence` *(flagship)*, `benchmark-lab` *(Irys & Eval Lab)*, `risk-center`, `climate-history`, `city-intelligence`, `copilot`, `intelligence-suite`, `ml-lab`, `research-workspace`, `context-graph`.
- **AI & Spatial Studios (4)**: `voice-audio-lab`, `creative-media-lab`, `spatial-game-lab`, `sentinel-game`.
- **Operations (3)**: `alerts`, `reports`, `saved-locations`.
- **Platform (4)**: `data-sources`, `developer-platform`, `profile`, `admin-monitor`.

---

## 6. Security & Persistence Controls

- **Express API Security (`server.ts`)**: `trust proxy = 1`, sliding-window per-IP rate limiting (stricter `8 req/min` tier on media/research endpoints), `Cache-Control: no-store` on `/api/*`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, strict JSON body cap, HTTP/HTTPS citation URL filtering, and active-SVG blocking on multimodal uploads.
- **WebSocket Protection (`server/liveWs.ts`)**: Validates upgrade `Origin` against allowed hosts (preventing Cross-Site WebSocket Hijacking), enforces upgrade rate limiting, and caps concurrent Live API sessions.
- **Firestore Security (`firestore.rules` & `DRAFT_firestore.rules`)**: Audited with `@firebase/eslint-plugin-security-rules` (`npm run lint:rules`). Requires `request.auth != null` and enforces strict owner-only isolation (`uid == request.auth.uid`) plus schema/length checks on `userProfiles`, `savedLocations`, `alertRules`, `alertNotifications`, `mlExperimentRuns`, and `reportLogs`.
