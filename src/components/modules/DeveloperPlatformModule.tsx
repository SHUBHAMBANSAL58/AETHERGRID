import React, { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Cpu,
  Layers,
  Play,
  Sparkles,
  Terminal,
} from 'lucide-react';
import type { GeoLocation, ModuleId } from '../../types/aethergrid';
import { apiTestLiveEndpoint } from '../../lib/apiClient';
import { AttributionLine, Panel, SectionHeader } from '../ui/Primitives';

interface EndpointDoc {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  summary: string;
  queryOrBody: string;
  responseShape: string;
  canLiveTest: boolean;
  buildLiveUrl?: (loc: GeoLocation) => string;
  buildCurl: (loc: GeoLocation) => string;
  buildTs: (loc: GeoLocation) => string;
}

function getApiOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://your-aethergrid-host';
}

const ENDPOINTS: EndpointDoc[] = [
  {
    id: 'bundle',
    method: 'GET',
    path: '/api/environment/bundle',
    summary: 'Unified live surface weather, US EPA AQI, 48h forecast grids, 7-day outlook, and 5-dimension risk scoring.',
    queryOrBody: '?lat=<number>&lon=<number>&name=<string>&country=<string>',
    responseShape: '{ location, fetchedAt, dataFreshnessMinutes, isFallback, current, hourly, daily, airQuality, risk, sources }',
    canLiveTest: true,
    buildLiveUrl: (loc) =>
      `/api/environment/bundle?lat=${loc.lat}&lon=${loc.lon}&name=${encodeURIComponent(loc.name)}&country=${encodeURIComponent(loc.country)}`,
    buildCurl: (loc) =>
      `curl -s "${getApiOrigin()}/api/environment/bundle?lat=${loc.lat.toFixed(4)}&lon=${loc.lon.toFixed(4)}&name=${encodeURIComponent(loc.name)}"`,
    buildTs: (loc) =>
      `const res = await fetch(\`/api/environment/bundle?lat=${loc.lat.toFixed(4)}&lon=${loc.lon.toFixed(4)}&name=${encodeURIComponent(loc.name)}\`);\nconst bundle = await res.json();`,
  },
  {
    id: 'history',
    method: 'GET',
    path: '/api/history',
    summary: 'ERA5 reanalysis historical daily meteorology across user-selected date windows.',
    queryOrBody: '?lat=<number>&lon=<number>&start=<YYYY-MM-DD>&end=<YYYY-MM-DD>&name=<string>',
    responseShape: '{ location, startDate, endDate, source, temporalNote, days[], summary }',
    canLiveTest: true,
    buildLiveUrl: (loc) => {
      const end = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
      const start = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
      return `/api/history?lat=${loc.lat}&lon=${loc.lon}&start=${start}&end=${end}&name=${encodeURIComponent(loc.name)}`;
    },
    buildCurl: (loc) =>
      `curl -s "${getApiOrigin()}/api/history?lat=${loc.lat.toFixed(4)}&lon=${loc.lon.toFixed(4)}&start=2026-01-01&end=2026-01-14"`,
    buildTs: (loc) =>
      `const res = await fetch(\`/api/history?lat=${loc.lat.toFixed(4)}&lon=${loc.lon.toFixed(4)}&start=\${start}&end=\${end}\`);\nconst history = await res.json();`,
  },
  {
    id: 'research',
    method: 'GET',
    path: '/api/research/datasets',
    summary: 'Multi-provider NASA POWER satellite irradiance & T2M cross-validation against ERA5 reanalysis.',
    queryOrBody: '?lat=<number>&lon=<number>&name=<string>&country=<string>',
    responseShape: '{ location, generatedAt, nasaPower: { status, meanSolarIrradianceKwhM2, meanTemp2mC, sampleCount }, openMeteoComparison }',
    canLiveTest: true,
    buildLiveUrl: (loc) =>
      `/api/research/datasets?lat=${loc.lat}&lon=${loc.lon}&name=${encodeURIComponent(loc.name)}&country=${encodeURIComponent(loc.country)}`,
    buildCurl: (loc) =>
      `curl -s "${getApiOrigin()}/api/research/datasets?lat=${loc.lat.toFixed(4)}&lon=${loc.lon.toFixed(4)}"`,
    buildTs: (loc) =>
      `const res = await fetch(\`/api/research/datasets?lat=${loc.lat.toFixed(4)}&lon=${loc.lon.toFixed(4)}\`);\nconst validation = await res.json();`,
  },
  {
    id: 'compare',
    method: 'POST',
    path: '/api/compare',
    summary: 'Batch telemetry comparison across up to 6 global stations in parallel.',
    queryOrBody: '{ cities: [{ name, country, lat, lon }] }',
    responseShape: '{ generatedAt, bundles: EnvironmentBundle[] }',
    canLiveTest: false,
    buildCurl: (loc) =>
      `curl -X POST ${getApiOrigin()}/api/compare -H "Content-Type: application/json" -d '{"cities":[{"name":"${loc.name}","country":"${loc.country}","lat":${loc.lat},"lon":${loc.lon}}]}'`,
    buildTs: (loc) =>
      `const res = await fetch('/api/compare', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify({ cities: [{ name: '${loc.name}', country: '${loc.country}', lat: ${loc.lat}, lon: ${loc.lon} }] }),\n});`,
  },
  {
    id: 'ml',
    method: 'POST',
    path: '/api/ml/analyze',
    summary: 'Statistical anomaly Z-score detection, OLS linear trend regression, Pearson correlations, and forecast error evaluation.',
    queryOrBody: '{ location: GeoLocation, windowDays?: number }',
    responseShape: '{ location, generatedAt, windowDays, modelVersions, anomalies[], trend, correlations[], forecastEval, limitations[] }',
    canLiveTest: false,
    buildCurl: (loc) =>
      `curl -X POST ${getApiOrigin()}/api/ml/analyze -H "Content-Type: application/json" -d '{"location":{"name":"${loc.name}","country":"${loc.country}","lat":${loc.lat},"lon":${loc.lon}},"windowDays":30}'`,
    buildTs: (loc) =>
      `const res = await fetch('/api/ml/analyze', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify({ location: { name: '${loc.name}', country: '${loc.country}', lat: ${loc.lat}, lon: ${loc.lon} }, windowDays: 30 }),\n});`,
  },
  {
    id: 'copilot',
    method: 'POST',
    path: '/api/copilot/chat',
    summary: '19-agent NEXUS multi-agent orchestrator with VERITAS numerical grounding audit.',
    queryOrBody: '{ question: string, location: GeoLocation, history?: ChatMsg[], activeContext?: string, groundingMode?: string, model?: string }',
    responseShape: '{ answer, model, toolsUsed[], sources[], agentSteps[], agentsInvoked[], veritasAudit, latencyMs }',
    canLiveTest: false,
    buildCurl: (loc) =>
      `curl -X POST ${getApiOrigin()}/api/copilot/chat -H "Content-Type: application/json" -d '{"question":"Summarize hazard drivers","location":{"name":"${loc.name}","country":"${loc.country}","lat":${loc.lat},"lon":${loc.lon}}}'`,
    buildTs: (loc) =>
      `const res = await fetch('/api/copilot/chat', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify({ question: 'Summarize hazard drivers', location }),\n});`,
  },
  {
    id: 'providers',
    method: 'GET',
    path: '/api/providers/status',
    summary: 'Live adapter telemetry, latency metrics, cache hit/miss ratios, and upstream availability.',
    queryOrBody: 'No query parameters required',
    responseShape: '{ checkedAt, providers: ProviderHealthRecord[] }',
    canLiveTest: true,
    buildLiveUrl: () => '/api/providers/status',
    buildCurl: () => `curl -s "${getApiOrigin()}/api/providers/status"`,
    buildTs: () => `const res = await fetch('/api/providers/status');\nconst status = await res.json();`,
  },
];

