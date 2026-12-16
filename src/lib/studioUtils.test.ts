import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFLINE_SCHEMATIC_SVG,
  clampFrameDt,
  cosineSimilarity,
  parseSvgLayersFromString,
  rankBySimilarity,
  stripDangerousSvgMarkup,
  updateSvgTextByIndex,
} from './studioUtils';

test('cosineSimilarity computes exact similarity and rejects zero vectors cleanly', () => {
  assert.equal(Math.round(cosineSimilarity([1, 0, 0], [1, 0, 0]) * 1000) / 1000, 1);
  assert.equal(Math.round(cosineSimilarity([1, 0], [0, 1]) * 1000) / 1000, 0);
  assert.equal(cosineSimilarity([0, 0], [1, 2]), 0);
  assert.equal(cosineSimilarity([1, 2], [1]), 0);
});

test('rankBySimilarity orders results descending by vector match', () => {
  const ranked = rankBySimilarity(
    [1, 0.2],
    [
      { id: 'far', vector: [0, 1], item: 'Far' },
      { id: 'near', vector: [1, 0.21], item: 'Near' },
    ],
    2
  );
  assert.equal(ranked[0]?.id, 'near');
  assert.equal(ranked[1]?.id, 'far');
});

test('parseSvgLayersFromString extracts g layers and text nodes cleanly', () => {
  const parsed = parseSvgLayersFromString(OFFLINE_SCHEMATIC_SVG);
  assert.equal(parsed.layers.length, 4);
  assert.equal(parsed.layers[0]?.label, 'Atmospheric Horizon');
  assert.equal(parsed.texts.length, 3);
  assert.match(parsed.texts[0]?.text ?? '', /AETHERGRID LIDAR NODE/);
});

test('updateSvgTextByIndex updates only the targeted text element and escapes XML', () => {
  const updated = updateSvgTextByIndex(OFFLINE_SCHEMATIC_SVG, 0, 'STATION BETA <PM2.5>');
  assert.match(updated, /STATION BETA &lt;PM2\.5&gt;/);
  assert.match(updated, /CORE TRANSDUCER/);
});

test('stripDangerousSvgMarkup removes scripts and inline event handlers', () => {
  const dirty = '<svg><script>alert(1)</script><g onclick="evil()" id="safe"><rect/></g></svg>';
  const clean = stripDangerousSvgMarkup(dirty);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('onclick'), false);
  assert.equal(clean.includes('id="safe"'), true);
});

test('clampFrameDt clamps spikes to 0.05s max', () => {
  assert.equal(clampFrameDt(0.016), 0.016);
  assert.equal(clampFrameDt(0.45), 0.05);
  assert.equal(clampFrameDt(-1), 0);
});
