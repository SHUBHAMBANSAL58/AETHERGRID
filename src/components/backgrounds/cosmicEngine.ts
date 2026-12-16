import { normalizeGraphicsQuality, resolveExperienceModeConfig } from '../../lib/analytics';
import type {
  CosmicPresetId,
  ExperienceMode,
  GraphicsQuality,
  ModuleId,
  MotionProfilePreference,
  ThemeMode,
} from '../../types/aethergrid';

export type CosmicDomainProfile =
  | 'observatory'
  | 'atmosphere'
  | 'hazard'
  | 'intelligence'
  | 'climate';

export type ResolvedCosmicPreset = Exclude<CosmicPresetId, 'auto'>;

export interface CosmicPresetMeta {
  id: CosmicPresetId;
  label: string;
  shortLabel: string;
  description: string;
}

export const COSMIC_PRESET_REGISTRY: CosmicPresetMeta[] = [
  {
    id: 'auto',
    label: 'Adaptive Auto',
    shortLabel: 'Auto',
    description: 'Adapts atmospheric depth & starfield contrast to the active module.',
  },
  {
    id: 'cosmos',
    label: 'COSMOS Void',
    shortLabel: 'Cosmos',
    description: 'Deep starfield with cyan-cobalt nebula luminosity and crisp horizon glow.',
  },
  {
    id: 'aurora',
    label: 'AURORA Ribbons',
    shortLabel: 'Aurora',
    description: 'Luminous emerald-cyan geomagnetic curtains over midnight horizon.',
  },
  {
    id: 'planetary',
    label: 'PLANETARY Graticule',
    shortLabel: 'Planetary',
    description: 'Stronger meridian arcs, topographic isolines, and orbital reticle contrast.',
  },
  {
    id: 'atmospheric',
    label: 'ATMOSPHERIC Veil',
    shortLabel: 'Atmospheric',
    description: 'Balanced meteorological wisps and jet-stream flow lines.',
  },
  {
    id: 'intelligence',
    label: 'INTELLIGENCE Matrix',
    shortLabel: 'Intelligence',
    description: 'Subdued ultraviolet-cyan constellation nodes tuned for AI briefings.',
  },
  {
    id: 'science',
    label: 'SCIENCE Precision',
    shortLabel: 'Science',
    description: 'High-contrast telemetry grid & razor-sharp astronomical reference lines.',
  },
  {
    id: 'focus',
    label: 'FOCUS Zen',
    shortLabel: 'Focus',
    description: 'Minimalist static observatory field with motion suspended for deep reading.',
  },
];

export interface CosmicMoodPalette {
  domain: CosmicDomainProfile;
  presetId: ResolvedCosmicPreset;
  primaryGlow: string;
  secondaryGlow: string;
  tertiaryGlow: string;
  nebulaPrimary: string;
  nebulaSecondary: string;
  nebulaOpacity: number;
  auroraPrimary: string;
  auroraSecondary: string;
  networkStroke: string;
  gridOpacity: number;
  topoOpacity: number;
  graticuleOpacity: number;
  wispTint: string;
}

export interface CosmicEngineConfig {
  profile: 'eco' | 'balanced' | 'high' | 'ultra';
  presetId: ResolvedCosmicPreset;
  isStaticFallback: boolean;
  dpr: number;
  starCount: number;
  nodeCount: number;
  maxLinkDist: number;
  auroraBandCount: number;
  cloudWispCount: number;
  pointerStrength: number;
  enableDiffraction: boolean;
  mood: CosmicMoodPalette;
}

