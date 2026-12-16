import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSentinelState,
  pickArchetypeForWave,
  stepSentinelWorld,
  type InputSnapshot,
} from './sentinelRules';

const IDLE_INPUT: InputSnapshot = {
  up: false,
  down: false,
  left: false,
  right: false,
  fireHeld: false,
  fireJustPressed: false,
  dashJustPressed: false,
  pulseJustPressed: false,
  pointerWorldX: null,
  pointerWorldY: null,
};

test('sentinel survives first 2 seconds with zero player input', () => {
  const state = createInitialSentinelState(1280, 720, 0);
  state.phase = 'playing';
  for (let i = 0; i < 60; i++) {
    stepSentinelWorld(state, 1 / 30, IDLE_INPUT);
  }
  assert.equal(state.phase, 'playing');
  assert.equal(state.player.hp, 5);
});

test('distinct enemy archetypes rotate across waves', () => {
  const wave2Set = new Set([
    pickArchetypeForWave(2, 0),
    pickArchetypeForWave(2, 2),
    pickArchetypeForWave(2, 4),
  ]);
  assert.equal(wave2Set.size, 3);
});

test('victory condition triggers when final wave target kills are purified', () => {
  const state = createInitialSentinelState(1280, 720, 100);
  state.phase = 'playing';
  state.wave = state.maxWaves;
  state.waveKills = state.waveTargetKills;
  state.score = 1400;
  stepSentinelWorld(state, 0.016, IDLE_INPUT);
  assert.equal(state.phase, 'gameover');
  assert.equal(state.outcome, 'victory');
  assert.equal(state.bestScore, 1400);
  assert.equal(state.lastSnapshot?.outcome, 'victory');
});

test('player firing spawns active player projectile and sets fired event', () => {
  const state = createInitialSentinelState(1280, 720, 0);
  state.phase = 'playing';
  const ev = stepSentinelWorld(state, 0.016, { ...IDLE_INPUT, fireJustPressed: true });
  assert.equal(ev.fired, true);
  assert.equal(
    state.projectiles.some((p) => p.active && p.fromPlayer),
    true
  );
});
