import test from 'node:test';
import assert from 'node:assert/strict';
import { getCosmicMoodPalette } from '../components/backgrounds/cosmicEngine';
import { resolveEnvironmentalOverlayDefaults } from '../components/globe/EnvironmentalOverlayShader';
import { resolveParticleFieldUniformConfig } from '../components/globe/ParticleFieldShader';

test('EnvironmentalOverlayShader defaults maintain clean shell depth separation and bounded opacity', () => {
  const thermal = resolveEnvironmentalOverlayDefaults('thermal');
  const smoke = resolveEnvironmentalOverlayDefaults('smoke');
  const ozone = resolveEnvironmentalOverlayDefaults('ozone');

  assert.ok(thermal.opacity > 0 && thermal.opacity <= 1);
  assert.ok(smoke.opacity > 0 && smoke.opacity <= 1);
  assert.ok(ozone.opacity > 0 && ozone.opacity <= 1);

  assert.ok(thermal.nightBoost > smoke.nightBoost);
  assert.ok(smoke.twilightScatter > thermal.twilightScatter);
  assert.ok(thermal.polygonOffsetFactor > smoke.polygonOffsetFactor);
  assert.ok(smoke.polygonOffsetFactor > ozone.polygonOffsetFactor);
});

test('ParticleFieldShader resolves wind, pulse, and PM2.5-calibrated particulate uniforms', () => {
  const wind = resolveParticleFieldUniformConfig('wind');
  const pulse = resolveParticleFieldUniformConfig('pulse');
  const cleanPm = resolveParticleFieldUniformConfig('particulate', 10);
  const moderatePm = resolveParticleFieldUniformConfig('particulate', 34);
  const highPm = resolveParticleFieldUniformConfig('particulate', 85);

  assert.equal(wind.colorHex, 0x67e8f9);
  assert.equal(pulse.colorHex, 0xfbbf24);
  assert.equal(cleanPm.colorHex, 0xfbbf24);
  assert.equal(moderatePm.colorHex, 0xf59e0b);
  assert.equal(highPm.colorHex, 0xfb7185);
  assert.ok(highPm.opacity > cleanPm.opacity);
  assert.ok(highPm.opacity <= 1);
});

test('Cosmic backdrop differentiates reports and data-sources from AI intelligence tinting', () => {
  const reports = getCosmicMoodPalette('reports', 'dark');
  const dataSources = getCosmicMoodPalette('data-sources', 'dark');
  const copilot = getCosmicMoodPalette('copilot', 'dark');

  assert.equal(reports.domain, 'observatory');
  assert.equal(dataSources.domain, 'climate');
  assert.equal(copilot.domain, 'intelligence');
});