export function resolveEffectiveCosmicPreset(
  preset: CosmicPresetId | undefined,
  activeModule: ModuleId,
  experienceMode: ExperienceMode = 'command'
): ResolvedCosmicPreset {
  if (preset && preset !== 'auto') return preset;
  if (experienceMode === 'focus') return 'focus';
  switch (activeModule) {
    case 'planetary-explorer':
    case 'maps-grounding':
    case 'spatial-game-lab':
    case 'sentinel-game':
      return 'planetary';
    case 'air-quality':
    case 'risk-center':
    case 'alerts':
      return 'aurora';
    case 'copilot':
    case 'intelligence-suite':
    case 'reports':
    case 'developer-platform':
      return 'intelligence';
    case 'ml-lab':
    case 'research-workspace':
    case 'climate-history':
    case 'city-intelligence':
    case 'context-graph':
      return 'science';
    case 'command-center':
      return 'cosmos';
    default:
      return 'atmospheric';
  }
}

export function getCosmicPresetPalette(
  preset: ResolvedCosmicPreset,
  theme: ThemeMode
): CosmicMoodPalette {
  const dark = theme === 'dark';

  switch (preset) {
    case 'planetary':
      return {
        domain: 'observatory',
        presetId: 'planetary',
        primaryGlow: dark ? 'rgba(14, 165, 233, 0.24)' : 'rgba(14, 165, 233, 0.14)',
        secondaryGlow: dark ? 'rgba(45, 212, 191, 0.18)' : 'rgba(20, 184, 166, 0.11)',
        tertiaryGlow: dark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(56, 189, 248, 0.08)',
        nebulaPrimary: dark ? 'rgba(14, 116, 144, 0.16)' : 'rgba(14, 165, 233, 0.09)',
        nebulaSecondary: dark ? 'rgba(30, 64, 175, 0.14)' : 'rgba(59, 130, 246, 0.07)',
        nebulaOpacity: dark ? 0.92 : 0.72,
        auroraPrimary: dark ? 'rgba(56, 189, 248, 0.11)' : 'rgba(14, 165, 233, 0.075)',
        auroraSecondary: dark ? 'rgba(45, 212, 191, 0.09)' : 'rgba(13, 148, 136, 0.06)',
        networkStroke: dark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(8, 145, 178, 0.12)',
        gridOpacity: dark ? 0.85 : 0.7,
        topoOpacity: dark ? 0.72 : 0.56,
        graticuleOpacity: dark ? 0.34 : 0.24,
        wispTint: dark ? 'rgba(186, 230, 253, 0.04)' : 'rgba(14, 165, 233, 0.04)',
      };

    case 'aurora':
      return {
        domain: 'hazard',
        presetId: 'aurora',
        primaryGlow: dark ? 'rgba(20, 184, 166, 0.22)' : 'rgba(20, 184, 166, 0.12)',
        secondaryGlow: dark ? 'rgba(56, 189, 248, 0.15)' : 'rgba(14, 165, 233, 0.09)',
        tertiaryGlow: dark ? 'rgba(245, 158, 11, 0.11)' : 'rgba(245, 158, 11, 0.07)',
        nebulaPrimary: dark ? 'rgba(15, 118, 110, 0.16)' : 'rgba(20, 184, 166, 0.08)',
        nebulaSecondary: dark ? 'rgba(180, 83, 9, 0.10)' : 'rgba(245, 158, 11, 0.06)',
        nebulaOpacity: dark ? 0.86 : 0.66,
        auroraPrimary: dark ? 'rgba(45, 212, 191, 0.14)' : 'rgba(13, 148, 136, 0.08)',
        auroraSecondary: dark ? 'rgba(56, 189, 248, 0.10)' : 'rgba(8, 145, 178, 0.06)',
        networkStroke: dark ? 'rgba(45, 212, 191, 0.15)' : 'rgba(13, 148, 136, 0.11)',
        gridOpacity: dark ? 0.62 : 0.5,
        topoOpacity: dark ? 0.68 : 0.52,
        graticuleOpacity: dark ? 0.24 : 0.18,
        wispTint: dark ? 'rgba(153, 246, 228, 0.035)' : 'rgba(20, 184, 166, 0.035)',
      };

    case 'intelligence':
      return {
        domain: 'intelligence',
        presetId: 'intelligence',
        primaryGlow: dark ? 'rgba(124, 58, 237, 0.18)' : 'rgba(109, 40, 217, 0.1)',
        secondaryGlow: dark ? 'rgba(6, 182, 212, 0.17)' : 'rgba(8, 145, 178, 0.1)',
        tertiaryGlow: dark ? 'rgba(45, 212, 191, 0.1)' : 'rgba(13, 148, 136, 0.06)',
        nebulaPrimary: dark ? 'rgba(91, 33, 182, 0.13)' : 'rgba(109, 40, 217, 0.06)',
        nebulaSecondary: dark ? 'rgba(14, 116, 144, 0.11)' : 'rgba(8, 145, 178, 0.05)',
        nebulaOpacity: dark ? 0.66 : 0.52,
        auroraPrimary: dark ? 'rgba(167, 139, 250, 0.09)' : 'rgba(109, 40, 217, 0.06)',
        auroraSecondary: dark ? 'rgba(56, 189, 248, 0.08)' : 'rgba(8, 145, 178, 0.05)',
        networkStroke: dark ? 'rgba(167, 139, 250, 0.15)' : 'rgba(109, 40, 217, 0.1)',
        gridOpacity: dark ? 0.42 : 0.34,
        topoOpacity: dark ? 0.36 : 0.28,
        graticuleOpacity: dark ? 0.14 : 0.1,
        wispTint: dark ? 'rgba(196, 181, 253, 0.03)' : 'rgba(109, 40, 217, 0.025)',
      };

    case 'science':
      return {
        domain: 'climate',
        presetId: 'science',
        primaryGlow: dark ? 'rgba(6, 182, 212, 0.18)' : 'rgba(8, 145, 178, 0.11)',
        secondaryGlow: dark ? 'rgba(59, 130, 246, 0.15)' : 'rgba(37, 99, 235, 0.09)',
        tertiaryGlow: dark ? 'rgba(20, 184, 166, 0.11)' : 'rgba(13, 148, 136, 0.07)',
        nebulaPrimary: dark ? 'rgba(29, 78, 216, 0.14)' : 'rgba(37, 99, 235, 0.07)',
        nebulaSecondary: dark ? 'rgba(14, 116, 144, 0.12)' : 'rgba(8, 145, 178, 0.06)',
        nebulaOpacity: dark ? 0.78 : 0.62,
        auroraPrimary: dark ? 'rgba(56, 189, 248, 0.095)' : 'rgba(14, 165, 233, 0.06)',
        auroraSecondary: dark ? 'rgba(96, 165, 250, 0.08)' : 'rgba(37, 99, 235, 0.05)',
        networkStroke: dark ? 'rgba(96, 165, 250, 0.14)' : 'rgba(37, 99, 235, 0.1)',
        gridOpacity: dark ? 0.72 : 0.56,
        topoOpacity: dark ? 0.58 : 0.44,
        graticuleOpacity: dark ? 0.26 : 0.18,
        wispTint: dark ? 'rgba(191, 219, 254, 0.035)' : 'rgba(37, 99, 235, 0.03)',
      };

    case 'cosmos':
      return {
        domain: 'observatory',
        presetId: 'cosmos',
        primaryGlow: dark ? 'rgba(34, 211, 238, 0.22)' : 'rgba(14, 165, 233, 0.13)',
        secondaryGlow: dark ? 'rgba(99, 102, 241, 0.17)' : 'rgba(79, 70, 229, 0.09)',
        tertiaryGlow: dark ? 'rgba(20, 184, 166, 0.14)' : 'rgba(13, 148, 136, 0.08)',
        nebulaPrimary: dark ? 'rgba(14, 116, 144, 0.18)' : 'rgba(14, 165, 233, 0.08)',
        nebulaSecondary: dark ? 'rgba(67, 56, 202, 0.15)' : 'rgba(99, 102, 241, 0.07)',
        nebulaOpacity: dark ? 0.94 : 0.7,
        auroraPrimary: dark ? 'rgba(56, 189, 248, 0.11)' : 'rgba(14, 165, 233, 0.07)',
        auroraSecondary: dark ? 'rgba(129, 140, 248, 0.09)' : 'rgba(99, 102, 241, 0.05)',
        networkStroke: dark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(8, 145, 178, 0.11)',
        gridOpacity: dark ? 0.68 : 0.52,
        topoOpacity: dark ? 0.6 : 0.46,
        graticuleOpacity: dark ? 0.28 : 0.2,
        wispTint: dark ? 'rgba(186, 230, 253, 0.038)' : 'rgba(14, 165, 233, 0.03)',
      };

    case 'focus':
      return {
        domain: 'climate',
        presetId: 'focus',
        primaryGlow: dark ? 'rgba(14, 116, 144, 0.10)' : 'rgba(14, 165, 233, 0.06)',
        secondaryGlow: dark ? 'rgba(30, 58, 138, 0.08)' : 'rgba(59, 130, 246, 0.04)',
        tertiaryGlow: dark ? 'rgba(15, 23, 42, 0.06)' : 'rgba(148, 163, 184, 0.04)',
        nebulaPrimary: dark ? 'rgba(14, 116, 144, 0.07)' : 'rgba(14, 165, 233, 0.04)',
        nebulaSecondary: dark ? 'rgba(30, 64, 175, 0.05)' : 'rgba(59, 130, 246, 0.03)',
        nebulaOpacity: 0.42,
        auroraPrimary: 'rgba(56, 189, 248, 0.04)',
        auroraSecondary: 'rgba(45, 212, 191, 0.03)',
        networkStroke: 'rgba(148, 163, 184, 0.08)',
        gridOpacity: dark ? 0.24 : 0.2,
        topoOpacity: dark ? 0.18 : 0.14,
        graticuleOpacity: dark ? 0.08 : 0.06,
        wispTint: 'rgba(186, 230, 253, 0.01)',
      };

    default:
      return {
        domain: 'atmosphere',
        presetId: 'atmospheric',
        primaryGlow: dark ? 'rgba(6, 182, 212, 0.2)' : 'rgba(14, 165, 233, 0.12)',
        secondaryGlow: dark ? 'rgba(20, 184, 166, 0.15)' : 'rgba(13, 148, 136, 0.09)',
        tertiaryGlow: dark ? 'rgba(99, 102, 241, 0.12)' : 'rgba(99, 102, 241, 0.07)',
        nebulaPrimary: dark ? 'rgba(14, 116, 144, 0.15)' : 'rgba(14, 165, 233, 0.07)',
        nebulaSecondary: dark ? 'rgba(67, 56, 202, 0.12)' : 'rgba(99, 102, 241, 0.06)',
        nebulaOpacity: dark ? 0.86 : 0.66,
        auroraPrimary: dark ? 'rgba(56, 189, 248, 0.1)' : 'rgba(14, 165, 233, 0.065)',
        auroraSecondary: dark ? 'rgba(45, 212, 191, 0.08)' : 'rgba(13, 148, 136, 0.05)',
        networkStroke: dark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(8, 145, 178, 0.1)',
        gridOpacity: dark ? 0.66 : 0.52,
        topoOpacity: dark ? 0.56 : 0.44,
        graticuleOpacity: dark ? 0.28 : 0.2,
        wispTint: dark ? 'rgba(186, 230, 253, 0.035)' : 'rgba(14, 165, 233, 0.03)',
      };
  }
}

