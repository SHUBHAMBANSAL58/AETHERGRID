import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLANETARY_EXPLORATION_MODES,
  findExplorationMode,
  resolveExplorationCameraPose,
} from '../components/globe/sceneDirector';
import {
  getCosmicMoodPalette,
  resolveCosmicEngineConfig,
} from '../components/backgrounds/cosmicEngine';
import {
  getEnterTransition,
  getMotionDuration,
  getNavPillTransition,
  resolveMotionProfile,
} from './motion';
import { AETHERGRID_AGENT_DIRECTORY, getAgentById } from './agentRegistry';

test('PLANETARY_EXPLORATION_MODES covers all 9 observatory scale, analyst & cinematic lenses', () => {
  assert.equal(PLANETARY_EXPLORATION_MODES.length, 9);
  const expected = [
    'orbit',
    'continent',
    'region',
    'city',
    'atmosphere',
    'environment',
    'night',
    'analyst',
    'cinematic',
  ] as const;

  for (const id of expected) {
    const mode = findExplorationMode(id);
    assert.equal(mode.id, id);
    assert.ok(mode.atmosphereIntensity > 0 && mode.atmosphereIntensity <= 1.5);
    assert.ok(mode.distance >= 2.4 && mode.distance <= 6.5);
  }

  const analyst = findExplorationMode('analyst');
  assert.equal(analyst.showGrid, true);
  assert.equal(analyst.showClouds, false);
  assert.equal(analyst.showScanSweep, false);
  assert.equal(analyst.showThermalOverlay, true);
  assert.equal(analyst.showSmokeOverlay, true);

  const pose = resolveExplorationCameraPose(findExplorationMode('city'), {
    lat: 28.6139,
    lon: 77.209,
  });
  assert.equal(pose.lat, 28.6139);
  assert.equal(pose.lon, 77.209);
  assert.equal(pose.distance, 2.48);
});

test('Cosmic engine differentiates nebula washes & graticules and honors calm motion fallback', () => {
  const obs = getCosmicMoodPalette('planetary-explorer', 'dark');
  const intel = getCosmicMoodPalette('copilot', 'dark');
  assert.ok(obs.nebulaOpacity > intel.nebulaOpacity);
  assert.ok(obs.graticuleOpacity > intel.graticuleOpacity);

  const calmCfg = resolveCosmicEngineConfig({
    activeModule: 'command-center',
    theme: 'dark',
    graphicsQuality: 'high',
    experienceMode: 'command',
    motionProfile: 'calm',
    viewportWidth: 1440,
  });
  assert.equal(calmCfg.isStaticFallback, true);
  assert.equal(calmCfg.pointerStrength, 0);

  const cinematicCfg = resolveCosmicEngineConfig({
    activeModule: 'planetary-explorer',
    theme: 'dark',
    graphicsQuality: 'balanced',
    experienceMode: 'command',
    motionProfile: 'cinematic',
    viewportWidth: 1440,
  });
  assert.equal(cinematicCfg.isStaticFallback, false);
  assert.ok(cinematicCfg.pointerStrength > 0);
});

test('Motion profile system resolves calm, standard, and cinematic transitions deterministically', () => {
  const calm = resolveMotionProfile('high', false, 'command', 'calm');
  assert.equal(calm.intensity, 'reduced');
  assert.equal(calm.enableParallax, false);
  assert.equal(calm.enableSpringNav, false);
  assert.equal(getMotionDuration('standard', 'high', 'calm'), 0.01);
  assert.deepEqual(getNavPillTransition('high', 'calm'), { duration: 0.01 });

  const standard = resolveMotionProfile('ultra', false, 'command', 'standard');
  assert.equal(standard.intensity, 'standard');
  assert.equal(standard.enableSpringNav, true);

  const cinematic = resolveMotionProfile('balanced', false, 'command', 'cinematic');
  assert.equal(cinematic.intensity, 'cinematic');
  assert.equal(getEnterTransition('standard', 'balanced', 'cinematic').initial.y, 10);
});

test('AETHERGRID_AGENT_DIRECTORY includes 19 specialist agents with HELIOS-SolarPhysics and SPECTRA', () => {
  assert.equal(AETHERGRID_AGENT_DIRECTORY.length, 19);
  const helios = getAgentById('HELIOS');
  assert.ok(helios);
  assert.equal(helios.codename, 'HELIOS-SolarPhysics');
  assert.ok(helios.authorizedTools.includes('computeSolarSubpoint'));
  assert.ok(getAgentById('SPECTRA'));
  assert.ok(getAgentById('SYNTHESIS'));
});
