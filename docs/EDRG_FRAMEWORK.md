# Proposed EDRG Framework — Environmental Decision-Readiness Gap Assessment

> **Scientific Status Notice:** **Proposed framework developed for further testing and validation (not an established scientific standard).**  
> Source implementation: `src/lib/decisionIntelligence.ts` · Unit tests: `src/lib/decisionIntelligence.test.ts` · UI module: `src/components/modules/DecisionIntelligenceModule.tsx`.

---

## 1. Why EDRG Exists

Conventional environmental dashboards present weather numbers, air-quality indices, satellite charts, and composite scores on equal visual footing without answering the operational question an analyst actually faces:

> *Is the currently loaded evidence coherent, fresh, cross-validated, and spatially compatible enough to support a specific class of decision—or where are the exact gaps?*

The **Environmental Decision-Readiness Gap (EDRG) Framework** operationalizes that audit in pure, deterministic TypeScript before recommendations or exports are produced.

---

## 2. Six Weighted Evaluation Dimensions

`computeEdrgAssessment()` computes six bounded `0–100` sub-scores and aggregates them using explicit, unit-tested weights:

| Dimension Key | Label | Weight | Status Cutoffs | What It Audits in Code |
|---|---|---:|---|---|
| `spatial_fit` | **Spatial Fit** | `15%` | `>=75` Strong · `>=45` Caution · `<45` Gap | Presence of WGS84 elevation & timezone metadata, urban AQI availability for urban decisions, ERA5 depth for climate context, NASA POWER parity check, fallback penalty (`-22`). |
| `temporal_fit` | **Temporal Fit** | `15%` | `>=75` Strong · `>=45` Caution · `<45` Gap | Hourly horizon (`>=48h` `+22`), daily horizon (`>=7d` `+12`), ERA5 reanalysis window (`>=30d` `+22` or `<30d` `+12`), NASA POWER alignment, climate penalty when history is absent (`-18`). |
| `semantic_consistency` | **Semantic Consistency** | `15%` | `>=75` Strong · `>=45` Caution · `<45` Gap | Starts at `88`; penalizes `incompatible` cross-dataset pairs (`-22` each) and `caution` pairs (`-9` each), plus `-15` fallback penalty (floors to `15` when both weather & AQI are absent). |
| `provenance_quality` | **Provenance & Quality** | `20%` | `>=75` Strong · `>=45` Caution · `<45` Gap | Non-fallback live ingestion (`+24`), active weather (`+10`), active AQI (`+10`), NASA POWER cross-check (`+15`) or ERA5 history (`+8`), minus `4` pts per preserved `null` field (capped at `-25`). |
| `freshness_coverage` | **Freshness & Coverage** | `15%` | `>=75` Strong · `>=45` Caution · `<45` Gap | Combines hourly weather + hourly AQI non-null completeness (`72%` weight) with cache recency penalty based on `dataFreshnessMinutes` (`28%` weight); drops to `10` if offline with empty telemetry. |
| `action_fit` | **Action Fit** | `20%` | `>=75` Strong · `>=45` Caution · `<45` Gap | Counts active non-null multi-hazard risk dimensions (`+9` each out of 5), overall risk score presence (`+10`), NASA validation (`+10`), enabled alert rules (`+6`), fallback penalty (`-20`). |

### Overall Tier Classification (`EdrgReadinessTier`)

```ts
if (!hasWeather && !hasAqi) {
  readinessTier = 'Insufficient Data';
} else if (overallScore >= 72 && !bundle.isFallback && activeDims >= 4) {
  readinessTier = 'Ready';
} else if (overallScore >= 42) {
  readinessTier = 'Caution';
} else {
  readinessTier = 'Insufficient Data';
}
```

---

## 3. Cross-Dataset Compatibility & Scale Audit (`evaluateDatasetCompatibility`)

Before computing EDRG, `evaluateDatasetCompatibility()` checks three multi-provider pairs for scale or temporal conflicts:

1. **Open-Meteo NWP Forecast vs CAMS US EPA AQI** (`caution` when both exist, `incompatible` if either is empty):  
   *Scale delta:* `~1–11 km` NWP meteorology vs `~40 km` regional CAMS chemistry grid. Cross-domain analytics truncate strictly to shared hourly timestamps and must not be interpreted as street-level curb sensors.
2. **Live / NWP Forecast vs ERA5 Historical Reanalysis** (`incompatible` when history is loaded, `caution` when unloaded):  
   *Scale delta:* `~1–11 km` forward NWP guidance vs `~25 km` ERA5 hindcast reanalysis. Future projections must never be blended into trailing historical anomaly baselines.
3. **ERA5 Reanalysis vs NASA POWER CERES / MERRA-2** (`aligned` once NASA POWER returns live parity, `caution` before running cross-check):  
   *Scale delta:* `~25 km` ERA5 vs `~55 km (0.5°×0.625°)` NASA POWER grid, checked strictly across comparable trailing daily means.

---

## 4. Observed Behavior Walkthrough

- **Live Multi-Source New Delhi Session (Playwright Browser QA)**:  
  With live Open-Meteo Weather, CAMS AQI, 30-day ERA5 archive, and on-demand NASA POWER CERES/MERRA-2 cross-check active, `DecisionIntelligenceModule` scored **87/100 (`Ready`)**, preserved explicit incompatibility guards between forward NWP guidance and ERA5 hindcast, surfaced PM2.5 / AQI sensitive-group guidance, and generated a deterministic `2,944`-byte SHA-256 provenance manifest.
- **Offline / Null-Telemetry Stress Test (`src/lib/decisionIntelligence.test.ts`)**:  
  When `isFallback: true` and weather + AQI return strict `null` with `hourly: []`, EDRG automatically downgrades to **`Insufficient Data`** (`<50/100`) and prioritizes verification recommendations instead of fabricating optimistic scores.

---

## 5. Known Limitations & Reproducibility

- **Not a Regulatory Standard**: Weights (`15/15/15/20/15/20`) and tier thresholds (`72` / `42`) are engineering heuristics grounded in provenance transparency; they require domain calibration and field validation before clinical, civil-defense, or insurance adoption.
- **Regional Grid Floor**: Even at `100/100`, upstream public grids cannot resolve hyper-local microclimates (urban heat islands, street canyons, industrial fencelines) without dedicated local ground sensors.
- **Automated Verification**: Run `npx tsx --test src/lib/decisionIntelligence.test.ts` (included in `npm test`).
