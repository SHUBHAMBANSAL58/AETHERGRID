# AETHERGRID Interview & Live Demonstration Package

## 1. 60-Second Project Pitch

> "I built **AETHERGRID**, a full-stack AI-powered planetary and urban environmental intelligence platform. It unifies live weather, US EPA air quality, 10-day forecasts, ERA5 historical reanalysis, NASA POWER satellite cross-validation, an interactive Three.js 3D Earth explorer with custom GLSL shaders, explainable multi-hazard risk scoring, the **10-Stage Decision Intelligence & Proposed EDRG Engine** with deterministic SHA-256 provenance manifests (`@irys/upload` tag schema), an **Irys vs. Gemini & VERITAS Evaluation Lab** running reproducible stress-test benchmarks, and a 19-agent Gemini AI Copilot (`NEXUS` orchestration + calibrated `VERITAS` verification) across 27 interconnected modules. On the engineering side, secret keys stay strictly server-side behind a rate-limited Express + WebSocket API, missing sensor measurements stay `null` instead of being faked as zero, waitlist-gated Irys APIs fail closed without fabricating results, and user data is protected by ESLint-audited Firebase Auth and Cloud Firestore security rules."

---

## 2. Live Demonstration Checklist

1. **Command Center & Onboarding**: Show live KPIs for New Delhi, the dismissible `Observatory Guide` strip, Analyst Role Lens (`Researcher` / `Climate` / `Urban` / `Operations`), and Dark/Light themes.
2. **Flagship Decision Intelligence & Proposed EDRG**: Trigger `Run ERA5 + NASA Cross-Check`, inspect the 6-dimension EDRG scorecard (`Ready` / `Caution` / `Insufficient Data`), cross-dataset scale-mismatch checks (`~1–11 km` NWP vs `~40 km` CAMS vs `~25 km` ERA5 vs `~55 km` NASA POWER), and deterministic `SHA-256` provenance manifest (`PREPARED_NOT_UPLOADED`).
3. **Irys vs. Gemini & VERITAS Evaluation Lab**: Inspect the `aethergrid-eval-v1.0.0` scorecard (`Gemini 3.5 Flash-Lite 24/24 100%` vs `Deterministic Baseline 91.67%` vs honest `BLOCKED` waitlist status for `irys.ai/irys-api`), filter `Adversarial Only` -> `test-02-prompt-injection`, and export raw JSON or Markdown reports.
4. **Planetary Explorer**: Orbit the Three.js 3D Earth, toggle `Show DMS`, turn on `Measure Area`, and switch to keyboard-accessible **2D Map Fallback**.
5. **AI/ML Intelligence Lab & Research Cross-Check**: Show trailing 7-day z-score anomalies, OLS linear temperature slope, 7-day holdout `MAE`/`RMSE`/`MAPE`, and independent NASA POWER comparison.
6. **AI Environmental Copilot**: Demonstrate `NEXUS` telemetry routing, conflict/unknown surfacing, and calibrated `VERITAS` confidence & attribution badges.
7. **Operations & Governance**: Create an alert rule in **Alerts & Rules**, preview exports in **Reports & Exports**, and inspect adapter health + Irys/Gemini status in **System Monitor**.

---

## 3. Technical Q&A Preparation

