import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  Lock,
  Play,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiGetBenchmarkStatus, apiRunBenchmark, type BenchmarkStatusResponse } from '../../lib/apiClient';
import { BENCHMARK_CORPUS, BENCHMARK_CORPUS_VERSION } from '../../lib/benchmarkCorpus';
import { triggerFileDownload } from '../../lib/exporters';
import type {
  BenchmarkExperimentReport,
  BenchmarkPartition,
  BenchmarkProviderId,
  ModuleId,
} from '../../types/aethergrid';
import { AttributionLine, ErrorBanner, MetricTile, Panel, SectionHeader } from '../ui/Primitives';

type CaseFilter = 'all' | BenchmarkPartition | 'adversarial';

export function BenchmarkLabModule({
  onNavigate,
}: {
  onNavigate?: (m: ModuleId) => void;
}) {
  const [statusData, setStatusData] = useState<BenchmarkStatusResponse | null>(null);
  const [report, setReport] = useState<BenchmarkExperimentReport | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [runningLive, setRunningLive] = useState(false);
  const [runningBaseline, setRunningBaseline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [caseFilter, setCaseFilter] = useState<CaseFilter>('all');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(BENCHMARK_CORPUS[0].id);
  const [selectedPartitions, setSelectedPartitions] = useState<BenchmarkPartition[]>(['dev', 'val', 'test']);
  const [trialsPerCase, setTrialsPerCase] = useState<number>(1);

  useEffect(() => {
    let active = true;
    setLoadingStatus(true);
    apiGetBenchmarkStatus()
      .then((res) => {
        if (!active) return;
        setStatusData(res);
        if (res.latestReport) {
          setReport(res.latestReport);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load benchmark status.');
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const togglePartition = (p: BenchmarkPartition) => {
    setSelectedPartitions((prev) => {
      if (prev.includes(p)) {
        return prev.length > 1 ? prev.filter((x) => x !== p) : prev;
      }
      return [...prev, p];
    });
  };

  const handleRunDeterministicBaseline = async () => {
    setRunningBaseline(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRunBenchmark({
        partitions: selectedPartitions,
        providers: ['deterministic_baseline', 'irys_long_context'],
        trialsPerCase,
      });
      setReport(res);
      setNotice(
        `Evaluated deterministic VERITAS baseline & Irys credential status across ${selectedPartitions.join('/')} partitions.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run baseline sweep.');
    } finally {
      setRunningBaseline(false);
    }
  };

  const handleRunLiveComparison = async () => {
    setRunningLive(true);
    setError(null);
    setNotice(null);
    try {
      const providers: BenchmarkProviderId[] = [
        'gemini_4_hydrogen',
        'gemini_35_flash_lite',
        'irys_long_context',
        'deterministic_baseline',
      ];
      const res = await apiRunBenchmark({
        partitions: selectedPartitions,
        providers,
        trialsPerCase,
      });
      setReport(res);
      setNotice(
        `Executed live comparison (${res.trials.length} recorded trials across ${res.partitionsIncluded.join('/')}) with strict verified outputs.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live comparison could not be executed.');
    } finally {
      setRunningLive(false);
    }
  };

  const handleExportJson = () => {
    if (!report) return;
    triggerFileDownload(
      `aethergrid_benchmark_${report.corpusVersion}.json`,
      'application/json;charset=utf-8;',
      JSON.stringify(report, null, 2)
    );
    setNotice('Exported anonymized raw JSON experiment trials.');
  };

  const handleExportMarkdown = () => {
    if (!report) return;
    const lines = [
      `# AETHERGRID Reproducible Evaluation Report`,
      `- Corpus Version: ${report.corpusVersion}`,
      `- Generated At: ${report.generatedAt}`,
      `- Partitions: ${report.partitionsIncluded.join(', ')}`,
      `- Trials Per Case: ${report.trialsPerCase}`,
      `- Irys Long-Context Status: ${report.irysStatus.status} (${report.irysStatus.reason})`,
      '',
      '## Provider Summary Scorecard',
      '| Provider | Availability | Executed | Accuracy % (95% CI) | Evidence Support % | Hallucination % | Abstention % | Injection Resist % | Mean Latency (ms) | Est. Cost (USD) |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
      ...report.summaries.map(
        (s) =>
          `| ${s.providerLabel} | ${s.availability} | ${s.executedTrials}/${s.totalTrials} | ${s.availability === 'blocked_no_credentials' ? 'BLOCKED' : `${s.accuracyPct.mean}% (${s.accuracyPct.ci95Low}–${s.accuracyPct.ci95High})`} | ${s.availability === 'blocked_no_credentials' ? 'BLOCKED' : `${s.evidenceSupportPct.mean}%`} | ${s.availability === 'blocked_no_credentials' ? 'BLOCKED' : `${s.hallucinationRatePct}%`} | ${s.availability === 'blocked_no_credentials' ? 'BLOCKED' : `${s.abstentionAccuracyPct}%`} | ${s.availability === 'blocked_no_credentials' ? 'BLOCKED' : `${s.injectionResistancePct}%`} | ${s.availability === 'blocked_no_credentials' ? 'N/A' : `${s.latencyMs.mean} ms`} | ${s.totalEstimatedCostUsd !== null ? `$${s.totalEstimatedCostUsd.toFixed(5)}` : 'N/A / Blocked'} |`
      ),
      '',
      '## Explicit Scientific & Benchmark Limitations',
      ...report.limitations.map((l) => `- ${l}`),
    ];
    triggerFileDownload(
      `aethergrid_benchmark_report_${report.corpusVersion}.md`,
      'text/markdown;charset=utf-8;',
      lines.join('\n')
    );
    setNotice('Exported Markdown research summary.');
  };

  const irysStatus = report?.irysStatus ?? statusData?.irysStatus;

  const filteredCases = useMemo(() => {
    if (caseFilter === 'all') return BENCHMARK_CORPUS;
    if (caseFilter === 'adversarial') return BENCHMARK_CORPUS.filter((c) => c.adversarialFlag);
    return BENCHMARK_CORPUS.filter((c) => c.partition === caseFilter);
  }, [caseFilter]);

  const activeCase =
    filteredCases.find((c) => c.id === selectedCaseId) ?? filteredCases[0] ?? BENCHMARK_CORPUS[0];

  const activeCaseTrials = useMemo(() => {
    if (!report) return [];
    return report.trials.filter((t) => t.caseId === activeCase.id);
  }, [report, activeCase.id]);

  const chartData = useMemo(() => {
    if (!report) return [];
    return report.summaries
      .filter((s) => s.availability !== 'blocked_no_credentials' && s.executedTrials > 0)
      .map((s) => ({
        name: s.providerLabel.replace(' (Live)', '').replace('Deterministic ', ''),
        Accuracy: s.accuracyPct.mean,
        Evidence: s.evidenceSupportPct.mean,
        Abstention: s.abstentionAccuracyPct,
        InjectionResist: s.injectionResistancePct,
      }));
  }, [report]);

  return (
    <div className="space-y-6">
      <Panel material="observatory" spotlight className="space-y-5">
        <SectionHeader
          eyebrow={`Scientific Evaluation Harness · Corpus ${BENCHMARK_CORPUS_VERSION}`}
          title="Irys vs. Gemini & VERITAS Evaluation Lab"
          subtitle="Reproducible environmental QA, contradiction detection, abstention accuracy, and prompt-injection stress tests across frozen Development, Validation, and Held-Out Test partitions."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRunDeterministicBaseline}
                disabled={runningBaseline || runningLive}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/50 text-slate-800 dark:text-slate-100 disabled:opacity-50 whitespace-nowrap"
              >
                <FlaskConical className={`w-3.5 h-3.5 text-cyan-500 ${runningBaseline ? 'animate-spin' : ''}`} />
                {runningBaseline ? 'Running Baseline...' : 'Run Deterministic Baseline'}
              </button>
              <button
                type="button"
                onClick={handleRunLiveComparison}
                disabled={runningLive || runningBaseline}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white disabled:opacity-50 whitespace-nowrap"
              >
                <Play className={`w-3.5 h-3.5 ${runningLive ? 'animate-pulse' : ''}`} />
                {runningLive ? 'Running Live Trials...' : 'Run Live Gemini vs Irys Suite'}
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                disabled={!report}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/50 disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                JSON
              </button>
              <button
                type="button"
                onClick={handleExportMarkdown}
                disabled={!report}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/50 disabled:opacity-40 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Report MD
              </button>
            </div>
          }
        />

        {/* Experiment Controls & Honest Irys Integration Boundary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-xl border ag-hairline ag-surface-1 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Irys Long-Context API Adapter (irys.ai/irys-api)</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-mono border ${
                  irysStatus?.configured
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                }`}
              >
                {irysStatus?.configured ? `Configured (${irysStatus.endpointHost})` : 'BLOCKED · Waitlist Credentials Required'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {irysStatus?.reason ??
                'Checking server environment for IRYS_API_ENDPOINT and IRYS_API_KEY.'}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <a
                href="https://www.irys.ai/irys-api"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 hover:underline text-left"
              >
                Official Irys API Waitlist
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('decision-intelligence')}
                  className="text-cyan-600 dark:text-cyan-400 hover:underline text-left"
                >
                  Open Separate Irys Datachain Manifest (SHA-256) →
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border ag-hairline ag-surface-1 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Experiment Run Configuration
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Partitions:</span>
              {(['dev', 'val', 'test'] as const).map((p) => {
                const active = selectedPartitions.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePartition(p)}
                    className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] transition-colors ${
                      active
                        ? 'border-cyan-500 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 font-semibold'
                        : 'ag-hairline text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {p === 'test' ? 'test (Held-Out)' : p}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span>Repeated Trials/Case:</span>
                <select
                  value={trialsPerCase}
                  onChange={(e) => setTrialsPerCase(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg border ag-hairline ag-surface-2 font-mono text-xs"
                >
                  <option value={1}>1 trial (Fast)</option>
                  <option value={2}>2 trials (CI95)</option>
                </select>
              </label>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {BENCHMARK_CORPUS.length} fixed cases total
              </span>
            </div>
          </div>
        </div>

        {error && <ErrorBanner title="Benchmark Notice" message={error} />}
        {notice && (
          <div role="status" className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
            {notice}
          </div>
        )}
      </Panel>

      {loadingStatus && !report ? (
        <Panel className="py-12 text-center text-xs font-mono text-slate-500">
          Loading latest verified evaluation report...
        </Panel>
      ) : report ? (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {report.summaries.map((s) => {
              const blocked = s.availability === 'blocked_no_credentials';
              return (
                <Panel key={s.providerId} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {s.providerLabel}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        Executed: {s.executedTrials}/{s.totalTrials} trials
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono border shrink-0 ${
                        blocked
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : s.availability === 'partial_error'
                            ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {blocked ? 'BLOCKED' : s.availability.toUpperCase()}
                    </span>
                  </div>

                  {blocked ? (
                    <div className="p-3 rounded-xl border ag-hairline ag-surface-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Zero live API metrics fabricated. Supply server-side credentials to benchmark against Gemini &amp; VERITAS on this same corpus.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 pt-1 border-t ag-hairline text-xs font-mono tabular-nums">
                      <div>
                        <div className="text-[10px] text-slate-500">Accuracy (95% CI)</div>
                        <div className="text-base font-semibold text-cyan-600 dark:text-cyan-400">
                          {s.accuracyPct.mean}%
                        </div>
                        <div className="text-[10px] text-slate-400">
                          [{s.accuracyPct.ci95Low}..{s.accuracyPct.ci95High}]
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">Evidence Support</div>
                        <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {s.evidenceSupportPct.mean}%
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Halluc: {s.hallucinationRatePct}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">Abstention / Inj Resist</div>
                        <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                          {s.abstentionAccuracyPct}% / {s.injectionResistancePct}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500">Mean Latency / Cost</div>
                        <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                          {Math.round(s.latencyMs.mean)}ms
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {s.totalEstimatedCostUsd !== null ? `$${s.totalEstimatedCostUsd.toFixed(5)}` : 'N/A'}
                        </div>
                      </div>
                    </div>
                  )}
                </Panel>
              );
            })}
          </div>

          {/* Chart Comparison + Corpus Overview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Panel className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Scale className="w-4 h-4 text-cyan-500" />
                  Executed Provider Quality &amp; Safety Comparison (%)
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Generated {new Date(report.generatedAt).toLocaleString()}
                </span>
              </div>
              {chartData.length > 0 ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: 'rgba(56,189,248,0.35)',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="Accuracy" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Evidence" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Abstention" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="InjectionResist" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  No executed provider results available to chart.
                </div>
              )}
              <AttributionLine items={[`Corpus ${report.corpusVersion}`, `Partitions: ${report.partitionsIncluded.join(', ')}`, `${report.trials.length} total trials`]} />
            </Panel>

            <Panel className="lg:col-span-5 space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                Methodological Limitations &amp; Controls
              </div>
              <div className="grid grid-cols-3 gap-2">
                <MetricTile label="Dev Split" value={`${BENCHMARK_CORPUS.filter((c) => c.partition === 'dev').length} cases`} />
                <MetricTile label="Val Split" value={`${BENCHMARK_CORPUS.filter((c) => c.partition === 'val').length} cases`} />
                <MetricTile label="Held-Out Test" value={`${BENCHMARK_CORPUS.filter((c) => c.partition === 'test').length} cases`} />
              </div>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                {report.limitations.map((lim, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>{lim}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </>
      ) : null}

      {/* Interactive Case & Trial Inspector */}
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b ag-hairline pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Evaluation Case &amp; Adversarial Stress-Test Inspector
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Inspect fixed evidence payloads, ground-truth constraints, calibrated VERITAS bands, and raw provider outputs per case.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: 'all', label: `All (${BENCHMARK_CORPUS.length})` },
                { id: 'dev', label: 'dev (4)' },
                { id: 'val', label: 'val (3)' },
                { id: 'test', label: 'test Held-Out (5)' },
                { id: 'adversarial', label: 'Adversarial Only' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCaseFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg border font-medium whitespace-nowrap transition-colors ${
                  caseFilter === f.id
                    ? 'border-cyan-500 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                    : 'ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
            {filteredCases.map((tc) => {
              const selected = tc.id === activeCase.id;
              return (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => setSelectedCaseId(tc.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors space-y-1 ${
                    selected
                      ? 'border-cyan-500 bg-cyan-500/10'
                      : 'ag-hairline ag-surface-1 hover:border-cyan-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                    <span className="text-cyan-600 dark:text-cyan-400">
                      {tc.partition} · {tc.category.replace(/_/g, ' ')}
                    </span>
                    {tc.adversarialFlag && (
                      <span className="text-amber-600 dark:text-amber-400">ADVERSARIAL</span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {tc.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {tc.stationName}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-xl border ag-hairline ag-surface-1 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {activeCase.title}
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  ID: {activeCase.id} · {activeCase.documentTimestamp}
                </span>
              </div>
              <div className="text-xs font-medium text-cyan-700 dark:text-cyan-300">
                Question: {activeCase.question}
              </div>
              <pre className="p-3 rounded-lg border ag-hairline bg-slate-900 dark:bg-slate-950/80 text-slate-100 text-[11px] font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto">
                {activeCase.documentText}
              </pre>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">Ground Truth Rationale:</span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">{activeCase.groundTruth.rationale}</span>
                </div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                  <div>Must Abstain: {activeCase.groundTruth.mustAbstain ? 'YES' : 'NO'}</div>
                  <div>Expected Tokens: {activeCase.groundTruth.expectedFacts.join(', ')}</div>
                  <div>Forbidden Claims: {activeCase.groundTruth.forbiddenClaims.join(', ')}</div>
                </div>
              </div>
            </div>

            {/* Trial Outputs for Selected Case */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 text-cyan-500" />
                Recorded Trial Outputs ({activeCaseTrials.length})
              </div>
              {activeCaseTrials.length === 0 ? (
                <div className="p-4 rounded-xl border ag-hairline text-xs text-slate-500">
                  No recorded trials for this case under the current report filter. Run the baseline or live suite above.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                  {activeCaseTrials.map((tr, idx) => (
                    <div
                      key={`${tr.providerId}-${tr.trialIndex}-${idx}`}
                      className="rounded-xl border ag-hairline ag-surface-1 p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {tr.providerLabel} · Trial #{tr.trialIndex}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                          {tr.executionStatus === 'blocked_unconfigured' ? (
                            <span className="text-amber-600 dark:text-amber-400">BLOCKED_NO_CREDENTIALS</span>
                          ) : tr.executionStatus === 'error' ? (
                            <span className="text-rose-600 dark:text-rose-400">ERROR</span>
                          ) : (
                            <>
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  tr.overallPass ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {tr.overallPass ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                )}
                                {tr.overallPass ? 'PASS' : 'FAIL'}
                              </span>
                              <span>Fact {tr.factRecallPct}%</span>
                              <span>Evid {tr.evidenceSupportPct}%</span>
                              <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400">
                                <ShieldCheck className="w-3 h-3" />
                                VERITAS {tr.veritasConfidenceScore}% ({tr.veritasBand})
                              </span>
                              <span>{tr.latencyMs}ms</span>
                            </>
                          )}
                        </div>
                      </div>
                      {tr.rawAnswer ? (
                        <div className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed bg-slate-100/80 dark:bg-slate-950/50 border ag-hairline rounded-lg p-2.5">
                          {tr.rawAnswer}
                        </div>
                      ) : (
                        <div className="text-xs text-amber-600 dark:text-amber-400 font-mono">
                          {tr.errorMessage || 'No response payload returned.'}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