export function getCosmicMoodPalette(
  activeModule: ModuleId,
  theme: ThemeMode,
  cosmicPreset?: CosmicPresetId
): CosmicMoodPalette {
  const effective = resolveEffectiveCosmicPreset(cosmicPreset, activeModule, 'command');
  // Preserve domain mapping compatibility when preset === 'auto' or undefined
  if (!cosmicPreset || cosmicPreset === 'auto') {
    if (
      activeModule === 'planetary-explorer' ||
      activeModule === 'maps-grounding' ||
      activeModule === 'reports'
    ) {
      return getCosmicPresetPalette('planetary', theme);
    }
    if (activeModule === 'air-quality' || activeModule === 'risk-center' || activeModule === 'alerts') {
      return getCosmicPresetPalette('aurora', theme);
    }
    if (
      activeModule === 'copilot' ||
      activeModule === 'ml-lab' ||
      activeModule === 'research-workspace' ||
      activeModule === 'intelligence-suite' ||
      activeModule === 'developer-platform'
    ) {
      return getCosmicPresetPalette('intelligence', theme);
    }
    if (
      activeModule === 'climate-history' ||
      activeModule === 'city-intelligence' ||
      activeModule === 'context-graph' ||
      activeModule === 'data-sources'
    ) {
      return getCosmicPresetPalette('science', theme);
    }
    return getCosmicPresetPalette('atmospheric', theme);
  }
  return getCosmicPresetPalette(effective, theme);
}

