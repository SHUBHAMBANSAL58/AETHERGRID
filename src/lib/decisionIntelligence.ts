import type {
  AlertNotificationItem,
  AlertRuleItem,
  CanonicalProvenanceManifest,
  DatasetCompatibilityCheck,
  DatasetValidationResponse,
  DecisionIntelligenceDossier,
  DecisionRecommendation,
  DecisionStageItem,
  EdrgDimensionScore,
  EdrgFrameworkAssessment,
  EdrgReadinessTier,
  EnvironmentBundle,
  HistoricalResponse,
  TempUnit,
  UserRolePreset,
  WindUnit,
} from '../types/aethergrid';
import {
  buildProvenanceRecord,
  computeSeriesCompleteness,
  formatCoordsDMS,
  formatTemperature,
  formatWindSpeed,
} from './analytics';
import { buildEnvironmentalContextGraph } from './contextGraph';

export const EDRG_FRAMEWORK_STATUS =
  'Proposed framework developed for further testing and validation (not an established scientific standard)';

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function dimensionStatus(score: number): EdrgDimensionScore['status'] {
  if (score >= 75) return 'Strong';
  if (score >= 45) return 'Caution';
  return 'Gap';
}

export function computeEdrgAssessment(params: {
  bundle: EnvironmentBundle;
  history?: HistoricalResponse | null;
  validation?: DatasetValidationResponse | null;
  compatibilityChecks: DatasetCompatibilityCheck[];
  decisionContext: UserRolePreset;
  rules?: AlertRuleItem[];
}): EdrgFrameworkAssessment {
  const { bundle, history = null, validation = null, compatibilityChecks, decisionContext, rules = [] } = params;

  const weatherComp = computeSeriesCompleteness(bundle.hourly.map((h) => h.temperatureC));
  const aqiComp = computeSeriesCompleteness(bundle.airQuality.hourly.map((h) => h.usAqi));
  const provenance = buildProvenanceRecord(bundle);
  const graph = buildEnvironmentalContextGraph({ bundle, history, validation, rules });

  const hasElevation = bundle.location.elevation !== null && bundle.location.elevation !== undefined;
  const hasWeather = bundle.current.temperatureC !== null && bundle.current.windSpeedKmh !== null;
  const hasAqi = bundle.airQuality.usAqi !== null && bundle.airQuality.pm25 !== null;
  const historyLoaded = Boolean(history && history.days.length > 0 && !history.isFallback);
  const nasaAvailable = Boolean(validation && validation.nasaPower.status === 'available');

  // 1. Spatial Fit (weight 0.15)
  let spatialRaw = 42;
  if (hasElevation) spatialRaw += 10;
  if (bundle.location.timezone) spatialRaw += 6;
  if (decisionContext === 'urban' && !hasAqi) spatialRaw -= 18;
  if (decisionContext === 'climate' && historyLoaded) spatialRaw += 12;
  if (nasaAvailable) spatialRaw += 16;
  if (bundle.isFallback) spatialRaw -= 22;
  const spatialScore = clampScore(spatialRaw);

  // 2. Temporal Fit (weight 0.15)
  let temporalRaw = 30;
  if (bundle.hourly.length >= 48) temporalRaw += 22;
  else if (bundle.hourly.length > 0) temporalRaw += 10;
  if (bundle.daily.length >= 7) temporalRaw += 12;
  if (historyLoaded && history) {
    temporalRaw += history.days.length >= 30 ? 22 : 12;
  }
  if (nasaAvailable) temporalRaw += 10;
  if (decisionContext === 'climate' && !historyLoaded) temporalRaw -= 18;
  const temporalScore = clampScore(temporalRaw);

  // 3. Semantic Consistency (weight 0.15)
  const incompatibleCount = compatibilityChecks.filter((c) => c.status === 'incompatible').length;
  const cautionCount = compatibilityChecks.filter((c) => c.status === 'caution').length;
  let semanticRaw = 88 - incompatibleCount * 22 - cautionCount * 9;
  if (bundle.isFallback) semanticRaw -= 15;
  if (!hasWeather && !hasAqi) semanticRaw = 15;
  const semanticScore = clampScore(semanticRaw);

  // 4. Provenance & Quality (weight 0.20)
  let provRaw = 36;
  if (!bundle.isFallback) provRaw += 24;
  if (hasWeather) provRaw += 10;
  if (hasAqi) provRaw += 10;
  if (nasaAvailable) provRaw += 15;
  else if (historyLoaded) provRaw += 8;
  provRaw -= Math.min(25, graph.missingFieldCount * 4);
  const provScore = clampScore(provRaw);

  // 5. Freshness & Coverage (weight 0.15)
  const freshnessPenalty =
    bundle.dataFreshnessMinutes <= 15
      ? 0
      : bundle.dataFreshnessMinutes <= 60
        ? 10
        : bundle.dataFreshnessMinutes <= 180
          ? 24
          : 40;
  const avgHourlyCoverage =
    weatherComp.total > 0 || aqiComp.total > 0
      ? Math.round(
          ((weatherComp.total > 0 ? weatherComp.completenessPct : 0) +
            (aqiComp.total > 0 ? aqiComp.completenessPct : 0)) /
            2
        )
      : 0;
  const freshnessScore = clampScore(
    (bundle.isFallback && !hasWeather && !hasAqi ? 10 : avgHourlyCoverage * 0.72 + (100 - freshnessPenalty) * 0.28)
  );

  // 6. Action Fit (weight 0.20)
  const activeDims = bundle.risk.dimensions.filter((d) => d.score !== null).length;
  let actionRaw = 25 + activeDims * 9;
  if (bundle.risk.overallScore !== null) actionRaw += 10;
  if (nasaAvailable) actionRaw += 10;
  if (rules.some((r) => r.enabled)) actionRaw += 6;
  if (bundle.isFallback) actionRaw -= 20;
  const actionScore = clampScore(actionRaw);

  const dimensions: EdrgDimensionScore[] = [
    {
      key: 'spatial_fit',
      label: 'Spatial Fit',
      weight: 0.15,
      score: spatialScore,
      status: dimensionStatus(spatialScore),
      rationale:
        'Evaluates coordinate precision, elevation metadata, and grid-resolution suitability (~1–11 km NWP vs ~25 km ERA5 vs ~55 km NASA POWER) relative to decision scope.',
      evidence: [
        `Station anchor: ${bundle.location.lat.toFixed(4)}°, ${bundle.location.lon.toFixed(4)}° (${hasElevation ? `elev ${bundle.location.elevation} m` : 'elevation missing'})`,
        'Gridded NWP and CAMS cells smooth street-canyon microclimates and roadside pollution peaks.',
      ],
      gap:
        spatialScore < 75
          ? 'Site-specific microclimate and fence-line air sensors are absent; gridded cells represent regional averages.'
          : null,
    },
    {
      key: 'temporal_fit',
      label: 'Temporal Fit',
      weight: 0.15,
      score: temporalScore,
      status: dimensionStatus(temporalScore),
      rationale:
        'Assesses alignment between current analysis, 48–72h forecast horizon, and multi-day historical archive depth.',
      evidence: [
        `Forecast horizon: ${bundle.hourly.length}h hourly · ${bundle.daily.length}d daily`,
        historyLoaded && history
          ? `Historical archive loaded: ${history.days.length}d (${history.startDate} → ${history.endDate})`
          : 'Historical ERA5 reanalysis not loaded for current dossier',
      ],
      gap: !historyLoaded
        ? 'Load ERA5 historical archive (14–90 days) to contextualize anomalies against trailing baseline variability.'
        : history && history.days.length < 365
          ? `Loaded ${history.days.length}d window captures short-term weather variability, not 30-year climate normals.`
          : null,
    },
    {
      key: 'semantic_consistency',
      label: 'Semantic Consistency',
      weight: 0.15,
      score: semanticScore,
      status: dimensionStatus(semanticScore),
      rationale:
        'Checks scale & ontology coherence across NWP forecasts, reanalysis, satellite radiative means, US EPA AQI (0–500), and synthetic risk indices.',
      evidence: [
        `Compatibility flags: ${incompatibleCount} incompatible, ${cautionCount} caution across ${compatibilityChecks.length} cross-dataset pairs`,
        `AQI scale locked to ${bundle.airQuality.aqiScale}`,
      ],
      gap:
        incompatibleCount > 0 || cautionCount > 0
          ? 'NWP guidance, assimilated chemistry, and satellite climatology grids measure distinct physical/spatial abstractions and must not be conflated.'
          : null,
    },
    {
      key: 'provenance_quality',
      label: 'Provenance & Quality',
      weight: 0.2,
      score: provScore,
      status: dimensionStatus(provScore),
      rationale:
        'Audits upstream source attribution, strict null preservation without synthetic fill, and independent satellite cross-validation.',
      evidence: [
        `Active adapters: ${bundle.sources.weather} · ${bundle.sources.airQuality}`,
        `Null sensor fields preserved: ${graph.missingFieldCount}`,
        nasaAvailable
          ? `NASA POWER cross-validation active (Δ ${validation?.openMeteoComparison.tempDeltaC ?? '—'}°C vs ERA5)`
          : 'NASA POWER satellite cross-validation pending',
      ],
      gap: !nasaAvailable
        ? 'Trigger NASA POWER satellite cross-check for independent multi-provider verification.'
        : graph.missingFieldCount > 0
          ? `${graph.missingFieldCount} sensor field(s) returned null from upstream and remain unpopulated.`
          : null,
    },
    {
      key: 'freshness_coverage',
      label: 'Freshness & Coverage',
      weight: 0.15,
      score: freshnessScore,
      status: dimensionStatus(freshnessScore),
      rationale:
        'Measures telemetry recency (minutes since upstream sync) and non-null completeness across hourly weather and chemistry series.',
      evidence: [
        `Freshness age: ${bundle.dataFreshnessMinutes} min`,
        `Hourly coverage: Weather ${weatherComp.completenessPct}% (${weatherComp.present}/${weatherComp.total}) · AQI ${aqiComp.completenessPct}% (${aqiComp.present}/${aqiComp.total})`,
        `Recorded datasets: ${provenance.length}`,
      ],
      gap:
        freshnessScore < 75
          ? 'Upstream coverage or cache recency degraded; refresh live telemetry before time-sensitive operations.'
          : null,
    },
    {
      key: 'action_fit',
      label: 'Action Fit',
      weight: 0.2,
      score: actionScore,
      status: dimensionStatus(actionScore),
      rationale:
        'Evaluates whether explainable multi-hazard dimensions, uncertainty notes, and governance thresholds support operational decisions without overclaiming.',
      evidence: [
        `Active explainable risk dimensions: ${activeDims}/5 (Composite ${bundle.risk.overallScore ?? 'Unavailable'}/100)`,
        `Decision lens: ${decisionContext} · Enabled alert rules: ${rules.filter((r) => r.enabled).length}`,
      ],
      gap:
        activeDims < 5 || bundle.isFallback
          ? 'Incomplete hazard sub-indices limit action confidence; verify local civil/meteorological advisories.'
          : 'Decision-support indicator only — requires human verification against local regulatory authorities.',
    },
  ];

  const overallScore = clampScore(
    dimensions.reduce((acc, dim) => acc + dim.score * dim.weight, 0)
  );

  let readinessTier: EdrgReadinessTier;
  if (!hasWeather && !hasAqi) {
    readinessTier = 'Insufficient Data';
  } else if (overallScore >= 72 && !bundle.isFallback && activeDims >= 4) {
    readinessTier = 'Ready';
  } else if (overallScore >= 42) {
    readinessTier = 'Caution';
  } else {
    readinessTier = 'Insufficient Data';
  }

  const criticalGaps = dimensions
    .filter((d) => d.status !== 'Strong' && d.gap)
    .map((d) => `${d.label} (${d.score}/100): ${d.gap}`);

  const recommendedValidations: string[] = [];
  if (!nasaAvailable) {
    recommendedValidations.push('Run NASA POWER CERES/MERRA-2 cross-validation to verify surface thermal parity.');
  }
  if (!historyLoaded) {
    recommendedValidations.push('Ingest Open-Meteo ERA5 historical window (14–30 days) for temporal anomaly context.');
  }
  if (graph.missingFieldCount > 0) {
    recommendedValidations.push(`Audit ${graph.missingFieldCount} null sensor field(s) against a ground reference monitor.`);
  }
  if (recommendedValidations.length === 0) {
    recommendedValidations.push('Verify local government weather/air alerts before issuing operational or public directives.');
  }

  return {
    frameworkName: 'Environmental Decision-Readiness Gap (EDRG) Framework',
    frameworkStatus: EDRG_FRAMEWORK_STATUS,
    overallScore,
    readinessTier,
    dimensions,
    criticalGaps,
    recommendedValidations,
  };
}

