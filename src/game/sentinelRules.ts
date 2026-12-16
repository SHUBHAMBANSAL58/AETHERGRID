export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type GameOutcome = 'none' | 'victory' | 'defeat';
export type EnemyArchetype = 'smog_drone' | 'soot_bomber' | 'acid_conduit';
export type PickupKind = 'shield_cell' | 'clean_overdrive';

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  fireCooldown: number;
  dashCooldown: number;
  dashTimer: number;
  pulseCooldown: number;
  invulnTimer: number;
  overdriveTimer: number;
  radius: number;
}

export interface EnemyEntity {
  id: number;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  hitFlash: number;
  koTimer: number; // > 0 when dissolving after defeat
  attackState: 'idle' | 'telegraph' | 'active' | 'recover';
  attackTimer: number;
  orbitSign: 1 | -1;
  targetX: number;
  targetY: number;
}

export interface ProjectileEntity {
  active: boolean;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  ttl: number;
}

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  ttl: number;
  bobPhase: number;
}

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface GameSnapshotStats {
  score: number;
  bestScore: number;
  wave: number;
  elapsedSec: number;
  purifiedCount: number;
  damageTaken: number;
  outcome: GameOutcome;
}

export interface InputSnapshot {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  fireHeld: boolean;
  fireJustPressed: boolean;
  dashJustPressed: boolean;
  pulseJustPressed: boolean;
  pointerWorldX: number | null;
  pointerWorldY: number | null;
}

export interface GameEventFlags {
  fired: boolean;
  dashed: boolean;
  pulsed: boolean;
  enemyHit: boolean;
  enemyKo: boolean;
  playerHurt: boolean;
  pickupCollected: boolean;
  telegraphStarted: boolean;
  waveAdvanced: boolean;
}

export interface SentinelWorldState {
  phase: GamePhase;
  outcome: GameOutcome;
  width: number;
  height: number;
  wave: number;
  maxWaves: number;
  waveKills: number;
  waveTargetKills: number;
  spawnTimer: number;
  elapsedSec: number;
  score: number;
  bestScore: number;
  purifiedCount: number;
  damageTaken: number;
  hitstopTimer: number;
  trauma: number;
  nextEntityId: number;
  defeatDelayTimer: number;
  player: PlayerState;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  pickups: PickupEntity[];
  particles: ParticleSlot[];
  lastSnapshot: GameSnapshotStats | null;
}

const MAX_CONCURRENT_ATTACK_TOKENS = 3;

export function createParticlePool(capacity = 96): ParticleSlot[] {
  return Array.from({ length: capacity }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.4,
    size: 3,
    color: '#22d3ee',
  }));
}

export function createProjectilePool(capacity = 72): ProjectileEntity[] {
  return Array.from({ length: capacity }, () => ({
    active: false,
    fromPlayer: true,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 5,
    damage: 1,
    ttl: 0,
  }));
}

export function createInitialSentinelState(
  width = 1280,
  height = 720,
  bestScore = 0
): SentinelWorldState {
  return {
    phase: 'title',
    outcome: 'none',
    width,
    height,
    wave: 1,
    maxWaves: 5,
    waveKills: 0,
    waveTargetKills: 6,
    spawnTimer: 1.6, // opening 1.6s breathing room so initial seconds survive cleanly
    elapsedSec: 0,
    score: 0,
    bestScore,
    purifiedCount: 0,
    damageTaken: 0,
    hitstopTimer: 0,
    trauma: 0,
    nextEntityId: 1,
    defeatDelayTimer: 0,
    player: {
      x: width * 0.5,
      y: height * 0.52,
      vx: 0,
      vy: 0,
      aimAngle: -Math.PI / 2,
      hp: 5,
      maxHp: 5,
      energy: 100,
      maxEnergy: 100,
      fireCooldown: 0,
      dashCooldown: 0,
      dashTimer: 0,
      pulseCooldown: 0,
      invulnTimer: 1.2,
      overdriveTimer: 0,
      radius: 17,
    },
    enemies: [],
    projectiles: createProjectilePool(72),
    pickups: [],
    particles: createParticlePool(96),
    lastSnapshot: null,
  };
}