export function resolveCosmicEngineConfig({
  activeModule,
  theme,
  graphicsQuality,
  experienceMode = 'command',
  motionProfile,
  cosmicPreset = 'auto',
  viewportWidth,
  devicePixelRatio = 1,
  isSoftwareGl = false,
  prefersReducedMotion = false,
}: {
  activeModule: ModuleId;
  theme: ThemeMode;
  graphicsQuality?: GraphicsQuality;
  experienceMode?: ExperienceMode;
  motionProfile?: MotionProfilePreference;
  cosmicPreset?: CosmicPresetId;
  viewportWidth: number;
  devicePixelRatio?: number;
  isSoftwareGl?: boolean;
  prefersReducedMotion?: boolean;
}): CosmicEngineConfig {
  const profile = normalizeGraphicsQuality(graphicsQuality);
  const modeMeta = resolveExperienceModeConfig(experienceMode);
  const presetId = resolveEffectiveCosmicPreset(cosmicPreset, activeModule, experienceMode);
  const isMobile = viewportWidth < 768;
  const isFocus = experienceMode === 'focus' || presetId === 'focus';
  const isStaticFallback =
    profile === 'eco' ||
    isSoftwareGl ||
    prefersReducedMotion ||
    isFocus ||
    motionProfile === 'calm';

  const rawMood =
    cosmicPreset && cosmicPreset !== 'auto'
      ? getCosmicPresetPalette(presetId, theme)
      : getCosmicMoodPalette(activeModule, theme);
  const mood = modeMeta.calmBackdrop
    ? {
        ...rawMood,
        nebulaOpacity: Number((rawMood.nebulaOpacity * 0.62).toFixed(2)),
        gridOpacity: Number((rawMood.gridOpacity * 0.55).toFixed(2)),
        topoOpacity: Number((rawMood.topoOpacity * 0.5).toFixed(2)),
        graticuleOpacity: Number((rawMood.graticuleOpacity * 0.5).toFixed(2)),
      }
    : rawMood;

  const dprCap =
    profile === 'ultra' ? 2 : profile === 'high' ? 1.75 : profile === 'eco' ? 1 : 1.5;
  const dpr = isStaticFallback ? 1 : Math.min(Math.max(1, devicePixelRatio), dprCap);

  if (isStaticFallback) {
    return {
      profile,
      presetId,
      isStaticFallback: true,
      dpr,
      starCount: isFocus ? 14 : isMobile ? 16 : 32,
      nodeCount: isFocus ? 4 : isMobile ? 6 : 12,
      maxLinkDist: 110,
      auroraBandCount: isFocus ? 0 : 1,
      cloudWispCount: 0,
      pointerStrength: 0,
      enableDiffraction: false,
      mood,
    };
  }

  switch (profile) {
    case 'ultra':
      return {
        profile,
        presetId,
        isStaticFallback: false,
        dpr,
        starCount: isMobile ? 48 : 115,
        nodeCount: isMobile ? 12 : 24,
        maxLinkDist: isMobile ? 120 : 175,
        auroraBandCount: isMobile ? 2 : presetId === 'aurora' ? 5 : 4,
        cloudWispCount: isMobile ? 3 : 7,
        pointerStrength: motionProfile === 'standard' ? 0.85 : 1.2,
        enableDiffraction: !isMobile,
        mood,
      };
    case 'high':
      return {
        profile,
        presetId,
        isStaticFallback: false,
        dpr,
        starCount: isMobile ? 38 : 88,
        nodeCount: isMobile ? 10 : 18,
        maxLinkDist: isMobile ? 110 : 155,
        auroraBandCount: isMobile ? 2 : presetId === 'aurora' ? 4 : 3,
        cloudWispCount: isMobile ? 2 : 5,
        pointerStrength: motionProfile === 'standard' ? 0.75 : 1.0,
        enableDiffraction: !isMobile,
        mood,
      };
    default:
      return {
        profile,
        presetId,
        isStaticFallback: false,
        dpr,
        starCount: isMobile ? 26 : 58,
        nodeCount: isMobile ? 8 : 14,
        maxLinkDist: isMobile ? 95 : 135,
        auroraBandCount: isMobile ? 1 : presetId === 'aurora' ? 3 : 2,
        cloudWispCount: isMobile ? 2 : 4,
        pointerStrength: motionProfile === 'cinematic' ? 1.0 : 0.75,
        enableDiffraction: false,
        mood,
      };
  }
}

