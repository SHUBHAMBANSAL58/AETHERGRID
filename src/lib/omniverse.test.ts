import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCENE_DIRECTOR_PRESETS,
  findSceneDirectorPreset,
  resolvePresetCameraPose,
} from '../components/globe/sceneDirector';
import {
  summarizeHourlyTemperatureInsights,
  summarizeWindRoseInsights,
} from './analytics';
import type { HourlyForecastPoint } from '../types/aethergrid';

function makeHour(
  hourIndex: number,
  overrides: Partial<HourlyForecastPoint> = {}
): HourlyForecastPoint {
  const hh = String(hourIndex % 24).padStart(2, '0');
  return {
    time: `2026-12-12T${hh}:00`,
    temperatureC: 18,
    apparentTemperatureC: 18,
    humidityPct: 55,
    precipitationProbPct: 10,
    precipitationMm: 0,
    windSpeedKmh: 12,
    windDirectionDeg: 270,
    pressureHpa: 1014,
    cloudCoverPct: 20,
    weatherCode: 1,
    ...overrides,
  };
}

test('scene director exposes 5 distinct presets and safely resolves unknown ids', () => {
  assert.equal(SCENE_DIRECTOR_PRESETS.length, 5);
  const sentinel = findSceneDirectorPreset('thermal-sentinel');
  assert.equal(sentinel.id, 'thermal-sentinel');
  assert.equal(sentinel.layer, 'aqi');
  assert.equal(sentinel.showThermalOverlay, true);
  assert.equal(sentinel.showSmokeOverlay, true);

  const fallback = findSceneDirectorPreset('non-existent' as unknown as 'observatory-default');
  assert.equal(fallback.id, 'observatory-default');
});

test('resolvePresetCameraPose handles station clamping, longitude wrapping, fixed framing, and NaN fallbacks', () => {
  const standard = findSceneDirectorPreset('observatory-default');
  const clampedStation = resolvePresetCameraPose(standard, { lat: 94.5, lon: 545 });
  assert.equal(clampedStation.lat, 85);
  assert.equal(clampedStation.lon, -175);
  assert.equal(clampedStation.distance, standard.distance);

  const lowLatStation = resolvePresetCameraPose(standard, { lat: -102, lon: -370 });
  assert.equal(lowLatStation.lat, -85);
  assert.equal(lowLatStation.lon, -10);

  const aurora = findSceneDirectorPreset('polar-aurora');
  const fixedPose = resolvePresetCameraPose(aurora, { lat: 35.6, lon: 139.6 });
  assert.equal(fixedPose.lat, 64);
  assert.equal(fixedPose.lon, -20);
  assert.equal(fixedPose.distance, 3.6);

  const safeNan = resolvePresetCameraPose(
    { ...standard, distance: Number.NaN },
    { lat: Number.NaN, lon: Number.NaN }
  );
  assert.equal(safeNan.lat, 0);
  assert.equal(safeNan.lon, 0);
  assert.equal(safeNan.distance, 4.05);
});

test('summarizeHourlyTemperatureInsights computes diurnal swing, peak/trough, apparent spread, thresholds, and Fahrenheit scaling', () => {
  const hourly: HourlyForecastPoint[] = [
    makeHour(0, { temperatureC: -1.5, apparentTemperatureC: -4.0, precipitationProbPct: 15 }),
    makeHour(6, { temperatureC: 0.0, apparentTemperatureC: -2.0, precipitationProbPct: 25 }),
    makeHour(14, { temperatureC: 33.0, apparentTemperatureC: 37.5, precipitationProbPct: 72 }),
    makeHour(20, { temperatureC: 24.0, apparentTemperatureC: 25.0, precipitationProbPct: 40 }),
    makeHour(23, { temperatureC: 10.0, apparentTemperatureC: 9.0, precipitationProbPct: null }),
  ];

  const insightsC = summarizeHourlyTemperatureInsights(hourly, 'C', 24);
  assert.equal(insightsC.unitLabel, '°C');
  assert.equal(insightsC.peakTemp, 33);
  assert.equal(insightsC.peakHourLabel, '14:00');
  assert.equal(insightsC.troughTemp, -1.5);
  assert.equal(insightsC.troughHourLabel, '00:00');
  assert.equal(insightsC.diurnalSwing, 34.5);
  assert.equal(insightsC.maxApparentSpread, 4.5);
  assert.equal(insightsC.freezingCrossings, 2);
  assert.equal(insightsC.heatThresholdHours, 1);
  assert.equal(insightsC.peakRainProbPct, 72);

  const insightsF = summarizeHourlyTemperatureInsights(hourly, 'F', 24);
  assert.equal(insightsF.unitLabel, '°F');
  assert.equal(insightsF.peakTemp, 91.4);
  assert.equal(insightsF.troughTemp, 29.3);
  assert.equal(insightsF.diurnalSwing, 62.1);
  assert.equal(insightsF.freezingCrossings, 2);
  assert.equal(insightsF.heatThresholdHours, 1);
});

test('summarizeHourlyTemperatureInsights preserves nulls on empty or all-null telemetry series', () => {
  const emptyResult = summarizeHourlyTemperatureInsights([], 'C', 24);
  assert.equal(emptyResult.diurnalSwing, null);
  assert.equal(emptyResult.peakTemp, null);
  assert.equal(emptyResult.troughTemp, null);
  assert.equal(emptyResult.maxApparentSpread, null);
  assert.equal(emptyResult.peakRainProbPct, null);
  assert.equal(emptyResult.freezingCrossings, 0);

  const nullOnly: HourlyForecastPoint[] = [
    makeHour(0, { temperatureC: null, apparentTemperatureC: null, precipitationProbPct: null }),
    makeHour(1, { temperatureC: null, apparentTemperatureC: null, precipitationProbPct: null }),
  ];
  const nullResult = summarizeHourlyTemperatureInsights(nullOnly, 'C', 24);
  assert.equal(nullResult.diurnalSwing, null);
  assert.equal(nullResult.peakTemp, null);
  assert.equal(nullResult.troughHourLabel, null);
});

test('summarizeWindRoseInsights classifies dominant sector, speed regimes, peak gust, and missing observations', () => {
  const emptyWind = summarizeWindRoseInsights([], 'kmh');
  assert.equal(emptyWind.dominantSector, null);
  assert.equal(emptyWind.calmOrLightPct, null);
  assert.match(emptyWind.summaryLine, /Insufficient wind observations/i);

  const hourly: HourlyForecastPoint[] = [
    makeHour(0, { windSpeedKmh: 10, windDirectionDeg: 270 }),
    makeHour(1, { windSpeedKmh: 12, windDirectionDeg: 265 }),
    makeHour(2, { windSpeedKmh: 36, windDirectionDeg: 275 }),
    makeHour(3, { windSpeedKmh: 42, windDirectionDeg: 5 }),
  ];

  const insights = summarizeWindRoseInsights(hourly, 'kmh');
  assert.equal(insights.dominantSector, 'W');
  assert.equal(insights.dominantSharePct, 75);
  assert.equal(insights.calmOrLightPct, 50);
  assert.equal(insights.freshOrStrongPct, 50);
  assert.equal(insights.peakWindKmh, 42);
  assert.equal(insights.peakSector, 'N');
  assert.match(insights.summaryLine, /Primary flow W \(75% of hours\)/);
  assert.match(insights.summaryLine, /Peak 42\.0 km\/h \(N\)/);
});
