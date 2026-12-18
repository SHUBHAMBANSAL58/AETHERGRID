import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchEnvironmentBundle } from './providersCore.ts';
import type { GeoLocation } from '../types/aethergrid.ts';

const TEST_LOC: GeoLocation = {
  id: 'fallback-integrity-test',
  name: 'Zero Fabrication Station',
  country: 'Testland',
  lat: 12.3456,
  lon: 78.9012,
};

test('fetchEnvironmentBundle preserves strict nulls instead of fabricating numbers when weather and AQI upstreams fail', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('Service Unavailable', { status: 503 })) as typeof fetch;

  try {
    const bundle = await fetchEnvironmentBundle(TEST_LOC);
    assert.equal(bundle.isFallback, true);
    assert.equal(bundle.current.temperatureC, null);
    assert.equal(bundle.current.apparentTemperatureC, null);
    assert.equal(bundle.current.windSpeedKmh, null);
    assert.equal(bundle.current.weatherLabel, 'Unavailable');
    assert.equal(bundle.hourly.length, 0);
    assert.equal(bundle.daily.length, 0);
    assert.equal(bundle.airQuality.usAqi, null);
    assert.equal(bundle.airQuality.pm25, null);
    assert.equal(bundle.risk.overallScore, null);
    assert.equal(bundle.risk.overallLevel, 'Unavailable');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchEnvironmentBundle retains real Air Quality measurements even if weather upstream fails', async () => {
  const originalFetch = globalThis.fetch;
  const loc: GeoLocation = { ...TEST_LOC, id: 'partial-aqi-test', lat: 14.1111, lon: 74.2222 };
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('://api.open-meteo.com')) {
      return new Response('Upstream Timeout', { status: 504 });
    }
    if (url.includes('air-quality-api.open-meteo.com')) {
      return new Response(
        JSON.stringify({
          current: {
            time: '2026-12-18T00:00',
            us_aqi: 92,
            pm2_5: 31.4,
            pm10: 54.0,
            nitrogen_dioxide: 21.2,
            ozone: 44.8,
            sulphur_dioxide: 6.1,
            carbon_monoxide: 380,
          },
          hourly: {
            time: ['2026-12-18T00:00'],
            us_aqi: [92],
            pm2_5: [31.4],
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const bundle = await fetchEnvironmentBundle(loc);
    assert.equal(bundle.isFallback, true);
    assert.equal(bundle.current.temperatureC, null);
    assert.equal(bundle.airQuality.usAqi, 92);
    assert.equal(bundle.airQuality.pm25, 31.4);
    assert.equal(bundle.airQuality.aqiCategory, 'Moderate');
    assert.equal(bundle.risk.dimensions.find((d) => d.key === 'air_quality')?.score, 31);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
