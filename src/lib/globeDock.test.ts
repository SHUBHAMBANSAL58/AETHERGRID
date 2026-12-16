import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPLORER_DOCK_TABS,
  countActiveOverlays,
  formatStageHudLines,
} from '../components/globe/dockConfig';

test('EXPLORER_DOCK_TABS covers all four observatory dock groups with clean descriptions', () => {
  const ids = EXPLORER_DOCK_TABS.map((t) => t.id);
  assert.deepEqual(ids, ['layers', 'atmosphere', 'camera', 'presets']);
  for (const tab of EXPLORER_DOCK_TABS) {
    assert.ok(tab.label.length > 0 && tab.label.length <= 14);
    assert.ok(tab.description.length > 10);
  }
});

test('countActiveOverlays distinguishes surface hazards from atmospheric shaders', () => {
  const none = countActiveOverlays({
    showClouds: false,
    showAtmosphere: false,
    showAurora: false,
    showScanSweep: false,
    showWindStreams: false,
    showGrid: false,
    showThermalOverlay: false,
    showSmokeOverlay: false,
    showOzoneAod: false,
    showParticulates: false,
    showFrontVectors: false,
  });
  assert.equal(none.surfaceHazardCount, 0);
  assert.equal(none.atmosphereCount, 0);
  assert.equal(none.totalActive, 0);

  const mixed = countActiveOverlays({
    showClouds: true,
    showAtmosphere: true,
    showAurora: false,
    showScanSweep: true,
    showWindStreams: true,
    showGrid: false,
    showThermalOverlay: true,
    showSmokeOverlay: true,
    showOzoneAod: false,
    showParticulates: true,
    showFrontVectors: false,
  });
  assert.equal(mixed.surfaceHazardCount, 3);
  assert.equal(mixed.atmosphereCount, 4);
  assert.equal(mixed.totalActive, 7);
});

test('formatStageHudLines formats concise mobile and full desktop lines cleanly', () => {
  const lines = formatStageHudLines({
    locationLabel: 'San Francisco, United States',
    coordsFormatted: '37.77°, -122.42°',
    solarDeclinationDeg: -23.3,
    localSolarTime: '17:06 Solar',
    timelineHour: 3,
    layer: 'terrain',
  });

  assert.equal(lines.title, 'San Francisco, United States');
  assert.equal(lines.primaryMeta, '37.77°, -122.42° · Decl -23.3°');
  assert.equal(lines.compactMeta, '37.77°, -122.42° · -23.3°');
  assert.equal(lines.lensLine, '17:06 Solar (+3h) · Terrain');

  const aqiHovered = formatStageHudLines({
    locationLabel: 'Tokyo, Japan',
    coordsFormatted: '35.68°, 139.65°',
    solarDeclinationDeg: 14.2,
    localSolarTime: '09:15 Solar',
    timelineHour: 0,
    layer: 'aqi',
    hoveredSummary: '8,285 km · Bearing 305° from San Francisco',
  });
  assert.equal(aqiHovered.primaryMeta, '8,285 km · Bearing 305° from San Francisco');
  assert.equal(aqiHovered.compactMeta, '8,285 km · Bearing 305° from San Francisco');
  assert.equal(aqiHovered.lensLine, '09:15 Solar · AQI');
});
