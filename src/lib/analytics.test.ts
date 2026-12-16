import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COMMAND_WIDGET_ORDER,
  EXPERIENCE_MODES,
  buildHourlyTemperatureSeries,
  buildProvenanceRecord,
  buildHourlyHeatGrid,
  classifyUSAqi,
  computeBearingDeg,
  computeEnvironmentalFingerprint,
  computeExplainableRisk,
  computeHistogramBins,
  computeSeriesCompleteness,
  computeSolarSubpoint,
  computeWindRoseBins,
  convertWindSpeed,
  cycleWidgetSize,
  detectRollingAnomalies,
  evaluateAlertRules,
  evaluateForecastAccuracy,
  fitLinearTrendOLS,
  formatCoordsDMS,
  formatLocalSolarTime,
  formatTemperature,
  getUsAqiScalePosition,
  getWindRoseLegendLabels,
  haversineDistanceKm,
  interpretWeatherCode,
  isCloudBackedRule,
  moveWidgetInOrder,
  normalizeGraphicsQuality,
  normalizeWidgetOrder,
  pearsonCorrelation,
  polylineDistanceKm,
  resolveExperienceModeConfig,
  runHypotheticalRiskScenario,
  shouldLogAlertNotificationToCloud,
  sphericalPolygonAreaKm2,
  summarizeWindRoseInsights,
  upsertRecentLocations,
  verifyCopilotGrounding,
  windUnitLabel,
} from './analytics';
import type { EnvironmentBundle } from '../types/aethergrid';

test('interpretWeatherCode maps WMO codes and preserves missing state', () => {
  assert.equal(interpretWeatherCode(0), 'Clear sky');
  assert.equal(interpretWeatherCode(95), 'Thunderstorm');
  assert.equal(interpretWeatherCode(null), 'Unavailable');
});

test('classifyUSAqi handles valid EPA bands and null without fabricating zero', () => {
  assert.equal(classifyUSAqi(32).category, 'Good');
  assert.equal(classifyUSAqi(125).category, 'Unhealthy for Sensitive Groups');
  assert.equal(classifyUSAqi(null).category, 'Unavailable');
  assert.equal(formatTemperature(null, 'C'), '—');
});

test('computeExplainableRisk derives bounded dimensions and handles partial missing values', () => {
  const risk = computeExplainableRisk({
    current: {
      time: '2026-12-09T12:00:00Z',
      temperatureC: 39,
      apparentTemperatureC: 42,
      humidityPct: 55,
      windSpeedKmh: 18,
      windDirectionDeg: 270,
      windGustsKmh: 30,
      pressureHpa: 1006,
      precipitationMm: 0,
      cloudCoverPct: 10,
      visibilityMeters: 6000,
      uvIndex: 7,
      weatherCode: 1,
      weatherLabel: 'Mainly clear',
      isDay: true,
      source: 'Open-Meteo Forecast',
    },
    hourly: [{ time: '2026-12-09T12:00', temperatureC: 39, apparentTemperatureC: 42, humidityPct: 55, precipitationProbPct: 5, precipitationMm: 0, windSpeedKmh: 18, windDirectionDeg: 270, pressureHpa: 1006, cloudCoverPct: 10, weatherCode: 1 }],
    daily: [{ date: '2026-12-09', weatherCode: 1, weatherLabel: 'Mainly clear', tempMaxC: 40, tempMinC: 26, precipitationSumMm: 0, precipitationProbMaxPct: 5, windSpeedMaxKmh: 22, uvIndexMax: 8, sunrise: '06:50', sunset: '17:30' }],
    airQuality: {
      time: '2026-12-09T12:00',
      usAqi: 180,
      aqiCategory: 'Unhealthy',
      aqiAdvisory: 'Limit exertion',
      aqiScale: 'US EPA AQI (0-500)',
      pm25: 95,
      pm10: 140,
      no2: 45,
      o3: 80,
      so2: 12,
      co: 900,
      hourly: [],
      source: 'Open-Meteo Air Quality',
    },
    generatedAt: '2026-12-09T12:00:00Z',
  });

  assert.ok(risk.overallScore !== null && risk.overallScore > 50);
  assert.equal(risk.dimensions.length, 5);
  const heatDim = risk.dimensions.find((d) => d.key === 'heat');
  assert.ok(heatDim && heatDim.score !== null && heatDim.score > 70);
});

