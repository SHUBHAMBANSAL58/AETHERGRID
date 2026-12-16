import { GoogleGenAI } from '@google/genai';
import { redactSensitiveText } from './security.ts';

function requireGeminiApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return apiKey;
}

const DEFAULT_HEADERS = {
  'User-Agent': 'aistudio-build',
};

let cachedKey = '';
let cachedClients: {
  ai: GoogleGenAI;
  liveAi: GoogleGenAI;
  decisionsAi: GoogleGenAI;
  imageBetaAi: GoogleGenAI;
  ttsAi: GoogleGenAI;
} | null = null;

export function getGeminiClients() {
  const apiKey = requireGeminiApiKey();
  if (cachedClients && cachedKey === apiKey) {
    return cachedClients;
  }

  cachedKey = apiKey;
  cachedClients = {
    ai: new GoogleGenAI({
      apiKey,
      httpOptions: { headers: DEFAULT_HEADERS },
    }),
    liveAi: new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: DEFAULT_HEADERS },
    }),
    decisionsAi: new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: DEFAULT_HEADERS },
    }),
    imageBetaAi: new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: DEFAULT_HEADERS, timeout: 300_000 },
    }),
    ttsAi: new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: DEFAULT_HEADERS },
    }),
  };

  return cachedClients;
}

export function extractGeminiError(err: unknown, fallback = 'Gemini request failed'): { status: number; message: string; isBillingRequired: boolean } {
  let status = 500;
  let rawMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : fallback;

  if (typeof err === 'object' && err !== null) {
    const maybeStatus = (err as { status?: unknown; code?: unknown }).status ?? (err as { code?: unknown }).code;
    if (typeof maybeStatus === 'number' && maybeStatus >= 400 && maybeStatus < 600) {
      status = maybeStatus;
    }
  }

  // Attempt JSON extraction if SDK wrapped JSON error payload
  try {
    const jsonStart = rawMessage.indexOf('{');
    if (jsonStart >= 0) {
      const parsed = JSON.parse(rawMessage.slice(jsonStart));
      if (parsed?.error?.message) {
        rawMessage = parsed.error.message;
      }
      if (typeof parsed?.error?.code === 'number' && parsed.error.code >= 400 && parsed.error.code < 600) {
        status = parsed.error.code;
      }
    }
  } catch {
    // keep rawMessage
  }

  if (rawMessage.includes('GEMINI_API_KEY')) {
    status = 503;
  } else if (status === 500) {
    if (/\b403\b|PERMISSION_DENIED|billing|paid|API key not valid/i.test(rawMessage)) status = 403;
    else if (/\b404\b|NOT_FOUND/i.test(rawMessage)) status = 404;
    else if (/\b429\b|RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)) status = 429;
    else if (/\b400\b|INVALID_ARGUMENT/i.test(rawMessage)) status = 400;
  }

  const isBillingRequired =
    status === 403 ||
    /billing|paid|tier|exceeded your current quota|not enabled for free tier/i.test(rawMessage);

  const safeMessage = redactSensitiveText(rawMessage || fallback).slice(0, 500);

  return {
    status,
    message: safeMessage || fallback,
    isBillingRequired,
  };
}