export function spawnParticles(
  pool: ParticleSlot[],
  x: number,
  y: number,
  count: number,
  color: string,
  baseSpeed = 160
) {
  let spawned = 0;
  for (let i = 0; i < pool.length && spawned < count; i++) {
    const slot = pool[i];
    if (!slot.active) {
      const ang = (Math.PI * 2 * spawned) / Math.max(1, count) + (i % 3) * 0.25;
      const spd = baseSpeed * (0.55 + ((i * 37) % 10) / 14);
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = Math.sin(ang) * spd;
      slot.maxLife = 0.26 + ((i % 5) * 0.06);
      slot.life = slot.maxLife;
      slot.size = 2.5 + (i % 3);
      slot.color = color;
      spawned++;
    }
  }
}

function allocateProjectile(
  pool: ProjectileEntity[],
  cfg: Omit<ProjectileEntity, 'active'>
) {
  for (let i = 0; i < pool.length; i++) {
    if (!pool[i].active) {
      pool[i].active = true;
      pool[i].fromPlayer = cfg.fromPlayer;
      pool[i].x = cfg.x;
      pool[i].y = cfg.y;
      pool[i].vx = cfg.vx;
      pool[i].vy = cfg.vy;
      pool[i].radius = cfg.radius;
      pool[i].damage = cfg.damage;
      pool[i].ttl = cfg.ttl;
      return;
    }
  }
}

export function getWaveDifficulty(wave: number) {
  const w = Math.max(1, wave);
  return {
    spawnIntervalSec: Math.max(0.7, 2.0 - w * 0.22),
    maxSimultaneous: Math.min(11, 4 + w * 2),
    speedScale: 1 + (w - 1) * 0.12,
    targetKills: 5 + w * 2,
  };
}

export function pickArchetypeForWave(wave: number, seq: number): EnemyArchetype {
  if (wave === 1 && seq % 4 !== 3) return 'smog_drone';
  const mod = seq % 5;
  if (mod === 0 || mod === 1) return 'smog_drone';
  if (mod === 2 || mod === 3) return 'soot_bomber';
  return 'acid_conduit';
}

export function createEnemyForEdge(
  state: SentinelWorldState,
  archetype: EnemyArchetype
): EnemyEntity {
  const id = state.nextEntityId++;
  const margin = 36;
  const side = id % 4;
  let x = state.width * 0.5;
  let y = margin;
  if (side === 0) {
    x = 80 + ((id * 173) % Math.max(120, state.width - 160));
    y = margin;
  } else if (side === 1) {
    x = state.width - margin;
    y = 80 + ((id * 139) % Math.max(120, state.height - 160));
  } else if (side === 2) {
    x = 80 + ((id * 197) % Math.max(120, state.width - 160));
    y = state.height - margin;
  } else {
    x = margin;
    y = 80 + ((id * 149) % Math.max(120, state.height - 160));
  }

  const diff = getWaveDifficulty(state.wave);
  if (archetype === 'smog_drone') {
    return {
      id,
      archetype,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 15,
      hp: 2,
      maxHp: 2,
      speed: 135 * diff.speedScale,
      hitFlash: 0,
      koTimer: 0,
      attackState: 'idle',
      attackTimer: 0,
      orbitSign: id % 2 === 0 ? 1 : -1,
      targetX: x,
      targetY: y,
    };
  }
  if (archetype === 'soot_bomber') {
    return {
      id,
      archetype,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 19,
      hp: 3,
      maxHp: 3,
      speed: 105 * diff.speedScale,
      hitFlash: 0,
      koTimer: 0,
      attackState: 'idle',
      attackTimer: 1.1,
      orbitSign: id % 2 === 0 ? 1 : -1,
      targetX: x,
      targetY: y,
    };
  }
  return {
    id,
    archetype: 'acid_conduit',
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 22,
    hp: 4 + Math.floor(state.wave / 2),
    maxHp: 4 + Math.floor(state.wave / 2),
    speed: 92 * diff.speedScale,
    hitFlash: 0,
    koTimer: 0,
    attackState: 'idle',
    attackTimer: 1.4,
    orbitSign: id % 2 === 0 ? 1 : -1,
    targetX: state.player.x,
    targetY: state.player.y,
  };
}

