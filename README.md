# AETHERGRID

**Understand the Environment. Predict Emerging Risks. Make Smarter Decisions.**

AETHERGRID is an AI-powered planetary and urban environmental intelligence platform combining live meteorological telemetry, US EPA air-quality monitoring, interactive 3D Earth visualization with custom GLSL shaders, explainable multi-hazard risk scoring, statistical ML analysis, historical ERA5 reanalysis, multi-city benchmarking, threshold alerting, audited data exports, and a 19-agent Gemini AI research & multimodal studio ecosystem.

---

## 1. Architecture Overview

1. **Full-Stack Express + React SPA (`server.ts`, `server/`, `src/`)**:
   - **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS v4 + Three.js WebGL + Recharts + Framer Motion (`motion/react`), organized into 5 navigation groups and **25 interactive modules**.
   - **Backend (`server.ts`, `server/`)**: Express + WebSocket (`ws`) server acting as a secure API gateway with sliding-window rate limiting, proxy trust (`trust proxy = 1`), 8s upstream timeouts, bounded 5-minute TTL response caching, statistical ML computation (`src/lib/analytics.ts`), and server-side Gemini SDK orchestration (`@google/genai`) so `GEMINI_API_KEY` never reaches the browser.
2. **Persistence & Security (`firestore.rules`, `src/lib/firebase.ts`)**:
   - **Firebase Authentication + Cloud Firestore** (`ai-studio-d4c6f421-3447-439f-8ede-e12739b50bd4`) store owner-scoped user profiles, saved stations, alert rules, alert notifications, ML experiment logs, and export audit logs, with `localStorage` continuity when signed out. (Cloud SQL PostgreSQL was skipped due to `DEVELOPER_EDITION_QUOTA_PER_PROJECT_EXHAUSTED` on the project.)
3. **Scientific Honesty & Uncertainty Policy**:
   - Live surface observations, Numerical Weather Prediction (NWP) forecasts, ERA5 reanalysis history, experimental statistical ML outputs, and hypothetical scenario simulations are clearly labeled and separated. Missing upstream readings remain `null` (`—` / `Unavailable`) rather than synthesized zeros.

---

## 2. Backend API & WebSocket Endpoints (`server.ts`, `server/aiStudios.ts`, `server/liveWs.ts`)

### Core Telemetry, Analytics & Copilot
| Method & Endpoint | Purpose | Primary Engine / Upstream |
| --- | --- | --- |
| `GET /api/health` | Service status, Gemini readiness, cache stats, adapter latency | Internal Registry |
| `GET /api/providers/status` | Live adapter health metrics & cache hit/miss counts | Internal Registry |
| `GET /api/cities/presets` | 12 built-in global monitoring station presets | `DEFAULT_CITIES` Registry |
| `GET /api/geocode?q=...` | Global city & coordinate search (with offline catalog fallback) | Open-Meteo Geocoding API |
| `GET /api/environment/bundle` | Live weather, 72h/10d forecasts, US EPA AQI + 6 pollutants, explainable risk | Open-Meteo Weather & Air Quality APIs |
| `GET /api/history` | Historical daily reanalysis series & summary stats (`start`..`end`) | Open-Meteo ERA5 Historical Archive |
| `GET /api/research/datasets` | Independent NASA POWER CERES/MERRA-2 cross-validation vs ERA5 | NASA POWER API + Open-Meteo ERA5 |
| `POST /api/compare` | Synchronized atmospheric & AQI comparison for up to 6 cities | Open-Meteo Multi-City Bundle |
| `POST /api/ml/analyze` | Rolling z-score anomalies, OLS trend fit, Pearson `r`, 7-day holdout eval | `src/lib/analytics.ts` + ERA5 Archive |
| `POST /api/copilot/chat` | 19-agent `NEXUS` Gemini Copilot with 5 grounded station tools, Search/Maps grounding & `VERITAS` audit | `@google/genai` (`gemini-4-hydrogen` / `gemini-3.1-flash-lite`) |

### AI Studios & Real-Time WebSocket (`/api/ai/*`, `/api/live-ws`)
| Method & Endpoint | Purpose | Model / Protocol |
| --- | --- | --- |
| `POST /api/ai/decisions` | Calibrated yes/no, choice, and rubric decision triage | `gemini-decision-1` |
| `POST /api/ai/svg-layers` | Editable layered SVG and transparent diagram synthesis | `gemini-nano-banana-3` |
| `POST /api/ai/docs/analyze` | Document analyzer (`.pdf`, `.docx`, `.xlsx`, `.pptx`, `.csv`, `.txt`, `.md`) | `gemini-4-hydrogen` + Files API |
| `POST /api/ai/research/start` & `GET /api/ai/research/:id` | Asynchronous Deep Research agent job start & polling | `deep-research-preview-04-2026` |
| `POST /api/ai/embeddings/rank` | Multimodal text/image/audio similarity search | `gemini-embedding-2` |
| `POST /api/ai/music/generate` | Streaming soundscape & audio generation | `lyria-3-clip-preview` / `lyria-3-pro-preview` |
| `POST /api/ai/video/generate` | Text-to-video and image-to-video synthesis | `gemini-omni-1.2-flash` (Interactions API) |
| `POST /api/ai/transcribe` | Audio briefing transcription | `gemini-3.5-transcribe` |
| `POST /api/ai/grounding` | Standalone Google Search or Google Maps grounding | `gemini-4-hydrogen` |
| `POST /api/ai/genie/session` | Ephemeral auth token provisioning for interactive world sessions | `models/genie-4` |
| `WS /api/live-ws` | Real-time bidirectional voice & audio telemetry bridge | Gemini Live (`gemini-3.1-flash-live-preview`) |