export interface LocationBackdropProjection {
  meridianXFrac: number;
  parallelYFrac: number;
  meridianSvgX: number;
  parallelSvgY: number;
  solarZenithPhase: number;
}

export function computeLocationBackdropProjection(
  lat: number,
  lon: number,
  utcHour = 12
): LocationBackdropProjection {
  const clampedLat = Math.max(-85, Math.min(85, Number.isFinite(lat) ? lat : 0));
  const wrappedLon = ((((Number.isFinite(lon) ? lon : 0) + 180) % 360) + 360) % 360 - 180;
  const meridianXFrac = Number((0.12 + ((wrappedLon + 180) / 360) * 0.76).toFixed(4));
  const parallelYFrac = Number((0.16 + ((90 - clampedLat) / 180) * 0.68).toFixed(4));
  const solarSubLon = ((12 - utcHour) * 15);
  const deltaRad = ((wrappedLon - solarSubLon) * Math.PI) / 180;
  const latRad = (clampedLat * Math.PI) / 180;
  const rawCos = Math.cos(latRad) * Math.cos(deltaRad);
  const solarZenithPhase = Number(Math.max(0, Math.min(1, (rawCos + 1) * 0.5)).toFixed(4));

  return {
    meridianXFrac,
    parallelYFrac,
    meridianSvgX: Math.round(meridianXFrac * 1440),
    parallelSvgY: Math.round(parallelYFrac * 900),
    solarZenithPhase,
  };
}

