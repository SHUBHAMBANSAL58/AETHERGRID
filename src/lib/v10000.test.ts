import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChartMetadataItems,
  computeChartBounds,
  estimateUrbanAcousticProfile,
  isNonNegativeMetricLabel,
  normalizePollutantComparisonAxes,
  simulateGhgTemperatureAnomalies,
  summarizeProviderHealth,
} from './analytics';
import {
  buildGlobeOverlaySummary,
  computeOzoneColumnDu,
  generateParticulateFieldSeeds,
} from './globeOverlays';
import { computeAmbientSoundParams } from './sound';
import { CONTINENT_POLYGONS, subdivideCoastlinePolygon } from '../components/globe/earthData';
import {
  PLANETARY_EXPLORATION_MODES,
  findExplorationMode,
  resolveExplorationCameraPose,
} from '../components/globe/sceneDirector';
import type { EnvironmentBundle } from '../types/aethergrid';

function makeSampleBundle(overrides?: Partial<{
  name: string;
  lat: number;
  lon: number;
  windSpeedKmh: number | null;
  precipitationMm: number | null;
  isDay: boolean;
  usAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  so2: number | null;
  co: number | null;
  o3: number | null;
}>): EnvironmentBundle {
  return {
    location: {
      id: overrides?.name ?? 'test-hub',
      name: overrides?.name ?? 'Test Station',
      country: 'Testland',
      lat: overrides?.lat ?? 45.0,
      lon: overrides?.lon ?? 10.0,
    },
    fetchedAt: '2026-12-14T12:00:00Z',
    dataFreshnessMinutes: 1,
    isFallback: false,
    current: {
      time: '2026-12-14T12:00:00Z',
      temperatureC: 22,
      apparentTemperatureC: 21,
      humidityPct: 55,
      windSpeedKmh: overrides?.windSpeedKmh ?? 14,
      windDirectionDeg: 210,
      windGustsKmh: 22,
      pressureHpa: 1015,
      precipitationMm: overrides?.precipitationMm ?? 0,
      cloudCoverPct: 35,
      visibilityMeters: 14000,
      uvIndex: 4,
      weatherCode: 1,
      weatherLabel: 'Mainly clear',
      isDay: overrides?.isDay ?? true,
      source: 'Open-Meteo Forecast',
    },
    hourly: [],
    daily: [],
    airQuality: {
      time: '2026-12-14T12:00:00Z',
      usAqi: overrides?.usAqi ?? 48,
      aqiCategory: 'Good',
      aqiAdvisory: 'Minimal impact',
      aqiScale: 'US EPA AQI (0-500)',
      pm25: overrides?.pm25 ?? 12,
      pm10: overrides?.pm10 ?? 24,
      no2: overrides?.no2 ?? 18,
      o3: overrides?.o3 ?? 64,
      so2: overrides?.so2 ?? 6,
      co: overrides?.co ?? 320,
      hourly: [],
      source: 'Open-Meteo Air Quality',
    },
    risk: {
      overallScore: 22,
      overallLevel: 'Low',
      generatedAt: '2026-12-14T12:00:00Z',
      methodologySummary: 'Explainable',
      disclaimer: 'Advisory',
      dimensions: [],
    },
    sources: {
      weather: 'Open-Meteo Forecast',
      airQuality: 'Open-Meteo Air Quality',
      geocoding: 'Open-Meteo Geocoding',
    },
  };
}

test('subdivideCoastlinePolygon increases coastal vertex resolution deterministically while staying inside geographic bounds', () => {
  const europe = CONTINENT_POLYGONS[3];
  const refined = subdivideCoastlinePolygon(europe, 2, 0.72);
  assert.ok(refined.length > europe.length * 2);

  for (const [lon, lat] of refined) {
    assert.ok(Number.isFinite(lon) && lon >= -180 && lon <= 180, `Invalid longitude ${lon}`);
    assert.ok(Number.isFinite(lat) && lat >= -89 && lat <= 89, `Invalid latitude ${lat}`);
  }

  // Antarctica dateline boundary remains safe against antimeridian tearing
  const antarctica = CONTINENT_POLYGONS[CONTINENT_POLYGONS.length - 1];
  const refinedAntarctica = subdivideCoastlinePolygon(antarctica, 2, 0.72);
  assert.ok(refinedAntarctica.length > antarctica.length);
  assert.ok(refinedAntarctica.some(([lon]) => Math.abs(lon) === 180));
});

