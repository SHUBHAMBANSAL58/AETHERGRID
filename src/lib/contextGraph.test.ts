import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEnvironmentalContextGraph } from './contextGraph';
import type { EnvironmentBundle, HistoricalResponse } from '../types/aethergrid';

function makeBundle(overrides?: Partial<{
  pm10: number | null;
  so2: number | null;
  isFallback: boolean;
  hourlyLen: number;
  aqiHourlyLen: number;
}>): EnvironmentBundle {
  const hourlyCount = overrides?.hourlyLen ?? 48;
  const aqiCount = overrides?.aqiHourlyLen ?? 48;
  return {
    location: {
      id: 'del',
      name: 'New Delhi',
      country: 'India',
      lat: 28.6139,
      lon: 77.209,
      elevation: 214,
      timezone: 'Asia/Kolkata',
    },
    fetchedAt: '2026-12-14T10:00:00Z',
    dataFreshnessMinutes: 0,
    isFallback: overrides?.isFallback ?? false,
    fallbackReason: overrides?.isFallback ? 'Upstream timeout' : undefined,
    current: {
      time: '2026-12-14T10:00:00Z',
      temperatureC: 19.2,
      apparentTemperatureC: 18.4,
      humidityPct: 54,
      windSpeedKmh: 11.5,
      windDirectionDeg: 290,
      windGustsKmh: 18,
      pressureHpa: 1016,
      precipitationMm: 0,
      cloudCoverPct: 12,
      visibilityMeters: 6000,
      uvIndex: 3.2,
      weatherCode: 0,
      weatherLabel: 'Clear sky',
      isDay: true,
      source: 'Open-Meteo Weather Forecast API',
    },
    hourly: Array.from({ length: hourlyCount }, (_, i) => ({
      time: `2026-12-14T${String(i % 24).padStart(2, '0')}:00:00Z`,
      temperatureC: 19,
      apparentTemperatureC: 18,
      humidityPct: 54,
      precipitationProbPct: 5,
      precipitationMm: 0,
      windSpeedKmh: 11,
      windDirectionDeg: 280,
      pressureHpa: 1016,
      cloudCoverPct: 10,
      weatherCode: 0,
    })),
    daily: [
      {
        date: '2026-12-14',
        weatherCode: 0,
        weatherLabel: 'Clear sky',
        tempMaxC: 23,
        tempMinC: 10,
        precipitationSumMm: 0,
        precipitationProbMaxPct: 5,
        windSpeedMaxKmh: 15,
        uvIndexMax: 4.5,
        sunrise: '2026-12-14T07:05',
        sunset: '2026-12-14T17:26',
      },
    ],
    airQuality: {
      time: '2026-12-14T10:00:00Z',
      usAqi: 152,
      aqiCategory: 'Unhealthy',
      aqiAdvisory: 'Sensitive groups should reduce prolonged exertion.',
      aqiScale: 'US EPA AQI (0-500)',
      pm25: 58.2,
      pm10: overrides?.pm10 === undefined ? 94.0 : overrides.pm10,
      no2: 41.0,
      o3: 48.0,
      so2: overrides?.so2 === undefined ? 11.5 : overrides.so2,
      co: 780,
      hourly: Array.from({ length: aqiCount }, (_, i) => ({
        time: `2026-12-14T${String(i % 24).padStart(2, '0')}:00:00Z`,
        usAqi: 152,
        pm25: 58,
        pm10: 94,
        no2: 41,
        o3: 48,
      })),
      source: 'Open-Meteo Air Quality API',
    },
    risk: {
      overallScore: 36,
      overallLevel: 'Moderate',
      generatedAt: '2026-12-14T10:00:00Z',
      methodologySummary: 'Explainable 5-axis composite index',
      disclaimer: 'Advisory only',
      dimensions: [
        { key: 'heat', label: 'Heat Exposure', score: 15, level: 'Low', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: '' },
        { key: 'cold', label: 'Cold Stress', score: 8, level: 'Low', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: '' },
        { key: 'precipitation', label: 'Precipitation', score: 0, level: 'Low', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: '' },
        { key: 'wind', label: 'Wind Hazard', score: 10, level: 'Low', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: '' },
        { key: 'air_quality', label: 'Air Quality', score: 78, level: 'High', inputsUsed: [], method: '', uncertainty: '', limitations: '', source: '' },
      ],
    },
    sources: {
      weather: 'Open-Meteo Weather Forecast API',
      airQuality: 'Open-Meteo Air Quality API',
      geocoding: 'Open-Meteo Geocoding API',
    },
  };
}

test('buildEnvironmentalContextGraph handles null bundle safely', () => {
  const graph = buildEnvironmentalContextGraph({ bundle: null });
  assert.equal(graph.nodes.length, 0);
  assert.equal(graph.warnings.length, 1);
  assert.equal(graph.warnings[0].severity, 'missing');
});

test('buildEnvironmentalContextGraph builds full provenance nodes, missing field flags, and period compatibility warnings', () => {
  const bundle = makeBundle({ pm10: null, so2: null, hourlyLen: 72, aqiHourlyLen: 48 });
  const history: HistoricalResponse = {
    location: bundle.location,
    startDate: '2026-11-12',
    endDate: '2026-12-12',
    fetchedAt: '2026-12-14T10:00:00Z',
    isFallback: false,
    source: 'Open-Meteo ERA5',
    temporalNote: 'Trailing 30d',
    days: Array.from({ length: 30 }, (_, i) => ({
      date: `2026-11-${String(i + 1).padStart(2, '0')}`,
      tempMeanC: 20,
      tempMaxC: 25,
      tempMinC: 14,
      precipitationMm: 0,
      windMaxKmh: 12,
    })),
    summary: {
      meanTempC: 20,
      maxTempC: 25,
      minTempC: 14,
      totalPrecipMm: 0,
      rainyDays: 0,
      observationCount: 30,
    },
  };

  const graph = buildEnvironmentalContextGraph({ bundle, history });
  assert.equal(graph.nodes.length, 9);
  assert.equal(graph.edges.length, 10);
  assert.equal(graph.missingFieldCount, 2);

  const aqiNode = graph.nodes.find((n) => n.id === 'meas-aqi');
  assert.ok(aqiNode);
  assert.equal(aqiNode.status, 'partial');
  assert.deepEqual(aqiNode.missingFields, ['pm10', 'so2']);

  assert.ok(graph.warnings.some((w) => w.id === 'warn-missing-fields'));
  assert.ok(graph.warnings.some((w) => w.id === 'warn-period-compat'));
  assert.ok(graph.warnings.some((w) => w.id === 'warn-horizon-length'));
});
