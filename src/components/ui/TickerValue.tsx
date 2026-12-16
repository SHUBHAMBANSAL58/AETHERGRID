import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  computeTickerDurationMs,
  formatTickerFrame,
  interpolateTickerNumber,
  parseTickerParts,
} from '../../lib/ticker';

/**
 * Smoothly animates single-scalar telemetry numbers via requestAnimationFrame
 * whenever telemetry updates, while preserving ranges, placeholders ("—"),
 * exact decimal precision, and reduced-motion preferences.
 */
export function TickerValue({
  value,
  className = '',
}: {
  value: string;
  className?: string;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [displayText, setDisplayText] = useState(value);
  const [isTicking, setIsTicking] = useState(false);

  const currentNumRef = useRef<number | null>(parseTickerParts(value)?.value ?? null);
  const prevRawRef = useRef<string>(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (value === prevRawRef.current) {
      setDisplayText(value);
      setIsTicking(false);
      return;
    }
    prevRawRef.current = value;

    const target = parseTickerParts(value);
    const fromNum = currentNumRef.current;

    if (!target || fromNum === null) {
      currentNumRef.current = target ? target.value : null;
      setDisplayText(value);
      setIsTicking(false);
      return;
    }

    const durationMs = computeTickerDurationMs(fromNum, target.value, prefersReducedMotion);
    if (durationMs <= 0) {
      currentNumRef.current = target.value;
      setDisplayText(value);
      setIsTicking(false);
      return;
    }

    const startTime = performance.now();
    setIsTicking(true);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, Math.max(0, elapsed / durationMs));
      if (progress >= 1) {
        currentNumRef.current = target.value;
        setDisplayText(value);
        setIsTicking(false);
        rafRef.current = null;
        return;
      }

      currentNumRef.current = interpolateTickerNumber(
        fromNum,
        target.value,
        progress,
        target.decimals
      );
      setDisplayText(formatTickerFrame(fromNum, target, progress));
      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [value, prefersReducedMotion]);

  return (
    <span
      data-testid="ticker-value"
      data-ticking={isTicking ? 'true' : 'false'}
      className={`tabular-nums inline-block transition-opacity duration-200 ${className}`}
    >
      {displayText}
    </span>
  );
}