test('detectRollingAnomalies flags statistical spikes over rolling baseline', () => {
  const series = [
    { date: '2026-11-01', value: 20 },
    { date: '2026-11-02', value: 20.5 },
    { date: '2026-11-03', value: 19.8 },
    { date: '2026-11-04', value: 20.2 },
    { date: '2026-11-05', value: 20.1 },
    { date: '2026-11-06', value: 33.0 },
  ];
  const anomalies = detectRollingAnomalies(series, 5, 1.8);
  assert.equal(anomalies.length, 6);
  assert.equal(anomalies[5].isAnomaly, true);
  assert.equal(anomalies[5].direction, 'high');
});

test('fitLinearTrendOLS recovers exact linear slope and R-squared', () => {
  const series = [
    { date: '2026-11-01', value: 10 },
    { date: '2026-11-02', value: 12 },
    { date: '2026-11-03', value: 14 },
    { date: '2026-11-04', value: 16 },
  ];
  const trend = fitLinearTrendOLS(series);
  assert.ok(trend !== null);
  assert.equal(trend.slopePerDay, 2);
  assert.equal(trend.rSquared, 1);
});

test('pearsonCorrelation computes exact inverse relationship', () => {
  const corr = pearsonCorrelation([1, 2, 3, 4], [40, 30, 20, 10], 'Wind', 'PM2.5');
  assert.equal(corr.pearsonR, -1);
});

test('evaluateForecastAccuracy computes MAE, RMSE, and zero-safe MAPE', () => {
  const res = evaluateForecastAccuracy([
    { label: 'Day 1', forecast: 22, observed: 20 },
    { label: 'Day 2', forecast: 18, observed: 20 },
  ]);
  assert.equal(res.mae, 2);
  assert.equal(res.rmse, 2);
  assert.equal(res.mapePct, 10);
});

test('evaluateAlertRules triggers matching enabled rules only', () => {
  const fakeBundle = {
    location: { id: 'del', name: 'New Delhi', country: 'India', lat: 28.61, lon: 77.21 },
    current: { temperatureC: 36, windSpeedKmh: 12 } as EnvironmentBundle['current'],
    airQuality: { usAqi: 210, pm25: 120 } as EnvironmentBundle['airQuality'],
    daily: [{ precipitationProbMaxPct: 10 }] as EnvironmentBundle['daily'],
    hourly: [],
  } as unknown as EnvironmentBundle;

  const alerts = evaluateAlertRules(
    [
      { id: 'r1', locationName: 'New Delhi', lat: 28.61, lon: 77.21, metric: 'aqi', operator: 'gt', threshold: 150, enabled: true },
      { id: 'r2', locationName: 'New Delhi', lat: 28.61, lon: 77.21, metric: 'temperature', operator: 'gt', threshold: 40, enabled: true },
      { id: 'r3', locationName: 'New Delhi', lat: 28.61, lon: 77.21, metric: 'pm25', operator: 'gt', threshold: 50, enabled: false },
    ],
    fakeBundle,
    '2026-12-09T12:00:00Z'
  );
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].ruleId, 'r1');
});

test('computeSolarSubpoint and formatLocalSolarTime compute bounded Earth-Sun geometry', () => {
  const noonUtc = new Date('2026-06-21T12:00:00Z');
  const sub = computeSolarSubpoint(noonUtc);
  assert.equal(sub.lon, 0);
  assert.ok(sub.declinationDeg > 20 && sub.declinationDeg <= 23.45);
  assert.equal(formatLocalSolarTime(noonUtc, 0), '12:00 LST');
  assert.equal(formatLocalSolarTime(noonUtc, 90), '18:00 LST');
});

test('haversineDistanceKm and computeBearingDeg calculate accurate great-circle paths', () => {
  const kmLondonParis = haversineDistanceKm(51.5074, -0.1278, 48.8566, 2.3522);
  assert.ok(kmLondonParis >= 340 && kmLondonParis <= 350);
  const bearingNorth = computeBearingDeg(0, 0, 45, 0);
  assert.equal(bearingNorth, 0);
});