### Beginner Tier (30 Questions)
1. **What problem does AETHERGRID solve?** It unifies fragmented weather, air-quality, risk, historical, and AI explanation tools into one trustworthy geospatial workspace.
2. **Why is there both a frontend and a backend?** The backend caches external API calls, computes multi-city/ML analytics, enforces rate limits, and hides `GEMINI_API_KEY` from browsers.
3. **What frontend stack is used?** React 19, TypeScript, Tailwind CSS v4, Three.js, and Lucide icons built with Vite.
4. **Where does weather data come from?** Open-Meteo Weather Forecast API (`api.open-meteo.com`).
5. **Where does air-quality data come from?** Open-Meteo Air Quality API using the US EPA AQI (0–500) scale and 6 pollutants (PM2.5, PM10, NO₂, O₃, SO₂, CO).
6. **What happens if a sensor value is missing?** It stays `null` and renders as `—` or `Unavailable` rather than `0`.
7. **Why not show `0` when AQI is missing?** Showing `0` falsely implies clean air when telemetry is actually absent.
8. **What is the 3D Earth built with?** Three.js WebGL (`SphereGeometry`, procedural `CanvasTexture`, `OrbitControls`, `Raycaster`).
9. **What if a user's browser lacks WebGL?** AETHERGRID detects initialization/context errors and switches to an interactive 2D SVG map (`Equirectangular2DMap`).
10. **What does the Command Center show?** Current KPIs, 24-hour trajectory chart, pollutant breakdown, explainable risk score, active rule alerts, and 7-day outlook.
11. **How does global city search work?** `LocationSearch` queries `/api/geocode`, which calls Open-Meteo Geocoding with a built-in fallback catalog.
12. **What is `localStorage` used for?** Storing UI preferences, saved locations, and alert rules locally when signed out.
13. **What is Firestore used for?** Durable cloud persistence per authenticated user (`saved_locations`, `alert_rules`, `ml_experiments`, etc.).
14. **Why is Light Mode supported?** To preserve readability across low-light monitoring rooms and bright daytime environments.
15. **How are units converted?** Pure helpers in `src/lib/analytics.ts` convert °C/°F and km/h, m/s, mph consistently across KPIs and charts.
16. **What export formats exist?** CSV, JSON, programmatic multi-page executive PDF dossiers (`jsPDF` + rendered charts) alongside print view, and a standalone offline HTML demo file.
17. **What is the Offline HTML Edition?** A zero-dependency single HTML file (`/public/aethergrid-standalone.html`) using built-in sample data for offline demos.
18. **Why does AETHERGRID display disclaimers on risk scores?** Because analytical composites are decision-support tools, not official government emergency warnings.
19. **How is mobile layout handled?** Sidebar collapses into a slide-over drawer and grids stack vertically without horizontal overflow.
20. **What is Express's role in `server.ts`?** Serving `/api/*` endpoints and mounting Vite middleware in dev (or `dist/` in production) on port 3000.
21. **How are charts rendered?** Custom responsive SVG charts (`DualLineChart`, `BarSeriesChart`, `RiskRadarChart`) with hover inspection.
22. **What is WMO weather code interpretation?** Mapping numeric WMO codes (e.g., `0` = Clear sky, `95` = Thunderstorm) via `interpretWeatherCode`.
23. **How do saved locations work?** Users bookmark/remove cities in Command Center or Saved Locations, syncing to Firestore when signed in.
24. **What does `System Monitor` display?** Upstream adapter status (`healthy`/`degraded`/`offline`), average latency ms, cache hits/misses, and Gemini configuration status.
25. **Why use `tabular-nums` in typography?** So numbers in KPI cards, tables, and coordinates align vertically without jitter when values update.
26. **What happens if the user enters invalid coordinates?** `parseLocationQuery` rejects out-of-range lat/lon (`[-90,90]`, `[-180,180]`) and safely falls back.
27. **How are errors surfaced in UI?** Explicit `ErrorBanner` components with retry buttons instead of silent failures.
28. **How are icons implemented?** Crisp `lucide-react` vector icons paired with clear text labels.
29. **What is the purpose of `.env.example`?** Documenting required environment variable names without committing actual secrets.
30. **How do you run the tests?** `npm test` runs Node's built-in `node:test` runner via `tsx`.