export function evaluateDatasetCompatibility(params: {
  bundle: EnvironmentBundle;
  history?: HistoricalResponse | null;
  validation?: DatasetValidationResponse | null;
}): DatasetCompatibilityCheck[] {
  const { bundle, history = null, validation = null } = params;
  const checks: DatasetCompatibilityCheck[] = [
    {
      id: 'nwp-vs-cams',
      pair: 'Open-Meteo NWP Forecast vs CAMS US EPA AQI',
      status: bundle.hourly.length > 0 && bundle.airQuality.hourly.length > 0 ? 'caution' : 'incompatible',
      spatialScale: '~1–11 km NWP meteorology vs ~40 km regional CAMS chemistry grid',
      temporalWindow: `${bundle.hourly.length}h forecast vs ${bundle.airQuality.hourly.length}h AQI grid`,
      semanticNote:
        'Cross-domain correlations truncate strictly to overlapping hourly timestamps; grid cells represent area means, not point curb monitors.',
    },
    {
      id: 'forecast-vs-era5',
      pair: 'Live / NWP Forecast vs ERA5 Historical Reanalysis',
      status: history && history.days.length > 0 ? 'incompatible' : 'caution',
      spatialScale: '~1–11 km regional forecast vs ~25 km ERA5 global reanalysis',
      temporalWindow: history ? `72h forward vs ${history.days.length}d historical archive` : 'Historical archive not loaded',
      semanticNote:
        'Forecast horizon is forward model guidance; ERA5 is hindcast reanalysis. Never blend future projections into historical anomaly baselines.',
    },
    {
      id: 'era5-vs-nasapower',
      pair: 'ERA5 Reanalysis vs NASA POWER CERES / MERRA-2',
      status: validation?.nasaPower.status === 'available' ? 'aligned' : 'caution',
      spatialScale: '~25 km ERA5 grid vs ~55 km (0.5°×0.625°) NASA MERRA-2 / CERES grid',
      temporalWindow: validation?.nasaPower.period ?? 'Trailing 14-day cross-check window',
      semanticNote:
        validation?.nasaPower.status === 'available'
          ? `Satellite solar irradiance (${validation.nasaPower.meanSolarIrradianceKwhM2 ?? '—'} kWh/m²/d) and T2M parity (${validation.openMeteoComparison.tempDeltaC ?? '—'}°C delta) checked across compatible daily means.`
          : 'Run NASA POWER cross-check to compare satellite T2M against ERA5 surface temperature.',
    },
  ];
  return checks;
}

