import {
  DEFAULT_CITIES,
  fetchEnvironmentBundle,
  fetchHistoricalWeather,
  fetchNasaPowerCrossValidation,
  getCacheStats,
  getProviderStatuses,
  runMLAnalysis,
  searchLocations,
} from './providersCore.ts';
import type {
  DatasetValidationResponse,
  EnvironmentBundle,
  GeoLocation,
  HistoricalResponse,
  MLAnalysisResponse,
  ProviderHealthRecord,
} from '../types/aethergrid.ts';

export interface HealthStatusResponse {
  status: string;
  service: string;
  timestamp: string;
  geminiConfigured: boolean;
  runtimeMode?: 'backend' | 'static-client';
  cache: { entries: number; ttlSeconds: number };
  providers: ProviderHealthRecord[];
}

const STATIC_AI_UNAVAILABLE_MESSAGE =
  'This deployment is running in Static Client Mode (no Node.js Express backend detected). Live weather, AQI, 3D Earth, history, ML analytics, maps, and exports operate directly in your browser; Gemini AI Copilot and Multimodal Studios require running the full backend server (npm start) with GEMINI_API_KEY.';

let staticBackendUnavailable = false;

export function isStaticFallbackActive(): boolean {
  return staticBackendUnavailable;
}

export function resetBackendDetection(): void {
  staticBackendUnavailable = false;
}

function isAbortError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError');
}

function isJsonContentType(res: Response): boolean {
  const ct = res.headers?.get?.('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

async function tryBackendJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  if (staticBackendUnavailable) return null;

  const res = await fetch(url, init);
  const contentTypeJson = isJsonContentType(res);

  if (res.status === 404 || res.status === 405 || !contentTypeJson) {
    staticBackendUnavailable = true;
    return null;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export async function apiGetEnvironmentBundle(
  loc: GeoLocation,
  signal?: AbortSignal
): Promise<EnvironmentBundle> {
  const url = `/api/environment/bundle?lat=${loc.lat}&lon=${loc.lon}&name=${encodeURIComponent(loc.name)}&country=${encodeURIComponent(loc.country)}`;
  const backend = await tryBackendJson<EnvironmentBundle>(url, { signal });
  if (backend) return backend;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return fetchEnvironmentBundle(loc);
}

export async function apiGetHistory(
  loc: GeoLocation,
  startDate: string,
  endDate: string,
  signal?: AbortSignal
): Promise<HistoricalResponse> {
  const url = `/api/history?lat=${loc.lat}&lon=${loc.lon}&name=${encodeURIComponent(loc.name)}&country=${encodeURIComponent(loc.country)}&start=${encodeURIComponent(startDate)}&end=${encodeURIComponent(endDate)}`;
  const backend = await tryBackendJson<HistoricalResponse>(url, { signal });
  if (backend) return backend;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return fetchHistoricalWeather(loc, startDate, endDate);
}

export async function apiCompareCities(
  cities: GeoLocation[],
  signal?: AbortSignal
): Promise<{ generatedAt: string; bundles: EnvironmentBundle[] }> {
  const backend = await tryBackendJson<{ generatedAt: string; bundles: EnvironmentBundle[] }>('/api/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ cities }),
  });
  if (backend) return backend;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const limited = (cities.length ? cities : DEFAULT_CITIES.slice(0, 4)).slice(0, 6);
  const bundles = await Promise.all(limited.map((c) => fetchEnvironmentBundle(c)));
  return {
    generatedAt: new Date().toISOString(),
    bundles,
  };
}

export async function apiSearchLocations(
  query: string,
  signal?: AbortSignal
): Promise<{ results: GeoLocation[]; source: string }> {
  const url = `/api/geocode?q=${encodeURIComponent(query.trim())}`;
  try {
    const backend = await tryBackendJson<{ results: GeoLocation[]; source: string }>(url, { signal });
    if (backend) return backend;
  } catch (err) {
    if (isAbortError(err)) throw err;
  }
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return searchLocations(query);
}

export async function apiRunMlAnalysis(
  location: GeoLocation,
  windowDays: number,
  signal?: AbortSignal
): Promise<MLAnalysisResponse> {
  const backend = await tryBackendJson<MLAnalysisResponse>('/api/ml/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ location, windowDays }),
  });
  if (backend) return backend;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return runMLAnalysis(location, windowDays);
}

export async function apiGetResearchDatasets(
  loc: GeoLocation,
  signal?: AbortSignal
): Promise<DatasetValidationResponse> {
  const url = `/api/research/datasets?lat=${loc.lat}&lon=${loc.lon}&name=${encodeURIComponent(loc.name)}&country=${encodeURIComponent(loc.country)}`;
  const backend = await tryBackendJson<DatasetValidationResponse>(url, { signal });
  if (backend) return backend;
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return fetchNasaPowerCrossValidation(loc);
}

export async function apiGetHealth(forceProbe = false): Promise<HealthStatusResponse> {
  if (forceProbe) resetBackendDetection();
  const backend = await tryBackendJson<HealthStatusResponse>('/api/health');
  if (backend) {
    return {
      ...backend,
      runtimeMode: 'backend',
    };
  }
  return {
    status: 'ok',
    service: 'AETHERGRID Static Client Mode (Direct Open-Meteo & NASA POWER)',
    timestamp: new Date().toISOString(),
    geminiConfigured: false,
    runtimeMode: 'static-client',
    cache: getCacheStats(),
    providers: getProviderStatuses(),
  };
}

export async function apiTestLiveEndpoint(url: string, location: GeoLocation): Promise<unknown> {
  if (url.startsWith('/api/environment/bundle')) {
    return apiGetEnvironmentBundle(location);
  }
  if (url.startsWith('/api/history')) {
    const parsed = new URL(url, 'http://localhost');
    const end = parsed.searchParams.get('end') || new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
    const start = parsed.searchParams.get('start') || new Date(Date.now() - 16 * 86400_000).toISOString().slice(0, 10);
    return apiGetHistory(location, start, end);
  }
  if (url.startsWith('/api/research/datasets')) {
    return apiGetResearchDatasets(location);
  }
  if (url.startsWith('/api/providers/status') || url.startsWith('/api/health')) {
    return apiGetHealth();
  }
  const backend = await tryBackendJson<unknown>(url);
  if (backend !== null) return backend;
  throw new Error(STATIC_AI_UNAVAILABLE_MESSAGE);
}

export async function apiCallAiEndpoint<T>(
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, init);
  const contentTypeJson = isJsonContentType(res);
  if (res.status === 404 || res.status === 405 || !contentTypeJson) {
    staticBackendUnavailable = true;
    throw new Error(STATIC_AI_UNAVAILABLE_MESSAGE);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}
