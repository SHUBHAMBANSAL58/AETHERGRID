import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_CITIES,
  fetchEnvironmentBundle,
  fetchHistoricalWeather,
  fetchNasaPowerCrossValidation,
  getCacheStats,
  getProviderStatuses,
  runMLAnalysis,
  searchLocations,
} from './server/providers.ts';
import { runEnvironmentalCopilot } from './server/copilot.ts';
import { createAiStudioRouter } from './server/aiStudios.ts';
import { setupLiveWebSocket } from './server/liveWs.ts';
import { getIrysLongContextStatus } from './server/irysLongContext.ts';
import { readSavedBenchmarkReport, runBenchmarkExperiment } from './server/benchmarkRunner.ts';
import { BENCHMARK_CORPUS, BENCHMARK_CORPUS_VERSION } from './src/lib/benchmarkCorpus.ts';
import {
  createSlidingWindowLimiter,
  parseLocationQuery,
  redactSensitiveText,
  sanitizeUserPrompt,
} from './server/security.ts';
import type {
  BenchmarkPartition,
  BenchmarkProviderId,
  GeoLocation,
} from './src/types/aethergrid.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '40mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=(self)');
  next();
});
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use('/api/ai', createAiStudioRouter());

const copilotLimiter = createSlidingWindowLimiter({ windowMs: 60_000, maxRequests: 20 });
const analyticsLimiter = createSlidingWindowLimiter({ windowMs: 60_000, maxRequests: 45 });

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'AETHERGRID API',
    timestamp: new Date().toISOString(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    irysLongContextConfigured: getIrysLongContextStatus().configured,
    cache: getCacheStats(),
    providers: getProviderStatuses(),
  });
});

app.get('/api/benchmark/status', async (_req, res) => {
  try {
    const saved = await readSavedBenchmarkReport();
    res.json({
      corpusVersion: BENCHMARK_CORPUS_VERSION,
      caseCounts: {
        total: BENCHMARK_CORPUS.length,
        dev: BENCHMARK_CORPUS.filter((c) => c.partition === 'dev').length,
        val: BENCHMARK_CORPUS.filter((c) => c.partition === 'val').length,
        test: BENCHMARK_CORPUS.filter((c) => c.partition === 'test').length,
      },
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      irysStatus: getIrysLongContextStatus(),
      latestReport: saved,
    });
  } catch (error) {
    res.status(500).json({
      error: redactSensitiveText(error instanceof Error ? error.message : 'Failed to inspect benchmark status'),
    });
  }
});

const ALLOWED_PARTITIONS = new Set<BenchmarkPartition>(['dev', 'val', 'test']);
const ALLOWED_PROVIDERS = new Set<BenchmarkProviderId>([
  'gemini_4_hydrogen',
  'gemini_35_flash_lite',
  'irys_long_context',
  'deterministic_baseline',
]);

app.post('/api/benchmark/run', copilotLimiter.middleware, async (req, res) => {
  try {
    const rawPartitions = Array.isArray(req.body?.partitions) ? req.body.partitions : ['dev', 'val', 'test'];
    const partitions = rawPartitions.filter((p: unknown): p is BenchmarkPartition =>
      ALLOWED_PARTITIONS.has(p as BenchmarkPartition)
    );
    const rawProviders = Array.isArray(req.body?.providers)
      ? req.body.providers
      : ['deterministic_baseline', 'irys_long_context'];
    const providers = rawProviders.filter((p: unknown): p is BenchmarkProviderId =>
      ALLOWED_PROVIDERS.has(p as BenchmarkProviderId)
    );
    if (partitions.length === 0 || providers.length === 0) {
      return res.status(400).json({ error: 'Specify at least one valid partition and provider.' });
    }

    const usesGemini = providers.some((p: BenchmarkProviderId) => p.startsWith('gemini_'));
    if (usesGemini && !process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server; cannot execute live Gemini benchmark trials.',
      });
    }

    const rawTrials = Number(req.body?.trialsPerCase);
    const trialsPerCase = Number.isFinite(rawTrials) ? Math.min(2, Math.max(1, Math.round(rawTrials))) : 1;
    const rawMaxCases = Number(req.body?.maxCases);
    const maxCases = Number.isFinite(rawMaxCases) && rawMaxCases > 0 ? Math.min(12, Math.round(rawMaxCases)) : undefined;

    const report = await runBenchmarkExperiment({
      partitions,
      providers,
      trialsPerCase,
      maxCases,
      persistToDisk: false,
    });
    res.json(report);
  } catch (error) {
    res.status(500).json({
      error: redactSensitiveText(error instanceof Error ? error.message : 'Benchmark execution failed'),
    });
  }
});

app.get('/api/providers/status', (_req, res) => {
  res.json({
    timestamp: new Date().toISOString(),
    cache: getCacheStats(),
    providers: getProviderStatuses(),
  });
});

app.get('/api/geocode', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const data = await searchLocations(q);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: redactSensitiveText(error instanceof Error ? error.message : 'Location search failed') });
  }
});

app.get('/api/cities/presets', (_req, res) => {
  res.json({
    count: DEFAULT_CITIES.length,
    cities: DEFAULT_CITIES,
  });
});

app.get('/api/research/datasets', analyticsLimiter.middleware, async (req, res) => {
  try {
    const location = parseLocationQuery(req.query as Record<string, unknown>, DEFAULT_CITIES[0]);
    const validation = await fetchNasaPowerCrossValidation(location);
    res.json(validation);
  } catch (error) {
    res.status(500).json({ error: redactSensitiveText(error instanceof Error ? error.message : 'Research dataset check failed') });
  }
});