export function stepSentinelWorld(
  state: SentinelWorldState,
  rawDt: number,
  input: InputSnapshot
): GameEventFlags {
  const events: GameEventFlags = {
    fired: false,
    dashed: false,
    pulsed: false,
    enemyHit: false,
    enemyKo: false,
    playerHurt: false,
    pickupCollected: false,
    telegraphStarted: false,
    waveAdvanced: false,
  };

  if (state.phase !== 'playing') return events;

  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.trauma = Math.max(0, state.trauma - dt * 1.9);

  // Update visual particles even during hitstop
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }
  }

  // Handle short defeat beat before freezing snapshot modal
  if (state.defeatDelayTimer > 0) {
    state.defeatDelayTimer -= dt;
    if (state.defeatDelayTimer <= 0) {
      state.phase = 'gameover';
      state.outcome = 'defeat';
      state.bestScore = Math.max(state.bestScore, state.score);
      state.lastSnapshot = {
        score: state.score,
        bestScore: state.bestScore,
        wave: state.wave,
        elapsedSec: state.elapsedSec,
        purifiedCount: state.purifiedCount,
        damageTaken: state.damageTaken,
        outcome: 'defeat',
      };
    }
    return events;
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return events;
  }

  state.elapsedSec += dt;
  const pl = state.player;
  pl.fireCooldown = Math.max(0, pl.fireCooldown - dt);
  pl.dashCooldown = Math.max(0, pl.dashCooldown - dt);
  pl.dashTimer = Math.max(0, pl.dashTimer - dt);
  pl.pulseCooldown = Math.max(0, pl.pulseCooldown - dt);
  pl.invulnTimer = Math.max(0, pl.invulnTimer - dt);
  pl.overdriveTimer = Math.max(0, pl.overdriveTimer - dt);
  pl.energy = Math.min(pl.maxEnergy, pl.energy + dt * 16);

  // Movement & Dash
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mag = Math.hypot(mx, my);
  if (mag > 0) {
    mx /= mag;
    my /= mag;
  }

  if (input.dashJustPressed && pl.dashCooldown <= 0 && pl.energy >= 25) {
    const dashDirX = mag > 0 ? mx : Math.cos(pl.aimAngle);
    const dashDirY = mag > 0 ? my : Math.sin(pl.aimAngle);
    pl.vx = dashDirX * 680;
    pl.vy = dashDirY * 680;
    pl.dashTimer = 0.16;
    pl.dashCooldown = 1.1;
    pl.invulnTimer = Math.max(pl.invulnTimer, 0.24);
    pl.energy -= 25;
    spawnParticles(state.particles, pl.x, pl.y, 8, '#38bdf8', 190);
    events.dashed = true;
  } else if (pl.dashTimer <= 0) {
    const baseSpeed = pl.overdriveTimer > 0 ? 340 : 285;
    const accel = 1 - Math.exp(-14 * dt);
    pl.vx += (mx * baseSpeed - pl.vx) * accel;
    pl.vy += (my * baseSpeed - pl.vy) * accel;
  }

  pl.x = Math.max(28, Math.min(state.width - 28, pl.x + pl.vx * dt));
  pl.y = Math.max(28, Math.min(state.height - 28, pl.y + pl.vy * dt));

  // Aiming: pointer world or nearest active enemy or movement direction
  if (input.pointerWorldX !== null && input.pointerWorldY !== null) {
    pl.aimAngle = Math.atan2(input.pointerWorldY - pl.y, input.pointerWorldX - pl.x);
  } else if (mag > 0) {
    pl.aimAngle = Math.atan2(my, mx);
  }

  // Primary Fire (edge-triggered or sustained fire cooldown)
  const wantFire = input.fireJustPressed || input.fireHeld;
  const cadence = pl.overdriveTimer > 0 ? 0.11 : 0.18;
  if (wantFire && pl.fireCooldown <= 0) {
    pl.fireCooldown = cadence;
    const speed = 640;
    allocateProjectile(state.projectiles, {
      fromPlayer: true,
      x: pl.x + Math.cos(pl.aimAngle) * 20,
      y: pl.y + Math.sin(pl.aimAngle) * 20,
      vx: Math.cos(pl.aimAngle) * speed,
      vy: Math.sin(pl.aimAngle) * speed,
      radius: 5,
      damage: pl.overdriveTimer > 0 ? 2 : 1,
      ttl: 1.5,
    });
    spawnParticles(
      state.particles,
      pl.x + Math.cos(pl.aimAngle) * 22,
      pl.y + Math.sin(pl.aimAngle) * 22,
      3,
      '#67e8f9',
      110
    );
    events.fired = true;
  }

  // Clean-Air Pulse Shockwave
  if (input.pulseJustPressed && pl.pulseCooldown <= 0 && pl.energy >= 50) {
    pl.pulseCooldown = 3.5;
    pl.energy -= 50;
    events.pulsed = true;
    state.trauma = Math.min(1, state.trauma + 0.35);
    spawnParticles(state.particles, pl.x, pl.y, 18, '#2dd4bf', 290);
    for (const enemy of state.enemies) {
      if (enemy.koTimer > 0) continue;
      const dx = enemy.x - pl.x;
      const dy = enemy.y - pl.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 200) {
        enemy.hp -= 2;
        enemy.hitFlash = 0.08;
        if (dist > 1) {
          enemy.vx += (dx / dist) * 260;
          enemy.vy += (dy / dist) * 260;
        }
        if (enemy.hp <= 0) {
          enemy.koTimer = 0.32;
          events.enemyKo = true;
        }
      }
    }
    for (const proj of state.projectiles) {
      if (proj.active && !proj.fromPlayer && Math.hypot(proj.x - pl.x, proj.y - pl.y) <= 200) {
        proj.active = false;
      }
    }
  }

  // Spawning
  const diff = getWaveDifficulty(state.wave);
  const aliveCount = state.enemies.filter((e) => e.koTimer <= 0).length;
  state.spawnTimer -= dt;
  if (
    state.spawnTimer <= 0 &&
    aliveCount < diff.maxSimultaneous &&
    state.waveKills + aliveCount < state.waveTargetKills
  ) {
    state.spawnTimer = diff.spawnIntervalSec;
    const kind = pickArchetypeForWave(state.wave, state.nextEntityId);
    state.enemies.push(createEnemyForEdge(state, kind));
  }

  // Enemy AI & Token Pool
  let activeAttackTokens = state.enemies.filter(
    (e) => e.koTimer <= 0 && (e.attackState === 'telegraph' || e.attackState === 'active')
  ).length;

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    e.hitFlash = Math.max(0, e.hitFlash - dt);

    if (e.koTimer > 0) {
      e.koTimer -= dt;
      e.x += e.vx * dt * 0.4;
      e.y += e.vy * dt * 0.4;
      if (e.koTimer <= 0) {
        state.enemies.splice(i, 1);
        state.purifiedCount++;
        state.waveKills++;
        state.score += e.archetype === 'acid_conduit' ? 220 : e.archetype === 'soot_bomber' ? 150 : 100;
        if (state.purifiedCount % 5 === 0) {
          state.pickups.push({
            id: state.nextEntityId++,
            kind: state.purifiedCount % 10 === 0 ? 'clean_overdrive' : 'shield_cell',
            x: Math.max(50, Math.min(state.width - 50, e.x)),
            y: Math.max(50, Math.min(state.height - 50, e.y)),
            ttl: 11,
            bobPhase: 0,
          });
        }
      }
      continue;
    }

    const dx = pl.x - e.x;
    const dy = pl.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    if (e.archetype === 'smog_drone') {
      // Policy 1: Swarms / closes distance rapidly
      e.vx += (nx * e.speed - e.vx) * Math.min(1, dt * 6);
      e.vy += (ny * e.speed - e.vy) * Math.min(1, dt * 6);
    } else if (e.archetype === 'soot_bomber') {
      // Policy 2: Maintains 210-270px stand-off orbit and fires telegraphed embers
      const desiredDist = 240;
      const radialPush = dist < desiredDist - 30 ? -0.6 : dist > desiredDist + 30 ? 0.75 : 0;
      const tx = -ny * e.orbitSign;
      const ty = nx * e.orbitSign;
      const tvx = (nx * radialPush + tx * 0.85) * e.speed;
      const tvy = (ny * radialPush + ty * 0.85) * e.speed;
      e.vx += (tvx - e.vx) * Math.min(1, dt * 4);
      e.vy += (tvy - e.vy) * Math.min(1, dt * 4);

      e.attackTimer -= dt;
      if (e.attackState === 'idle' && e.attackTimer <= 0 && activeAttackTokens < MAX_CONCURRENT_ATTACK_TOKENS) {
        e.attackState = 'telegraph';
        e.attackTimer = 0.45;
        e.targetX = pl.x;
        e.targetY = pl.y;
        activeAttackTokens++;
        events.telegraphStarted = true;
      } else if (e.attackState === 'telegraph' && e.attackTimer <= 0) {
        const aim = Math.atan2(e.targetY - e.y, e.targetX - e.x);
        allocateProjectile(state.projectiles, {
          fromPlayer: false,
          x: e.x,
          y: e.y,
          vx: Math.cos(aim) * 245,
          vy: Math.sin(aim) * 245,
          radius: 7,
          damage: 1,
          ttl: 3.2,
        });
        e.attackState = 'recover';
        e.attackTimer = 1.65;
      } else if (e.attackState === 'recover' && e.attackTimer <= 0) {
        e.attackState = 'idle';
        e.attackTimer = 0.8;
      }
    } else {
      // Policy 3: Acid Conduit — slow drift, then 0.6s windup telegraph -> high-speed line-of-sight lunge
      if (e.attackState === 'idle') {
        e.vx += (nx * e.speed * 0.7 - e.vx) * Math.min(1, dt * 3);
        e.vy += (ny * e.speed * 0.7 - e.vy) * Math.min(1, dt * 3);
        e.attackTimer -= dt;
        if (e.attackTimer <= 0 && dist < 440 && activeAttackTokens < MAX_CONCURRENT_ATTACK_TOKENS) {
          e.attackState = 'telegraph';
          e.attackTimer = 0.6;
          e.targetX = pl.x;
          e.targetY = pl.y;
          e.vx *= 0.2;
          e.vy *= 0.2;
          activeAttackTokens++;
          events.telegraphStarted = true;
        }
      } else if (e.attackState === 'telegraph') {
        e.vx *= 0.85;
        e.vy *= 0.85;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          const aim = Math.atan2(e.targetY - e.y, e.targetX - e.x);
          e.vx = Math.cos(aim) * 410;
          e.vy = Math.sin(aim) * 410;
          e.attackState = 'active';
          e.attackTimer = 0.42;
        }
      } else if (e.attackState === 'active') {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackState = 'recover';
          e.attackTimer = 1.3;
        }
      } else if (e.attackState === 'recover') {
        e.vx *= 0.9;
        e.vy *= 0.9;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackState = 'idle';
          e.attackTimer = 1.2;
        }
      }
    }

    e.x = Math.max(24, Math.min(state.width - 24, e.x + e.vx * dt));
    e.y = Math.max(24, Math.min(state.height - 24, e.y + e.vy * dt));

    // Contact collision with player
    if (Math.hypot(e.x - pl.x, e.y - pl.y) < e.radius + pl.radius && pl.invulnTimer <= 0) {
      pl.hp = Math.max(0, pl.hp - 1);
      pl.invulnTimer = 0.9;
      state.damageTaken++;
      state.hitstopTimer = 0.05;
      state.trauma = Math.min(1, state.trauma + 0.6);
      pl.vx = nx * 240;
      pl.vy = ny * 240;
      spawnParticles(state.particles, pl.x, pl.y, 16, '#fb7185', 240);
      events.playerHurt = true;
      if (pl.hp <= 0 && state.defeatDelayTimer <= 0) {
        state.defeatDelayTimer = 0.45;
      }
    }
  }

  // Projectiles
  for (let i = 0; i < state.projectiles.length; i++) {
    const pr = state.projectiles[i];
    if (!pr.active) continue;
    pr.ttl -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    if (pr.ttl <= 0 || pr.x < 0 || pr.x > state.width || pr.y < 0 || pr.y > state.height) {
      pr.active = false;
      continue;
    }

    if (pr.fromPlayer) {
      for (const e of state.enemies) {
        if (e.koTimer > 0) continue;
        if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.radius + pr.radius) {
          pr.active = false;
          e.hp -= pr.damage;
          e.hitFlash = 0.06;
          e.vx += pr.vx * 0.14;
          e.vy += pr.vy * 0.14;
          events.enemyHit = true;
          if (e.hp <= 0) {
            e.koTimer = 0.28;
            state.hitstopTimer = 0.035;
            state.trauma = Math.min(1, state.trauma + 0.24);
            spawnParticles(state.particles, e.x, e.y, 14, '#fbbf24', 220);
            events.enemyKo = true;
          } else {
            spawnParticles(state.particles, pr.x, pr.y, 5, '#22d3ee', 130);
          }
          break;
        }
      }
    } else if (pl.invulnTimer <= 0 && Math.hypot(pl.x - pr.x, pl.y - pr.y) <= pl.radius + pr.radius) {
      pr.active = false;
      pl.hp = Math.max(0, pl.hp - pr.damage);
      pl.invulnTimer = 0.9;
      state.damageTaken++;
      state.hitstopTimer = 0.05;
      state.trauma = Math.min(1, state.trauma + 0.55);
      spawnParticles(state.particles, pl.x, pl.y, 14, '#fb7185', 220);
      events.playerHurt = true;
      if (pl.hp <= 0 && state.defeatDelayTimer <= 0) {
        state.defeatDelayTimer = 0.45;
      }
    }
  }

  // Pickups
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    pk.ttl -= dt;
    pk.bobPhase += dt * 4;
    if (pk.ttl <= 0) {
      state.pickups.splice(i, 1);
      continue;
    }
    if (Math.hypot(pk.x - pl.x, pk.y - pl.y) <= pl.radius + 18) {
      if (pk.kind === 'shield_cell') {
        pl.hp = Math.min(pl.maxHp, pl.hp + 1);
      } else {
        pl.overdriveTimer = 7.5;
        pl.energy = pl.maxEnergy;
      }
      state.score += 75;
      spawnParticles(state.particles, pk.x, pk.y, 10, '#34d399', 160);
      state.pickups.splice(i, 1);
      events.pickupCollected = true;
    }
  }

  // Wave progression / Victory
  if (state.waveKills >= state.waveTargetKills && state.enemies.every((e) => e.koTimer > 0) && state.enemies.length === 0) {
    if (state.wave >= state.maxWaves) {
      state.phase = 'gameover';
      state.outcome = 'victory';
      state.bestScore = Math.max(state.bestScore, state.score);
      state.lastSnapshot = {
        score: state.score,
        bestScore: state.bestScore,
        wave: state.wave,
        elapsedSec: state.elapsedSec,
        purifiedCount: state.purifiedCount,
        damageTaken: state.damageTaken,
        outcome: 'victory',
      };
    } else {
      state.wave++;
      state.waveKills = 0;
      state.waveTargetKills = getWaveDifficulty(state.wave).targetKills;
      state.spawnTimer = 1.4;
      pl.energy = pl.maxEnergy;
      events.waveAdvanced = true;
    }
  }

  return events;
}
