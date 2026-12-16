import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAuroraCurtainSample,
  computeLocationBackdropProjection,
} from '../components/backgrounds/cosmicEngine';
import { computeOceanSpecularGlint } from '../components/globe/PlanetSurfaceShader';

test('computeLocationBackdropProjection maps global stations cleanly within safe observatory bounds', () => {
  const delhi = computeLocationBackdropProjection(28.6139, 77.209, 12);
  const reykjavik = computeLocationBackdropProjection(64.1466, -21.9426, 12);
  const antimeridian = computeLocationBackdropProjection(-33.8688, 540, 0);

  assert.ok(delhi.meridianXFrac > 0.5 && delhi.meridianXFrac <= 0.88);
  assert.ok(delhi.parallelYFrac >= 0.16 && delhi.parallelYFrac <= 0.84);
  assert.ok(delhi.meridianSvgX > 720 && delhi.meridianSvgX <= 1440);
  assert.ok(reykjavik.parallelYFrac < delhi.parallelYFrac);
  assert.ok(reykjavik.meridianXFrac < delhi.meridianXFrac);
  assert.ok(antimeridian.meridianXFrac >= 0.12 && antimeridian.meridianXFrac <= 0.88);
  assert.ok(delhi.solarZenithPhase >= 0 && delhi.solarZenithPhase <= 1);
});

test('computeAuroraCurtainSample produces smooth finite vertical curtains across horizontal span', () => {
  const edge = computeAuroraCurtainSample({
    bandIndex: 0,
    totalBands: 4,
    fracX: 0,
    phaseRad: 0.45,
    height: 900,
    pyShift: 0,
  });
  const center = computeAuroraCurtainSample({
    bandIndex: 0,
    totalBands: 4,
    fracX: 0.5,
    phaseRad: 0.45,
    height: 900,
    pyShift: 0,
  });

  assert.ok(Number.isFinite(edge.crestY));
  assert.ok(center.skirtHeight >= 54);
  assert.ok(center.crestAlpha > edge.crestAlpha);
});

test('computeOceanSpecularGlint highlights sunlit low-roughness oceans and suppresses matte land or night side', () => {
  const oceanSunlit = computeOceanSpecularGlint(0.85, 0.98, 0.21);
  const landSunlit = computeOceanSpecularGlint(0.85, 0.98, 0.72);
  const oceanNight = computeOceanSpecularGlint(-0.45, 0.98, 0.21);

  assert.ok(oceanSunlit > 0.35, `Expected strong sunlit ocean specular glint, got ${oceanSunlit}`);
  assert.equal(landSunlit, 0, 'Expected matte continental landmasses to produce zero ocean glint');
  assert.equal(oceanNight, 0, 'Expected night hemisphere oceans to produce zero solar glint');
});