test('runHypotheticalRiskScenario computes deterministic risk shifts from delta inputs', () => {
  const baseBundle = {
    location: { id: 'del', name: 'New Delhi', country: 'India', lat: 28.61, lon: 77.21 },
    current: {
      time: '2026-12-09T12:00:00Z',
      temperatureC: 20,
      apparentTemperatureC: 20,
      humidityPct: 50,
      windSpeedKmh: 10,
      windDirectionDeg: 180,
      windGustsKmh: 14,
      pressureHpa: 1012,
      precipitationMm: 0,
      cloudCoverPct: 10,
      visibilityMeters: 10000,
      uvIndex: 4,
      weatherCode: 0,
      weatherLabel: 'Clear sky',
      isDay: true,
      source: 'Open-Meteo Forecast',
    },
    hourly: [{ time: '2026-12-09T12:00', temperatureC: 20, apparentTemperatureC: 20, humidityPct: 50, precipitationProbPct: 0, precipitationMm: 0, windSpeedKmh: 10, windDirectionDeg: 180, pressureHpa: 1012, cloudCoverPct: 10, weatherCode: 0 }],
    daily: [{ date: '2026-12-09', weatherCode: 0, weatherLabel: 'Clear sky', tempMaxC: 24, tempMinC: 12, precipitationSumMm: 0, precipitationProbMaxPct: 0, windSpeedMaxKmh: 14, uvIndexMax: 4, sunrise: '07:00', sunset: '17:30' }],
    airQuality: {
      time: '2026-12-09T12:00',
      usAqi: 50,
      aqiCategory: 'Good',
      aqiAdvisory: 'Satisfactory',
      aqiScale: 'US EPA AQI (0-500)',
      pm25: 12,
      pm10: 20,
      no2: 15,
      o3: 35,
      so2: 5,
      co: 300,
      hourly: [],
      source: 'Open-Meteo Air Quality',
    },
    risk: { overallScore: 12, overallLevel: 'Low', generatedAt: '2026-12-09T12:00:00Z', methodologySummary: '', disclaimer: '', dimensions: [] },
    sources: { weather: 'Open-Meteo', airQuality: 'Open-Meteo', geocoding: 'Open-Meteo' },
    fetchedAt: '2026-12-09T12:00:00Z',
    dataFreshnessMinutes: 0,
    isFallback: false,
  } as EnvironmentBundle;

  const baseline = runHypotheticalRiskScenario(baseBundle, { tempDeltaC: 0, windDeltaKmh: 0, aqiDelta: 0 });
  const hotter = runHypotheticalRiskScenario(baseBundle, { tempDeltaC: 20, windDeltaKmh: 30, aqiDelta: 150 });
  assert.ok((hotter.overallScore ?? 0) > (baseline.overallScore ?? 0) + 40);
  assert.ok((hotter.overallScore ?? 0) >= 55);
  assert.equal(hotter.dimensions[0].source, 'Hypothetical Scenario Input');
});

test('computeSeriesCompleteness reports accurate valid and missing counts without coercing nulls', () => {
  const full = computeSeriesCompleteness([10, 20, 30, 40]);
  assert.deepEqual(full, { total: 4, present: 4, missing: 0, completenessPct: 100 });

  const partial = computeSeriesCompleteness([12.5, null, undefined, Number.NaN, 15.1]);
  assert.deepEqual(partial, { total: 5, present: 2, missing: 3, completenessPct: 40 });

  const empty = computeSeriesCompleteness([]);
  assert.deepEqual(empty, { total: 0, present: 0, missing: 0, completenessPct: 0 });
});

test('formatCoordsDMS converts decimal degrees cleanly with hemispheres', () => {
  const res = formatCoordsDMS(28.6139, -74.006);
  assert.ok(res.latDMS.startsWith('28°36′') && res.latDMS.endsWith('N'));
  assert.ok(res.lonDMS.startsWith('74°00′') && res.lonDMS.endsWith('W'));
});