test('computeChartBounds clamps non-negative series at zero and handles all-zero probability intervals', () => {
  const flatRain = computeChartBounds([0, 0, 0, 0], { nonNegative: true, flatZeroUpper: 100 });
  assert.equal(flatRain.lo, 0);
  assert.equal(flatRain.hi, 100);

  const positiveAqi = computeChartBounds([4, 18, 42, 65], { nonNegative: true });
  assert.ok(positiveAqi.lo >= 0, `Expected lower bound >= 0, got ${positiveAqi.lo}`);
  assert.ok(positiveAqi.hi > 65);

  const subZeroTemps = computeChartBounds([-8, -2, 4], { nonNegative: false });
  assert.ok(subZeroTemps.lo < -8);
  assert.ok(subZeroTemps.hi > 4);
});

test('isNonNegativeMetricLabel identifies percentage, rainfall, AQI, and wind units accurately', () => {
  assert.equal(isNonNegativeMetricLabel('Rain Prob (%)'), true);
  assert.equal(isNonNegativeMetricLabel('US AQI'), true);
  assert.equal(isNonNegativeMetricLabel('Wind (km/h)'), true);
  assert.equal(isNonNegativeMetricLabel('Temperature (°C)'), false);
});

test('simulateGhgTemperatureAnomalies enforces monotonic scenario ordering and polar amplification', () => {
  const ssp1 = simulateGhgTemperatureAnomalies({ lat: 45, baselineMeanC: 12, scenario: 'ssp1_26' });
  const ssp2 = simulateGhgTemperatureAnomalies({ lat: 45, baselineMeanC: 12, scenario: 'ssp2_45' });
  const ssp5 = simulateGhgTemperatureAnomalies({ lat: 45, baselineMeanC: 12, scenario: 'ssp5_85' });

  assert.equal(ssp1.points.length, 16);
  assert.equal(ssp1.points[0].year, 2025);
  assert.equal(ssp1.points[15].year, 2100);
  assert.ok(ssp5.endOfCenturyDeltaC > ssp2.endOfCenturyDeltaC);
  assert.ok(ssp2.endOfCenturyDeltaC > ssp1.endOfCenturyDeltaC);

  const arcticSsp5 = simulateGhgTemperatureAnomalies({ lat: 75, baselineMeanC: -5, scenario: 'ssp5_85' });
  const tropicSsp5 = simulateGhgTemperatureAnomalies({ lat: 5, baselineMeanC: 27, scenario: 'ssp5_85' });
  assert.ok(arcticSsp5.endOfCenturyDeltaC > tropicSsp5.endOfCenturyDeltaC);
});

test('normalizePollutantComparisonAxes normalizes all 6 pollutant axes safely across stations', () => {
  const cleanHub = makeSampleBundle({ name: 'Zurich', pm25: 6, pm10: 12, no2: 14, so2: 2, co: 210, o3: 52 });
  const pollutedHub = makeSampleBundle({ name: 'Delhi', pm25: 110, pm10: 190, no2: 95, so2: 40, co: 1800, o3: 140 });
  const profiles = normalizePollutantComparisonAxes([cleanHub, pollutedHub]);

  assert.equal(profiles.length, 2);
  assert.equal(profiles[0].scores.length, 6);
  const zurichPm25 = profiles[0].scores.find((s) => s.key === 'pm25')!;
  const delhiPm25 = profiles[1].scores.find((s) => s.key === 'pm25')!;
  assert.ok((delhiPm25.normalizedScore ?? 0) > (zurichPm25.normalizedScore ?? 0));
  assert.equal(delhiPm25.normalizedScore, 100); // clamped at 100
});

