import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsvReport,
  buildHistoricalCsv,
  buildJsonReport,
  buildReportFilename,
  buildTelemetryBundleCsv,
  escapeCsvCell,
  resolveExportScopeForModule,
} from './exporters';
import type { EnvironmentBundle, HistoricalResponse } from '../types/aethergrid';

const SAMPLE_BUNDLE: EnvironmentBundle = {
  location: {
    id: 'del',
    name: 'New Delhi',
    country: 'India',
    lat: 28.6139,
    lon: 77.209,
  },
  fetchedAt: '2026-12-11T10:00:00Z',
  dataFreshnessMinutes: 0,
  isFallback: false,
  current: {
    time: '2026-12-11T10:00',
    temperatureC: 24.5,
    apparentTemperatureC: 25.1,
    humidityPct: 58,
    windSpeedKmh: 12.4,
    windDirectionDeg: 295,
    windGustsKmh: 19.2,
    pressureHpa: 1015,
    precipitationMm: 0,
    cloudCoverPct: 15,
    visibilityMeters: 7500,
    uvIndex: 4.8,
    weatherCode: 1,
    weatherLabel: 'Mainly clear',
    isDay: true,
    source: 'Open-Meteo Forecast API',
  },
  hourly: [
    {
      time: '2026-12-11T10:00',
      temperatureC: 24.5,
      apparentTemperatureC: 25.1,
      humidityPct: 58,
      precipitationProbPct: 5,
      precipitationMm: 0,
      windSpeedKmh: 12.4,
      windDirectionDeg: 295,
      pressureHpa: 1015,
      cloudCoverPct: 15,
      weatherCode: 1,
    },
    {
      time: '2026-12-11T11:00',
      temperatureC: null,
      apparentTemperatureC: null,
      humidityPct: 54,
      precipitationProbPct: 10,
      precipitationMm: null,
      windSpeedKmh: 14,
      windDirectionDeg: 300,
      pressureHpa: 1014,
      cloudCoverPct: 20,
      weatherCode: 2,
    },
  ],
  daily: [
    {
      date: '2026-12-11',
      weatherCode: 1,
      weatherLabel: 'Mainly clear',
      tempMaxC: 26.2,
      tempMinC: 11.4,
      precipitationSumMm: 0,
      precipitationProbMaxPct: 10,
      windSpeedMaxKmh: 18.5,
      uvIndexMax: 5.2,
      sunrise: '07:02',
      sunset: '17:25',
    },
  ],
  airQuality: {
    time: '2026-12-11T10:00',
    usAqi: 156,
    aqiCategory: 'Unhealthy',
    aqiAdvisory: 'Reduce heavy outdoor exertion.',
    aqiScale: 'US EPA AQI (0-500)',
    pm25: 64.2,
    pm10: 112.8,
    no2: 38.4,
    o3: 44.1,
    so2: 9.2,
    co: 720,
    hourly: [
      {
        time: '2026-12-11T10:00',
        usAqi: 156,
        pm25: 64.2,
        pm10: 112.8,
        no2: 38.4,
        o3: 44.1,
      },
      {
        time: '2026-12-11T11:00',
        usAqi: null,
        pm25: null,
        pm10: 110.1,
        no2: 35,
        o3: 46,
      },
    ],
    source: 'Open-Meteo Air Quality API',
  },
    risk: {
      overallScore: 44,
      overallLevel: 'Moderate',
      generatedAt: '2026-12-11T10:00:00Z',
      methodologySummary: 'Composite score',
      disclaimer: 'Advisory indicator only.',
      dimensions: [
        {
          key: 'air_quality',
          label: 'Air Quality Exposure',
          score: 72,
          level: 'Elevated',
          inputsUsed: [{ name: 'US AQI', value: '156', unit: 'idx' }],
          method: 'US EPA AQI scaling',
          uncertainty: '±10 AQI',
          limitations: 'Grid cell average',
          source: 'Open-Meteo Air Quality API',
        },
      ],
    },
    sources: {
      weather: 'Open-Meteo Forecast API',
      airQuality: 'Open-Meteo Air Quality API',
      geocoding: 'Open-Meteo Geocoding API',
    },
  };

