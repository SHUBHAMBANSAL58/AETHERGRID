import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  FileCode2,
  Layers,
  RefreshCw,
  Satellite,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  AlertNotificationItem,
  AlertRuleItem,
  CanonicalProvenanceManifest,
  DatasetCompatibilityCheck,
  DatasetValidationResponse,
  EnvironmentBundle,
  HistoricalResponse,
  ModuleId,
  TempUnit,
  UserRolePreset,
  WindUnit,
} from '../../types/aethergrid';
import {
  EDRG_FRAMEWORK_STATUS,
  buildCanonicalProvenanceManifest,
  buildDecisionIntelligenceDossier,
  serializeDecisionDossierMarkdown,
} from '../../lib/decisionIntelligence';
import { apiGetHistory, apiGetResearchDatasets } from '../../lib/apiClient';
import { triggerFileDownload } from '../../lib/exporters';
import { AttributionLine, ErrorBanner, MetricTile, Panel, SectionHeader } from '../ui/Primitives';

const CONTEXT_OPTIONS: { id: UserRolePreset; label: string; desc: string }[] = [
  { id: 'researcher', label: 'Environmental Researcher', desc: 'Balances provenance parity, multi-dataset validation, and temporal completeness.' },
  { id: 'climate', label: 'Climate Scientist', desc: 'Prioritizes ERA5 archive depth and NASA POWER cross-validation.' },
  { id: 'urban', label: 'Urban Health Planner', desc: 'Emphasizes US EPA AQI particulate telemetry and heat exposure.' },
  { id: 'operations', label: 'Operations Lead', desc: 'Focuses on telemetry freshness, rule alerts, and multi-hazard readiness.' },
];

function tierTone(tier: 'Ready' | 'Caution' | 'Insufficient Data'): 'emerald' | 'amber' | 'rose' {
  if (tier === 'Ready') return 'emerald';
  if (tier === 'Caution') return 'amber';
  return 'rose';
}

function tierBadgeClasses(tier: 'Ready' | 'Caution' | 'Insufficient Data'): string {
  if (tier === 'Ready') {
    return 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
  }
  if (tier === 'Caution') {
    return 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300';
  }
  return 'border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-300';
}

