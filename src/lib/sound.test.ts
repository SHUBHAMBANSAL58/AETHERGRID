import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPan, computeStereoPanFromX, playUiTone } from './sound';

test('spatial stereo panning maps pointer coordinates cleanly within [-0.85, 0.85]', () => {
  assert.equal(computeStereoPanFromX(0, 1440), -0.75);
  assert.equal(computeStereoPanFromX(720, 1440), 0);
  assert.equal(computeStereoPanFromX(1440, 1440), 0.75);
  assert.equal(clampPan(2.5), 0.85);
  assert.equal(clampPan(-2.5), -0.85);
  assert.equal(clampPan(Number.NaN), 0);
  assert.equal(computeStereoPanFromX(100, 0), 0);
});

test('playUiTone safely no-ops when muted or outside browser audio context', () => {
  assert.doesNotThrow(() => playUiTone('click', false, { pan: 0.4 }));
  assert.doesNotThrow(() => playUiTone('alert', true, { pan: 0.45 }));
});