app.get('/api/environment/bundle', async (req, res) => {
  try {
    const location = parseLocationQuery(req.query as Record<string, unknown>, DEFAULT_CITIES[0]);
    const bundle = await fetchEnvironmentBundle(location);
    res.json(bundle);
  } catch (error) {
    res.status(500).json({ error: redactSensitiveText(error instanceof Error ? error.message : 'Failed to fetch environment bundle') });
  }
});

app.get('/api/history', async (req, res) => {
  try {
    const location = parseLocationQuery(req.query as Record<string, unknown>, DEFAULT_CITIES[0]);
    const endDefault = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
    const startDefault = new Date(Date.now() - 32 * 86400_000).toISOString().slice(0, 10);
    const start = typeof req.query.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.start) ? req.query.start : startDefault;
    const end = typeof req.query.end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.end) ? req.query.end : endDefault;
    const startMs = Date.parse(`${start}T00:00:00Z`);
    const endMs = Date.parse(`${end}T00:00:00Z`);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs || (endMs - startMs) > 366 * 86400_000) {
      return res.status(400).json({ error: 'Invalid historical date range (start must be <= end and span <= 366 days).' });
    }
    const hist = await fetchHistoricalWeather(location, start, end);
    res.json(hist);
  } catch (error) {
    res.status(500).json({ error: redactSensitiveText(error instanceof Error ? error.message : 'Failed to fetch historical weather') });
  }
});

app.post('/api/compare', analyticsLimiter.middleware, async (req, res) => {
  try {
    const cities = Array.isArray(req.body?.cities) ? req.body.cities.slice(0, 6) : DEFAULT_CITIES.slice(0, 4);
    const parsed: GeoLocation[] = cities.map((c: Record<string, unknown>, idx: number) =>
      parseLocationQuery(c, DEFAULT_CITIES[idx % DEFAULT_CITIES.length])
    );
    const bundles = await Promise.all(parsed.map((loc) => fetchEnvironmentBundle(loc)));
    res.json({
      generatedAt: new Date().toISOString(),
      bundles,
    });
  } catch (error) {
    res.status(500).json({ error: redactSensitiveText(error instanceof Error ? error.message : 'Comparison failed') });
  }
});

app.post('/api/ml/analyze', analyticsLimiter.middleware, async (req, res) => {
  try {
    const location = parseLocationQuery((req.body?.location ?? {}) as Record<string, unknown>, DEFAULT_CITIES[0]);
    const rawDays = Number(req.body?.windowDays);
    const windowDays = !Number.isNaN(rawDays) && rawDays >= 14 && rawDays <= 365 ? Math.round(rawDays) : 60;
    const analysis = await runMLAnalysis(location, windowDays);
    res.json(analysis);
  } catch (error) {
    res.status(500).json({ error: redactSensitiveText(error instanceof Error ? error.message : 'ML analysis failed') });
  }
});

app.post('/api/copilot/chat', copilotLimiter.middleware, async (req, res) => {
  try {
    const question = sanitizeUserPrompt(req.body?.question, 2000);
    if (!question) {
      return res.status(400).json({ error: 'Question must be between 1 and 2000 characters.' });
    }
    const location = parseLocationQuery((req.body?.location ?? {}) as Record<string, unknown>, DEFAULT_CITIES[0]);
    const rawHistory = Array.isArray(req.body?.history)
      ? (req.body.history as unknown[])
          .filter(
            (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
              typeof m === 'object' &&
              m !== null &&
              ((m as { role?: string }).role === 'user' || (m as { role?: string }).role === 'assistant') &&
              typeof (m as { content?: unknown }).content === 'string'
          )
          .slice(-8)
      : [];
    const history = rawHistory
      .map((m) => ({
        role: m.role,
        content: sanitizeUserPrompt(m.content, 800) ?? '',
      }))
      .filter((m) => m.content.length > 0);

    const activeContext = sanitizeUserPrompt(req.body?.activeContext, 80) || undefined;
    const model = typeof req.body?.model === 'string' ? req.body.model : undefined;
    const systemRole = sanitizeUserPrompt(req.body?.systemRole, 400) || undefined;
    const groundingMode =
      req.body?.groundingMode === 'google-search' || req.body?.groundingMode === 'google-maps'
        ? req.body.groundingMode
        : 'station-tools';
    const reply = await runEnvironmentalCopilot({
      question,
      location,
      history,
      activeContext,
      model,
      systemRole,
      groundingMode,
    });
    res.json(reply);
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : 'Copilot request failed';
    const message = redactSensitiveText(rawMsg).slice(0, 400) || 'Copilot request failed';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const errObj = typeof err === 'object' && err !== null ? (err as { type?: string; status?: number; message?: string }) : {};
  if (errObj.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }
  if (errObj.type === 'entity.too.large' || errObj.status === 413) {
    res.status(413).json({ error: 'Request payload exceeds server limit.' });
    return;
  }
  const status = typeof errObj.status === 'number' && errObj.status >= 400 && errObj.status < 600 ? errObj.status : 500;
  res.status(status).json({ error: status >= 500 ? 'Internal server error.' : redactSensitiveText(errObj.message || 'Bad request.') });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  setupLiveWebSocket(server);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AETHERGRID server listening on http://0.0.0.0:${PORT} (distExists=${fs.existsSync(path.resolve(__dirname, 'dist'))})`);
  });
}

startServer();