### Intermediate Tier (30 Questions)
1. **How does the 5-minute server cache work?** `server/providers.ts` caches upstream JSON keyed by endpoint/coords/date with `CACHE_TTL_MS = 300000` and tracks cache hit/miss telemetry.
2. **How are upstream timeouts and retries handled?** `fetchJsonWithRetry` uses `AbortSignal.timeout(8000)` with 1 bounded retry after 350ms before marking the adapter degraded/offline.
3. **How does the Explainable Risk Engine calculate scores?** It evaluates 5 normalized sub-scores (heat, cold, precipitation, wind, air quality) using weighted non-null dimensions and documents exact inputs & uncertainty.
4. **How is anomaly detection implemented?** `detectRollingAnomalies` computes a trailing 7-day mean and sample standard deviation and flags observations where `|z| >= 1.8`.
5. **How does trend modeling work?** `fitLinearTrendOLS` runs Ordinary Least Squares over valid daily mean temperatures, returning daily slope, 30-day slope, intercept, and $R^2$.
6. **How is forecast evaluation measured?** `evaluateForecastAccuracy` computes `MAE`, `RMSE`, and zero-safe `MAPE` over a 7-day trailing ERA5 holdout window against an OLS baseline.
7. **How does Pearson correlation work?** `pearsonCorrelation` pairs non-null `(x, y)` series to compute linear correlation `r ∈ [-1, 1]` and pairs an explicit non-causation note.
8. **How does Gemini function calling work in Copilot?** `server/copilot.ts` passes `FunctionDeclaration` schemas (`get_city_telemetry`, `get_historical_summary`) to `@google/genai`, executes requested tool calls server-side, and returns `functionResponse` parts matching `call.id`.
9. **How does Copilot handle transient Gemini 503 errors?** `generateWithFallback` retries `gemini-4-hydrogen` with backoff and falls back to `gemini-3.1-flash-lite` on `503`/`429` capacity errors.
10. **How are alert duplicates suppressed?** `App.tsx` tracks `ruleId:locationName:observationTimestamp` in `suppressedTriggersRef` so re-renders don't spam notifications.
11. **Why move `AppErrorBoundary` inside `AppShell`?** So if a single module throws, the sidebar and search bar remain usable to switch views or recover.
12. **How does `EarthGlobe` avoid lagging software WebGL (SwiftShader)?** It detects software renderers, disables MSAA/shadows, uses on-demand rendering (`requestRender`) + `fenceSync` pacing, and snaps camera position directly.
13. **Why avoid `backdrop-filter: blur` over WebGL?** CSS backdrop compositing over WebGL canvases causes severe frame-rate penalties and flickering on software/mobile GPUs.
14. **How is CSV formula injection prevented?** `escapeCsvCell` prefixes non-numeric strings beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with a leading apostrophe (`'`).
15. **How does `server/security.ts` rate limiting work?** A per-IP sliding-window timestamp bucket caps `/api/copilot/chat` (20 req/min) and analytics/compare routes (45 req/min) returning HTTP `429` + `Retry-After`.
16. **How does Tailwind v4 dark mode toggle work?** `@custom-variant dark (&:where(.dark, .dark *));` in `src/index.css` reacts dynamically to `<html class="dark">`.
17. **Why separate Forecast Intelligence from AI/ML Intelligence Lab?** Forecasts show third-party Numerical Weather Prediction output, whereas the ML Lab shows AETHERGRID's experimental statistical evaluation and holdout error.
18. **How does Multi-City Comparison align data?** `/api/compare` fetches `EnvironmentBundle` objects via `Promise.all` for up to 6 cities simultaneously using identical Open-Meteo protocols.
19. **Why limit `History` date windows vs climate normals?** `historicalResponse.temporalNote` warns users when fewer than 365 days are queried so weather variability isn't confused with 30-year climate normals.
20. **How does `LocationSearch` prevent stale race conditions?** It debounces input (280ms) and discards responses if a newer query has superseded the active one, or cancels cleanly on selection.
21. **What security headers does Express set?** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
22. **How are Firestore permissions enforced?** `firestore.rules` verifies `request.auth != null`, `email_verified == true`, owner `uid == userId`, exact allowed keys (`hasOnly`), and coordinate bounds.
23. **Why keep `DRAFT_firestore.rules` and `eslint.config.mjs`?** To run `@firebase/eslint-plugin-security-rules` automated checks before deploying rules to Cloud Firestore.
24. **How is Google Sign-In wired?** `signInWithGoogle` uses Firebase Auth `GoogleAuthProvider` (`signInWithPopup`) and syncs preferences/saved locations/rules upon `onAuthStateChanged`.
25. **Why did AETHERGRID choose Firestore instead of Cloud SQL here?** Cloud SQL Developer Edition quota was exhausted on the target GCP project, so Firestore + Auth provided durable cloud persistence without hitting project quota limits.
26. **How does `DataSources` calculate provider health?** Each adapter tracks `requestCount`, `failureCount`, exponential moving average `avgLatencyMs`, and `status` (`healthy`/`degraded`/`offline`).
27. **How are 3D globe coordinates mapped?** `latLonToVector3Coords` converts `(lat, lon)` in degrees into spherical `(x, y, z)` matching Three.js's UV sphere orientation.
28. **How are accessibility standards met?** Semantic `<nav>`, `<main>`, `<header>`, `aria-current="page"`, accessible labels on all icon buttons/inputs, keyboard navigation, and `prefers-reduced-motion` support.
29. **How is bundle size kept reasonable?** `React.lazy` + `Suspense` code-splitting separates the 3D Earth, secondary AI Studios, Maps & Grounding, and Orbital Aether Sentinel game into on-demand chunks while keeping server-only SDKs (`@google/genai`, `express`, `ws`) out of client JS.
30. **What is tested automatically vs manually?** Pure analytics, EDRG decision logic, benchmark grading (`aethergrid-eval-v1.0.0`), cosmic/motion engines, 3D dock/shader helpers, game state, and server SSRF/redaction/Irys/conflict/rate-limit functions run under `node:test` (**135 tests total: 131 app/server tests + 4 Sentinel game tests**); live Gemini/deterministic benchmarks, UI routes, 3D globe, themes, mobile overflow, and API contracts are verified via `scripts/run-benchmark.ts` and Playwright headless Chromium.

