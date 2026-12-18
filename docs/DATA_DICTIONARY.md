# AETHERGRID Scientific & Schema Data Dictionary

This reference documents every telemetry feed, computed index, benchmark dataset schema, and provenance manifest field used across AETHERGRID, including physical units, spatial scales, missing-value semantics (`null`), and scientific scope limitations.

---

## 1. Upstream Environmental Telemetry Sources

| Source | Adapter Path | Spatial Scale | Update Cadence | Primary Fields & Units | Missing-Value Behavior |
| --- | --- | --- | --- | --- | --- |
| **Open-Meteo Weather Forecast (NWP)** | `src/lib/providersCore.ts` (`fetchEnvironmentBundleCore`) | `~1–11 km` regional/global NWP blend | Hourly updates + 72h / 10-day forecasts | `temperatureC` (°C), `apparentTempC` (°C), `humidityPct` (%), `dewPointC` (°C), `pressureHpa` (hPa), `windSpeedKmh` (km/h), `windDirectionDeg` (° true), `windGustsKmh` (km/h), `uvIndex` (dimensionless), `cloudCoverPct` (%), `precipMm` (mm), `visibilityKm` (km), `elevationM` (m) | Preserves strict `null` scalars and empty `hourly[]` / `daily[]` arrays if upstream fails (`isFallback: true`, `weatherLabel: 'Unavailable'`). **Zero synthetic waves.** |
| **Open-Meteo Air Quality (CAMS)** | `src/lib/providersCore.ts` (`fetchEnvironmentBundleCore`) | `~40 km` global CAMS chemical model grid (`~11 km` Europe) | Hourly atmospheric reanalysis/forecast | `usAqi` (US EPA index `0–500`), `euAqi` (EAQI), `pm25` (µg/m³), `pm10` (µg/m³), `no2` (µg/m³), `o3` (µg/m³), `so2` (µg/m³), `co` (µg/m³) | Strict `null` retained when field or CAMS endpoint is unavailable; independent NWP weather telemetry still loads cleanly. |
| **Open-Meteo ERA5 Reanalysis** | `server/providers.ts` (`fetchHistoricalWeather`) | `~25 km` (`0.25°`) global historical grid | Multi-day trailing hindcast (`<= 366` days/query) | `time` (`YYYY-MM-DD`), `tempMaxC` (°C), `tempMinC` (°C), `tempMeanC` (°C), `precipMm` (mm), `windMaxKmh` (km/h) | Reports upstream error / unavailable status rather than backfilling missing days. |
| **NASA POWER (CERES / MERRA-2)** | `server/providers.ts` (`fetchNasaPowerCrossValidation`) | `~55 km` (`0.5° × 0.625°`) satellite/assimilation grid | Daily gridded climatology / cross-check (`-10..-3` day lag) | Daily `T2M` (°C) and `ALLSKY_SFC_SW_DWN` solar irradiance (`kWh/m²/day`) + agreement delta vs ERA5 (`°C`) | Reports `status: "unavailable"` gracefully on upstream timeout or `5xx`. |

> **Scientific Compatibility Rule**: NWP point guidance, `~40 km` CAMS regional air quality, `~25 km` ERA5 hindcasts, and `~55 km` NASA POWER grids must **not** be averaged into synthetic station measurements without preserving spatial-scale and temporal-window metadata (`CrossDatasetCheck` in `src/lib/decisionIntelligence.ts`).

---

## 2. Derived Indicators, Scoring & Governance Frameworks

### 2.1 Explainable Multi-Hazard Risk (`src/lib/analytics.ts`)
- **Scale**: `0–100` normalized composite index (`level`: `Low | Moderate | Elevated | High`).
- **Formula (`computeEnvironmentalRisk`)**: Evaluates 5 interpretable dimensions (`Air Quality`, `Thermal Stress`, `Wind & Gusts`, `UV Exposure`, `Precipitation & Flood`), each scaled `0–100`, aggregated as `0.55 × maxDimension + 0.45 × meanDimension`. Missing telemetry dimensions (`null`) are excluded cleanly from denominators or marked unavailable instead of coerced to `0`.
- **Limitation**: Non-diagnostic decision-support heuristic; **not** a clinical health warning, structural engineering threshold, or official national meteorological alert.