test('polylineDistanceKm and sphericalPolygonAreaKm2 compute positive multi-waypoint geodesic bounds', () => {
  const tri = [
    { lat: 0, lon: 0 },
    { lat: 0, lon: 1 },
    { lat: 1, lon: 0 },
  ];
  const dist = polylineDistanceKm(tri);
  const area = sphericalPolygonAreaKm2(tri);
  assert.ok(dist >= 260 && dist <= 280);
  // Half of a 1x1 deg equatorial square (~12321/2 = ~6160 km2)
  assert.ok(area >= 5800 && area <= 6500);
  assert.equal(sphericalPolygonAreaKm2(tri.slice(0, 2)), 0);
});

test('computeHistogramBins distributes non-null values and ignores null telemetry', () => {
  const bins = computeHistogramBins([10, 12, null, 18, 22, 28, 30], 4);
  assert.equal(bins.length, 4);
  const totalCount = bins.reduce((s, b) => s + b.count, 0);
  assert.equal(totalCount, 6);
});

test('normalizeGraphicsQuality maps legacy low/reduced to eco while preserving ultra/high/balanced', () => {
  assert.equal(normalizeGraphicsQuality('ultra'), 'ultra');
  assert.equal(normalizeGraphicsQuality('high'), 'high');
  assert.equal(normalizeGraphicsQuality('low'), 'eco');
  assert.equal(normalizeGraphicsQuality('reduced'), 'eco');
  assert.equal(normalizeGraphicsQuality(undefined), 'balanced');
});

test('verifyCopilotGrounding validates citations, numeric matches, and warns on ungrounded alerts', () => {
  const good = verifyCopilotGrounding(
    'New Delhi temperature is 24.5°C with US AQI 142.\n\nSources: Open-Meteo Weather Forecast API, Open-Meteo Air Quality API',
    ['Open-Meteo Weather Forecast API', 'Open-Meteo Air Quality API'],
    [24.5, 142]
  );
  assert.equal(good.status, 'verified');
  assert.equal(good.hasSourceLine, true);
  assert.equal(good.numericMatches, 2);

  const bad = verifyCopilotGrounding(
    'This is an official government warning directive to evacuate immediately.',
    ['Open-Meteo Weather Forecast API'],
    [20]
  );
  assert.equal(bad.status, 'caution');
  assert.equal(bad.unverifiedSafetyClaim, true);
});

test('buildProvenanceRecord generates three explicit dataset provenance rows', () => {
  const sample = {
    location: { id: 'del', name: 'New Delhi', country: 'India', lat: 28.61, lon: 77.21 },
    fetchedAt: '2026-12-10T00:00:00Z',
    dataFreshnessMinutes: 0,
    isFallback: false,
    current: { time: '2026-12-10T00:00', temperatureC: 20 } as EnvironmentBundle['current'],
    hourly: [{ time: '2026-12-10T00:00', temperatureC: 20 }] as EnvironmentBundle['hourly'],
    daily: [] as EnvironmentBundle['daily'],
    airQuality: {
      time: '2026-12-10T00:00',
      usAqi: 85,
      hourly: [{ time: '2026-12-10T00:00', usAqi: 85 }],
      source: 'Open-Meteo Air Quality API',
    } as EnvironmentBundle['airQuality'],
    risk: {
      overallScore: 22,
      overallLevel: 'Low',
      generatedAt: '2026-12-10T00:00:00Z',
      methodologySummary: '',
      disclaimer: 'Analytical decision-support indicator only.',
      dimensions: [{ score: 22 }] as EnvironmentBundle['risk']['dimensions'],
    },
    sources: {
      weather: 'Open-Meteo Weather Forecast API',
      airQuality: 'Open-Meteo Air Quality API',
      geocoding: 'Open-Meteo Geocoding API',
    },
  } as EnvironmentBundle;

  const prov = buildProvenanceRecord(sample);
  assert.equal(prov.length, 3);
  assert.equal(prov[0].completenessPct, 100);
});