export function buildDecisionIntelligenceDossier(params: {
  bundle: EnvironmentBundle;
  history?: HistoricalResponse | null;
  validation?: DatasetValidationResponse | null;
  rules?: AlertRuleItem[];
  notifications?: AlertNotificationItem[];
  decisionContext?: UserRolePreset;
  tempUnit?: TempUnit;
  windUnit?: WindUnit;
}): DecisionIntelligenceDossier {
  const {
    bundle,
    history = null,
    validation = null,
    rules = [],
    notifications = [],
    decisionContext = 'researcher',
    tempUnit = 'C',
    windUnit = 'kmh',
  } = params;

  const dms = formatCoordsDMS(bundle.location.lat, bundle.location.lon);
  const weatherComp = computeSeriesCompleteness(bundle.hourly.map((h) => h.temperatureC));
  const aqiComp = computeSeriesCompleteness(bundle.airQuality.hourly.map((h) => h.usAqi));
  const graph = buildEnvironmentalContextGraph({ bundle, history, validation, rules, notifications });
  const compatibilityChecks = evaluateDatasetCompatibility({ bundle, history, validation });
  const edrg = computeEdrgAssessment({
    bundle,
    history,
    validation,
    compatibilityChecks,
    decisionContext,
    rules,
  });

  const historyLoaded = Boolean(history && history.days.length > 0);
  const nasaAvailable = Boolean(validation && validation.nasaPower.status === 'available');

  const temp24Values = bundle.hourly
    .slice(0, 24)
    .map((h) => h.temperatureC)
    .filter((v): v is number => v !== null);
  const peak24TempC = temp24Values.length > 0 ? Math.max(...temp24Values) : null;
  const maxPrecipProb24 = bundle.daily[0]?.precipitationProbMaxPct ?? null;

  const stages: DecisionStageItem[] = [
    {
      stageNumber: 1,
      key: 'location',
      title: 'Location & Geographic Context',
      categoryLabel: 'Observation',
      status: 'complete',
      summary: `Anchored to ${bundle.location.name}, ${bundle.location.country} (${dms.formatted}).`,
      metrics: [
        { label: 'Coordinates (WGS84)', value: `${bundle.location.lat.toFixed(4)}°, ${bundle.location.lon.toFixed(4)}°` },
        { label: 'Elevation', value: bundle.location.elevation !== null && bundle.location.elevation !== undefined ? `${bundle.location.elevation} m` : 'Unavailable' },
        { label: 'Timezone', value: bundle.location.timezone ?? 'UTC' },
      ],
      caveat: 'Point coordinates resolve to enclosing model grid cells in upstream datasets.',
    },
    {
      stageNumber: 2,
      key: 'ingestion',
      title: 'Multi-Source Data Ingestion',
      categoryLabel: 'Observation',
      status: !bundle.isFallback && nasaAvailable ? 'complete' : bundle.current.temperatureC !== null || bundle.airQuality.usAqi !== null ? 'partial' : 'missing',
      summary: `Ingested weather, AQI chemistry${historyLoaded ? ', ERA5 archive' : ''}${nasaAvailable ? ', and NASA POWER satellite telemetry' : ''}.`,
      metrics: [
        { label: 'Weather Adapter', value: bundle.sources.weather },
        { label: 'Air Quality Adapter', value: bundle.sources.airQuality },
        { label: 'Satellite Cross-Check', value: nasaAvailable ? 'NASA POWER Active' : 'On-Demand Pending' },
      ],
      caveat: 'Failed upstreams preserve strict nulls rather than synthesizing fill series.',
    },
    {
      stageNumber: 3,
      key: 'provenance',
      title: 'Data Provenance & Lineage Graph',
      categoryLabel: 'Governance',
      status: graph.missingFieldCount === 0 && !bundle.isFallback ? 'complete' : 'partial',
      summary: `${graph.verifiedNodeCount}/${graph.nodes.length} lineage entities verified · ${graph.overallCompletenessPct}% mean node coverage.`,
      metrics: [
        { label: 'Freshness Age', value: `${bundle.dataFreshnessMinutes} min` },
        { label: 'Null Fields Preserved', value: String(graph.missingFieldCount) },
        { label: 'Compatibility Guards', value: String(graph.warnings.length) },
      ],
      caveat: 'Every derived metric traces cleanly to an upstream adapter and timestamp.',
    },
    {
      stageNumber: 4,
      key: 'telemetry',
      title: 'Weather & Air Quality Intelligence',
      categoryLabel: 'Observation',
      status: bundle.current.temperatureC !== null && bundle.airQuality.usAqi !== null ? 'complete' : bundle.current.temperatureC !== null || bundle.airQuality.usAqi !== null ? 'partial' : 'missing',
      summary: `${bundle.current.weatherLabel} · Temp ${formatTemperature(bundle.current.temperatureC, tempUnit)} · US EPA AQI ${bundle.airQuality.usAqi ?? 'Unavailable'} (${bundle.airQuality.aqiCategory}).`,
      metrics: [
        { label: 'Surface Temp', value: formatTemperature(bundle.current.temperatureC, tempUnit) },
        { label: 'Wind Vector', value: formatWindSpeed(bundle.current.windSpeedKmh, windUnit) },
        { label: 'PM2.5', value: bundle.airQuality.pm25 !== null ? `${bundle.airQuality.pm25.toFixed(1)} µg/m³` : 'Unavailable' },
      ],
      caveat: 'Assimilated surface concentrations complement, but do not replace, regulatory street monitors.',
    },
    {
      stageNumber: 5,
      key: 'forecast',
      title: 'Forecast Horizon & Trend Outlook',
      categoryLabel: 'Forecast',
      status: bundle.hourly.length >= 48 ? 'complete' : bundle.hourly.length > 0 ? 'partial' : 'missing',
      summary:
        bundle.hourly.length > 0
          ? `${bundle.hourly.length}-hour NWP trajectory & ${bundle.daily.length}-day daily outlook.`
          : 'Forecast horizon unavailable due to weather upstream interruption.',
      metrics: [
        { label: '24h Peak Forecast', value: formatTemperature(peak24TempC, tempUnit) },
        { label: 'Max Rain Prob (Day 1)', value: maxPrecipProb24 !== null ? `${maxPrecipProb24}%` : 'Unavailable' },
        { label: 'Hourly Completeness', value: `${weatherComp.completenessPct}%` },
      ],
      caveat: 'NWP forecasts represent model guidance with growing spread past 72 hours.',
    },
    {
      stageNumber: 6,
      key: 'history',
      title: 'Climate & Historical Context',
      categoryLabel: 'Reanalysis',
      status: historyLoaded ? 'complete' : 'missing',
      summary:
        historyLoaded && history
          ? `ERA5 reanalysis across ${history.days.length} day(s): mean ${formatTemperature(history.summary.meanTempC, tempUnit)}, total rain ${history.summary.totalPrecipMm ?? '—'} mm.`
          : 'Historical ERA5 archive not yet queried for this dossier.',
      metrics: [
        { label: 'Window', value: history ? `${history.startDate} → ${history.endDate}` : 'Not loaded' },
        { label: 'Observations', value: history ? `${history.summary.observationCount} days` : '0' },
        { label: 'NASA T2M Parity', value: nasaAvailable ? `${validation?.nasaPower.meanTemp2mC ?? '—'}°C` : 'Pending' },
      ],
      caveat: 'Short windows (14–90 days) measure synoptic variability, not 30-year climate normals.',
    },
    {
      stageNumber: 7,
      key: 'risk',
      title: 'Multi-Hazard Explainable Risk Synthesis',
      categoryLabel: 'Composite Indicator',
      status: bundle.risk.overallScore !== null ? 'complete' : 'missing',
      summary:
        bundle.risk.overallScore !== null
          ? `Composite Risk ${bundle.risk.overallScore}/100 (${bundle.risk.overallLevel}) across ${bundle.risk.dimensions.filter((d) => d.score !== null).length}/5 active dimensions.`
          : 'Risk synthesis unavailable because meteorological and AQI inputs are offline.',
      metrics: bundle.risk.dimensions.slice(0, 3).map((d) => ({
        label: d.label,
        value: d.score !== null ? `${d.score}/100 (${d.level})` : 'Unavailable',
      })),
      caveat: 'Analytical indicator combining 55% peak hazard dominance and 45% mean dimension score.',
    },
    {
      stageNumber: 8,
      key: 'compatibility',
      title: 'Data Compatibility & Uncertainty Audit',
      categoryLabel: 'Governance',
      status: compatibilityChecks.some((c) => c.status === 'incompatible') ? 'partial' : 'complete',
      summary: `Audited ${compatibilityChecks.length} cross-dataset pairs for spatial resolution, temporal horizon, and ontology alignment.`,
      metrics: [
        { label: 'Incompatible Pairs', value: String(compatibilityChecks.filter((c) => c.status === 'incompatible').length) },
        { label: 'Caution Pairs', value: String(compatibilityChecks.filter((c) => c.status === 'caution').length) },
        { label: 'Aligned Pairs', value: String(compatibilityChecks.filter((c) => c.status === 'aligned').length) },
      ],
      caveat: 'Cross-provider comparisons explicitly separate forecast, reanalysis, and satellite scales.',
    },
    {
      stageNumber: 9,
      key: 'edrg',
      title: 'EDRG Readiness Assessment',
      categoryLabel: 'Framework Audit',
      status: edrg.readinessTier === 'Ready' ? 'complete' : edrg.readinessTier === 'Caution' ? 'partial' : 'missing',
      summary: `Proposed EDRG Score: ${edrg.overallScore}/100 (${edrg.readinessTier}) for ${decisionContext} operations.`,
      metrics: edrg.dimensions.slice(0, 3).map((d) => ({
        label: d.label,
        value: `${d.score}/100 (${d.status})`,
      })),
      caveat: EDRG_FRAMEWORK_STATUS,
    },
    {
      stageNumber: 10,
      key: 'action',
      title: 'Actionable Recommendations & Provenance Export',
      categoryLabel: 'Governance',
      status: 'complete',
      summary: `Generated context-aware guidance and deterministic SHA-256 provenance manifest for ${bundle.location.name}.`,
      metrics: [
        { label: 'Decision Context', value: decisionContext },
        { label: 'Active Alert Rules', value: String(rules.filter((r) => r.enabled).length) },
        { label: 'Triggered Alerts', value: String(notifications.length) },
      ],
      caveat: 'Defer to local national meteorological and health authorities for official emergency mandates.',
    },
  ];

  const recommendations: DecisionRecommendation[] = [];

  if (edrg.readinessTier === 'Insufficient Data' || bundle.isFallback) {
    recommendations.push({
      id: 'rec-refresh',
      priority: 'Verification',
      action:
        'Re-verify telemetry upstream connectivity and obtain local regulatory ground measurements before taking high-stakes operational action.',
      targetAudience: `${decisionContext} analysts`,
      confidenceNote: `EDRG tier is ${edrg.readinessTier} (${edrg.overallScore}/100).`,
    });
  }

  if ((bundle.airQuality.usAqi ?? 0) > 100) {
    recommendations.push({
      id: 'rec-aqi',
      priority: (bundle.airQuality.usAqi ?? 0) > 150 ? 'Immediate' : 'Operational',
      action: `Coordinate sensitive-group particulate exposure mitigation (observed US EPA AQI ${bundle.airQuality.usAqi}; PM2.5 ${bundle.airQuality.pm25?.toFixed(1) ?? '—'} µg/m³).`,
      targetAudience: 'Urban health & school/facility managers',
      confidenceNote: `Source: ${bundle.airQuality.source}`,
    });
  }

  if ((bundle.current.apparentTemperatureC ?? bundle.current.temperatureC ?? 20) >= 34) {
    recommendations.push({
      id: 'rec-heat',
      priority: 'Immediate',
      action: `Activate urban heat-stress advisories for outdoor workers and vulnerable residents (apparent temp ${formatTemperature(bundle.current.apparentTemperatureC ?? bundle.current.temperatureC, tempUnit)}).`,
      targetAudience: 'Municipal operations & occupational safety teams',
      confidenceNote: 'Gridded NWP surface analysis; local asphalt/street canyons may exceed regional grid value.',
    });
  }

  if (!nasaAvailable) {
    recommendations.push({
      id: 'rec-nasa',
      priority: 'Verification',
      action: 'Execute NASA POWER CERES/MERRA-2 cross-check to reduce single-provider provenance risk.',
      targetAudience: 'Research & scientific audit teams',
      confidenceNote: 'Raises EDRG Provenance & Quality dimension score.',
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      id: 'rec-nominal',
      priority: 'Operational',
      action: `Maintain routine monitoring for ${bundle.location.name}; export signed JSON/Markdown dossier for reproducible audit records.`,
      targetAudience: `${decisionContext} stakeholders`,
      confidenceNote: `EDRG Readiness: ${edrg.readinessTier} (${edrg.overallScore}/100).`,
    });
  }

  return {
    generatedAt: bundle.fetchedAt,
    location: bundle.location,
    decisionContext,
    stages,
    compatibilityChecks,
    edrg,
    recommendations,
    scientificDisclaimers: [
      EDRG_FRAMEWORK_STATUS,
      'Telemetry integrates gridded NWP forecasts, model-assimilated chemistry (CAMS/US EPA AQI), ERA5 reanalysis, and NASA POWER satellite estimates — distinct data tiers are explicitly separated.',
      'Explainable composite risk indicators support planning and scientific situational awareness only and do not issue official government emergency alerts.',
    ],
  };
}

function stableSortJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableSortJson);
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      sorted[key] = stableSortJson(record[key]);
    }
    return sorted;
  }
  return value;
}

export async function buildCanonicalProvenanceManifest(
  dossier: DecisionIntelligenceDossier,
  bundle: EnvironmentBundle
): Promise<CanonicalProvenanceManifest> {
  const payloadObject = {
    schema: 'aethergrid.provenance_manifest.v1',
    generatedAt: dossier.generatedAt,
    location: {
      name: dossier.location.name,
      country: dossier.location.country,
      lat: dossier.location.lat,
      lon: dossier.location.lon,
    },
    decisionContext: dossier.decisionContext,
    telemetrySummary: {
      isFallback: bundle.isFallback,
      temperatureC: bundle.current.temperatureC,
      usAqi: bundle.airQuality.usAqi,
      pm25: bundle.airQuality.pm25,
      compositeRiskScore: bundle.risk.overallScore,
      sources: bundle.sources,
    },
    edrg: {
      frameworkName: dossier.edrg.frameworkName,
      frameworkStatus: dossier.edrg.frameworkStatus,
      overallScore: dossier.edrg.overallScore,
      readinessTier: dossier.edrg.readinessTier,
      dimensions: dossier.edrg.dimensions.map((d) => ({
        key: d.key,
        score: d.score,
        weight: d.weight,
        status: d.status,
      })),
    },
    compatibilityChecks: dossier.compatibilityChecks,
  };

  const canonicalPayload = JSON.stringify(stableSortJson(payloadObject), null, 2);
  const bytes = new TextEncoder().encode(canonicalPayload);

  let sha256Hex = '';
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    sha256Hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } else {
    throw new Error('Web Crypto SubtleCrypto SHA-256 is unavailable in this environment.');
  }

  return {
    schema: 'aethergrid.provenance_manifest.v1',
    generatedAt: dossier.generatedAt,
    location: {
      name: dossier.location.name,
      country: dossier.location.country,
      lat: dossier.location.lat,
      lon: dossier.location.lon,
    },
    sha256Hex,
    contentByteLength: bytes.byteLength,
    withinIrysFreeTier100KiB: bytes.byteLength < 100 * 1024,
    irysIntegrationStatus: 'PREPARED_NOT_UPLOADED',
    irysNote:
      'Canonical SHA-256 digest and Irys @irys/upload tag metadata computed locally. No wallet private key or funded Irys uploader is configured in this runtime, so no on-chain transaction was broadcast.',
    irysTags: [
      { name: 'App-Name', value: 'AETHERGRID' },
      { name: 'Content-Type', value: 'application/json' },
      { name: 'Schema', value: 'aethergrid.provenance_manifest.v1' },
      { name: 'Station-Name', value: `${dossier.location.name}, ${dossier.location.country}` },
      { name: 'Station-Coordinates', value: `${dossier.location.lat.toFixed(4)},${dossier.location.lon.toFixed(4)}` },
      { name: 'EDRG-Score', value: `${dossier.edrg.overallScore}/100` },
      { name: 'EDRG-Tier', value: dossier.edrg.readinessTier },
      { name: 'Payload-SHA256', value: sha256Hex },
    ],
    canonicalPayload,
  };
}

