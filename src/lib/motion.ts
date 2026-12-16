import type {
  ExperienceMode,
  GraphicsQuality,
  MotionProfilePreference,
} from '../types/aethergrid';
import { normalizeGraphicsQuality } from './analytics';

export const AG_EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const AG_EASE_SNAPPY: [number, number, number, number] = [0.2, 0, 0, 1];

export const AG_DURATIONS = {
  instant: 0.1,
  fast: 0.15,
  standard: 0.22,
  slow: 0.32,
} as const;

export interface MotionProfile {
  intensity: 'reduced' | 'standard' | 'cinematic';
  durationMultiplier: number;
  enableParallax: boolean;
  enableSpringNav: boolean;
}

export function resolveMotionProfile(
  graphicsQuality?: GraphicsQuality,
  prefersReducedMotion = false,
  experienceMode?: ExperienceMode,
  motionPreference?: MotionProfilePreference
): MotionProfile {
  const quality = normalizeGraphicsQuality(graphicsQuality);
  if (
    prefersReducedMotion ||
    quality === 'eco' ||
    experienceMode === 'focus' ||
    motionPreference === 'calm'
  ) {
    return {
      intensity: 'reduced',
      durationMultiplier: 0.05,
      enableParallax: false,
      enableSpringNav: false,
    };
  }
  if (motionPreference === 'standard') {
    return {
      intensity: 'standard',
      durationMultiplier: 1,
      enableParallax: true,
      enableSpringNav: true,
    };
  }
  if (
    (motionPreference === 'cinematic' || quality === 'ultra' || quality === 'high') &&
    experienceMode !== 'research' &&
    experienceMode !== 'presentation'
  ) {
    return {
      intensity: 'cinematic',
      durationMultiplier: 1.08,
      enableParallax: true,
      enableSpringNav: true,
    };
  }
  return {
    intensity: 'standard',
    durationMultiplier: 1,
    enableParallax: true,
    enableSpringNav: true,
  };
}

export function getMotionDuration(
  tier: keyof typeof AG_DURATIONS,
  graphicsQuality?: GraphicsQuality,
  motionPreference?: MotionProfilePreference
): number {
  const profile = resolveMotionProfile(graphicsQuality, false, undefined, motionPreference);
  if (profile.intensity === 'reduced') {
    return 0.01;
  }
  return Number((AG_DURATIONS[tier] * profile.durationMultiplier).toFixed(3));
}

export function getEnterTransition(
  tier: keyof typeof AG_DURATIONS = 'standard',
  graphicsQuality?: GraphicsQuality,
  motionPreference?: MotionProfilePreference
) {
  const profile = resolveMotionProfile(graphicsQuality, false, undefined, motionPreference);
  const isReduced = profile.intensity === 'reduced';
  return {
    initial: isReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: profile.intensity === 'cinematic' ? 10 : 7 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: getMotionDuration(tier, graphicsQuality, motionPreference),
      ease: AG_EASE_SETTLE,
    },
  };
}

export function getNavPillTransition(
  graphicsQuality?: GraphicsQuality,
  motionPreference?: MotionProfilePreference
) {
  const profile = resolveMotionProfile(graphicsQuality, false, undefined, motionPreference);
  if (!profile.enableSpringNav) {
    return { duration: 0.01 };
  }
  return {
    type: 'spring' as const,
    stiffness: profile.intensity === 'cinematic' ? 400 : 440,
    damping: profile.intensity === 'cinematic' ? 32 : 36,
  };
}

export function getStaggerContainerVariants(
  graphicsQuality?: GraphicsQuality,
  motionPreference?: MotionProfilePreference,
  staggerSec = 0.045
) {
  const profile = resolveMotionProfile(graphicsQuality, false, undefined, motionPreference);
  if (profile.intensity === 'reduced') {
    return {
      initial: { opacity: 1 },
      animate: { opacity: 1, transition: { duration: 0.01 } },
    };
  }
  return {
    initial: { opacity: 0 },
    animate: {
      opacity: 1,
      transition: {
        staggerChildren: staggerSec * profile.durationMultiplier,
        delayChildren: 0.02,
      },
    },
  };
}

export function getStaggerItemVariants(
  graphicsQuality?: GraphicsQuality,
  motionPreference?: MotionProfilePreference
) {
  const profile = resolveMotionProfile(graphicsQuality, false, undefined, motionPreference);
  if (profile.intensity === 'reduced') {
    return {
      initial: { opacity: 1, y: 0 },
      animate: { opacity: 1, y: 0, transition: { duration: 0.01 } },
    };
  }
  return {
    initial: { opacity: 0, y: profile.intensity === 'cinematic' ? 10 : 6 },
    animate: {
      opacity: 1,
      y: 0,
      transition: {
        duration: getMotionDuration('standard', graphicsQuality, motionPreference),
        ease: AG_EASE_SETTLE,
      },
    },
  };
}