const OWNERSHIP_EXERCISES = [
  {
    title: '1. Calibrate Risk Weights & Explainability Formula',
    file: 'src/lib/analytics.ts & server/providers.ts',
    task: 'Inspect and adjust thermal, precipitation, wind, and US EPA AQI sub-index curves while preserving null-safe missing-field handling.',
  },
  {
    title: '2. Extend Context Graph Compatibility Guards',
    file: 'src/lib/contextGraph.ts',
    task: 'Add new lineage relationships or cross-dataset compatibility rules and verify with node:test in src/lib/contextGraph.test.ts.',
  },
  {
    title: '3. Customize Planet Surface & Solar Terminator GLSL Shaders',
    file: 'src/components/globe/PlanetSurfaceShader.ts',
    task: 'Tune twilight scattering, specular ocean roughness, and emissive night-city lighting masks.',
  },
  {
    title: '4. Add Custom Tropospheric Wind / Front Overlay Geometry',
    file: 'src/components/globe/OrbitalSystem.ts & src/lib/globeOverlays.ts',
    task: 'Adjust wind-field advection streamlines, synoptic pressure fronts, and particulate cloud density scaling.',
  },
  {
    title: '5. Modify 6-Engine Atmospheric Backdrop Presets',
    file: 'src/components/backgrounds/cosmicEngine.ts',
    task: 'Tune star counts, aurora curtain harmonics, and GPU tier scaling across Eco, Balanced, High, and Ultra.',
  },
  {
    title: '6. Register a Specialist Agent in the 19-Agent NEXUS Roster',
    file: 'src/lib/agentRegistry.ts & server/copilot.ts',
    task: 'Add domain keyword triggers in classifyAgentTeam and register matching agent routing metadata.',
  },
  {
    title: '7. Author a Custom Statistical ML Diagnostic',
    file: 'src/lib/analytics.ts & server/providers.ts',
    task: 'Extend OLS trend, Z-score anomaly windows, or Pearson correlation pairs with explicit sample-count limits.',
  },
  {
    title: '8. Extend Executive PDF & CSV Report Sections',
    file: 'src/lib/pdfExporter.ts & src/lib/exporters.ts',
    task: 'Add derived analytics tables or provenance footnotes to exported multi-page canvas PDFs and CSV dossiers.',
  },
  {
    title: '9. Tune Spatial Web Audio Feedback Synthesis',
    file: 'src/lib/sound.ts',
    task: 'Customize stereo panning and gentle harmonic chimes triggered by telemetry switches and threshold alerts.',
  },
  {
    title: '10. Configure Firebase Cloud Sync & Rules',
    file: 'src/lib/firebase.ts & firestore.rules',
    task: 'Inspect per-user saved locations, alert rules, ML logs, and preference synchronization scopes.',
  },
  {
    title: '11. Add Command Palette Intents & Keyboard Shortcuts',
    file: 'src/components/shell/CommandPalette.tsx & src/components/shell/AppShell.tsx',
    task: 'Bind natural-language query intents to observatory modules and live station jump actions.',
  },
  {
    title: '12. Verify Pure Logic & End-to-End Browser Regression Suite',
    file: 'npm test & Playwright verification',
    task: 'Run unit tests via node:test, lint:rules, TypeScript build, and headless Chromium layout checks.',
  },
];

