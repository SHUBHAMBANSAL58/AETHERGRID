import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { EnvironmentBundle } from '../types/aethergrid';
import {
  SMOKE_PLUME_CORRIDORS,
  THERMAL_ANOMALY_CLUSTERS,
  buildGlobeOverlaySummary,
  buildWindAndFrontsField,
  classifySynopticPressureRegime,
} from './globeOverlays';

function makeBundle(overrides?: Partial<{ tempC: number | null; pm25: number | null; usAqi: number | null }>): EnvironmentBundle {
  return {
    location: { id: 'test', name: 'Test Basin', country: 'US', lat: 37.7, lon: -122.4 },
    fetchedAt: '2026-06-15T12:00:00Z',
    dataFreshnessMinutes: 0,
    isFallback: false,
    current: {
      time: '2026-06-15T12:00',
      temperatureC: overrides?.tempC ?? 22,
      apparentTemperatureC: 22,
      humidityPct: 50,
      windSpeedKmh: 14,
      windDirectionDeg: 270,
      windGustsKmh: 22,
      pressureHpa: 1014,
      precipitationMm: 0,
      cloudCoverPct: 12,
      visibilityMeters: 15000,
      uvIndex: 6,
      weatherCode: 0,
      weatherLabel: 'Clear sky',
      isDay: true,
      source: 'Open-Meteo',
    },
    hourly: [],
    daily: [],
    airQuality: {
      time: '2026-06-15T12:00',
      usAqi: overrides?.usAqi ?? 42,
      aqiCategory: 'Good',
      aqiAdvisory: 'Satisfactory',
      aqiScale: 'US EPA AQI (0-500)',
      pm25: overrides?.pm25 ?? 9.2,
      pm10: 18,
      no2: 12,
      o3: 45,
      so2: 3,
      co: 210,
      hourly: [],
      source: 'Open-Meteo Air Quality',
    },
    risk: {
      overallScore: 24,
      overallLevel: 'Low',
      generatedAt: '2026-06-15T12:00:00Z',
      methodologySummary: 'Verified deterministic scoring',
      disclaimer: 'Informational only',
      dimensions: [],
    },
    sources: {
      weather: 'Open-Meteo',
      airQuality: 'Open-Meteo Air Quality',
      geocoding: 'Open-Meteo Geocoding',
    },
  };
}

describe('globeOverlays catalog and summary', () => {
  it('returns zero active counts when both satellite overlays are toggled off', () => {
    const summary = buildGlobeOverlaySummary(makeBundle(), false, false);
    assert.equal(summary.thermalClusterCount, 0);
    assert.equal(summary.smokeCorridorCount, 0);
    assert.equal(summary.peakFrpMw, 0);
    assert.equal(summary.maxAod, 0);
  });

  it('includes baseline regional clusters and corridors when enabled', () => {
    const summary = buildGlobeOverlaySummary(makeBundle(), true, true);
    assert.equal(summary.thermalClusterCount, THERMAL_ANOMALY_CLUSTERS.length);
    assert.equal(summary.smokeCorridorCount, SMOKE_PLUME_CORRIDORS.length);
    assert.equal(summary.localThermalElevated, false);
    assert.equal(summary.localParticulateElevated, false);
    assert.ok(summary.peakFrpMw >= 200);
    assert.ok(summary.maxAod >= 0.8);
  });

  it('flags elevated local thermal and particulate signatures when station thresholds are exceeded', () => {
    const hotSmoky = makeBundle({ tempC: 39.5, pm25: 68.4, usAqi: 158 });
    const summary = buildGlobeOverlaySummary(hotSmoky, true, true);
    assert.equal(summary.localThermalElevated, true);
    assert.equal(summary.localParticulateElevated, true);
    assert.equal(summary.thermalClusterCount, THERMAL_ANOMALY_CLUSTERS.length + 1);
    assert.equal(summary.smokeCorridorCount, SMOKE_PLUME_CORRIDORS.length + 1);
  });

  it('computes synoptic pressure regimes, local downwind vectors, and tropospheric fronts', () => {
    assert.equal(classifySynopticPressureRegime(995), 'Deep Trough / Low');
    assert.equal(classifySynopticPressureRegime(1006), 'Moderate Low');
    assert.equal(classifySynopticPressureRegime(1013), 'Normal Barometric');
    assert.equal(classifySynopticPressureRegime(1026), 'High / Ridge');

    const troughBundle = makeBundle();
    troughBundle.current.pressureHpa = 998;
    troughBundle.current.windSpeedKmh = 44;
    troughBundle.current.windDirectionDeg = 270; // blowing FROM West -> flows East (90 deg)

    const field = buildWindAndFrontsField(37.7, -122.4, troughBundle);
    assert.equal(field.regime, 'Deep Trough / Low');
    assert.equal(field.flowAzimuthDeg, 90);
    assert.equal(field.fronts.length, 5);
    assert.ok(field.fronts.some((f) => f.id === 'fr-station-synoptic' && f.type === 'occluded'));
    assert.ok(field.vectors.some((v) => v.isLocalStation && Math.abs(v.speedKmh - 44) < 0.2));
    assert.equal(field.streamParticles.length, 180);

    for (const p of field.streamParticles) {
      assert.ok(p.lat >= -80 && p.lat <= 80);
      assert.ok(p.lon >= -180 && p.lon <= 180);
    }

    const summary = buildGlobeOverlaySummary(troughBundle, false, false, false, true);
    assert.equal(summary.pressureRegime, 'Deep Trough / Low');
    assert.equal(summary.windFrontCount, 5);
    assert.ok(summary.windVectorCount >= 30);
  });
});
