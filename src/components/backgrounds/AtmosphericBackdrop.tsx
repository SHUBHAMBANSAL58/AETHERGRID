import React, { useEffect, useRef } from 'react';
import { normalizeGraphicsQuality, resolveExperienceModeConfig } from '../../lib/analytics';
import type {
  CosmicPresetId,
  ExperienceMode,
  GeoLocation,
  GraphicsQuality,
  ModuleId,
  MotionProfilePreference,
  ThemeMode,
} from '../../types/aethergrid';
import {
  computeAuroraCurtainSample,
  computeLocationBackdropProjection,
  computeTelemetryBackdropModulation,
  getCosmicMoodPalette,
  resolveCosmicEngineConfig,
  sampleProceduralNebulaNoise,
} from './cosmicEngine';

interface StarPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  depth: number;
  baseAlpha: number;
  phase: number;
  spectral: 'cyan' | 'teal' | 'gold' | 'white';
  beacon: boolean;
}

interface NetworkNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

interface CloudWisp {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speed: number;
  alpha: number;
}

export function AtmosphericBackdrop({
  activeModule,
  theme,
  graphicsQuality = 'balanced',
  experienceMode = 'command',
  motionProfile,
  cosmicPreset = 'auto',
  currentLocation,
  liveTelemetry,
}: {
  activeModule: ModuleId;
  theme: ThemeMode;
  graphicsQuality?: GraphicsQuality;
  experienceMode?: ExperienceMode;
  motionProfile?: MotionProfilePreference;
  cosmicPreset?: CosmicPresetId;
  currentLocation?: GeoLocation;
  liveTelemetry?: { windSpeedKmh?: number | null; cloudCoverPct?: number | null; usAqi?: number | null };
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<{
    x: number;
    y: number;
    targetX: number;
    targetY: number;
    px: number;
    py: number;
    active: boolean;
  }>({
    x: 0,
    y: 0,
    targetX: 0,
    targetY: 0,
    px: 0,
    py: 0,
    active: false,
  });
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const moduleRef = useRef(activeModule);
  moduleRef.current = activeModule;
  const presetRef = useRef(cosmicPreset);
  presetRef.current = cosmicPreset;
  const locationRef = useRef(currentLocation);
  locationRef.current = currentLocation;
  const telemetryRef = useRef(liveTelemetry);
  telemetryRef.current = liveTelemetry;
  const pulseRef = useRef<number>(0);

  const [isSoftwareCompositor, setIsSoftwareCompositor] = React.useState(false);

  const rawMood = getCosmicMoodPalette(activeModule, theme, cosmicPreset);
  const modeMeta = resolveExperienceModeConfig(experienceMode);
  const mood = modeMeta.calmBackdrop
    ? {
        ...rawMood,
        nebulaOpacity: Number((rawMood.nebulaOpacity * 0.62).toFixed(2)),
        gridOpacity: Number((rawMood.gridOpacity * 0.55).toFixed(2)),
        topoOpacity: Number((rawMood.topoOpacity * 0.5).toFixed(2)),
        graticuleOpacity: Number((rawMood.graticuleOpacity * 0.5).toFixed(2)),
      }
    : rawMood;
  const profile = normalizeGraphicsQuality(graphicsQuality);
  const ecoProfile =
    profile === 'eco' ||
    isSoftwareCompositor ||
    experienceMode === 'focus' ||
    cosmicPreset === 'focus' ||
    motionProfile === 'calm';

  // Trigger a clean cosmic wave ripple on module switch (without jarring flashes)
  useEffect(() => {
    pulseRef.current = performance.now();
  }, [activeModule, cosmicPreset]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const finePointer =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: fine)').matches;

    const softwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();
    if (softwareGl) {
      setIsSoftwareCompositor(true);
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    let engine = resolveCosmicEngineConfig({
      activeModule: moduleRef.current,
      theme: themeRef.current,
      graphicsQuality,
      experienceMode,
      motionProfile,
      cosmicPreset: presetRef.current,
      viewportWidth: width,
      devicePixelRatio: window.devicePixelRatio || 1,
      isSoftwareGl: softwareGl,
      prefersReducedMotion,
    });

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      engine = resolveCosmicEngineConfig({
        activeModule: moduleRef.current,
        theme: themeRef.current,
        graphicsQuality,
        experienceMode,
        motionProfile,
        cosmicPreset: presetRef.current,
        viewportWidth: width,
        devicePixelRatio: window.devicePixelRatio || 1,
        isSoftwareGl: softwareGl,
        prefersReducedMotion,
      });
      canvas.width = Math.floor(width * engine.dpr);
      canvas.height = Math.floor(height * engine.dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(engine.dpr, 0, 0, engine.dpr, 0, 0);
    };
    resize();

    // 1. Deep Space Starfield
    const stars: StarPoint[] = Array.from({ length: engine.starCount }, (_, i) => {
      const beacon = i % 13 === 0;
      return {
        x: ((i * 197.3) % 100) * 0.01 * width,
        y: ((i * 313.7) % 100) * 0.01 * height,
        vx: (((i % 7) - 3) * 0.016) || 0.012,
        vy: (((i % 5) - 2) * 0.012) - 0.014,
        radius: beacon ? 1.9 : i % 3 === 0 ? 1.25 : 0.8,
        depth: 0.3 + (i % 4) * 0.24,
        baseAlpha: beacon ? 0.65 : 0.26 + (i % 4) * 0.08,
        phase: i * 0.73,
        spectral: i % 11 === 0 ? 'gold' : i % 5 === 0 ? 'cyan' : i % 4 === 0 ? 'teal' : 'white',
        beacon,
      };
    });

    // 2. Contextual Particle Network Nodes
    const nodes: NetworkNode[] = Array.from({ length: engine.nodeCount }, (_, i) => ({
      x: ((i * 241.1) % 92 + 4) * 0.01 * width,
      y: ((i * 167.9) % 88 + 6) * 0.01 * height,
      vx: (((i % 5) - 2) * 0.08) || 0.05,
      vy: (((i % 3) - 1) * 0.06) || -0.04,
      phase: i * 1.1,
    }));

    // 3. Procedural Atmospheric Cloud Wisps (illustrative drift only)
    const wisps: CloudWisp[] = Array.from({ length: engine.cloudWispCount }, (_, i) => ({
      x: ((i * 290) % (width + 260)) - 130,
      y: height * (0.18 + ((i * 17) % 64) * 0.01),
      rx: 130 + (i % 3) * 55,
      ry: 24 + (i % 3) * 10,
      speed: 0.14 + (i % 4) * 0.05,
      alpha: 0.55 + (i % 3) * 0.18,
    }));

    // Cached procedural offscreen FBM nebula canvas (regenerated only when preset/theme changes)
    const nebulaOffscreen = document.createElement('canvas');
    nebulaOffscreen.width = 96;
    nebulaOffscreen.height = 54;
    const nebCtx = nebulaOffscreen.getContext('2d');
    let lastNebulaKey = '';

    const rebuildProceduralNebula = (isDark: boolean, presetKey: string) => {
      if (!nebCtx) return;
      const key = `${isDark ? 'd' : 'l'}_${presetKey}`;
      if (key === lastNebulaKey) return;
      lastNebulaKey = key;
      const img = nebCtx.createImageData(nebulaOffscreen.width, nebulaOffscreen.height);
      const seed = presetKey.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 7);
      const rgbA =
        presetKey === 'intelligence'
          ? [139, 92, 246]
          : presetKey === 'aurora'
            ? [20, 184, 166]
            : [14, 165, 233];
      const rgbB = presetKey === 'aurora' ? [56, 189, 248] : [30, 64, 175];

      for (let py = 0; py < nebulaOffscreen.height; py++) {
        for (let px = 0; px < nebulaOffscreen.width; px++) {
          const nx = px / nebulaOffscreen.width;
          const ny = py / nebulaOffscreen.height;
          const n1 = sampleProceduralNebulaNoise(nx, ny, seed);
          const n2 = sampleProceduralNebulaNoise(nx + 0.4, ny + 0.25, seed + 19);
          const mask = Math.max(0, n1 - 0.36) * 1.55;
          const mix = n2;
          const idx = (py * nebulaOffscreen.width + px) * 4;
          img.data[idx] = Math.round(rgbA[0] * (1 - mix) + rgbB[0] * mix);
          img.data[idx + 1] = Math.round(rgbA[1] * (1 - mix) + rgbB[1] * mix);
          img.data[idx + 2] = Math.round(rgbA[2] * (1 - mix) + rgbB[2] * mix);
          img.data[idx + 3] = Math.round(
            Math.min(255, mask * (isDark ? 44 : 20))
          );
        }
      }
      nebCtx.putImageData(img, 0, 0);
    };

    const drawFrame = (timeMs: number, animate: boolean) => {
      ctx.clearRect(0, 0, width, height);
      const isDark = themeRef.current === 'dark';
      const activeMood = getCosmicMoodPalette(moduleRef.current, themeRef.current, presetRef.current);
      const telemetryMod = computeTelemetryBackdropModulation(telemetryRef.current);
      rebuildProceduralNebula(isDark, activeMood.presetId);

      // Smooth pointer interpolation
      pointerRef.current.x += (pointerRef.current.targetX - pointerRef.current.x) * 0.055;
      pointerRef.current.y += (pointerRef.current.targetY - pointerRef.current.y) * 0.055;
      const pxShift = pointerRef.current.x * 16 * engine.pointerStrength;
      const pyShift = pointerRef.current.y * 12 * engine.pointerStrength;

      // Engine 2a: Procedural FBM Nebula Grain Field
      if (nebCtx && !engine.isStaticFallback) {
        const driftX = animate ? Math.sin(timeMs * 0.00008) * 18 : 0;
        const driftY = animate ? Math.cos(timeMs * 0.00006) * 12 : 0;
        ctx.save();
        ctx.globalAlpha = Math.min(1, activeMood.nebulaOpacity * 0.65 * telemetryMod.nebulaBoost);
        ctx.drawImage(
          nebulaOffscreen,
          -24 + pxShift * 0.22 + driftX,
          -18 + pyShift * 0.22 + driftY,
          width + 48,
          height + 36
        );
        ctx.restore();
      }

      // Engine 6: Reactive Cursor Atmospheric Spotlight (dark theme subtle radial cone)
      if (animate && finePointer && pointerRef.current.active && engine.pointerStrength > 0) {
        const spot = ctx.createRadialGradient(
          pointerRef.current.px,
          pointerRef.current.py,
          12,
          pointerRef.current.px,
          pointerRef.current.py,
          280
        );
        spot.addColorStop(0, isDark ? 'rgba(34, 211, 238, 0.06)' : 'rgba(8, 145, 178, 0.04)');
        spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, width, height);
      }

      // Engine 2: Volumetric Aurora Curtain Ribbons (geomagnetic vertical luminosity falloff + luminous crest)
      if (engine.auroraBandCount > 0 && width >= 640) {
        const phaseT = animate ? timeMs * 0.00032 : 0.45;
        const steps = 36;
        for (let r = 0; r < engine.auroraBandCount; r++) {
          const isPrimaryBand = r % 2 === 0;
          const crestPts: { x: number; y: number; skirt: number }[] = [];
          let minCrestY = height;
          let maxSkirtY = 0;

          for (let s = 0; s <= steps; s++) {
            const fracX = s / steps;
            const sample = computeAuroraCurtainSample({
              bandIndex: r,
              totalBands: engine.auroraBandCount,
              fracX,
              phaseRad: phaseT,
              height,
              pyShift,
            });
            const x = fracX * width;
            minCrestY = Math.min(minCrestY, sample.crestY);
            maxSkirtY = Math.max(maxSkirtY, sample.crestY + sample.skirtHeight);
            crestPts.push({ x, y: sample.crestY, skirt: sample.skirtHeight });
          }

          // Vertical curtain sheet gradient fading from luminous crest down into observatory void
          const curtainGrad = ctx.createLinearGradient(0, minCrestY, 0, maxSkirtY);
          const coreColor = isPrimaryBand ? activeMood.auroraPrimary : activeMood.auroraSecondary;
          curtainGrad.addColorStop(0, coreColor);
          curtainGrad.addColorStop(0.45, coreColor);
          curtainGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

          ctx.save();
          ctx.globalAlpha = isDark ? 0.56 : 0.42;
          ctx.beginPath();
          crestPts.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          for (let idx = crestPts.length - 1; idx >= 0; idx--) {
            const pt = crestPts[idx];
            ctx.lineTo(pt.x, pt.y + pt.skirt);
          }
          ctx.closePath();
          ctx.fillStyle = curtainGrad;
          ctx.fill();
          ctx.restore();

          // Delicate upper crest rim stroke
          ctx.beginPath();
          crestPts.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.lineWidth = isPrimaryBand ? 1.45 : 1.05;
          ctx.strokeStyle = coreColor;
          ctx.stroke();
        }
      }

      // Engine 3: Atmospheric Cloud Drift Wisps (modulated by live station wind & cloud cover)
      for (const w of wisps) {
        if (animate) {
          w.x += w.speed * telemetryMod.wispSpeedScale;
          if (w.x - w.rx > width + 40) w.x = -w.rx - 40;
        }
        const grad = ctx.createRadialGradient(
          w.x + pxShift * 0.45,
          w.y + pyShift * 0.45,
          4,
          w.x + pxShift * 0.45,
          w.y + pyShift * 0.45,
          w.rx
        );
        grad.addColorStop(0, activeMood.wispTint);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalAlpha = Math.min(1, w.alpha * telemetryMod.wispAlphaBoost);
        ctx.translate(w.x + pxShift * 0.45, w.y + pyShift * 0.45);
        ctx.scale(1, w.ry / w.rx);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, w.rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Engine 5: Contextual Particle Constellation Links + Module Pulse
      if (nodes.length > 1) {
        for (const n of nodes) {
          if (animate) {
            n.x += n.vx;
            n.y += n.vy;
            if (n.x < 12 || n.x > width - 12) n.vx *= -1;
            if (n.y < 12 || n.y > height - 12) n.vy *= -1;
          }
        }

        const pulseElapsed = animate ? Math.max(0, timeMs - pulseRef.current) : 9999;
        const pulseBoost = pulseElapsed < 1400 ? Math.sin((pulseElapsed / 1400) * Math.PI) * 0.14 : 0;

        ctx.lineWidth = 0.85;
        ctx.strokeStyle = activeMood.networkStroke;
        for (let i = 0; i < nodes.length; i++) {
          const a = nodes[i];
          const ax = a.x + pxShift * 0.65;
          const ay = a.y + pyShift * 0.65;
          for (let j = i + 1; j < nodes.length; j++) {
            const b = nodes[j];
            const bx = b.x + pxShift * 0.65;
            const by = b.y + pyShift * 0.65;
            const dx = ax - bx;
            const dy = ay - by;
            const d2 = dx * dx + dy * dy;
            if (d2 < engine.maxLinkDist * engine.maxLinkDist) {
              ctx.globalAlpha =
                (1 - Math.sqrt(d2) / engine.maxLinkDist) * (isDark ? 0.72 + pulseBoost : 0.55);
              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(bx, by);
              ctx.stroke();
            }
          }
        }
        ctx.globalAlpha = 1;

        for (const n of nodes) {
          const nx = n.x + pxShift * 0.65;
          const ny = n.y + pyShift * 0.65;
          ctx.fillStyle = isDark ? 'rgba(34, 211, 238, 0.38)' : 'rgba(8, 145, 178, 0.28)';
          ctx.beginPath();
          ctx.arc(nx, ny, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Engine 1: Deep Space Starfield
      for (const s of stars) {
        if (animate) {
          s.x += s.vx * s.depth;
          s.y += s.vy * s.depth;
          if (s.x < -12) s.x = width + 12;
          if (s.x > width + 12) s.x = -12;
          if (s.y < -12) s.y = height + 12;
          if (s.y > height + 12) s.y = -12;
        }

        const twinkle = animate ? 0.74 + 0.26 * Math.sin(timeMs * 0.0014 + s.phase) : 0.85;
        const alpha = s.baseAlpha * twinkle * (isDark ? 1 : 0.52);
        const drawX = s.x + pxShift * s.depth;
        const drawY = s.y + pyShift * s.depth;

        if (s.spectral === 'cyan') {
          ctx.fillStyle = isDark
            ? `rgba(56, 189, 248, ${alpha.toFixed(3)})`
            : `rgba(8, 145, 178, ${alpha.toFixed(3)})`;
        } else if (s.spectral === 'teal') {
          ctx.fillStyle = isDark
            ? `rgba(45, 212, 191, ${alpha.toFixed(3)})`
            : `rgba(13, 148, 136, ${alpha.toFixed(3)})`;
        } else if (s.spectral === 'gold') {
          ctx.fillStyle = isDark
            ? `rgba(251, 191, 36, ${(alpha * 0.85).toFixed(3)})`
            : `rgba(217, 119, 6, ${(alpha * 0.65).toFixed(3)})`;
        } else {
          ctx.fillStyle = isDark
            ? `rgba(226, 232, 240, ${(alpha * 0.78).toFixed(3)})`
            : `rgba(100, 116, 139, ${(alpha * 0.55).toFixed(3)})`;
        }

        ctx.beginPath();
        ctx.arc(drawX, drawY, s.radius, 0, Math.PI * 2);
        ctx.fill();

        if (engine.enableDiffraction && s.beacon && isDark) {
          ctx.strokeStyle = `rgba(186, 230, 253, ${(alpha * 0.35).toFixed(3)})`;
          ctx.lineWidth = 0.65;
          ctx.beginPath();
          ctx.moveTo(drawX - 4.5, drawY);
          ctx.lineTo(drawX + 4.5, drawY);
          ctx.moveTo(drawX, drawY - 4.5);
          ctx.lineTo(drawX, drawY + 4.5);
          ctx.stroke();
        }
      }
    };

    if (engine.isStaticFallback) {
      drawFrame(0, false);
      window.addEventListener('resize', resize);
      return () => window.removeEventListener('resize', resize);
    }

    let rafId = 0;
    let lastDraw = 0;
    const renderLoop = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (now - lastDraw >= 44) {
        lastDraw = now;
        drawFrame(now, true);
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    const startLoop = () => {
      if (!document.hidden && rafId === 0) {
        lastDraw = 0;
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    startLoop();
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onPointerMove = (e: PointerEvent) => {
      if (!finePointer) return;
      pointerRef.current.active = true;
      pointerRef.current.px = e.clientX;
      pointerRef.current.py = e.clientY;
      pointerRef.current.targetX = (e.clientX / Math.max(1, width) - 0.5) * 2;
      pointerRef.current.targetY = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };

    window.addEventListener('resize', resize);
    if (finePointer) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', resize);
      if (finePointer) {
        window.removeEventListener('pointermove', onPointerMove);
      }
    };
  }, [profile, ecoProfile, graphicsQuality, experienceMode, motionProfile, cosmicPreset]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none no-print"
    >
      {/* Layer 01: Deep Space / Clinical Observatory Void */}
      <div
        className="absolute inset-0 transition-colors duration-500"
        style={{
          background:
            theme === 'dark'
              ? 'radial-gradient(ellipse 115% 85% at 50% -12%, #0c1932 0%, #050a16 52%, #02040a 100%)'
              : 'radial-gradient(ellipse 115% 85% at 50% -12%, #e6f1fb 0%, #f2f7fc 55%, #ecf2fa 100%)',
        }}
      />

      {/* Layer 02: Atmospheric Aurora Light Fields (compositor transforms only, zero blur filter pass) */}
      <div
        className={`${ecoProfile ? '' : 'ag-aurora-field-a '}absolute -top-44 -left-24 w-[68vw] h-[58vh] rounded-full transition-colors duration-700`}
        style={{
          background: `radial-gradient(ellipse at 40% 45%, ${mood.primaryGlow} 0%, transparent 66%)`,
        }}
      />
      <div
        className={`${ecoProfile ? '' : 'ag-aurora-field-b '}absolute top-[16%] -right-24 w-[56vw] h-[56vh] rounded-full transition-colors duration-700`}
        style={{
          background: `radial-gradient(ellipse at 60% 50%, ${mood.secondaryGlow} 0%, transparent 68%)`,
        }}
      />
      <div
        className={`${ecoProfile ? '' : 'ag-aurora-field-a '}absolute -bottom-44 left-[22%] w-[60vw] h-[48vh] rounded-full transition-colors duration-700`}
        style={{
          background: `radial-gradient(ellipse at 50% 50%, ${mood.tertiaryGlow} 0%, transparent 68%)`,
        }}
      />

      {/* Layer 02b: Nebula Procedural Atmospheric Wash (compositor transforms only, zero blur filter) */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{ opacity: mood.nebulaOpacity }}
      >
        <div
          className={`${ecoProfile ? '' : 'ag-aurora-field-b '}absolute top-[6%] left-[12%] w-[52vw] h-[46vh] rounded-full`}
          style={{
            background: `radial-gradient(ellipse at 45% 40%, ${mood.nebulaPrimary} 0%, transparent 70%)`,
          }}
        />
        <div
          className={`${ecoProfile ? '' : 'ag-aurora-field-a '}absolute bottom-[4%] right-[8%] w-[48vw] h-[44vh] rounded-full`}
          style={{
            background: `radial-gradient(ellipse at 55% 55%, ${mood.nebulaSecondary} 0%, transparent 72%)`,
          }}
        />
      </div>

      {/* Layer 03: 6-Engine Starfield, Aurora Curtains, Cloud Wisps, Constellation Links & Pointer Light */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Layer 04: Precision Geospatial Coordinate Grid (module-adaptive opacity) */}
      <div
        className="ag-grid-pattern absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: mood.gridOpacity,
          maskImage: 'radial-gradient(ellipse 85% 75% at 55% 35%, black 30%, transparent 90%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 85% 75% at 55% 35%, black 30%, transparent 90%)',
        }}
      />

      {/* Layer 05: Topographic Contour Isolines & Orbital Reference Arcs */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full transition-opacity duration-700"
        style={{ opacity: mood.topoOpacity }}
      >
        <defs>
          <linearGradient id="ag-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--ag-accent-cyan)" stopOpacity="0" />
            <stop offset="50%" stopColor="var(--ag-accent-cyan)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="var(--ag-accent-teal)" stopOpacity="0" />
          </linearGradient>
        </defs>

        <g fill="none" stroke="var(--ag-topo-stroke)" strokeWidth="1">
          <path d="M -80 690 C 210 620, 420 755, 760 660 C 1020 588, 1240 650, 1520 570" />
          <path d="M -60 735 C 240 665, 450 790, 785 698 C 1045 628, 1265 690, 1520 618" />
          <path d="M -40 780 C 270 715, 480 825, 815 740 C 1075 675, 1295 735, 1520 670" />
          <path d="M 840 -40 C 960 110, 1140 165, 1480 215" />
          <path d="M 910 -40 C 1030 95, 1190 140, 1480 185" />
        </g>

        {/* Geographic Reference Meridians & Parallels */}
        <g
          fill="none"
          stroke="var(--ag-accent-cyan)"
          strokeWidth="0.75"
          style={{ opacity: mood.graticuleOpacity }}
        >
          <path d="M 220 -20 Q 170 450 250 920" strokeDasharray="3 9" />
          <path d="M 720 -20 L 720 920" strokeDasharray="4 10" />
          <path d="M 1220 -20 Q 1270 450 1190 920" strokeDasharray="3 9" />
          <path d="M -20 450 Q 720 415 1460 450" strokeDasharray="5 9" />
        </g>

        {(activeModule === 'weather' || activeModule === 'forecast') && (
          <g fill="none" stroke="var(--ag-accent-cyan)" strokeOpacity="0.22" strokeWidth="1.2">
            <path d="M -60 220 C 320 150, 680 290, 1500 180" className={ecoProfile ? '' : 'ag-contour-dash'} />
            <path d="M -60 340 C 380 265, 840 390, 1500 290" className={ecoProfile ? '' : 'ag-contour-dash'} />
          </g>
        )}

        {(activeModule === 'air-quality' || activeModule === 'risk-center' || activeModule === 'alerts') && (
          <g fill="none" stroke="var(--ag-accent-teal)" strokeOpacity="0.2" strokeWidth="1.1">
            <ellipse cx="420" cy="460" rx="280" ry="125" strokeDasharray="5 7" />
            <ellipse cx="420" cy="460" rx="410" ry="190" strokeOpacity="0.11" />
          </g>
        )}

        {(activeModule === 'copilot' || activeModule === 'ml-lab' || activeModule === 'research-workspace') && (
          <g fill="none" stroke="var(--ag-accent-violet)" strokeOpacity="0.2" strokeWidth="1">
            <circle cx="880" cy="420" r="210" strokeDasharray="6 6" />
            <circle cx="880" cy="420" r="320" strokeOpacity="0.1" />
          </g>
        )}

        {(activeModule === 'climate-history' || activeModule === 'city-intelligence') && (
          <g fill="none" stroke="var(--ag-accent-cyan)" strokeOpacity="0.15" strokeWidth="1">
            <line x1="0" y1="260" x2="1440" y2="260" strokeDasharray="4 8" />
            <line x1="0" y1="540" x2="1440" y2="540" strokeDasharray="4 8" />
          </g>
        )}

        <path
          d="M 160 155 Q 720 -25 1310 215"
          fill="none"
          stroke="url(#ag-arc-grad)"
          strokeWidth="1.25"
          className={ecoProfile ? '' : 'ag-contour-dash'}
        />
        <path
          d="M 80 510 Q 740 310 1380 465"
          fill="none"
          stroke="url(#ag-arc-grad)"
          strokeWidth="1"
        />

        {/* Station-Locked Geospatial Meridian Reticle */}
        {(() => {
          const proj = computeLocationBackdropProjection(
            currentLocation?.lat ?? 28.6139,
            currentLocation?.lon ?? 77.209
          );
          return (
            <g
              fill="none"
              stroke="var(--ag-accent-cyan)"
              style={{ opacity: Math.min(0.45, mood.graticuleOpacity * 1.15) }}
            >
              <line
                x1={proj.meridianSvgX}
                y1={0}
                x2={proj.meridianSvgX}
                y2={900}
                strokeWidth="0.65"
                strokeDasharray="2 10"
              />
              <line
                x1={0}
                y1={proj.parallelSvgY}
                x2={1440}
                y2={proj.parallelSvgY}
                strokeWidth="0.65"
                strokeDasharray="2 10"
              />
              <circle
                cx={proj.meridianSvgX}
                cy={proj.parallelSvgY}
                r={26}
                strokeWidth="0.8"
                strokeDasharray="4 6"
              />
            </g>
          );
        })()}
      </svg>

      {/* Layer 06: Subtle Directional Observatory Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            theme === 'dark'
              ? 'radial-gradient(circle at 50% 42%, transparent 48%, rgba(2, 5, 12, 0.65) 100%)'
              : 'radial-gradient(circle at 50% 42%, transparent 55%, rgba(226, 232, 240, 0.34) 100%)',
        }}
      />
    </div>
  );
}