export function serializeDecisionDossierMarkdown(dossier: DecisionIntelligenceDossier): string {
  const lines = [
    `# AETHERGRID Environmental Decision Intelligence Dossier — ${dossier.location.name}, ${dossier.location.country}`,
    `- **Generated**: ${dossier.generatedAt}`,
    `- **Coordinates**: ${dossier.location.lat.toFixed(4)}°, ${dossier.location.lon.toFixed(4)}°`,
    `- **Decision Context**: ${dossier.decisionContext}`,
    `- **Proposed EDRG Readiness**: **${dossier.edrg.overallScore}/100 (${dossier.edrg.readinessTier})**`,
    `- **Framework Status**: ${dossier.edrg.frameworkStatus}`,
    '',
    '## Proposed EDRG Framework Dimensions',
    '| Dimension | Weight | Score | Status | Key Gap |',
    '|---|---:|---:|---|---|',
    ...dossier.edrg.dimensions.map(
      (d) => `| ${d.label} | ${Math.round(d.weight * 100)}% | ${d.score}/100 | ${d.status} | ${d.gap ?? 'None'} |`
    ),
    '',
    '## 10-Stage Decision Intelligence Pipeline',
    ...dossier.stages.map(
      (s) =>
        `### Stage ${s.stageNumber}: ${s.title} [${s.categoryLabel} · ${s.status.toUpperCase()}]\n${s.summary}\n- **Caveat**: ${s.caveat}\n`
    ),
    '## Cross-Dataset Compatibility & Scale Audit',
    ...dossier.compatibilityChecks.map(
      (c) => `- **${c.pair} [${c.status.toUpperCase()}]**: ${c.spatialScale} | ${c.temporalWindow} — ${c.semanticNote}`
    ),
    '',
    '## Actionable Recommendations',
    ...dossier.recommendations.map(
      (r) => `- **[${r.priority}]** ${r.action} _(Audience: ${r.targetAudience}; ${r.confidenceNote})_`
    ),
    '',
    '## Scientific Integrity & Disclaimers',
    ...dossier.scientificDisclaimers.map((d) => `- ${d}`),
  ];

  return lines.join('\n');
}