test('upsertRecentLocations deduplicates near-identical coordinates and respects maxItems cap', () => {
  const c1 = { id: 'a', name: 'City A', country: 'X', lat: 10.0, lon: 20.0 };
  const c2 = { id: 'b', name: 'City B', country: 'Y', lat: 30.0, lon: 40.0 };
  const c3 = { id: 'c', name: 'City C', country: 'Z', lat: 50.0, lon: 60.0 };
  const c1Dup = { id: 'a2', name: 'City A', country: 'X', lat: 10.01, lon: 20.01 };

  let list = upsertRecentLocations([], c1, 2);
  list = upsertRecentLocations(list, c2, 2);
  assert.deepEqual(list.map((c) => c.name), ['City B', 'City A']);

  // Selecting c1Dup promotes City A back to front without duplicating, keeping maxItems=2
  list = upsertRecentLocations(list, c1Dup, 2);
  assert.deepEqual(list.map((c) => c.name), ['City A', 'City B']);

  list = upsertRecentLocations(list, c3, 2);
  assert.deepEqual(list.map((c) => c.name), ['City C', 'City A']);
});

test('getUsAqiScalePosition returns EPA breakpoint bands and preserves missing state', () => {
  assert.deepEqual(getUsAqiScalePosition(null), { pct: 0, bandIndex: -1 });
  assert.equal(getUsAqiScalePosition(25).bandIndex, 0);
  assert.equal(getUsAqiScalePosition(85).bandIndex, 1);
  assert.equal(getUsAqiScalePosition(125).bandIndex, 2);
  assert.equal(getUsAqiScalePosition(180).bandIndex, 3);
  assert.equal(getUsAqiScalePosition(260).bandIndex, 4);
  assert.equal(getUsAqiScalePosition(420).bandIndex, 5);
});

test('computeWindRoseBins distributes wind speeds across 8 directional sectors and ignores null rows', () => {
  const sampleHourly = [
    { time: '2026-12-10T00:00', windDirectionDeg: 0, windSpeedKmh: 10 },
    { time: '2026-12-10T01:00', windDirectionDeg: 355, windSpeedKmh: 22 },
    { time: '2026-12-10T02:00', windDirectionDeg: 90, windSpeedKmh: 38 },
    { time: '2026-12-10T03:00', windDirectionDeg: 225, windSpeedKmh: 55 },
    { time: '2026-12-10T04:00', windDirectionDeg: null, windSpeedKmh: 20 },
    { time: '2026-12-10T05:00', windDirectionDeg: 180, windSpeedKmh: null },
  ] as EnvironmentBundle['hourly'];

  const rose = computeWindRoseBins(sampleHourly);
  assert.equal(rose.totalObservations, 4);
  assert.equal(rose.dominantSector, 'N');
  const north = rose.sectors.find((s) => s.sector === 'N')!;
  assert.equal(north.totalCount, 2);
  assert.equal(north.lightCount, 1);
  assert.equal(north.moderateCount, 1);
  assert.equal(north.maxSpeedKmh, 22);
  const sw = rose.sectors.find((s) => s.sector === 'SW')!;
  assert.equal(sw.strongCount, 1);
});

test('buildHourlyHeatGrid maps 3-hour diurnal slots and preserves null cells cleanly', () => {
  const sampleHourly = [
    { time: '2026-12-10T00:00', temperatureC: 10, precipitationProbPct: 10, windSpeedKmh: 5 },
    { time: '2026-12-10T12:00', temperatureC: 25, precipitationProbPct: 40, windSpeedKmh: 18 },
    { time: '2026-12-10T18:00', temperatureC: null, precipitationProbPct: null, windSpeedKmh: null },
    { time: '2026-12-11T09:00', temperatureC: 15, precipitationProbPct: 70, windSpeedKmh: 24 },
  ] as EnvironmentBundle['hourly'];

  const gridF = buildHourlyHeatGrid(sampleHourly, 'temperature', 'F');
  assert.equal(gridF.unit, '°F');
  assert.equal(gridF.rows.length, 2);
  assert.equal(gridF.rows[0].cells[0]?.value, 50); // 10C -> 50F
  assert.equal(gridF.rows[0].cells[4]?.value, 77); // 25C -> 77F
  assert.equal(gridF.rows[0].cells[6]?.value, null);
  assert.equal(gridF.minValue, 50);
  assert.equal(gridF.maxValue, 77);
});

