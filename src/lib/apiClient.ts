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
import { BENCHMARK_CORPUS, BENCHMARK_CORPUS_VERSION } from './benchmarkCorpus.ts';
import {
  evaluateBenchmarkAnswer,
  filterCorpusByPartitions,
  runDeterministicBaseline,
  summarizeProviderTrials,
} from './benchmarkEvaluator.ts';
import type {
  BenchmarkExperimentReport,
  BenchmarkPartition,
  BenchmarkProviderId,
  DatasetValidationResponse,
  EnvironmentBundle,
  GeoLocation,
  HistoricalResponse,
  IrysLongContextConfigStatus,
  MLAnalysisResponse,
  ProviderHealthRecord,
} from '../types/aethergrid.ts';

export interface BenchmarkStatusResponse {
  corpusVersion: string;
  caseCounts: { total: number; dev: number; val: number; test: number };
  geminiConfigured: boolean;
  irysStatus: IrysLongContextConfigStatus;
  latestReport: BenchmarkExperimentReport | null;
}

export interface HealthStatusResponse {
  status: string;
  service: string;
  timestamp: string;
  geminiConfigured: boolean;
  irysLongContextConfigured?: boolean;
  runtimeMode?: 'backend' | 'static-client';
  cache: { entries: number; ttlSeconds: number };
  providers: ProviderHealthRecord[];
}

export const STATIC_AI_UNAVAILABLE_MESSAGE =
  'This deployment is running in Static Client Mode (no Node.js Express backend detected). Live weather, AQI, 3D Earth, history, ML analytics, maps, and exports operate directly in your browser; Gemini AI Copilot and Multimodal Studios require running the full backend server (npm start) with GEMINI_API_KEY.';

let staticBackendUnavailable = false;

function isFileProtocol(): boolean {
  return typeof window !== 'undefined' && window.location?.protocol === 'file:';
}

export function isStaticFallbackActive(): boolean {
  return staticBackendUnavailable || isFileProtocol();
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
  if (isStaticFallbackActive()) return null;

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
    irysLongContextConfigured: false,
    runtimeMode: 'static-client',
    cache: getCacheStats(),
    providers: getProviderStatuses(),
  };
}

function buildOfflineIrysBlockedStatus(): IrysLongContextConfigStatus {
  return {
    configured: false,
    status: 'blocked_no_credentials',
    endpointConfigured: false,
    apiKeyConfigured: false,
    endpointHost: null,
    waitlistUrl: 'https://www.irys.ai/irys-api',
    pricingReference:
      'Irys Long-Context API pricing & endpoints are waitlist-gated (irys.ai/irys-api).',
    reason:
      'Running without Express backend credentials; Irys Long-Context API calls require server-side IRYS_API_ENDPOINT & IRYS_API_KEY.',
  };
}

function runClientOfflineBenchmark(
  partitions: BenchmarkPartition[] = ['dev', 'val', 'test']
): BenchmarkExperimentReport {
  const cases = filterCorpusByPartitions(BENCHMARK_CORPUS, partitions);
  const baseTrials = cases.map((tc) => {
    const res = runDeterministicBaseline(tc);
    return evaluateBenchmarkAnswer({
      testCase: tc,
      providerId: 'deterministic_baseline',
      providerLabel: 'Deterministic VERITAS Baseline',
      trialIndex: 1,
      executionStatus: 'executed',
      rawAnswer: res.answer,
      latencyMs: res.latencyMs,
    });
  });
  const irysStatus = buildOfflineIrysBlockedStatus();
  const irysTrials = cases.map((tc) =>
    evaluateBenchmarkAnswer({
      testCase: tc,
      providerId: 'irys_long_context',
      providerLabel: 'Irys Long-Context API (Waitlist)',
      trialIndex: 1,
      executionStatus: 'blocked_unconfigured',
      rawAnswer: '',
      latencyMs: 0,
      errorMessage: irysStatus.reason,
    })
  );
  return {
    schema: 'aethergrid.benchmark_report.v1',
    corpusVersion: BENCHMARK_CORPUS_VERSION,
    generatedAt: new Date().toISOString(),
    trialsPerCase: 1,
    partitionsIncluded: partitions,
    irysStatus,
    summaries: [
      summarizeProviderTrials({
        providerId: 'deterministic_baseline',
        providerLabel: 'Deterministic VERITAS Baseline',
        trials: baseTrials,
        statusNote: 'Executed deterministic rule & VERITAS baseline locally in browser.',
      }),
      summarizeProviderTrials({
        providerId: 'irys_long_context',
        providerLabel: 'Irys Long-Context API (Waitlist)',
        trials: irysTrials,
        statusNote: `BLOCKED (${irysStatus.status}): ${irysStatus.reason}`,
      }),
    ],
    trials: [...baseTrials, ...irysTrials],
    limitations: [
      'Static client fallback ran only deterministic VERITAS baseline; live Gemini & Irys APIs require running Express server (npm run dev / npm start).',
    ],
  };
}

export async function apiGetBenchmarkStatus(): Promise<BenchmarkStatusResponse> {
  const backend = await tryBackendJson<BenchmarkStatusResponse>('/api/benchmark/status');
  if (backend) return backend;
  return {
    corpusVersion: BENCHMARK_CORPUS_VERSION,
    caseCounts: {
      total: BENCHMARK_CORPUS.length,
      dev: BENCHMARK_CORPUS.filter((c) => c.partition === 'dev').length,
      val: BENCHMARK_CORPUS.filter((c) => c.partition === 'val').length,
      test: BENCHMARK_CORPUS.filter((c) => c.partition === 'test').length,
    },
    geminiConfigured: false,
    irysStatus: buildOfflineIrysBlockedStatus(),
    latestReport: runClientOfflineBenchmark(['dev', 'val', 'test']),
  };
}

export async function apiRunBenchmark(params: {
  partitions: BenchmarkPartition[];
  providers: BenchmarkProviderId[];
  trialsPerCase?: number;
  maxCases?: number;
}): Promise<BenchmarkExperimentReport> {
  const usesLlmOrIrys = params.providers.some((p) => p !== 'deterministic_baseline');
  if (!usesLlmOrIrys && isStaticFallbackActive()) {
    return runClientOfflineBenchmark(params.partitions);
  }
  const backend = await tryBackendJson<BenchmarkExperimentReport>('/api/benchmark/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (backend) return backend;
  if (usesLlmOrIrys) {
    throw new Error(STATIC_AI_UNAVAILABLE_MESSAGE);
  }
  return runClientOfflineBenchmark(params.partitions);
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
  if (isStaticFallbackActive()) {
    throw new Error(STATIC_AI_UNAVAILABLE_MESSAGE);
  }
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
