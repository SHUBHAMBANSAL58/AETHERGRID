import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTickerDurationMs,
  easeOutCubic,
  formatTickerFrame,
  interpolateTickerNumber,
  parseTickerParts,
} from './ticker';

test('parseTickerParts parses single scalar telemetry strings and rejects ranges or placeholders', () => {
  assert.deepEqual(parseTickerParts('19.3°C'), {
    prefix: '',
    value: 19.3,
    decimals: 1,
    suffix: '°C',
  });
  assert.deepEqual(parseTickerParts('-4.2°F'), {
    prefix: '',
    value: -4.2,
    decimals: 1,
    suffix: '°F',
  });
  assert.deepEqual(parseTickerParts('10.0 km/h'), {
    prefix: '',
    value: 10.0,
    decimals: 1,
    suffix: ' km/h',
  });
  assert.deepEqual(parseTickerParts('155'), {
    prefix: '',
    value: 155,
    decimals: 0,
    suffix: '',
  });
  assert.deepEqual(parseTickerParts('37/100'), {
    prefix: '',
    value: 37,
    decimals: 0,
    suffix: '/100',
  });

  // Must not corrupt missing values, labels, dates, or two-sided ranges
  assert.equal(parseTickerParts('—'), null);
  assert.equal(parseTickerParts('Unavailable'), null);
  assert.equal(parseTickerParts('11.4°C – 26.2°C'), null);
  assert.equal(parseTickerParts('2026-12-13'), null);
});

test('interpolateTickerNumber and formatTickerFrame glide monotonically and land on exact target', () => {
  const target = parseTickerParts('64.2')!;
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);

  const mid = interpolateTickerNumber(10.0, 64.2, 0.5, 1);
  assert.ok(mid > 10 && mid < 64.2);

  assert.equal(formatTickerFrame(10.0, target, 0), '10.0');
  assert.equal(formatTickerFrame(10.0, target, 1), '64.2');

  // Avoid negative zero formatting
  const zeroTarget = parseTickerParts('0.0°C')!;
  assert.equal(formatTickerFrame(-0.02, zeroTarget, 0.999999), '0.0°C');
});

test('computeTickerDurationMs respects reduced motion and scales cleanly by delta', () => {
  assert.equal(computeTickerDurationMs(10, 50, true), 0);
  assert.equal(computeTickerDurationMs(24.5, 24.5, false), 0);
  const smallDelta = computeTickerDurationMs(19.0, 19.4, false);
  const bigDelta = computeTickerDurationMs(155, 28, false);
  assert.ok(smallDelta >= 280 && smallDelta <= 520);
  assert.ok(bigDelta >= smallDelta && bigDelta <= 520);
});