function compatBadgeClasses(status: DatasetCompatibilityCheck['status']): string {
  if (status === 'aligned') {
    return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  if (status === 'caution') {
    return 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300';
  }
  return 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300';
}

export function DecisionIntelligenceModule({
  bundle,
  history = null,
  onHistoryLoaded,
  rules = [],
  notifications = [],
  rolePreset = 'researcher',
  tempUnit = 'C',
  windUnit = 'kmh',
  onNavigate,
  onAskCopilot,
}: {
  bundle: EnvironmentBundle;
  history?: HistoricalResponse | null;
  onHistoryLoaded?: (hist: HistoricalResponse) => void;
  rules?: AlertRuleItem[];
  notifications?: AlertNotificationItem[];
  rolePreset?: UserRolePreset;
  tempUnit?: TempUnit;
  windUnit?: WindUnit;
  onNavigate: (m: ModuleId) => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const [decisionContext, setDecisionContext] = useState<UserRolePreset>(rolePreset);
  const [validation, setValidation] = useState<DatasetValidationResponse | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const [activeStageNum, setActiveStageNum] = useState<number>(9);
  const [manifest, setManifest] = useState<CanonicalProvenanceManifest | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const dossier = useMemo(
    () =>
      buildDecisionIntelligenceDossier({
        bundle,
        history,
        validation,
        rules,
        notifications,
        decisionContext,
        tempUnit,
        windUnit,
      }),
    [bundle, history, validation, rules, notifications, decisionContext, tempUnit, windUnit]
  );

  useEffect(() => {
    let cancelled = false;
    buildCanonicalProvenanceManifest(dossier, bundle)
      .then((res) => {
        if (!cancelled) setManifest(res);
      })
      .catch(() => {
        if (!cancelled) setManifest(null);
      });
    return () => {
      cancelled = true;
    };
  }, [dossier, bundle]);

  const handleEnrichEvidence = async () => {
    setEnriching(true);
    setEnrichError(null);
    try {
      const end = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
      const start = new Date(Date.now() - 32 * 86_400_000).toISOString().slice(0, 10);
      const shouldFetchHistory =
        !history ||
        history.days.length === 0 ||
        Math.abs(history.location.lat - bundle.location.lat) > 0.05 ||
        Math.abs(history.location.lon - bundle.location.lon) > 0.05;

      const [histRes, nasaRes] = await Promise.all([
        shouldFetchHistory ? apiGetHistory(bundle.location, start, end) : Promise.resolve(history),
        apiGetResearchDatasets(bundle.location),
      ]);

      if (histRes && onHistoryLoaded) {
        onHistoryLoaded(histRes);
      }
      setValidation(nasaRes);
      setExportNotice(
        `Enriched dossier with 30-day ERA5 archive and NASA POWER satellite parity check (${nasaRes.nasaPower.status}).`
      );
    } catch (err) {
      setEnrichError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch ERA5 archive or NASA POWER cross-check.'
      );
    } finally {
      setEnriching(false);
    }
  };

  const handleDownloadMarkdown = () => {
    const slug = bundle.location.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const md = serializeDecisionDossierMarkdown(dossier);
    triggerFileDownload(
      `aethergrid_decision_dossier_${slug}.md`,
      'text/markdown;charset=utf-8;',
      md
    );
    setExportNotice(`Exported aethergrid_decision_dossier_${slug}.md`);
  };

  const handleDownloadManifestJson = async () => {
    const slug = bundle.location.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const resolved = manifest ?? (await buildCanonicalProvenanceManifest(dossier, bundle));
    triggerFileDownload(
      `aethergrid_provenance_manifest_${slug}.json`,
      'application/json;charset=utf-8;',
      JSON.stringify(resolved, null, 2)
    );
    setExportNotice(
      `Exported signed SHA-256 provenance manifest (${resolved.sha256Hex.slice(0, 12)}...).`
    );
  };

  const activeStage =
    dossier.stages.find((s) => s.stageNumber === activeStageNum) ?? dossier.stages[0];

  return (
    <div className="space-y-6">
      <Panel material="observatory" spotlight className="space-y-5">
        <SectionHeader
          eyebrow="Flagship Engine · 10-Stage Decision Pipeline"
          title={`Environmental Decision Intelligence — ${bundle.location.name}, ${bundle.location.country}`}
          subtitle="Unified operational workflow coupling multi-source meteorology, US EPA AQI, ERA5 reanalysis, NASA POWER parity, compatibility guards, and the proposed EDRG readiness scorecard."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleEnrichEvidence}
                disabled={enriching}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-60 text-white transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${enriching ? 'animate-spin' : ''}`} />
                {enriching ? 'Enriching Archive & NASA...' : 'Run ERA5 + NASA Cross-Check'}
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/50 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-cyan-500" />
                Export Dossier (MD)
              </button>
              <button
                type="button"
                onClick={handleDownloadManifestJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/50 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
              >
                <FileCode2 className="w-3.5 h-3.5 text-cyan-500" />
                Export SHA-256 Manifest
              </button>
              {onAskCopilot && (
                <button
                  type="button"
                  onClick={() =>
                    onAskCopilot(
                      `@SYNTHESIS @VERITAS Review the 10-stage Decision Intelligence dossier for ${bundle.location.name} (${decisionContext} lens): proposed EDRG readiness ${dossier.edrg.overallScore}/100 (${dossier.edrg.readinessTier}), composite risk ${bundle.risk.overallScore ?? 'Unavailable'}/100, and top gaps.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/50 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5 text-cyan-500" />
                  Copilot Briefing
                </button>
              )}
            </div>
          }
        />

        {enrichError && <ErrorBanner title="Evidence Enrichment Notice" message={enrichError} />}
        {exportNotice && (
          <div role="status" className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
            {exportNotice}
          </div>
        )}

        {/* Decision Context Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Decision context lens">
            {CONTEXT_OPTIONS.map((ctx) => {
              const active = decisionContext === ctx.id;
              return (
                <button
                  key={ctx.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDecisionContext(ctx.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-cyan-500 bg-cyan-500/14 text-cyan-700 dark:text-cyan-300'
                      : 'ag-hairline ag-surface-1 text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
                  }`}
                >
                  {ctx.label}
                </button>
              );
            })}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {CONTEXT_OPTIONS.find((c) => c.id === decisionContext)?.desc}
          </span>
        </div>

        {/* High-level Decision KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricTile
            label="Proposed EDRG Readiness"
            value={`${dossier.edrg.overallScore}`}
            unit="/ 100"
            detail={`Tier: ${dossier.edrg.readinessTier}`}
            source="Proposed framework · experimental"
            tone={tierTone(dossier.edrg.readinessTier)}
          />
          <MetricTile
            label="Composite Hazard Risk"
            value={bundle.risk.overallScore !== null ? `${bundle.risk.overallScore}` : '—'}
            unit={bundle.risk.overallScore !== null ? '/ 100' : undefined}
            detail={`Level: ${bundle.risk.overallLevel}`}
            source="5-dimension explainable index"
            tone={
              bundle.risk.overallScore === null
                ? 'amber'
                : bundle.risk.overallScore >= 70
                  ? 'rose'
                  : bundle.risk.overallScore >= 40
                    ? 'amber'
                    : 'emerald'
            }
          />
          <MetricTile
            label="Dataset Parity Checks"
            value={`${dossier.compatibilityChecks.filter((c) => c.status === 'aligned').length}/${dossier.compatibilityChecks.length}`}
            detail={`${dossier.compatibilityChecks.filter((c) => c.status === 'incompatible').length} incompatible scale guard(s)`}
            source="NWP vs ERA5 vs NASA POWER"
            tone="cyan"
          />
          <MetricTile
            label="SHA-256 Manifest Digest"
            value={manifest ? manifest.sha256Hex.slice(0, 10) : 'Pending'}
            detail={
              manifest
                ? `${manifest.contentByteLength.toLocaleString()} bytes · Irys <100 KiB ready`
                : 'Computing digest'
            }
            source="Local canonical Web Crypto"
            tone="default"
          />
        </div>

        {/* Explicit Scientific Honesty Notice */}
        <div className="p-3.5 rounded-xl border border-amber-500/35 bg-amber-500/8 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold">
              {EDRG_FRAMEWORK_STATUS}
            </div>
            <p className="opacity-90 leading-relaxed">
              The 6-dimension EDRG rubric is a transparent, weighted readiness heuristic designed to surface missing coverage, spatial resolution limits, and unverified provider assumptions before acting on environmental telemetry.
            </p>
          </div>
        </div>
      </Panel>

      {/* Proposed EDRG 6-Dimension Breakdown */}
      <Panel surface={2} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
              EDRG · 6-Dimension Quantitative Audit
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {dossier.edrg.frameworkName}
            </h3>
          </div>
          <span
            className={`px-3 py-1 rounded-lg border text-xs font-mono font-semibold uppercase ${tierBadgeClasses(
              dossier.edrg.readinessTier
            )}`}
          >
            {dossier.edrg.readinessTier} · {dossier.edrg.overallScore}/100
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {dossier.edrg.dimensions.map((dim) => {
            const barColor =
              dim.status === 'Strong'
                ? 'bg-emerald-500'
                : dim.status === 'Caution'
                  ? 'bg-amber-500'
                  : 'bg-rose-500';
            return (
              <div
                key={dim.key}
                className="p-4 rounded-xl border ag-hairline ag-surface-1 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {dim.label}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      Wt {Math.round(dim.weight * 100)}% ·{' '}
                      <strong className="text-slate-900 dark:text-slate-100">{dim.score}/100</strong>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${dim.score}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {dim.rationale}
                  </p>
                  <ul className="space-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {dim.evidence.map((ev) => (
                      <li key={ev} className="leading-snug">
                        • {ev}
                      </li>
                    ))}
                  </ul>
                </div>

                {dim.gap ? (
                  <div className="pt-2 border-t ag-hairline text-[11px] text-amber-700 dark:text-amber-300">
                    <strong>Gap:</strong> {dim.gap}
                  </div>
                ) : (
                  <div className="pt-2 border-t ag-hairline text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    No major dimension gap detected.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Interactive 10-Stage Guided Workflow */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <Panel surface={2} className="xl:col-span-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Layers className="w-4 h-4 text-cyan-500" />
            10-Stage Scientific Workflow
          </div>
          <div className="space-y-1.5">
            {dossier.stages.map((st) => {
              const selected = st.stageNumber === activeStage.stageNumber;
              return (
                <button
                  key={st.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setActiveStageNum(st.stageNumber)}
                  className={`w-full px-3 py-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                    selected
                      ? 'border-cyan-500 bg-cyan-500/12 text-slate-900 dark:text-white'
                      : 'ag-hairline ag-surface-1 text-slate-700 dark:text-slate-300 hover:border-cyan-500/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-md border ag-hairline flex items-center justify-center text-[11px] font-mono shrink-0">
                      {st.stageNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{st.title}</div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {st.categoryLabel}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                      st.status === 'complete'
                        ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : st.status === 'partial'
                          ? 'border-amber-500/40 text-amber-700 dark:text-amber-300'
                          : 'border-rose-500/40 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {st.status}
                  </span>
                </button>
              );
            })}
          </div>
        </Panel>

        <div className="xl:col-span-7 space-y-6">
          <Panel material="intelligence" className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                  Stage {activeStage.stageNumber} of 10 · {activeStage.categoryLabel}
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {activeStage.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    activeStage.key === 'location'
                      ? 'planetary-explorer'
                      : activeStage.key === 'provenance'
                        ? 'context-graph'
                        : activeStage.key === 'telemetry'
                          ? 'weather'
                          : activeStage.key === 'forecast'
                            ? 'forecast'
                            : activeStage.key === 'history'
                              ? 'climate-history'
                              : activeStage.key === 'risk'
                                ? 'risk-center'
                                : activeStage.key === 'action'
                                  ? 'reports'
                                  : 'research-workspace'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ag-hairline hover:border-cyan-500/50 text-cyan-700 dark:text-cyan-300"
              >
                Open Specialist View
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {activeStage.summary}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {activeStage.metrics.map((m) => (
                <div key={m.label} className="p-3 rounded-xl border ag-hairline ag-surface-1">
                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    {m.label}
                  </div>
                  <div className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 mt-1 break-words">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-xl border ag-hairline bg-slate-100/70 dark:bg-slate-900/60 text-xs text-slate-600 dark:text-slate-300">
              <strong className="text-slate-800 dark:text-slate-100">Scientific Caveat:</strong>{' '}
              {activeStage.caveat}
            </div>
          </Panel>

          {/* Compatibility & Scale Guard */}
          <Panel surface={2} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                Cross-Dataset Compatibility & Scale Audit
              </div>
              <button
                type="button"
                onClick={() => onNavigate('context-graph')}
                className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                Inspect Context Graph →
              </button>
            </div>

            <div className="space-y-2.5">
              {dossier.compatibilityChecks.map((chk) => (
                <div
                  key={chk.id}
                  className="p-3 rounded-xl border ag-hairline ag-surface-1 space-y-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {chk.pair}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase ${compatBadgeClasses(
                        chk.status
                      )}`}
                    >
                      {chk.status}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {chk.spatialScale} · {chk.temporalWindow}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-snug">
                    {chk.semanticNote}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      {/* Recommendations & Cryptographic Provenance Manifest */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <Panel surface={2} className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <ClipboardCheck className="w-4 h-4 text-cyan-500" />
            Actionable Recommendations & Required Validations
          </div>
          <div className="space-y-2.5">
            {dossier.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="p-3.5 rounded-xl border ag-hairline ag-surface-1 space-y-1 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase font-semibold text-cyan-600 dark:text-cyan-400">
                    {rec.priority} · {rec.targetAudience}
                  </span>
                </div>
                <p className="text-slate-800 dark:text-slate-100 font-medium leading-relaxed">
                  {rec.action}
                </p>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {rec.confidenceNote}
                </div>
              </div>
            ))}
          </div>
          {dossier.edrg.recommendedValidations.length > 0 && (
            <div className="pt-2 border-t ag-hairline space-y-1.5 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Satellite className="w-3.5 h-3.5 text-cyan-500" />
                Next Verification Actions
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                {dossier.edrg.recommendedValidations.map((v) => (
                  <li key={v}>• {v}</li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel surface={2} className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Content-Addressed Provenance & Irys Export Readiness
            </div>
            <span className="px-2 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-[10px] font-mono text-amber-800 dark:text-amber-300">
              LOCAL DIGEST · NOT UPLOADED
            </span>
          </div>

          {manifest && (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl border ag-hairline bg-[#060E1B] font-mono text-slate-200 space-y-1.5">
                <div className="text-[10px] text-cyan-400">CANONICAL SHA-256 DIGEST</div>
                <div className="break-all text-[11px]">{manifest.sha256Hex}</div>
                <div className="text-[10px] text-slate-400 pt-1">
                  Size: {manifest.contentByteLength.toLocaleString()} bytes · Free-tier check (&lt;100 KiB):{' '}
                  {manifest.withinIrysFreeTier100KiB ? 'ELIGIBLE' : 'REQUIRES FUNDING'}
                </div>
              </div>

              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {manifest.irysNote}
              </p>

              <div className="rounded-xl border ag-hairline ag-surface-1 overflow-hidden">
                <div className="px-3 py-2 border-b ag-hairline text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-cyan-500" />
                  Prepared @irys/upload Tag Schema
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 font-mono text-[11px]">
                  {manifest.irysTags.map((tag) => (
                    <div key={tag.name} className="px-3 py-1.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400 shrink-0">{tag.name}</span>
                      <span className="text-slate-900 dark:text-slate-100 truncate text-right" title={tag.value}>
                        {tag.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <AttributionLine
              items={[
                'Schema aethergrid.provenance_manifest.v1',
                'Native Web Crypto SHA-256',
                'Honest offline attestation readiness',
              ]}
            />
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('benchmark-lab')}
                className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
              >
                Compare Irys vs. Gemini Benchmarks →
              </button>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
