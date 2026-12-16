export interface ParsedTickerParts {
  prefix: string;
  value: number;
  decimals: number;
  suffix: string;
}

const SINGLE_SCALAR_RE = /^([^\d+-]*?)([+-]?\d+(?:\.\d+)?)([^\d]*?(?:\/\d+)?)$/;

/**
 * Extracts a single animatable scalar number from a formatted metric string
 * (e.g. "19.3°C", "155", "10.0 km/h", "37/100", "65%").
 * Returns null for non-numeric strings ("—"), dates, or multi-number ranges ("11.4°C – 26.2°C").
 */
export function parseTickerParts(raw: string): ParsedTickerParts | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const match = SINGLE_SCALAR_RE.exec(trimmed);
  if (!match) return null;

  const [, prefix, numToken, suffix] = match;
  const value = Number(numToken);
  if (!Number.isFinite(value)) return null;

  const dotIdx = numToken.indexOf('.');
  const decimals = dotIdx >= 0 ? numToken.length - dotIdx - 1 : 0;

  return {
    prefix,
    value,
    decimals,
    suffix,
  };
}

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export function interpolateTickerNumber(
  from: number,
  to: number,
  progress: number,
  decimals: number
): number {
  const eased = easeOutCubic(progress);
  const raw = from + (to - from) * eased;
  const epsilon = 0.5 * Math.pow(10, -Math.max(0, decimals));
  return Math.abs(raw) < epsilon ? 0 : raw;
}

export function formatTickerFrame(
  from: number,
  target: ParsedTickerParts,
  progress: number
): string {
  const clamped = Math.max(0, Math.min(1, progress));
  const num =
    clamped >= 1
      ? target.value
      : interpolateTickerNumber(from, target.value, clamped, target.decimals);
  return `${target.prefix}${num.toFixed(target.decimals)}${target.suffix}`;
}

export function computeTickerDurationMs(
  from: number,
  to: number,
  reducedMotion: boolean
): number {
  if (reducedMotion || !Number.isFinite(from) || !Number.isFinite(to)) return 0;
  const delta = Math.abs(to - from);
  if (delta < 1e-6) return 0;
  return Math.round(Math.min(520, Math.max(280, 260 + Math.log10(delta + 1) * 140)));
}