---

## 3. Complete 25-Module Inventory (`src/components/shell/AppShell.tsx`)

1. **Observatory**: `Command Center`, `Planetary Explorer` (3D WebGL Earth + 4-tab Explorer dock + 2D equirectangular map), `Maps & Grounding`, `Live Weather`, `Air Quality`, `Forecast Intelligence`.
2. **Analysis & Decision**: `Environmental Risk`, `Climate & History`, `City Intelligence`, `AI Copilot` (19-agent `NEXUS` + `VERITAS` audit), `Docs, Research & Triage`, `AI/ML Intelligence Lab`, `Research & Geo-Stories`, `Context Graph`.
3. **AI & Spatial Studios**: `Voice, Translate & Audio`, `SVG, Video & Match`, `3D Station & Worlds` (3D Station Inspection + Genie 4 Worlds), `Orbital Aether Sentinel` (playable HTML5 canvas atmospheric defense game).
4. **Operations**: `Alerts & Rules`, `Reports & Exports` (PDF dossier, CSV, JSON, print view, Offline HTML Edition), `Saved Locations`.
5. **Platform**: `Data Sources`, `Developer Platform`, `Profile & Settings`, `System Monitor`.

---

## 4. Analytical, Visual & Security Architecture

- **Explainable Multi-Hazard Risk (0–100)**: Weighted composite across Thermal Heat Exposure, Cold Stress, Precipitation/Runoff, Wind/Gust Hazard, and Air Quality Exposure (`US EPA AQI`), exposing inputs, weights, uncertainty bounds, and scope disclaimers.
- **3D Planetary & Atmospheric Graphics**: Modular GLSL shaders (`PlanetSurfaceShader`, `CloudShader`, `OrbitalPathShader`), 8 cosmic presets (`CosmicPresetId`), `Ultra / High / Balanced / Eco` graphics tiers, and visibility-aware `requestAnimationFrame` throttling.
- **Security Safeguards**:
  - `GEMINI_API_KEY` stays strictly server-side; Express enforces sliding-window rate limits per client IP (`trust proxy = 1`, plus stricter 8 req/min caps on high-cost AI synthesis endpoints), `Cache-Control: no-store` on `/api/*`, security response headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`), input/coordinate validation, structured JSON 400/413/404/500 error middleware, and safe HTTP URL filtering on grounding citations.
  - Copilot prompts (`server/copilot.ts`) wrap user preferences, workspace context, and chat history in explicit non-authoritative boundary tags separated from `systemInstruction`; AI Studios (`server/aiStudios.ts`) enforce MIME allowlists (excluding active SVG data-URLs) and byte caps; `/api/live-ws` (`server/liveWs.ts`) enforces WebSocket `Origin` CSWSH validation, upgrade rate limiting, and active connection caps.
  - `firestore.rules` (audited with `@firebase/eslint-plugin-security-rules`) enforces `request.auth != null`, strict owner-ID verification (`uid == request.auth.uid`), field allowlists, and type/length validation across all Firestore collections (`userProfiles`, `savedLocations`, `alertRules`, `alertNotifications`, `mlExperimentRuns`, `reportLogs`).

---

## 5. Environment Configuration & Setup

Create `.env` from `.env.example` (in AI Studio, runtime secrets are injected automatically):
- `GEMINI_API_KEY` — Required for AI Copilot, Live Voice, Deep Research, Decisions, Document Analysis, Embeddings, SVG/Video/Music Studios, and Grounding endpoints.
- `VITE_GOOGLE_MAPS_API_KEY` — Required for interactive Google Maps rendering in **Maps & Grounding** (falls back gracefully when omitted or quota-limited).
- `APP_URL` — Public service URL.
- `PORT` / `NODE_ENV` — Optional Express runtime settings (`PORT=3000` default; `NODE_ENV=production` serves compiled `dist/`).

### Commands
```bash
npm install                               # Install dependencies
npm run dev                               # Start Express + Vite dev server on port 3000
npm test                                  # Run unit tests (src/lib/*.test.ts & server/*.test.ts)
npx tsx --test src/game/*.test.ts         # Run Orbital Aether Sentinel pure-logic tests
npm run lint                              # TypeScript typecheck (tsc --noEmit)
npm run lint:rules                        # Audit Firestore security rules with ESLint
npm run build                             # Production Vite build (outputs dist/)
npm start                                 # Run production Node server (node server.ts, Node v22+)
```

---

## 6. Known Limitations & Deployment Notes

- **Optional/External Provider Scope**: Live weather, AQI, geocoding, and ERA5 history use Open-Meteo APIs, with optional solar/climatology cross-validation from NASA POWER. Direct OpenAQ ground-sensor and Copernicus satellite raster feeds are not connected.
- **API Tier Dependencies**: Streaming audio (`Lyria`), video (`gemini-omni-1.2-flash`), Genie 4 worlds (`models/genie-4`), and live voice (`gemini-3.1-flash-live-preview`) require a `GEMINI_API_KEY` enabled for those preview/paid models.
- **Interactive Auth in Browser**: Firebase Google Sign-In uses popup OAuth and requires an interactive browser session.
- **Production Runtime**: Build static client assets with `npm run build` and serve with `NODE_ENV=production npm start` on Node.js v22+.
