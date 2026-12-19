import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  DatasetValidationResponse,
  EnvironmentBundle,
  HistoricalResponse,
} from '../types/aethergrid.ts';
import {
  EDRG_FRAMEWORK_STATUS,
  buildCanonicalProvenanceManifest,
  buildDecisionIntelligenceDossier,
  serializeDecisionDossierMarkdown,
} from './decisionIntelligence.ts';

function makeNominalBundle(): EnvironmentBundle {
  const hourly = Array.from({ length: 48 }, (_, i) => ({
    time: `2026-12-18T${String(i % 24).padStart(2, '0')}:00`,
    temperatureC: 24 + (i % 6),
    apparentTemperatureC: 25 + (i % 6),
    humidityPct: 55,
    precipitationProbPct: 15,
    precipitationMm: 0,
    windSpeedKmh: 12,
    windDirectionDeg: 210,
    pressureHpa: 1014,
    cloudCoverPct: 20,
    weatherCode: 1,
  }));
  const daily = Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-${String(18 + i).padStart(2, '0')}`,
    weatherCode: 1,
    weatherLabel: 'Mainly clear',
    tempMaxC: 30,
    tempMinC: 19,
    precipitationSumMm: 0,
    precipitationProbMaxPct: 15,
    windSpeedMaxKmh: 18,
    uvIndexMax: 6,
    sunrise: '06:45',
    sunset: '17:35',
  }));
  const aqHourly = Array.from({ length: 48 }, (_, i) => ({
    time: `2026-12-18T${String(i % 24).padStart(2, '0')}:00`,
    usAqi: 132,
    pm25: 48.2,
    pm10: 82.0,
    no2: 31.5,
    o3: 44.1,
  }));

  return {
    location: {
      id: 'del',
      name: 'New Delhi',
      country: 'India',
      lat: 28.6139,
      lon: 77.209,
      elevation: 216,
      timezone: 'Asia/Kolkata',
    },
    fetchedAt: '2026-12-18T08:00:00.000Z',
    dataFreshnessMinutes: 3,
    isFallback: false,
    current: {
      time: '2026-12-18T08:00',
      temperatureC: 26.4,
      apparentTemperatureC: 27.1,
      humidityPct: 54,
      windSpeedKmh: 12.2,
      windDirectionDeg: 210,
      windGustsKmh: 18.0,
      pressureHpa: 1014,
      precipitationMm: 0,
      cloudCoverPct: 20,
      visibilityMeters: 6000,
      uvIndex: 5.5,
      weatherCode: 1,
      weatherLabel: 'Mainly clear',
      isDay: true,
      source: 'Open-Meteo Weather Forecast API',
    },
    hourly,
    daily,
    airQuality: {
      time: '2026-12-18T08:00',
      usAqi: 132,
      aqiCategory: 'Unhealthy for Sensitive Groups',
      aqiAdvisory: 'Sensitive groups should reduce prolonged outdoor exertion.',
      aqiScale: 'US EPA AQI (0-500)',
      pm25: 48.2,
      pm10: 82.0,
      no2: 31.5,
      o3: 44.1,
      so2: 9.2,
      co: 510,
      hourly: aqHourly,
      source: 'Open-Meteo Air Quality API',
    },
    risk: {
      overallScore: 44,
      overallLevel: 'Moderate',
      generatedAt: '2026-12-18T08:00:00.000Z',
      methodologySummary: 'Explainable composite index',
      disclaimer: 'Decision-support indicator only',
      dimensions: [
        { key: 'heat', label: 'Thermal Heat Exposure', score: 25, level: 'Moderate', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: 'Open-Meteo' },
        { key: 'cold', label: 'Cold Stress Exposure', score: 0, level: 'Low', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: 'Open-Meteo' },
        { key: 'precipitation', label: 'Precipitation & Runoff Indicator', score: 4, level: 'Low', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: 'Open-Meteo' },
        { key: 'wind', label: 'Wind & Gust Hazard', score: 19, level: 'Low', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: 'Open-Meteo' },
        { key: 'air_quality', label: 'Air Quality Exposure', score: 44, level: 'Moderate', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: 'Open-Meteo' },
      ],
    },
    sources: {
      weather: 'Open-Meteo Weather Forecast API',
      airQuality: 'Open-Meteo Air Quality API',
      geocoding: 'Open-Meteo Geocoding API',
    },
  };
}

const SAMPLE_HISTORY: HistoricalResponse = {
  location: { id: 'del', name: 'New Delhi', country: 'India', lat: 28.6139, lon: 77.209 },
  startDate: '2026-11-18',
  endDate: '2026-12-17',
  fetchedAt: '2026-12-18T08:00:00.000Z',
  isFallback: false,
  source: 'Open-Meteo ERA5 Historical Archive',
  temporalNote: 'Trailing 30d ERA5 reanalysis',
  days: Array.from({ length: 30 }, (_, i) => ({
    date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
    tempMeanC: 21,
    tempMaxC: 27,
    tempMinC: 14,
    precipitationMm: 0,
    windMaxKmh: 15,
  })),
  summary: {
    meanTempC: 21.0,
    maxTempC: 27.0,
    minTempC: 14.0,
    totalPrecipMm: 0,
    rainyDays: 0,
    observationCount: 30,
  },
};

const SAMPLE_NASA: DatasetValidationResponse = {
  location: { id: 'del', name: 'New Delhi', country: 'India', lat: 28.6139, lon: 77.209 },
  generatedAt: '2026-12-18T08:00:00.000Z',
  nasaPower: {
    status: 'available',
    source: 'NASA POWER CERES/MERRA-2',
    period: '2026-12-03 to 2026-12-16',
    meanSolarIrradianceKwhM2: 4.32,
    meanTemp2mC: 20.6,
    sampleCount: 14,
    note: 'Cross-validated successfully.',
  },
  openMeteoComparison: {
    recentMeanTempC: 21.0,
    tempDeltaC: 0.4,
  },
};

test('buildDecisionIntelligenceDossier produces 10 stages, 6 EDRG dimensions, and Ready tier on full multi-source data', () => {
  const dossier = buildDecisionIntelligenceDossier({
    bundle: makeNominalBundle(),
    history: SAMPLE_HISTORY,
    validation: SAMPLE_NASA,
    decisionContext: 'urban',
  });

  assert.equal(dossier.stages.length, 10);
  assert.equal(dossier.edrg.dimensions.length, 6);
  assert.equal(dossier.edrg.frameworkStatus, EDRG_FRAMEWORK_STATUS);
  assert.equal(dossier.edrg.readinessTier, 'Ready');
  assert.ok(dossier.edrg.overallScore >= 72 && dossier.edrg.overallScore <= 100);
  assert.ok(dossier.compatibilityChecks.some((c) => c.status === 'incompatible'));
  assert.ok(dossier.recommendations.some((r) => r.id === 'rec-aqi'));

  const md = serializeDecisionDossierMarkdown(dossier);
  assert.ok(md.includes('Proposed framework developed for further testing and validation'));
  assert.ok(md.includes('Stage 10: Actionable Recommendations & Provenance Export'));
});

test('buildDecisionIntelligenceDossier downgrades cleanly to Insufficient Data when upstream fields are null', () => {
  const base = makeNominalBundle();
  const offlineBundle: EnvironmentBundle = {
    ...base,
    isFallback: true,
    fallbackReason: 'Upstream 503',
    hourly: [],
    daily: [],
    current: {
      ...base.current,
      temperatureC: null,
      apparentTemperatureC: null,
      windSpeedKmh: null,
      pressureHpa: null,
      humidityPct: null,
      weatherLabel: 'Unavailable',
    },
    airQuality: {
      ...base.airQuality,
      usAqi: null,
      pm25: null,
      pm10: null,
      no2: null,
      o3: null,
      so2: null,
      co: null,
      hourly: [],
      aqiCategory: 'Unavailable',
    },
    risk: {
      ...base.risk,
      overallScore: null,
      overallLevel: 'Unavailable',
      dimensions: base.risk.dimensions.map((d) => ({ ...d, score: null, level: 'Unavailable' })),
    },
  };

  const dossier = buildDecisionIntelligenceDossier({ bundle: offlineBundle });
  assert.equal(dossier.edrg.readinessTier, 'Insufficient Data');
  assert.ok(dossier.edrg.overallScore < 50);
  assert.ok(dossier.recommendations.some((r) => r.id === 'rec-refresh'));
});

test('buildCanonicalProvenanceManifest creates deterministic SHA-256 digest and provenance metadata attributes', async () => {
  const bundle = makeNominalBundle();
  const dossier = buildDecisionIntelligenceDossier({
    bundle,
    history: SAMPLE_HISTORY,
    validation: SAMPLE_NASA,
  });

  const manifestA = await buildCanonicalProvenanceManifest(dossier, bundle);
  const manifestB = await buildCanonicalProvenanceManifest(dossier, bundle);

  assert.equal(manifestA.sha256Hex.length, 64);
  assert.equal(manifestA.sha256Hex, manifestB.sha256Hex);
  assert.equal(manifestA.digestAlgorithm, 'SHA-256');
  assert.ok(manifestA.integrityNote.includes('Web Crypto'));
  assert.ok(manifestA.metadataAttributes.some((t) => t.name === 'Payload-SHA256' && t.value === manifestA.sha256Hex));
});
