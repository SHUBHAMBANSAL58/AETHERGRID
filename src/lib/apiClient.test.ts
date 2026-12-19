import test from 'node:test';
import assert from 'node:assert/strict';
import {
  apiCallAiEndpoint,
  apiGetEnvironmentBundle,
  apiGetHealth,
  isStaticFallbackActive,
  resetBackendDetection,
} from './apiClient.ts';
import type { GeoLocation } from '../types/aethergrid.ts';

const SAMPLE_LOC: GeoLocation = {
  id: 'delhi',
  name: 'New Delhi',
  country: 'India',
  lat: 28.6139,
  lon: 77.209,
};

test('apiGetEnvironmentBundle passes through backend JSON when /api returns 200 application/json', async () => {
  resetBackendDetection();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        location: SAMPLE_LOC,
        fetchedAt: '2026-12-16T00:00:00.000Z',
        dataFreshnessMinutes: 0,
        isFallback: false,
        current: { time: '2026-12-16T00:00:00.000Z', temperatureC: 22, apparentTemperatureC: 22, humidityPct: 45, windSpeedKmh: 8, windDirectionDeg: 180, windGustsKmh: 12, pressureHpa: 1015, precipitationMm: 0, cloudCoverPct: 10, visibilityMeters: 10000, uvIndex: 3, weatherCode: 0, weatherLabel: 'Clear sky', isDay: true, source: 'Backend Test' },
        hourly: [],
        daily: [],
        airQuality: { time: '2026-12-16T00:00:00.000Z', usAqi: 85, aqiCategory: 'Moderate', aqiAdvisory: 'OK', aqiScale: 'US EPA AQI (0-500)', pm25: 25, pm10: 40, no2: 18, o3: 45, so2: 6, co: 320, hourly: [], source: 'Backend Test' },
        risk: { overallScore: 22, overallLevel: 'Low', dominantDriver: 'Air Quality', generatedAt: '2026-12-16T00:00:00.000Z', methodologyNote: 'test', components: [] },
        sources: { weather: 'Backend Test', airQuality: 'Backend Test', geocoding: 'Backend Test' },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )) as typeof fetch;

  try {
    const bundle = await apiGetEnvironmentBundle(SAMPLE_LOC);
    assert.equal(bundle.current.source, 'Backend Test');
    assert.equal(isStaticFallbackActive(), false);
  } finally {
    globalThis.fetch = originalFetch;
    resetBackendDetection();
  }
});

test('apiGetEnvironmentBundle switches to direct client mode when /api returns 404 (e.g. Netlify static hosting)', async () => {
  resetBackendDetection();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith('/api/')) {
      return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } });
    }
    if (url.includes('://api.open-meteo.com')) {
      return new Response(
        JSON.stringify({
          elevation: 216,
          timezone: 'Asia/Kolkata',
          current: {
            time: '2026-12-16T10:00',
            temperature_2m: 20.5,
            relative_humidity_2m: 50,
            apparent_temperature: 19.8,
            is_day: 1,
            precipitation: 0,
            weather_code: 1,
            cloud_cover: 15,
            surface_pressure: 1016,
            wind_speed_10m: 9,
            wind_direction_10m: 270,
            wind_gusts_10m: 14,
          },
          hourly: { time: ['2026-12-16T10:00'], temperature_2m: [20.5], visibility: [9000], uv_index: [4] },
          daily: { time: ['2026-12-16'], weather_code: [1], temperature_2m_max: [24], temperature_2m_min: [11] },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (url.includes('air-quality-api.open-meteo.com')) {
      return new Response(
        JSON.stringify({
          current: { time: '2026-12-16T10:00', us_aqi: 142, pm2_5: 52, pm10: 88, nitrogen_dioxide: 30, ozone: 40, sulphur_dioxide: 9, carbon_monoxide: 500 },
          hourly: { time: ['2026-12-16T10:00'], us_aqi: [142], pm2_5: [52] },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Unexpected', { status: 500 });
  }) as typeof fetch;

  try {
    const bundle = await apiGetEnvironmentBundle(SAMPLE_LOC);
    assert.equal(isStaticFallbackActive(), true);
    assert.equal(bundle.isFallback, false);
    assert.equal(bundle.current.temperatureC, 20.5);
    assert.equal(bundle.airQuality.usAqi, 142);

    const health = await apiGetHealth();
    assert.equal(health.runtimeMode, 'static-client');
    assert.equal(health.geminiConfigured, false);
  } finally {
    globalThis.fetch = originalFetch;
    resetBackendDetection();
  }
});

test('apiGetHealth treats SPA HTML 200 rewrite on /api as static client mode instead of failing JSON parse', async () => {
  resetBackendDetection();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response('<!doctype html><html><body>SPA</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    })) as typeof fetch;

  try {
    const health = await apiGetHealth(true);
    assert.equal(isStaticFallbackActive(), true);
    assert.equal(health.runtimeMode, 'static-client');
    assert.equal(health.status, 'ok');
  } finally {
    globalThis.fetch = originalFetch;
    resetBackendDetection();
  }
});

test('apiCallAiEndpoint surfaces clear static-mode explanation when /api/copilot/chat returns 404 and short-circuits subsequent calls', async () => {
  resetBackendDetection();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/html' } });
  }) as typeof fetch;

  try {
    await assert.rejects(
      () => apiCallAiEndpoint('/api/copilot/chat', { method: 'POST', body: '{}' }),
      /Static Client Mode/
    );
    await assert.rejects(
      () => apiCallAiEndpoint('/api/copilot/chat', { method: 'POST', body: '{}' }),
      /Static Client Mode/
    );
    assert.equal(fetchCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    resetBackendDetection();
  }
});

test('isStaticFallbackActive skips /api probes automatically on static Vercel/Netlify hostnames unless backend=1', async () => {
  resetBackendDetection();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    location: { protocol: 'https:', hostname: 'aethergrid-rouge.vercel.app', search: '' },
  };
  try {
    assert.equal(isStaticFallbackActive(), true);
    (globalThis as { window?: unknown }).window = {
      location: { protocol: 'https:', hostname: 'aethergrid-rouge.vercel.app', search: '?backend=1' },
    };
    assert.equal(isStaticFallbackActive(), false);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
    resetBackendDetection();
  }
});