### Advanced Tier (20 Questions)
1. **Walk through how prompt injection and WebSocket hijacking are mitigated.** In `server/copilot.ts`, user prompts, analyst focus roles, workspace context, and sanitized chat history are wrapped in non-authoritative delimiter tags outside `systemInstruction`, grounding citations are filtered via `isSafeHttpUrl`, and tool arguments are strictly bounded to read-only Open-Meteo lookups. In `server/liveWs.ts`, WebSocket upgrades verify `Origin` headers via `isAllowedWebSocketOrigin` to prevent CSWSH, rate-limit handshakes per IP, and cap active connections and frame sizes.
2. **Explain the trade-off between on-demand rendering and continuous `requestAnimationFrame` in Three.js.** Continuous loops waste GPU/CPU and stall Playwright/SwiftShader; on-demand `requestRender` driven by `OrbitControls` `change` events (guarded by `isUpdatingControls` to prevent re-entrancy) renders only when pixels actually change.
3. **Why did `OrbitControls` + `requestRender` require a `isUpdatingControls` guard?** Calling `controls.update()` inside a render tick emits a `'change'` event when damping or camera targets move; without a re-entrancy guard, SwiftShader software rendering can spin continuously.
4. **How would you migrate AETHERGRID's persistence layer back to PostgreSQL + PostGIS?** Implement a repository interface mirroring `src/lib/firebase.ts` backed by Drizzle/SQLAlchemy, add spatial `GEOGRAPHY(Point, 4326)` columns with GIST indexes for station proximity queries, and keep the Express/REST contracts identical.
5. **What are the statistical limitations of using trailing 7-day z-scores for weather anomalies?** Weather exhibits diurnal/synoptic autocorrelation and seasonal shifts; 7-day sample variance underestimates multi-week cycles, which is why the UI explicitly discloses this as a local deviation flag rather than climate anomaly attribution.
6. **Why does `evaluateForecastAccuracy` test against a 7-day holdout rather than in-sample residuals?** In-sample fit (`R²`) rewards overfitting; splitting the trailing 7 days out of training verifies genuine out-of-sample generalization error (`MAE`/`RMSE`/`MAPE`).
7. **How would you scale `/api/environment/bundle` for 10,000 concurrent users?** Replace the in-memory `Map` cache in `providers.ts` with Redis (`SETEX` + singleflight request coalescing for identical `(lat, lon)` grid cells) and run a scheduled ingestion worker.
8. **How does `firestore.rules` stop shadow-field injection and timestamp forgery?** Rules validate `request.resource.data.keys().hasAll(...)` and `.hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, and enforce `createdAt == request.time`.
9. **Why is `express` rate limiting in-memory limited in multi-instance Cloud Run?** Each container instance maintains its own `Map`; horizontal autoscaling requires backing the sliding window with Redis (`INCR` + `EXPIRE` or Lua script) for global enforcement.
10. **Explain how missing-data propagation works end-to-end.** `toNumOrNull` rejects `NaN`/`undefined`; `analytics.ts` skips `null` pairs during correlation/regression (returning `null` if `< 2` valid points); charts break SVG polylines cleanly on `null`; KPI tiles render `—` rather than `0`.
11. **How do you prevent stale closure bugs in Three.js event listeners?** Store latest callbacks/state (`onSelectRef`, `layerRef`, `citiesRef`) in React refs read by the long-lived WebGL `useEffect`, avoiding tearing down the WebGL context on city changes.
12. **How could real-time satellite tiles or GeoJSON polygons be added cleanly?** Add a toggleable GeoJSON vector overlay layer in `EarthGlobe.tsx` (`LineSegments` / earcut polygon meshes on radius `earthRadius + 0.005`) and WebGL shader uniform textures fetched via a backend proxy.
13. **How do you audit third-party dependencies for supply-chain risk?** Run `npm audit` / `bun audit`, pin major versions cleanly, keep server-only SDKs (`@google/genai`, `express`) out of Vite's client bundle, and review `dist/` build output.
14. **Why does `CopilotModule` execute tool calling server-side instead of streaming directly from client?** Keeping tool orchestration server-side prevents exposing `GEMINI_API_KEY`, enforces rate limits, validates tool arguments, and ensures tool calls hit only approved Open-Meteo adapters.
15. **How would you add multi-model ensemble calibration in Version 2?** Fetch forecasts from Open-Meteo's ensemble endpoint (ECMWF/GFS/ICON members), store forecast snapshots at `t - 24h`, and compute spread percentiles (`P10`/`P50`/`P90`) + continuous ranked probability score (CRPS).
16. **How is XSS prevented in Copilot markdown/text and CSV exports?** React renders Copilot text via escaped text nodes (never `dangerouslySetInnerHTML`), and `escapeCsvCell` neutralizes spreadsheet formula prefixes.
17. **What happens if two `LocationSearch` requests resolve out of order?** A debounced `AbortController` cancels in-flight fetch requests whenever `query` changes or component unmounts.
18. **How would you add automated end-to-end CI testing in GitHub Actions?** Add a workflow running `npm ci`, `npm test`, `npm run lint`, `npm run lint:rules`, `npm run build`, and Playwright headless smoke checks against `NODE_ENV=production node server.ts` with mocked Open-Meteo fixtures.
19. **Explain the security boundary between `firebase-applet-config.json` and `GEMINI_API_KEY`.** `firebase-applet-config.json` is intentionally public client config protected by Firebase Auth + Firestore Security Rules; `GEMINI_API_KEY` is a bearer billing secret that grants direct LLM quota access and must never leave the server.
20. **What topics should the owner study next to deepen mastery?** (1) Asynchronous Node/Express middleware & Redis caching patterns, (2) Firestore Security Rules testing with Firebase Emulator Suite, and (3) Geospatial projections & Three.js buffer geometry optimization.
