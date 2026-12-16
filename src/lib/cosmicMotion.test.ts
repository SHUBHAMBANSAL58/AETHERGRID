import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTelemetryBackdropModulation,
  getCosmicMoodPalette,
  resolveCosmicEngineConfig,
  sampleProceduralNebulaNoise,
} from '../components/backgrounds/cosmicEngine';
import {
  getMotionDuration,
  getStaggerContainerVariants,
  getStaggerItemVariants,
  resolveMotionProfile,
} from './motion';

test('resolveCosmicEngineConfig scales starfield, aurora, and wisps cleanly across quality tiers', () => {
  const ultra = resolveCosmicEngineConfig({
    activeModule: 'planetary-explorer',
    theme: 'dark',
    graphicsQuality: 'ultra',
    viewportWidth: 1440,
    devicePixelRatio: 2,
  });
  const balanced = resolveCosmicEngineConfig({
    activeModule: 'command-center',
    theme: 'dark',
    graphicsQuality: 'balanced',
    viewportWidth: 1440,
    devicePixelRatio: 2,
  });
  const eco = resolveCosmicEngineConfig({
    activeModule: 'planetary-explorer',
    theme: 'dark',
    graphicsQuality: 'eco',
    viewportWidth: 1440,
    devicePixelRatio: 2,
  });

  assert.equal(ultra.isStaticFallback, false);
  assert.ok(ultra.starCount > balanced.starCount);
  assert.ok(ultra.auroraBandCount > balanced.auroraBandCount);
  assert.equal(ultra.enableDiffraction, true);
  assert.equal(eco.isStaticFallback, true);
  assert.equal(eco.pointerStrength, 0);
  assert.equal(eco.cloudWispCount, 0);
  assert.equal(eco.dpr, 1);
});

test('resolveCosmicEngineConfig engages static fallback under software WebGL or reduced motion', () => {
  const sw = resolveCosmicEngineConfig({
    activeModule: 'command-center',
    theme: 'dark',
    graphicsQuality: 'ultra',
    viewportWidth: 1280,
    isSoftwareGl: true,
  });
  assert.equal(sw.isStaticFallback, true);
  assert.equal(sw.enableDiffraction, false);

  const mobile = resolveCosmicEngineConfig({
    activeModule: 'command-center',
    theme: 'light',
    graphicsQuality: 'high',
    viewportWidth: 390,
  });
  assert.ok(mobile.starCount < 60);
  assert.equal(mobile.enableDiffraction, false);
});

test('getCosmicMoodPalette dials back background grid behind dense AI/text modules', () => {
  const globeMood = getCosmicMoodPalette('planetary-explorer', 'dark');
  const copilotMood = getCosmicMoodPalette('copilot', 'dark');
  assert.equal(globeMood.domain, 'observatory');
  assert.equal(copilotMood.domain, 'intelligence');
  assert.ok(globeMood.gridOpacity > copilotMood.gridOpacity);
});

test('resolveMotionProfile adapts duration and spring intensity to graphics profile', () => {
  const eco = resolveMotionProfile('eco');
  assert.equal(eco.intensity, 'reduced');
  assert.equal(eco.enableSpringNav, false);
  assert.equal(getMotionDuration('standard', 'eco'), 0.01);

  const high = resolveMotionProfile('ultra');
  assert.equal(high.intensity, 'cinematic');
  assert.equal(high.enableSpringNav, true);
  assert.ok(getMotionDuration('standard', 'ultra') > getMotionDuration('standard', 'balanced'));

  const osReduced = resolveMotionProfile('ultra', true);
  assert.equal(osReduced.intensity, 'reduced');

  const focusMotion = resolveMotionProfile('ultra', false, 'focus');
  assert.equal(focusMotion.intensity, 'reduced');
  assert.equal(focusMotion.enableSpringNav, false);

  const researchMotion = resolveMotionProfile('ultra', false, 'research');
  assert.equal(researchMotion.intensity, 'standard');
});

test('resolveCosmicEngineConfig calms backdrop and engages static fallback in focus mode', () => {
  const focus = resolveCosmicEngineConfig({
    activeModule: 'copilot',
    theme: 'dark',
    graphicsQuality: 'ultra',
    experienceMode: 'focus',
    viewportWidth: 1440,
  });
  assert.equal(focus.isStaticFallback, true);
  assert.equal(focus.auroraBandCount, 0);
  assert.equal(focus.cloudWispCount, 0);

  const standard = resolveCosmicEngineConfig({
    activeModule: 'command-center',
    theme: 'dark',
    graphicsQuality: 'balanced',
    experienceMode: 'command',
    viewportWidth: 1440,
  });
  const research = resolveCosmicEngineConfig({
    activeModule: 'command-center',
    theme: 'dark',
    graphicsQuality: 'balanced',
    experienceMode: 'research',
    viewportWidth: 1440,
  });
  assert.ok(research.mood.gridOpacity < standard.mood.gridOpacity);
});

test('computeTelemetryBackdropModulation scales safely and classifies haze mode', () => {
  const baseline = computeTelemetryBackdropModulation(undefined);
  assert.equal(baseline.wispSpeedScale, 1);
  assert.equal(baseline.hazeTintMode, 'clear');

  const highWindPolluted = computeTelemetryBackdropModulation({
    windSpeedKmh: 95,
    cloudCoverPct: 80,
    usAqi: 210,
  });
  assert.ok(highWindPolluted.wispSpeedScale > 1.5 && highWindPolluted.wispSpeedScale <= 2.2);
  assert.ok(highWindPolluted.wispAlphaBoost > 1.15);
  assert.equal(highWindPolluted.hazeTintMode, 'particulate');

  const overcast = computeTelemetryBackdropModulation({
    windSpeedKmh: null,
    cloudCoverPct: 85,
    usAqi: 30,
  });
  assert.equal(overcast.hazeTintMode, 'overcast');
});

test('sampleProceduralNebulaNoise is deterministic and bounded to [0, 1]', () => {
  const a1 = sampleProceduralNebulaNoise(0.25, 0.75, 7);
  const a2 = sampleProceduralNebulaNoise(0.25, 0.75, 7);
  assert.equal(a1, a2);
  for (let i = 0; i < 20; i++) {
    const v = sampleProceduralNebulaNoise(i * 0.13, (19 - i) * 0.09, 11);
    assert.ok(v >= 0 && v <= 1);
  }
});

test('stagger motion variants disable offsets under calm/eco and scale gently for standard/cinematic', () => {
  const ecoContainer = getStaggerContainerVariants('eco');
  const ecoItem = getStaggerItemVariants('eco');
  assert.equal(ecoContainer.initial.opacity, 1);
  assert.equal(ecoItem.initial.opacity, 1);
  assert.equal(ecoItem.initial.y, 0);

  const calmItem = getStaggerItemVariants('ultra', 'calm');
  assert.equal(calmItem.initial.opacity, 1);
  assert.equal(calmItem.initial.y, 0);

  const stdItem = getStaggerItemVariants('balanced', 'standard');
  const cineItem = getStaggerItemVariants('ultra', 'cinematic');
  assert.equal(stdItem.initial.opacity, 0);
  assert.equal(stdItem.initial.y, 6);
  assert.equal(cineItem.initial.y, 10);
});