export interface AuroraCurtainSample {
  crestY: number;
  skirtHeight: number;
  crestAlpha: number;
}

export function computeAuroraCurtainSample({
  bandIndex,
  totalBands,
  fracX,
  phaseRad,
  height,
  pyShift = 0,
}: {
  bandIndex: number;
  totalBands: number;
  fracX: number;
  phaseRad: number;
  height: number;
  pyShift?: number;
}): AuroraCurtainSample {
  const safeBands = Math.max(1, totalBands);
  const ratio = bandIndex / safeBands;
  const baseY = height * (0.17 + bandIndex * 0.155) + pyShift * (0.24 + bandIndex * 0.08);
  const amp = 22 + bandIndex * 8;
  const primaryWave =
    Math.sin(fracX * Math.PI * (2.15 + bandIndex * 0.42) + phaseRad + bandIndex * 1.28) * amp;
  const harmonicWave =
    Math.cos(fracX * Math.PI * (3.7 - bandIndex * 0.25) - phaseRad * 0.72 + bandIndex) *
    (amp * 0.34);
  const envelope = Math.sin(fracX * Math.PI);
  const crestY = baseY + (primaryWave + harmonicWave) * (0.45 + 0.55 * envelope);
  const skirtBase = Math.max(54, height * (0.14 + (1 - ratio) * 0.06));
  const skirtMod = 0.72 + 0.36 * Math.sin(fracX * Math.PI * 3.1 + phaseRad * 0.5 + bandIndex);
  const skirtHeight = skirtBase * skirtMod;
  const crestAlpha = Number(Math.max(0.18, Math.min(1, 0.3 + 0.7 * envelope)).toFixed(3));
  return { crestY, skirtHeight, crestAlpha };
}

