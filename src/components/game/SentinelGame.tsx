import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import {
  createInitialSentinelState,
  stepSentinelWorld,
  type GameOutcome,
  type GamePhase,
  type InputSnapshot,
  type SentinelWorldState,
} from '../../game/sentinelRules';
import { clampFrameDt } from '../../lib/studioUtils';
import { sentinelAudio } from '../../lib/gameAudio';

const BEST_SCORE_KEY = 'aethergrid_sentinel_best';

function loadBestScore(): number {
  try {
    const v = Number(localStorage.getItem(BEST_SCORE_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number) {
  try {
    const prev = loadBestScore();
    if (score > prev) {
      localStorage.setItem(BEST_SCORE_KEY, String(score));
    }
  } catch {
    // ignore storage errors
  }
}

function getBodyDataState(phase: GamePhase, outcome: GameOutcome): string {
  if (phase === 'gameover') {
    return outcome === 'victory' ? 'victory' : 'gameover';
  }
  return phase;
}

function SentinelTitleLockup() {
  return (
    <svg
      viewBox="0 0 420 96"
      className="w-full max-w-md h-auto mx-auto"
      role="img"
      aria-label="Orbital Aether Sentinel"
    >
      <defs>
        <linearGradient id="sentinelTitleGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="55%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>
      <circle cx="46" cy="48" r="30" fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeDasharray="10 6" />
      <polygon points="46,24 62,58 46,50 30,58" fill="#22d3ee" />
      <text
        x="92"
        y="44"
        fill="url(#sentinelTitleGrad)"
        fontFamily="system-ui, sans-serif"
        fontWeight="800"
        fontSize="30"
        letterSpacing="2"
      >
        AETHER SENTINEL
      </text>
      <text
        x="94"
        y="68"
        fill="#94a3b8"
        fontFamily="ui-monospace, monospace"
        fontSize="12"
        letterSpacing="3"
      >
        TROPOSPHERE DEFENSE PROTOCOL
      </text>
    </svg>
  );
}

function HpPips({ hp, maxHp }: { hp: number; maxHp: number }) {
  return (
    <svg width={maxHp * 18} height="14" viewBox={`0 0 ${maxHp * 18} 14`} aria-label={`Shield health ${hp} of ${maxHp}`}>
      {Array.from({ length: maxHp }, (_, idx) => {
        const active = idx < hp;
        const critical = hp === 1 && idx === 0;
        return (
          <polygon
            key={idx}
            points={`${idx * 18 + 2},2 ${idx * 18 + 14},2 ${idx * 18 + 16},12 ${idx * 18},12`}
            fill={active ? (critical ? '#f43f5e' : '#22d3ee') : '#1e293b'}
            stroke={active ? '#a5f3fc' : '#475569'}
            strokeWidth="1.2"
          />
        );
      })}
    </svg>
  );
}

export function SentinelGame({
  autostart = false,
  onExit,
}: {
  autostart?: boolean;
  onExit: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<SentinelWorldState>(createInitialSentinelState(1280, 720, loadBestScore()));
  const keysRef = useRef<Record<string, boolean>>({});
  const pointerWorldRef = useRef<{ x: number | null; y: number | null }>({ x: null, y: null });
  const edgeTriggersRef = useRef({ fireJustPressed: false, dashJustPressed: false, pulseJustPressed: false });

  const [hud, setHud] = useState(() => {
    const init = worldRef.current;
    return {
      phase: init.phase,
      outcome: init.outcome,
      hp: init.player.hp,
      maxHp: init.player.maxHp,
      score: init.score,
      bestScore: Math.max(loadBestScore(), init.bestScore),
      wave: init.wave,
      maxWaves: init.maxWaves,
      waveKills: init.waveKills,
      waveTargetKills: init.waveTargetKills,
      energy: init.player.energy,
      purifiedCount: init.purifiedCount,
      overdriveTimer: init.player.overdriveTimer,
    };
  });
  const [muted, setMuted] = useState(false);

  const syncHudFromWorld = (w: SentinelWorldState) => {
    if (w.score > loadBestScore()) saveBestScore(w.score);
    setHud({
      phase: w.phase,
      outcome: w.outcome,
      hp: w.player.hp,
      maxHp: w.player.maxHp,
      score: w.score,
      bestScore: Math.max(loadBestScore(), w.bestScore, w.score),
      wave: w.wave,
      maxWaves: w.maxWaves,
      waveKills: w.waveKills,
      waveTargetKills: w.waveTargetKills,
      energy: w.player.energy,
      purifiedCount: w.purifiedCount,
      overdriveTimer: w.player.overdriveTimer,
    });
    document.body.dataset.state = getBodyDataState(w.phase, w.outcome);
  };

  const startOrRestart = () => {
    const next = createInitialSentinelState(1280, 720, loadBestScore());
    next.phase = 'playing';
    worldRef.current = next;
    keysRef.current = {};
    syncHudFromWorld(next);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    canvasRef.current?.focus();
  };

  const togglePause = () => {
    const w = worldRef.current;
    if (w.phase === 'playing') {
      w.phase = 'paused';
      syncHudFromWorld(w);
    } else if (w.phase === 'paused') {
      w.phase = 'playing';
      syncHudFromWorld(w);
    }
  };

  useEffect(() => {
    if (autostart) {
      startOrRestart();
    } else {
      document.body.dataset.state = getBodyDataState(worldRef.current.phase, worldRef.current.outcome);
    }
    return () => {
      delete document.body.dataset.state;
    };
  }, [autostart]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const wasDown = Boolean(keysRef.current[k]);
      keysRef.current[k] = true;

      if (k === 'm') {
        setMuted((prev) => {
          const next = !prev;
          sentinelAudio.muted = next;
          return next;
        });
      } else if (k === 'p' || k === 'escape') {
        togglePause();
      } else if (k === 'r') {
        startOrRestart();
      } else if (
        (k === 'enter' || k === ' ') &&
        (worldRef.current.phase === 'title' || worldRef.current.phase === 'gameover')
      ) {
        e.preventDefault();
        startOrRestart();
      } else if (k === ' ' && !wasDown) {
        edgeTriggersRef.current.fireJustPressed = true;
      } else if (k === 'shift' && !wasDown) {
        edgeTriggersRef.current.dashJustPressed = true;
      } else if (k === 'e' && !wasDown) {
        edgeTriggersRef.current.pulseJustPressed = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    const clearHeldKeys = () => {
      keysRef.current = {};
    };
    const onVisibilityChange = () => {
      if (document.hidden) clearHeldKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeldKeys);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldKeys);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const handleResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    const drawWorld = (w: SentinelWorldState, width: number, height: number) => {
      const scale = Math.min(width / w.width, height / w.height);
      const offsetX = (width - w.width * scale) / 2;
      const offsetY = (height - w.height * scale) / 2;

      ctx.fillStyle = '#050811';
      ctx.fillRect(0, 0, width, height);

      const shakeAmp = w.trauma * 10;
      const sx = (Math.random() - 0.5) * shakeAmp;
      const sy = (Math.random() - 0.5) * shakeAmp;

      ctx.save();
      ctx.translate(offsetX + sx, offsetY + sy);
      ctx.scale(scale, scale);

      // Telemetry Grid & Horizon Backdrop
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= w.width; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, w.height);
        ctx.stroke();
      }
      for (let y = 0; y <= w.height; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w.width, y);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, w.width - 8, w.height - 8);

      // Pickups
      for (const p of w.pickups) {
        const bobY = Math.sin(p.bobPhase) * 3;
        ctx.save();
        ctx.translate(p.x, p.y + bobY);
        ctx.fillStyle = p.kind === 'shield_cell' ? '#34d399' : '#fbbf24';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // Projectiles
      for (const pr of w.projectiles) {
        if (!pr.active) continue;
        ctx.fillStyle = pr.fromPlayer ? '#67e8f9' : '#fb7185';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Enemies (3 distinct archetypes + telegraph cue)
      for (const en of w.enemies) {
        ctx.save();
        ctx.translate(en.x, en.y);
        if (en.koTimer > 0) {
          ctx.globalAlpha = Math.max(0.15, en.koTimer / 0.32);
        }
        if (en.attackState === 'telegraph') {
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, en.radius + 7, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle =
          en.hitFlash > 0
            ? '#ffffff'
            : en.archetype === 'smog_drone'
            ? '#f59e0b'
            : en.archetype === 'soot_bomber'
            ? '#f43f5e'
            : '#a855f7';
        if (en.archetype === 'smog_drone') {
          ctx.beginPath();
          ctx.moveTo(0, -en.radius);
          ctx.lineTo(en.radius, 0);
          ctx.lineTo(0, en.radius);
          ctx.lineTo(-en.radius, 0);
          ctx.closePath();
          ctx.fill();
        } else if (en.archetype === 'soot_bomber') {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const px = Math.cos(a) * en.radius;
            const py = Math.sin(a) * en.radius;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, en.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#e9d5ff';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Player Sentinel Ship
      ctx.save();
      ctx.translate(w.player.x, w.player.y);
      ctx.rotate(w.player.aimAngle + Math.PI / 2);
      const flashing = w.player.invulnTimer > 0 && Math.floor(w.elapsedSec * 18) % 2 === 0;
      ctx.fillStyle = flashing ? '#ffffff' : w.player.overdriveTimer > 0 ? '#fbbf24' : '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(15, 16);
      ctx.lineTo(0, 9);
      ctx.lineTo(-15, 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#cffafe';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Particles
      for (const pt of w.particles) {
        if (!pt.active) continue;
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    };

    const loop = (now: number) => {
      const dt = clampFrameDt((now - lastTime) / 1000);
      lastTime = now;

      const keys = keysRef.current;
      const inputSnapshot: InputSnapshot = {
        up: Boolean(keys['w'] || keys['arrowup']),
        down: Boolean(keys['s'] || keys['arrowdown']),
        left: Boolean(keys['a'] || keys['arrowleft']),
        right: Boolean(keys['d'] || keys['arrowright']),
        fireHeld: Boolean(keys[' '] || keys['_mouseDown']),
        fireJustPressed: edgeTriggersRef.current.fireJustPressed,
        dashJustPressed: edgeTriggersRef.current.dashJustPressed,
        pulseJustPressed: edgeTriggersRef.current.pulseJustPressed,
        pointerWorldX: pointerWorldRef.current.x,
        pointerWorldY: pointerWorldRef.current.y,
      };
      edgeTriggersRef.current.fireJustPressed = false;
      edgeTriggersRef.current.dashJustPressed = false;
      edgeTriggersRef.current.pulseJustPressed = false;

      const prevPhase = worldRef.current.phase;
      const events = stepSentinelWorld(worldRef.current, dt, inputSnapshot);

      if (events.fired) sentinelAudio.playShoot();
      if (events.enemyKo) sentinelAudio.playEnemyPurified();
      if (events.playerHurt) sentinelAudio.playPlayerHit();
      if (events.pickupCollected) sentinelAudio.playPickup();
      if (events.pulsed || events.dashed) sentinelAudio.playOverdrive();
      if (events.waveAdvanced) sentinelAudio.playWaveClear();

      drawWorld(worldRef.current, window.innerWidth, window.innerHeight);

      hudTick += dt;
      if (hudTick >= 0.12 || prevPhase !== worldRef.current.phase) {
        hudTick = 0;
        const w = worldRef.current;
        setHud((prev) => {
          const roundedEnergy = Math.round(w.player.energy);
          if (
            prev.phase === w.phase &&
            prev.outcome === w.outcome &&
            prev.hp === w.player.hp &&
            prev.score === w.score &&
            prev.wave === w.wave &&
            Math.round(prev.energy) === roundedEnergy &&
            prev.purifiedCount === w.purifiedCount
          ) {
            return prev;
          }
          if (w.score > loadBestScore()) saveBestScore(w.score);
          document.body.dataset.state = getBodyDataState(w.phase, w.outcome);
          return {
            phase: w.phase,
            outcome: w.outcome,
            hp: w.player.hp,
            maxHp: w.player.maxHp,
            score: w.score,
            bestScore: Math.max(loadBestScore(), w.bestScore, w.score),
            wave: w.wave,
            maxWaves: w.maxWaves,
            waveKills: w.waveKills,
            waveTargetKills: w.waveTargetKills,
            energy: w.player.energy,
            purifiedCount: w.purifiedCount,
            overdriveTimer: w.player.overdriveTimer,
          };
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const updatePointerWorld = (clientX: number, clientY: number) => {
    const w = worldRef.current;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const scale = Math.min(width / w.width, height / w.height);
    const offsetX = (width - w.width * scale) / 2;
    const offsetY = (height - w.height * scale) / 2;
    pointerWorldRef.current = {
      x: (clientX - offsetX) / scale,
      y: (clientY - offsetY) / scale,
    };
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050811] text-slate-100 select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        tabIndex={-1}
        className="block w-full h-full cursor-crosshair focus:outline-none"
        onPointerMove={(e) => updatePointerWorld(e.clientX, e.clientY)}
        onPointerDown={(e) => {
          updatePointerWorld(e.clientX, e.clientY);
          keysRef.current['_mouseDown'] = true;
          edgeTriggersRef.current.fireJustPressed = true;
        }}
        onPointerUp={() => {
          keysRef.current['_mouseDown'] = false;
        }}
      />

      {/* Minimal Top-Corner HUD Strip (Zero backdrop-filter, <= 12% footprint) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 p-3 sm:p-4 flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-950/90 border border-cyan-500/35">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-cyan-300"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Observatory
          </button>
          <span className="text-slate-600">|</span>
          <HpPips hp={hud.hp} maxHp={hud.maxHp} />
          <span className="font-mono text-xs text-cyan-300 tabular-nums">
            W{hud.wave}/{hud.maxWaves}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-950/90 border border-cyan-500/35 text-xs font-mono tabular-nums">
          <span>SCORE {hud.score}</span>
          <span className="text-amber-300">ENERGY {Math.round(hud.energy)}%</span>
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              sentinelAudio.muted = next;
            }}
            aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
            className="p-1 rounded hover:bg-slate-800"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-400" />}
          </button>
          <button
            type="button"
            onClick={togglePause}
            aria-label={hud.phase === 'paused' ? 'Resume game' : 'Pause game'}
            className="p-1 rounded hover:bg-slate-800"
          >
            {hud.phase === 'paused' ? <Play className="w-3.5 h-3.5 text-cyan-400" /> : <Pause className="w-3.5 h-3.5 text-cyan-400" />}
          </button>
        </div>
      </div>

      {/* Title Screen Overlay */}
      {hud.phase === 'title' && (
        <div className="fixed inset-0 z-10 flex items-center justify-center p-4 bg-slate-950/75">
          <div className="w-full max-w-lg rounded-2xl bg-slate-950 border border-cyan-500/40 p-7 text-center space-y-5">
            <SentinelTitleLockup />
            <p className="text-sm text-slate-300">
              Neutralize incoming aerosol plumes, smog drones, soot bombers, and acid conduits across 5 escalating orbital waves.
            </p>
            <div className="text-xs font-mono text-slate-400">
              Move: WASD / Arrows · Aim &amp; Fire: Mouse / Space · Dash: Shift · Pulse: E · Pause: P
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={startOrRestart}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                Launch Orbital Defense
              </button>
              <button
                type="button"
                onClick={onExit}
                className="px-4 py-3 rounded-xl border border-slate-700 text-xs text-slate-300 hover:border-cyan-500/50"
              >
                Return to AETHERGRID
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-10 flex items-center justify-center p-4 bg-slate-950/75">
          <div className="w-full max-w-sm rounded-2xl bg-slate-950 border border-cyan-500/40 p-6 text-center space-y-4">
            <h2 className="text-xl font-bold">Simulation Paused</h2>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-sm"
              >
                Resume (P)
              </button>
              <button
                type="button"
                onClick={startOrRestart}
                className="px-4 py-2.5 rounded-xl border border-slate-700 text-sm text-slate-200"
              >
                Restart Mission (R)
              </button>
              <button
                type="button"
                onClick={onExit}
                className="px-4 py-2.5 rounded-xl border border-slate-800 text-xs text-slate-400"
              >
                Exit to Observatory
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Game Over Snapshot */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-10 flex items-center justify-center p-4 bg-slate-950/80">
          <div className="w-full max-w-md rounded-2xl bg-slate-950 border border-cyan-500/40 p-6 text-center space-y-4">
            <h2 className={`text-2xl font-bold ${hud.outcome === 'victory' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {hud.outcome === 'victory' ? 'Troposphere Purified!' : 'Orbital Shield Breached'}
            </h2>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono py-3 border-y border-slate-800">
              <div>
                <div className="text-slate-400">SCORE</div>
                <div className="text-lg text-cyan-300 font-bold">{hud.score}</div>
              </div>
              <div>
                <div className="text-slate-400">BEST</div>
                <div className="text-lg text-amber-300 font-bold">{hud.bestScore}</div>
              </div>
              <div>
                <div className="text-slate-400">PURIFIED</div>
                <div className="text-lg text-emerald-300 font-bold">{hud.purifiedCount}</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={startOrRestart}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again (Enter)
              </button>
              <button
                type="button"
                onClick={onExit}
                className="px-4 py-2.5 rounded-xl border border-slate-700 text-xs text-slate-300"
              >
                Back to Observatory
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