test('estimateUrbanAcousticProfile & computeAmbientSoundParams react monotonically to wind and precipitation', () => {
  const calmNight = makeSampleBundle({ windSpeedKmh: 2, precipitationMm: 0, isDay: false });
  const stormyDay = makeSampleBundle({ windSpeedKmh: 48, precipitationMm: 9.5, isDay: true });

  const calmAcoustic = estimateUrbanAcousticProfile(calmNight);
  const stormAcoustic = estimateUrbanAcousticProfile(stormyDay);
  assert.ok(stormAcoustic.estimatedDbA > calmAcoustic.estimatedDbA);
  assert.equal(stormAcoustic.bandLabel, 'High Wind / Storm Acoustic');

  const calmAudio = computeAmbientSoundParams(calmNight);
  const stormAudio = computeAmbientSoundParams(stormyDay);
  assert.ok(stormAudio.windCutoffHz > calmAudio.windCutoffHz);
  assert.ok(stormAudio.rainGain > calmAudio.rainGain);
  assert.equal(stormAudio.profileLabel, 'Precipitation Wash & Wind');
});

test('computeOzoneColumnDu, generateParticulateFieldSeeds, and buildGlobeOverlaySummary cover ozone & AOD fields', () => {
  const tropicDu = computeOzoneColumnDu(4, 50);
  const midLatDu = computeOzoneColumnDu(52, 85);
  assert.ok(midLatDu > tropicDu);

  const seeds = generateParticulateFieldSeeds(28.6, 77.2, 120);
  assert.equal(seeds.length, 120);
  for (const s of seeds) {
    assert.ok(s.lat >= -80 && s.lat <= 80);
    assert.ok(s.lon >= -180 && s.lon <= 180);
  }

  const hotPolluted = makeSampleBundle({ pm25: 62, usAqi: 155, o3: 92 });
  const offSummary = buildGlobeOverlaySummary(hotPolluted, false, false, false);
  assert.equal(offSummary.ozoneColumnDu, 0);
  assert.equal(offSummary.stationAod, 0);

  const onSummary = buildGlobeOverlaySummary(hotPolluted, true, true, true);
  assert.ok(onSummary.ozoneColumnDu >= 250);
  assert.ok(onSummary.stationAod > 0.4);
  assert.equal(onSummary.localParticulateElevated, true);
});

test('summarizeProviderHealth computes adapter health counts, cache hit rate, and mean latency safely', () => {
  const empty = summarizeProviderHealth([]);
  assert.equal(empty.healthyCount, 0);
  assert.equal(empty.cacheHitRatePct, null);
  assert.equal(empty.meanLatencyMs, null);

  const summary = summarizeProviderHealth([
    { status: 'healthy', avgLatencyMs: 120, requestCount: 10, failureCount: 0, cacheHits: 7, cacheMisses: 3 },
    { status: 'degraded', avgLatencyMs: 360, requestCount: 5, failureCount: 2, cacheHits: 1, cacheMisses: 4 },
    { status: 'healthy', avgLatencyMs: null, requestCount: 2, failureCount: 0, cacheHits: 0, cacheMisses: 0 },
  ]);
  assert.equal(summary.healthyCount, 2);
  assert.equal(summary.degradedCount, 1);
  assert.equal(summary.totalRequests, 17);
  assert.equal(summary.totalFailures, 2);
  assert.equal(summary.cacheHitRatePct, 53.3);
  assert.equal(summary.meanLatencyMs, 240);
});

test('buildChartMetadataItems formats unit, location, period, source, and limitation labels consistently', () => {
  assert.deepEqual(buildChartMetadataItems(undefined), []);
  const items = buildChartMetadataItems({
    location: 'New Delhi, India',
    period: '48h Horizon',
    unit: '°C',
    source: 'Open-Meteo Forecast',
    limitation: 'Nulls preserved',
  });
  assert.equal(items.length, 5);
  assert.ok(items.includes('Station: New Delhi, India'));
  assert.ok(items.includes('Units: °C'));
  assert.ok(items.includes('Note: Nulls preserved'));
});

test('PLANETARY_EXPLORATION_MODES includes cinematic mode and bounds all camera poses safely', () => {
  const cinematic = findExplorationMode('cinematic');
  assert.equal(cinematic.id, 'cinematic');
  assert.equal(cinematic.shortLabel, 'Cinematic');
  assert.ok(PLANETARY_EXPLORATION_MODES.length >= 9);

  for (const mode of PLANETARY_EXPLORATION_MODES) {
    const pose = resolveExplorationCameraPose(mode, { lat: 28.61, lon: 77.21 });
    assert.ok(pose.lat >= -85 && pose.lat <= 85);
    assert.ok(pose.lon >= -180 && pose.lon <= 180);
    assert.ok(pose.distance >= 2.4 && pose.distance <= 6.5);
  }
});


