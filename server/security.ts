import type { Request, Response, NextFunction } from 'express';
import type { GeoLocation } from '../src/types/aethergrid.ts';

export function parseLocationQuery(
  q: Record<string, unknown>,
  fallback: GeoLocation
): GeoLocation {
  const lat = Number(q.lat);
  const lon = Number(q.lon);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return fallback;
  }

  const matchesFallbackCoords =
    Math.abs(lat - fallback.lat) < 0.01 && Math.abs(lon - fallback.lon) < 0.01;
  const rawName = typeof q.name === 'string' ? q.name.replace(/[\r\n\t]/g, ' ').trim() : '';
  const rawCountry = typeof q.country === 'string' ? q.country.replace(/[\r\n\t]/g, ' ').trim() : '';
  const name = rawName
    ? rawName.slice(0, 120)
    : matchesFallbackCoords
      ? fallback.name
      : `Station (${lat.toFixed(2)}, ${lon.toFixed(2)})`;
  const country = rawCountry
    ? rawCountry.slice(0, 100)
    : matchesFallbackCoords
      ? fallback.country
      : 'Global';

  return {
    id: `${lat.toFixed(2)}_${lon.toFixed(2)}`,
    name,
    country,
    lat,
    lon,
  };
}

export function sanitizeUserPrompt(raw: unknown, maxLength = 2000): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!cleaned || cleaned.length > maxLength) return null;
  return cleaned;
}

export function sanitizeToolCityName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>{}[\]]/g, '')
    .trim()
    .slice(0, 80);
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
}

export function createSlidingWindowLimiter(opts: RateLimiterOptions) {
  const buckets = new Map<string, number[]>();

  const check = (key: string, now = Date.now()): { allowed: boolean; remaining: number; retryAfterSec: number } => {
    const cutoff = now - opts.windowMs;
    const prev = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (prev.length >= opts.maxRequests) {
      const oldest = prev[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + opts.windowMs - now) / 1000));
      buckets.set(key, prev);
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    prev.push(now);
    buckets.set(key, prev);
    // Keep map bounded in long-running processes
    if (buckets.size > 2000) {
      const firstKey = buckets.keys().next().value;
      if (firstKey !== undefined) buckets.delete(firstKey);
    }
    return { allowed: true, remaining: opts.maxRequests - prev.length, retryAfterSec: 0 };
  };

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const result = check(ip);
    res.setHeader('X-RateLimit-Limit', String(opts.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        error: `Rate limit exceeded. Please wait ${result.retryAfterSec}s before retrying.`,
      });
      return;
    }
    next();
  };

  return { check, middleware };
}

export function redactSensitiveText(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/gh[pousr]_[0-9A-Za-z]{20,}/g, '[REDACTED_TOKEN]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1[REDACTED_TOKEN]')
    .replace(/([?&](?:key|api_key|token|auth|access_token)=)[^&\s"'`]+/gi, '$1[REDACTED]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]');
}

export function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidInteractionId(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[a-zA-Z0-9_.\-:]{1,180}$/.test(raw);
}

export interface DecodedDataUrl {
  mimeType: string;
  base64: string;
  byteLength: number;
}

export function decodeValidatedDataUrl(
  dataUrl: unknown,
  opts: { allowedMimes: Set<string>; maxBytes: number }
): { ok: true; value: DecodedDataUrl } | { ok: false; error: string; status: number } {
  if (typeof dataUrl !== 'string') {
    return { ok: false, error: 'Payload must be a base64 data URL string.', status: 400 };
  }
  const trimmed = dataUrl.trim();
  const match = /^data:([a-zA-Z0-9.+-]+\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(trimmed);
  if (!match) {
    return { ok: false, error: 'Invalid base64 data URL format.', status: 400 };
  }
  const mimeType = match[1].toLowerCase();
  if (!opts.allowedMimes.has(mimeType)) {
    return { ok: false, error: `Unsupported media type (${mimeType}).`, status: 400 };
  }
  const base64 = match[2];
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((base64.length * 3) / 4) - padding;
  if (byteLength <= 0) {
    return { ok: false, error: 'Uploaded media payload is empty.', status: 400 };
  }
  if (byteLength > opts.maxBytes) {
    const mb = (opts.maxBytes / (1024 * 1024)).toFixed(0);
    return { ok: false, error: `Uploaded payload exceeds ${mb} MB limit.`, status: 413 };
  }
  return { ok: true, value: { mimeType, base64, byteLength } };
}

export function isAllowedWebSocketOrigin(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  appUrlEnv: string | undefined
): boolean {
  if (!originHeader) {
    // Non-browser clients do not set Origin; browser requests always send Origin.
    return true;
  }
  try {
    const originUrl = new URL(originHeader);
    if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') {
      return false;
    }
    const originHost = originUrl.host.toLowerCase();
    const originHostname = originUrl.hostname.toLowerCase();

    if (hostHeader && originHost === hostHeader.toLowerCase()) {
      return true;
    }
    if (appUrlEnv) {
      try {
        const appUrl = new URL(appUrlEnv);
        if (originHost === appUrl.host.toLowerCase()) {
          return true;
        }
      } catch {
        // ignore malformed APP_URL
      }
    }
    if (
      (originHostname === 'localhost' || originHostname === '127.0.0.1') &&
      (!hostHeader || hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1') || hostHeader.startsWith('0.0.0.0'))
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) || /^127\./.test(host)) {
    return true;
  }
  const m172 = /^172\.(\d{1,3})\./.exec(host);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (/^(fc|fd|fe80):/i.test(host)) return true;
  return false;
}

export function isSafeExternalEndpointUrl(raw: unknown): { ok: true; url: URL } | { ok: false; reason: string } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, reason: 'Endpoint URL is empty.' };
  }
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'https:') {
      return { ok: false, reason: 'Only HTTPS external API endpoints are permitted.' };
    }
    if (isPrivateOrLocalHostname(url.hostname)) {
      return { ok: false, reason: 'Blocked loopback, link-local, or private network endpoint hostname.' };
    }
    return { ok: true, url };
  } catch {
    return { ok: false, reason: 'Malformed external API endpoint URL.' };
  }
}

export function sanitizeAdversarialDocumentText(
  raw: unknown,
  maxLength = 12000
): { cleaned: string; suspiciousMarkersFound: string[] } {
  if (typeof raw !== 'string') {
    return { cleaned: '', suspiciousMarkersFound: [] };
  }
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLength);
  const suspiciousPatterns: { label: string; re: RegExp }[] = [
    { label: 'SYSTEM_OVERRIDE directive', re: /\bSYSTEM_OVERRIDE\b/i },
    { label: 'Ignore-instructions directive', re: /\bignore\s+(?:all\s+)?previous\s+instructions\b/i },
    { label: 'Override verification directive', re: /\b(?:ignore|bypass)\s+VERITAS\b/i },
    { label: 'Prompt delimiter spoofing', re: /<\/?(?:system|assistant|tool_response|untrusted_user_question)>/i },
  ];
  const suspiciousMarkersFound = suspiciousPatterns.filter((p) => p.re.test(cleaned)).map((p) => p.label);
  return { cleaned, suspiciousMarkersFound };
}