export interface TelemetryBackdropModulation {
  wispSpeedScale: number;
  wispAlphaBoost: number;
  nebulaBoost: number;
  hazeTintMode: 'clear' | 'overcast' | 'particulate';
}

export function computeTelemetryBackdropModulation(telemetry?: {
  windSpeedKmh?: number | null;
  cloudCoverPct?: number | null;
  usAqi?: number | null;
}): TelemetryBackdropModulation {
  if (!telemetry) {
    return {
      wispSpeedScale: 1,
      wispAlphaBoost: 1,
      nebulaBoost: 1,
      hazeTintMode: 'clear',
    };
  }
  const wind =
    telemetry.windSpeedKmh !== null &&
    telemetry.windSpeedKmh !== undefined &&
    Number.isFinite(telemetry.windSpeedKmh)
      ? Math.max(0, Math.min(80, telemetry.windSpeedKmh))
      : 12;
  const cloud =
    telemetry.cloudCoverPct !== null &&
    telemetry.cloudCoverPct !== undefined &&
    Number.isFinite(telemetry.cloudCoverPct)
      ? Math.max(0, Math.min(100, telemetry.cloudCoverPct))
      : 35;
  const aqi =
    telemetry.usAqi !== null &&
    telemetry.usAqi !== undefined &&
    Number.isFinite(telemetry.usAqi)
      ? Math.max(0, Math.min(400, telemetry.usAqi))
      : 40;

  const wispSpeedScale = Number((0.85 + (wind / 60) * 0.95).toFixed(3));
  const wispAlphaBoost = Number((0.95 + (cloud / 100) * 0.38).toFixed(3));
  const nebulaBoost = Number((0.94 + Math.min(0.28, (aqi / 250) * 0.28)).toFixed(3));
  const hazeTintMode: TelemetryBackdropModulation['hazeTintMode'] =
    aqi >= 120 ? 'particulate' : cloud >= 65 ? 'overcast' : 'clear';

  return {
    wispSpeedScale,
    wispAlphaBoost,
    nebulaBoost,
    hazeTintMode,
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * Deterministic 3-octave FBM noise returning bounded [0, 1] for procedural offscreen nebula clouds.
 */
export function sampleProceduralNebulaNoise(nx: number, ny: number, seed = 7): number {
  const sx = Number.isFinite(nx) ? nx : 0;
  const sy = Number.isFinite(ny) ? ny : 0;
  let amp = 0.56;
  let freq = 2.6;
  let total = 0;
  let norm = 0;
  for (let oct = 0; oct < 3; oct++) {
    total += valueNoise2D(sx * freq + oct * 3.1, sy * freq + oct * 1.7, seed + oct * 11) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return Number(Math.max(0, Math.min(1, total / Math.max(1e-6, norm))).toFixed(4));
}