test('shouldLogAlertNotificationToCloud only permits notifications for synced cloud-backed rules', () => {
  const cloudIds = new Set(['rule_1700000001']);
  assert.equal(
    shouldLogAlertNotificationToCloud({
      userUid: 'uid_1',
      syncedUid: 'uid_1',
      cloudRuleIds: cloudIds,
      ruleId: 'rule_1700000001',
    }),
    true
  );
  assert.equal(
    shouldLogAlertNotificationToCloud({
      userUid: 'uid_1',
      syncedUid: 'uid_1',
      cloudRuleIds: cloudIds,
      ruleId: 'default-aqi-rule',
    }),
    false
  );
  assert.equal(
    shouldLogAlertNotificationToCloud({
      userUid: 'uid_1',
      syncedUid: null,
      cloudRuleIds: cloudIds,
      ruleId: 'rule_1700000001',
    }),
    false
  );
  assert.equal(isCloudBackedRule(null, null, cloudIds, 'rule_1700000001'), false);
});

test('resolveExperienceModeConfig returns valid configs for all 6 modes and falls back cleanly', () => {
  assert.equal(EXPERIENCE_MODES.length, 6);
  const focus = resolveExperienceModeConfig('focus');
  assert.equal(focus.hideSidebar, true);
  assert.equal(focus.calmBackdrop, true);
  assert.equal(focus.defaultModule, 'copilot');

  const fallback = resolveExperienceModeConfig(undefined);
  assert.equal(fallback.id, 'command');
});

test('normalizeWidgetOrder, moveWidgetInOrder, and cycleWidgetSize maintain deterministic studio layouts', () => {
  const normalized = normalizeWidgetOrder(['kpis', 'unknown-id', 'watchlist', 'kpis']);
  assert.equal(normalized[0], 'kpis');
  assert.equal(normalized[1], 'watchlist');
  assert.equal(normalized.length, DEFAULT_COMMAND_WIDGET_ORDER.length);

  const movedDown = moveWidgetInOrder(['a', 'b', 'c'], 'a', 'down');
  assert.deepEqual(movedDown, ['b', 'a', 'c']);
  const movedEdge = moveWidgetInOrder(['a', 'b', 'c'], 'a', 'up');
  assert.deepEqual(movedEdge, ['a', 'b', 'c']);

  assert.equal(cycleWidgetSize('compact'), 'standard');
  assert.equal(cycleWidgetSize('standard'), 'wide');
  assert.equal(cycleWidgetSize('wide'), 'compact');
});

test('computeEnvironmentalFingerprint normalizes 5 axes and preserves null metrics as Unavailable', () => {
  const sampleBundle = {
    location: { id: 'del', name: 'New Delhi', country: 'India', lat: 28.61, lon: 77.21 },
    current: {
      time: '2026-12-10T12:00',
      temperatureC: 33,
      apparentTemperatureC: 35,
      humidityPct: 62,
      windSpeedKmh: 18,
      windGustsKmh: 28,
      windDirectionDeg: 270,
      pressureHpa: 1012,
      precipitationMm: 0,
      uvIndex: 5,
      weatherCode: 0,
      weatherLabel: 'Clear sky',
      source: 'Open-Meteo Forecast API',
    },
    hourly: [],
    daily: [],
    airQuality: {
      time: '2026-12-10T12:00',
      usAqi: 175,
      aqiCategory: 'Unhealthy',
      aqiScale: 'US EPA AQI',
      pm25: 90,
      pm10: 140,
      no2: 35,
      o3: 48,
      so2: 12,
      co: 600,
      hourly: [],
      source: 'Open-Meteo Air Quality API',
    },
    risk: {
      overallScore: 68,
      overallLevel: 'High',
      dimensions: [],
      generatedAt: '2026-12-10T12:00:00Z',
      disclaimer: 'Advisory only',
    },
    fetchedAt: '2026-12-10T12:00:00Z',
    dataFreshnessMinutes: 0,
    sources: { weather: 'Open-Meteo Forecast API', airQuality: 'Open-Meteo Air Quality API' },
  } as unknown as EnvironmentBundle;

  const fp = computeEnvironmentalFingerprint(sampleBundle);
  assert.equal(fp.axes.length, 5);
  assert.equal(fp.validAxisCount, 5);
  assert.ok(fp.dominantDriver.startsWith('Aerosol Burden'));

  const sparseBundle = {
    ...sampleBundle,
    current: { ...sampleBundle.current, temperatureC: null, windSpeedKmh: null },
    airQuality: { ...sampleBundle.airQuality, usAqi: null },
  };
  const sparseFp = computeEnvironmentalFingerprint(sparseBundle);
  assert.equal(sparseFp.validAxisCount, 2);
  assert.equal(sparseFp.axes.find((a) => a.key === 'thermal')?.score, null);
  assert.equal(sparseFp.axes.find((a) => a.key === 'thermal')?.rawLabel, 'Unavailable');
});