export function DeveloperPlatformModule({
  currentLocation,
  onNavigate,
}: {
  currentLocation: GeoLocation;
  onNavigate: (m: ModuleId) => void;
}) {
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>('bundle');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [liveResponse, setLiveResponse] = useState<string | null>(null);
  const [testingEndpoint, setTestingEndpoint] = useState(false);

  const selected = ENDPOINTS.find((e) => e.id === selectedEndpointId) ?? ENDPOINTS[0];

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleRunLive = async () => {
    if (!selected.canLiveTest || !selected.buildLiveUrl) return;
    setTestingEndpoint(true);
    setLiveResponse(null);
    try {
      const url = selected.buildLiveUrl(currentLocation);
      const parsed = await apiTestLiveEndpoint(url, currentLocation);
      const formatted = JSON.stringify(parsed, null, 2);
      setLiveResponse(
        formatted.length > 2400
          ? `${formatted.slice(0, 2400)}\n... (truncated for preview, ${formatted.length} bytes total)`
          : formatted
      );
    } catch (err) {
      setLiveResponse(
        `Request failed: ${err instanceof Error ? err.message : 'Network error'}`
      );
    } finally {
      setTestingEndpoint(false);
    }
  };

  return (
    <div className="space-y-6">
      <Panel material="observatory" spotlight className="space-y-4">
        <SectionHeader
          eyebrow="Developer Platform · Architecture & REST API"
          title="AETHERGRID Observatory API & Architecture"
          subtitle="Live Express API schemas, GLSL/WebGL graphics stack map, 19-agent orchestration routes, and developer ownership guide."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('decision-intelligence')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-cyan-500/45 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300"
              >
                Decision &amp; EDRG
              </button>
              <button
                type="button"
                onClick={() => onNavigate('context-graph')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200"
              >
                Open Context Graph
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin-monitor')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white"
              >
                System Monitor
              </button>
            </div>
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl border ag-hairline ag-surface-1 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Layers className="w-4 h-4 text-cyan-500" />
              3D WebGL & GLSL Stack
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Three.js 0.187 planetary sphere with custom Fresnel Rayleigh/Mie atmosphere, solar terminator cloud lighting, 4D forecast synchronization, and Split 3D/2D projection.
            </p>
          </div>
          <div className="p-3.5 rounded-xl border ag-hairline ag-surface-1 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Sparkles className="w-4 h-4 text-cyan-500" />
              6-Engine Atmospheric Field
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Layered starfield, polar aurora curtains, constellation nodes, topographic isolines, graticule meridians, and adaptive motion presets calibrated by GPU tier.
            </p>
          </div>
          <div className="p-3.5 rounded-xl border ag-hairline ag-surface-1 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Cpu className="w-4 h-4 text-cyan-500" />
              NEXUS Role Routing + VERITAS
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Deterministic keyword routing across 19 specialist role profiles with server-side Gemini function calls (5 station tools) and VERITAS heuristic source/numeric consistency checks.
            </p>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Panel surface={2} className="lg:col-span-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Terminal className="w-4 h-4 text-cyan-500" />
            Verified Backend Endpoints
          </div>
          <div className="space-y-1.5">
            {ENDPOINTS.map((ep) => {
              const active = ep.id === selected.id;
              return (
                <button
                  key={ep.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedEndpointId(ep.id);
                    setLiveResponse(null);
                  }}
                  className={`w-full p-2.5 rounded-xl border text-left transition-colors ${
                    active
                      ? 'border-cyan-500 bg-cyan-500/12 text-slate-900 dark:text-white'
                      : 'ag-hairline ag-surface-1 hover:border-cyan-500/40 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-xs">
                    <span className="font-semibold truncate">{ep.path}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        ep.method === 'GET'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                      }`}
                    >
                      {ep.method}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {ep.summary}
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel surface={2} className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-sm font-semibold text-cyan-600 dark:text-cyan-400">
                {selected.method} {selected.path}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {selected.summary}
              </p>
            </div>
            {selected.canLiveTest && (
              <button
                type="button"
                onClick={handleRunLive}
                disabled={testingEndpoint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5" />
                {testingEndpoint ? 'Executing...' : `Test Live (${currentLocation.name})`}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
            <div className="p-3 rounded-xl border ag-hairline ag-surface-1 space-y-1">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {selected.method === 'GET' ? 'Query Parameters' : 'JSON Request Body'}
              </div>
              <div className="text-slate-800 dark:text-slate-200 break-words">{selected.queryOrBody}</div>
            </div>
            <div className="p-3 rounded-xl border ag-hairline ag-surface-1 space-y-1">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Response Schema</div>
              <div className="text-slate-800 dark:text-slate-200 break-words">{selected.responseShape}</div>
            </div>
          </div>

          <div className="space-y-3">
            {[
              { key: 'curl', label: 'cURL', code: selected.buildCurl(currentLocation) },
              { key: 'ts', label: 'TypeScript fetch()', code: selected.buildTs(currentLocation) },
            ].map((snippet) => (
              <div key={snippet.key} className="rounded-xl border ag-hairline bg-[#060E1B] overflow-hidden">
                <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800 text-[11px] font-mono text-slate-300">
                  <span>{snippet.label}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(snippet.key, snippet.code)}
                    className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
                  >
                    {copiedKey === snippet.key ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedKey === snippet.key ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="p-3 text-xs font-mono text-slate-200 overflow-x-auto whitespace-pre-wrap">
                  {snippet.code}
                </pre>
              </div>
            ))}
          </div>

          {liveResponse && (
            <div className="rounded-xl border border-cyan-500/40 bg-[#060E1B] overflow-hidden">
              <div className="px-3 py-1.5 border-b border-slate-800 text-[11px] font-mono text-cyan-300">
                Live Server Response ({currentLocation.name})
              </div>
              <pre className="p-3 text-xs font-mono text-slate-200 max-h-64 overflow-auto whitespace-pre-wrap">
                {liveResponse}
              </pre>
            </div>
          )}
        </Panel>
      </div>

      <Panel surface={2} className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <Code2 className="w-4 h-4 text-cyan-500" />
          12 Developer Ownership Exercises
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {OWNERSHIP_EXERCISES.map((ex) => (
            <div key={ex.title} className="p-3.5 rounded-xl border ag-hairline ag-surface-1 space-y-1.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{ex.title}</div>
              <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">{ex.file}</div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{ex.task}</p>
            </div>
          ))}
        </div>
        <AttributionLine
          items={[
            'Express 4 + TypeScript server.ts',
            'Vite + React 19 + Tailwind CSS v4',
            'Node native test runner (node:test)',
          ]}
        />
      </Panel>
    </div>
  );
}
