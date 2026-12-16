import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  COSMIC_PRESET_REGISTRY,
  getCosmicPresetPalette,
  resolveCosmicEngineConfig,
  resolveEffectiveCosmicPreset,
} from '../components/backgrounds/cosmicEngine';
import {
  computeTerminatorBlend,
  resolvePlanetShaderUniformDefaults,
} from '../components/globe/PlanetSurfaceShader';
import { resolveCloudShaderDefaults } from '../components/globe/CloudShader';
import {
  buildProgressArcGeometry,
  resolveOrbitalPathDefaults,
} from '../components/globe/OrbitalPathShader';
import { RESEARCH_WORKFLOWS, getAgentById } from './agentRegistry';

test('COSMIC_PRESET_REGISTRY exposes all 8 observatory presets and routes adaptive auto mode', () => {
  assert.equal(COSMIC_PRESET_REGISTRY.length, 8);
  const ids = COSMIC_PRESET_REGISTRY.map((p) => p.id);
  for (const expected of [
    'auto',
    'cosmos',
    'aurora',
    'planetary',
    'atmospheric',
    'intelligence',
    'science',
    'focus',
  ] as const) {
    assert.ok(ids.includes(expected), `Missing cosmic preset ${expected}`);
  }

  assert.equal(resolveEffectiveCosmicPreset('auto', 'command-center'), 'cosmos');
  assert.equal(resolveEffectiveCosmicPreset('auto', 'planetary-explorer'), 'planetary');
  assert.equal(resolveEffectiveCosmicPreset('auto', 'air-quality'), 'aurora');
  assert.equal(resolveEffectiveCosmicPreset('auto', 'copilot'), 'intelligence');
  assert.equal(resolveEffectiveCosmicPreset('auto', 'ml-lab'), 'science');
  assert.equal(resolveEffectiveCosmicPreset('aurora', 'command-center'), 'aurora');
  assert.equal(resolveEffectiveCosmicPreset('auto', 'command-center', 'focus'), 'focus');
});

test('resolveCosmicEngineConfig respects explicit presets, aurora enhancement, and focus zen static mode', () => {
  const auroraUltra = resolveCosmicEngineConfig({
    activeModule: 'command-center',
    theme: 'dark',
    graphicsQuality: 'ultra',
    cosmicPreset: 'aurora',
    viewportWidth: 1440,
    devicePixelRatio: 2,
  });
  assert.equal(auroraUltra.presetId, 'aurora');
  assert.equal(auroraUltra.isStaticFallback, false);
  assert.equal(auroraUltra.auroraBandCount, 5);
  assert.deepEqual(auroraUltra.mood, getCosmicPresetPalette('aurora', 'dark'));

  const focusZen = resolveCosmicEngineConfig({
    activeModule: 'command-center',
    theme: 'light',
    graphicsQuality: 'high',
    cosmicPreset: 'focus',
    viewportWidth: 1440,
    devicePixelRatio: 2,
  });
  assert.equal(focusZen.presetId, 'focus');
  assert.equal(focusZen.isStaticFallback, true);
  assert.equal(focusZen.auroraBandCount, 0);
  assert.equal(focusZen.pointerStrength, 0);
});

test('PlanetSurfaceShader terminator transition and layer uniform defaults behave deterministically', () => {
  const day = computeTerminatorBlend(0.75);
  const twilight = computeTerminatorBlend(0.0);
  const night = computeTerminatorBlend(-0.65);

  assert.equal(day.nightMask, 0);
  assert.ok(day.dayFactor > 0.9);

  assert.ok(twilight.twilightBand > 0.9, 'Twilight band should peak near terminator (ndotl=0)');
  assert.ok(twilight.nightMask > 0 && twilight.nightMask < 1);

  assert.equal(night.nightMask, 1);
  assert.equal(night.dayFactor, 0);

  const nightDefaults = resolvePlanetShaderUniformDefaults('night');
  const aqiDefaults = resolvePlanetShaderUniformDefaults('aqi');
  const terrainDefaults = resolvePlanetShaderUniformDefaults('terrain');

  assert.ok(nightDefaults.emissiveIntensity > terrainDefaults.emissiveIntensity);
  assert.ok(aqiDefaults.uHeatTintIntensity > terrainDefaults.uHeatTintIntensity);
});

test('CloudShader and OrbitalPathShader defaults and progress geometry build valid buffers', () => {
  const cloudDefaults = resolveCloudShaderDefaults();
  assert.ok(cloudDefaults.opacity > 0 && cloudDefaults.opacity <= 1);
  assert.ok(cloudDefaults.twilightScatter > 0);

  const pathDefaults = resolveOrbitalPathDefaults();
  assert.ok(pathDefaults.pulseSpeed > 0);
  assert.ok(pathDefaults.opacity > 0);

  const pts = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0.7, 0.7, 0),
    new THREE.Vector3(0, 1, 0),
  ];
  const geo = buildProgressArcGeometry(pts);
  const progressAttr = geo.getAttribute('aProgress');
  assert.ok(progressAttr);
  assert.equal(progressAttr.count, 3);
  assert.equal(progressAttr.getX(0), 0);
  assert.equal(progressAttr.getX(1), 0.5);
  assert.equal(progressAttr.getX(2), 1);
  geo.dispose();
});

test('RESEARCH_WORKFLOWS includes comprehensive-research-report with 7 specialist lead agents', () => {
  assert.equal(RESEARCH_WORKFLOWS.length, 5);
  const dossier = RESEARCH_WORKFLOWS.find((w) => w.id === 'comprehensive-research-report');
  assert.ok(dossier, 'Missing comprehensive-research-report workflow');
  assert.equal(dossier.steps.length, 4);
  for (const required of ['NEXUS', 'ATMOS', 'AERIS', 'CHRONOS', 'PREDICT', 'INSIGHT', 'VERITAS'] as const) {
    assert.ok(dossier.leadAgents.includes(required), `Missing lead agent ${required}`);
    assert.ok(getAgentById(required));
  }
});