test('buildHourlyTemperatureSeries converts units accurately and preserves missing nulls', () => {
  const sampleHourly = Array.from({ length: 26 }, (_, i) => ({
    time: `2026-12-11T${String(i % 24).padStart(2, '0')}:00`,
    temperatureC: i === 2 ? null : 10 + i,
    apparentTemperatureC: i === 2 ? null : 9 + i,
    humidityPct: 60,
    precipitationProbPct: 15,
    precipitationMm: 0,
    windSpeedKmh: 12,
    windDirectionDeg: 180,
    pressureHpa: 1012,
    cloudCoverPct: 20,
    weatherCode: 1,
  })) as EnvironmentBundle['hourly'];

  const seriesC = buildHourlyTemperatureSeries(sampleHourly, 'C', 24);
  assert.equal(seriesC.points.length, 24);
  assert.equal(seriesC.validCount, 23);
  assert.equal(seriesC.points[0].timeLabel, '00:00');
  assert.equal(seriesC.points[0].temperature, 10);
  assert.equal(seriesC.points[2].temperature, null);
  assert.equal(seriesC.minTemp, 10);
  assert.equal(seriesC.maxTemp, 33);

  const seriesF = buildHourlyTemperatureSeries(sampleHourly.slice(0, 3), 'F', 24);
  assert.equal(seriesF.unitLabel, '°F');
  assert.equal(seriesF.points[0].temperature, 50);
  assert.equal(seriesF.points[2].temperature, null);
});

test('convertWindSpeed, windUnitLabel, getWindRoseLegendLabels, and heat grid respect WindUnit', () => {
  assert.equal(convertWindSpeed(36, 'ms'), 10);
  assert.equal(convertWindSpeed(100, 'mph'), 62.1);
  assert.equal(windUnitLabel('ms'), 'm/s');
  assert.equal(windUnitLabel('mph'), 'mph');
  assert.deepEqual(getWindRoseLegendLabels('ms'), ['<4.2 m/s', '4.2–8.3', '8.3–13.9', '13.9+']);

  const sampleHourly = [
    {
      time: '2026-12-12T00:00',
      temperatureC: 18,
      apparentTemperatureC: 18,
      humidityPct: 55,
      precipitationProbPct: 10,
      precipitationMm: 0,
      windSpeedKmh: 36,
      windDirectionDeg: 270,
      pressureHpa: 1014,
      cloudCoverPct: 10,
      weatherCode: 0,
    },
    {
      time: '2026-12-12T03:00',
      temperatureC: 16,
      apparentTemperatureC: 16,
      humidityPct: 60,
      precipitationProbPct: 5,
      precipitationMm: 0,
      windSpeedKmh: null,
      windDirectionDeg: null,
      pressureHpa: 1014,
      cloudCoverPct: 15,
      weatherCode: 1,
    },
  ] as EnvironmentBundle['hourly'];

  const windGridMs = buildHourlyHeatGrid(sampleHourly, 'wind', 'C', 'ms');
  assert.equal(windGridMs.unit, 'm/s');
  assert.equal(windGridMs.rows[0].cells[0]?.value, 10);
  assert.equal(windGridMs.rows[0].cells[1]?.value, null);

  const insightsMph = summarizeWindRoseInsights(sampleHourly, 'mph');
  assert.match(insightsMph.summaryLine, /Light <9\.3 mph/);
  assert.match(insightsMph.summaryLine, /mph/);
});