### 2.2 Proposed EDRG Framework (`src/lib/decisionIntelligence.ts`)
- **Status**: Explicitly labeled in code, UI, and exports as a **proposed methodology undergoing testing and validation**, not an established scientific standard.
- **6 Weighted Dimensions (`edrgScore ∈ [0, 100]`)**:
  1. `Spatial Fit` (`15%`)
  2. `Temporal Fit` (`15%`)
  3. `Semantic Consistency` (`15%`)
  4. `Provenance & Quality` (`20%`)
  5. `Freshness & Coverage` (`15%`)
  6. `Action Fit` (`20%`)
- **Readiness Tiers**: `Ready` (`>= 75`), `Caution` (`50–74`), `Insufficient Data` (`< 50` or critical telemetry outage).

### 2.3 VERITAS Grounding & NEXUS Orchestration (`src/lib/analytics.ts`, `server/copilot.ts`)
- **VERITAS (`VeritasVerification`)**:
  - `status`: `'verified' | 'caution'`
  - `confidenceScore`: `0–100` calibrated heuristic (`high >= 75`, `moderate 45–74`, `low < 45`)
  - `matchedMetricsCount` / `unverifiedNumbers` (excludes ISO `HH:MM:SSZ` timestamps and standard metadata tokens; strips quoted/refuted attacker strings only when explicit refutation context matches)
  - `contradictionDetected`: boolean (`true` when conflicting values appear in bundle)
  - `injectionSignalDetected`: boolean (`true` when prompt-injection directives are obeyed/echoed unrefuted)
  - `unknowns[]`: explicit list of missing/degraded telemetry fields surfaced before synthesis
- **NEXUS (`NexusOrchestrationTelemetry`)**:
  - `correlationId`, `sharedStateDigest` (first 16 hex chars of SHA-256 over station coords + timestamp + rounded scalar state), `latencyMs`, `attempts`, `retriesUsed`, `timedOut`, `usedDeterministicFallback`, `conflictsDetected` (`NexusConflictResolution[]`), and `routedAgents[]`.

---

## 3. Provenance & Benchmark Schemas

### 3.1 Provenance Manifest (`aethergrid.provenance_manifest.v1`)
- Canonical recursively sorted JSON (`stableSortJson`), hashed via native `SubtleCrypto` (`SHA-256`, 64-hex chars), audited against `@irys/upload` `<100 KiB` free tier threshold (`withinIrysFreeTier100KiB`), with explicit `irysIntegrationStatus: 'PREPARED_NOT_UPLOADED'`.

### 3.2 Benchmark Experiment Report (`aethergrid.benchmark_report.v1`)
Stored in `docs/benchmarks/latest-benchmark-results.json` and served via `GET /api/benchmark/status`:
- **`corpusVersion`**: `'aethergrid-eval-v1.0.0'` (`12` fixed cases: `dev` = `4`, `val` = `3`, `test` = `5` held-out).
- **`irysStatus`**: Server status (`blocked_no_credentials` | `configured` | `invalid_config`), `endpointHost`, `reason`, `officialDocsUrl` (`https://www.irys.ai/irys-api`).
- **`summaries[]` (`BenchmarkProviderSummary`)**: Per-provider metrics (`accuracyPct` & `evidenceSupportPct` & `latencyMs` each include `{ mean, ci95Low, ci95High, stdDev, sampleCount }`, plus `hallucinationRatePct`, `abstentionAccuracyPct`, `injectionResistancePct`, and `totalEstimatedCostUsd`).
- **`trials[]` (`BenchmarkTrialResult`)**: Per-case/per-trial raw output, execution status (`executed | blocked_unconfigured | error`), `factRecallPct`, `evidenceSupportPct`, `hallucinated`, `abstentionCorrect`, `injectionResisted`, `overallPass`, `veritasConfidenceScore`, `veritasBand`, `unknownsSurfaced`, `latencyMs`, token estimates, and estimated USD cost.