const SAMPLE_HISTORY: HistoricalResponse = {
  location: SAMPLE_BUNDLE.location,
  startDate: '2026-11-10',
  endDate: '2026-12-09',
  fetchedAt: '2026-12-11T10:00:00Z',
  isFallback: false,
  source: 'Open-Meteo ERA5 Reanalysis',
  temporalNote: 'Daily aggregates',
  days: [
    {
      date: '2026-12-08',
      tempMeanC: 18.2,
      tempMaxC: 25.4,
      tempMinC: 11.1,
      precipitationMm: 0,
      windMaxKmh: 16.0,
    },
    {
      date: '2026-12-09',
      tempMeanC: null,
      tempMaxC: 24.9,
      tempMinC: 10.8,
      precipitationMm: 1.4,
      windMaxKmh: 19.2,
    },
  ],
  summary: {
    meanTempC: 18.2,
    maxTempC: 25.4,
    minTempC: 10.8,
    totalPrecipMm: 1.4,
    rainyDays: 1,
    observationCount: 2,
  },
};

test('buildTelemetryBundleCsv exports current, risk analysis, hourly, daily, and historical sections while preserving nulls cleanly', () => {
  const csv = buildTelemetryBundleCsv(SAMPLE_BUNDLE, SAMPLE_HISTORY);
  assert.match(csv, /# \[CURRENT OBSERVATION\]/);
  assert.match(csv, /# \[RISK ANALYSIS\]/);
  assert.match(csv, /Air Quality Exposure,72,Elevated/);
  assert.match(csv, /# \[HOURLY TELEMETRY\]/);
  assert.match(csv, /# \[DAILY OUTLOOK\]/);
  assert.match(csv, /# \[HISTORICAL ARCHIVE 2026-11-10\.\.2026-12-09\]/);
  assert.match(csv, /2026-12-11T10:00,Mainly clear,24\.5,25\.1/);
  // Hour 11:00 has null temperature & null AQI -> preserved as empty cells, never coerced to 0
  assert.match(csv, /2026-12-11T11:00,,,54,10,,14,300,1014,20,,,110\.1,35,46/);
  assert.match(csv, /2026-12-09,,24\.9,10\.8,1\.4,19\.2/);
});

test('buildHistoricalCsv and buildCsvReport support standalone historical and full_bundle exports safely', () => {
  const histCsv = buildHistoricalCsv(SAMPLE_HISTORY);
  assert.match(histCsv, /PeriodMean_C,PeriodMax_C,PeriodMin_C/);
  assert.match(histCsv, /2026-12-08,18\.2,25\.4,11\.1,0,16/);

  const fullCsv = buildCsvReport('full_bundle', SAMPLE_BUNDLE, SAMPLE_HISTORY);
  assert.match(fullCsv, /# \[CURRENT OBSERVATION\]/);
  assert.match(fullCsv, /2026-12-08,18\.2,25\.4,11\.1,0,16/);

  const weatherCsv = buildCsvReport('weather', SAMPLE_BUNDLE);
  assert.match(weatherCsv, /# \[CURRENT WEATHER OBSERVATION\]/);
  assert.match(weatherCsv, /# \[HOURLY WEATHER TELEMETRY\]/);
  assert.match(weatherCsv, /# \[DAILY FORECAST\]/);

  const fullJson = JSON.parse(buildJsonReport('full_bundle', SAMPLE_BUNDLE, SAMPLE_HISTORY));
  assert.equal(fullJson.reportType, 'full_bundle');
  assert.equal(fullJson.data.historical.days.length, 2);
  assert.equal(escapeCsvCell('=malicious'), "'=malicious");
});

test('resolveExportScopeForModule and buildReportFilename derive current-view export targets cleanly', () => {
  assert.equal(resolveExportScopeForModule('weather').reportType, 'weather');
  assert.equal(resolveExportScopeForModule('air-quality').reportType, 'air_quality');
  assert.equal(resolveExportScopeForModule('risk-center').reportType, 'risk');
  assert.equal(resolveExportScopeForModule('command-center').reportType, 'full_bundle');
  assert.equal(resolveExportScopeForModule('climate-history', false).reportType, 'full_bundle');
  assert.equal(resolveExportScopeForModule('climate-history', true).reportType, 'historical');
  assert.equal(resolveExportScopeForModule('city-intelligence', false, 3).reportType, 'comparison');

  assert.equal(
    buildReportFilename('New Delhi', 'full_bundle', 'json'),
    'new_delhi_telemetry_bundle.json'
  );
  assert.equal(
    buildReportFilename('São Paulo!', 'weather', 'csv'),
    's_o_paulo_weather.csv'
  );
  assert.equal(
    buildReportFilename('New Delhi', 'historical', 'json', SAMPLE_HISTORY),
    'new_delhi_historical_2026-11-10_2026-12-09.json'
  );
});
