import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  Download,
  GitBranch,
  Network,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
} from 'lucide-react';
import type {
  AlertNotificationItem,
  AlertRuleItem,
  DatasetValidationResponse,
  EnvironmentBundle,
  HistoricalResponse,
  ModuleId,
} from '../../types/aethergrid';
import {
  buildEnvironmentalContextGraph,
  serializeContextGraphManifest,
  traceContextNodeLineage,
  type ContextGraphNode,
  type ContextNodeKind,
} from '../../lib/contextGraph';
import { triggerFileDownload } from '../../lib/exporters';
import { apiGetResearchDatasets } from '../../lib/apiClient';
import { AttributionLine, EmptyState, MetricTile, Panel, SectionHeader } from '../ui/Primitives';

type NodeFilter = 'all' | 'warnings' | 'providers' | 'measurements';

function statusBadgeClasses(status: ContextGraphNode['status']): string {
  switch (status) {
    case 'verified':
      return 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
    case 'partial':
      return 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300';
    case 'unavailable':
      return 'border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-300';
    case 'advisory':
    default:
      return 'border-cyan-500/45 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300';
  }
}

function statusHex(status: ContextGraphNode['status']): string {
  switch (status) {
    case 'verified':
      return '#10b981';
    case 'partial':
      return '#f59e0b';
    case 'unavailable':
      return '#f43f5e';
    case 'advisory':
    default:
      return '#22d3ee';
  }
}

function kindLabel(kind: ContextNodeKind): string {
  switch (kind) {
    case 'location':
      return 'Station Anchor';
    case 'provider':
      return 'Data Provider';
    case 'measurement':
      return 'Observed Matrix';
    case 'investigation':
      return 'Risk Synthesis';
    case 'period':
      return 'Forecast Window';
    case 'alert':
      return 'Governance & Export';
    case 'station':
      return 'Station';
  }
}

export function ContextGraphModule({
  bundle,
  history = null,
  rules = [],
  notifications = [],
  onNavigate,
  onAskCopilot,
}: {
  bundle: EnvironmentBundle | null;
  history?: HistoricalResponse | null;
  rules?: AlertRuleItem[];
  notifications?: AlertNotificationItem[];
  onNavigate: (m: ModuleId) => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const [filter, setFilter] = useState<NodeFilter>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('loc-active');
  const [traceChain, setTraceChain] = useState(true);
  const [viewMode, setViewMode] = useState<'diagram' | 'table'>('diagram');
  const [validation, setValidation] = useState<DatasetValidationResponse | null>(null);
  const [validatingNasa, setValidatingNasa] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const graph = useMemo(
    () =>
      buildEnvironmentalContextGraph({
        bundle,
        history,
        validation,
        rules,
        notifications,
      }),
    [bundle, history, validation, rules, notifications]
  );

  const visibleNodes = useMemo(() => {
    switch (filter) {
      case 'warnings':
        return graph.nodes.filter((n) => n.status !== 'verified' || n.missingFields.length > 0);
      case 'providers':
        return graph.nodes.filter((n) => n.kind === 'location' || n.kind === 'provider');
      case 'measurements':
        return graph.nodes.filter(
          (n) => n.kind === 'measurement' || n.kind === 'investigation' || n.kind === 'period'
        );
      default:
        return graph.nodes;
    }
  }, [graph.nodes, filter]);

  const visibleNodeIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const selectedNode = useMemo(
    () =>
      graph.nodes.find((n) => n.id === selectedNodeId) ??
      visibleNodes[0] ??
      graph.nodes[0] ??
      null,
    [graph.nodes, visibleNodes, selectedNodeId]
  );

  const lineageTrace = useMemo(
    () => (selectedNode ? traceContextNodeLineage(graph, selectedNode.id) : null),
    [graph, selectedNode]
  );
  const tracedNodeIds = useMemo(
    () => new Set(lineageTrace?.connectedNodeIds ?? []),
    [lineageTrace]
  );
  const tracedEdgeIds = useMemo(
    () => new Set(lineageTrace?.pathEdgeIds ?? []),
    [lineageTrace]
  );

  const runNasaCrossCheck = async () => {
    if (!bundle) return;
    setValidatingNasa(true);
    setValidationError(null);
    try {
      const data = await apiGetResearchDatasets(bundle.location);
      setValidation(data);
      setSelectedNodeId('prov-nasa-power');
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to reach NASA POWER cross-check.');
    } finally {
      setValidatingNasa(false);
    }
  };

  if (!bundle) {
    return (
      <EmptyState
        title="Context Graph Awaiting Station Telemetry"
        description="Select or refresh a monitoring station in Command Center to inspect live data lineage, unit provenance, and time-window compatibility."
        action={
          <button
            type="button"
            onClick={() => onNavigate('command-center')}
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white"
          >
            Return to Command Center
          </button>
        }
      />
    );
  }

  const nodeLookup = new Map(graph.nodes.map((n) => [n.id, n]));

  return (
    <div className="space-y-6">
      <Panel material="observatory" spotlight className="space-y-4">
        <SectionHeader
          eyebrow="VERITAS Lineage · Provenance & Unit Integrity"
          title={`Environmental Context Graph — ${graph.locationName}`}
          subtitle="Interactive entity-relationship map linking the active station, upstream scientific adapters, surface/aerosol matrices, 4D forecast grids, and alert dossiers."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={runNasaCrossCheck}
                disabled={validatingNasa}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border ag-hairline hover:border-cyan-500/50 text-slate-800 dark:text-slate-100 disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${validatingNasa ? 'animate-spin' : ''}`} />
                {validatingNasa ? 'Validating NASA POWER...' : 'Cross-Check NASA POWER'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const slug = bundle.location.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                  triggerFileDownload(
                    `aethergrid_lineage_${slug}.json`,
                    'application/json;charset=utf-8;',
                    serializeContextGraphManifest(graph)
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border ag-hairline hover:border-cyan-500/50 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-cyan-500" />
                Export Lineage JSON
              </button>
              <button
                type="button"
                onClick={() => onNavigate('decision-intelligence')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-cyan-500/45 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-500" />
                EDRG Readiness
              </button>
              {onAskCopilot && (
                <button
                  type="button"
                  onClick={() =>
                    onAskCopilot(
                      `@ARCHIVIST @VERITAS Audit the data lineage, missing-field preservation, and time-window compatibility for ${bundle.location.name} (${graph.overallCompletenessPct}% completeness, ${graph.missingFieldCount} null sensor fields).`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white transition-colors whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5" />
                  Audit with ARCHIVIST AI
                </button>
              )}
            </div>
          }
        />

        {validationError && (
          <div role="alert" className="text-xs font-mono text-rose-500">
            NASA POWER cross-check error: {validationError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricTile
            label="Lineage Completeness"
            value={`${graph.overallCompletenessPct}%`}
            detail="Mean completeness across populated graph nodes"
            source="Deterministic client lineage audit"
            tone={graph.overallCompletenessPct >= 90 ? 'emerald' : 'amber'}
          />
          <MetricTile
            label="Verified Entities"
            value={`${graph.verifiedNodeCount}/${graph.nodes.length}`}
            detail="Nodes passing provider & coverage verification"
            source="Open-Meteo + ERA5 / NASA POWER"
            tone="cyan"
          />
          <MetricTile
            label="Preserved Null Fields"
            value={String(graph.missingFieldCount)}
            detail="Unreported sensors kept strictly null (never zero-coerced)"
            source="Zero-fabrication schema policy"
            tone={graph.missingFieldCount === 0 ? 'emerald' : 'amber'}
          />
          <MetricTile
            label="Compatibility Guards"
            value={String(graph.warnings.length)}
            detail="Active period, adapter, or horizon mismatch notices"
            source="Time-window & unit inspector"
            tone={graph.warnings.length === 0 ? 'emerald' : 'amber'}
          />
        </div>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <Panel surface={2} className="xl:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Network className="w-4 h-4 text-cyan-500" />
              Interactive Lineage Topology
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter context graph nodes">
              {(
                [
                  { id: 'all', label: `All (${graph.nodes.length})` },
                  { id: 'warnings', label: 'Cautions & Nulls' },
                  { id: 'providers', label: 'Providers' },
                  { id: 'measurements', label: 'Measurements & Horizon' },
                ] as { id: NodeFilter; label: string }[]
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={filter === chip.id}
                  onClick={() => setFilter(chip.id)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    filter === chip.id
                      ? 'border-cyan-500 bg-cyan-500/14 text-cyan-700 dark:text-cyan-300'
                      : 'ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={traceChain}
                onClick={() => setTraceChain((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  traceChain
                    ? 'border-emerald-500/60 bg-emerald-500/14 text-emerald-700 dark:text-emerald-300'
                    : 'ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
                }`}
              >
                <GitBranch className="w-3 h-3" />
                Trace Chain
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode((v) => (v === 'diagram' ? 'table' : 'diagram'))}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'border-cyan-500 bg-cyan-500/14 text-cyan-700 dark:text-cyan-300'
                    : 'ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
                }`}
              >
                <Table2 className="w-3 h-3" />
                {viewMode === 'table' ? 'Diagram' : 'Table View'}
              </button>
            </div>
          </div>

          {viewMode === 'table' ? (
            <div className="overflow-x-auto rounded-2xl border ag-hairline ag-surface-1">
              <table className="w-full text-left border-collapse text-xs">
                <caption className="sr-only">Environmental Context Graph Provenance Table</caption>
                <thead className="border-b ag-hairline text-slate-500 dark:text-slate-400 font-mono">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Entity</th>
                    <th className="py-2.5 px-3 font-medium">Kind</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium">Units</th>
                    <th className="py-2.5 px-3 font-medium">Period</th>
                    <th className="py-2.5 px-3 font-medium text-right">Coverage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {visibleNodes.map((node) => {
                    const isSelected = selectedNode?.id === node.id;
                    const inChain = traceChain && tracedNodeIds.has(node.id);
                    return (
                      <tr
                        key={node.id}
                        onClick={() => setSelectedNodeId(node.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-cyan-500/12'
                            : inChain
                              ? 'bg-emerald-500/6 hover:bg-emerald-500/10'
                              : 'hover:bg-slate-100/60 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{node.label}</div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{node.sublabel}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">{kindLabel(node.kind)}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase ${statusBadgeClasses(node.status)}`}>
                            {node.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">{node.units}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">{node.period}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-800 dark:text-slate-200">
                          {node.completenessPct !== null ? `${node.completenessPct}%` : 'On-demand'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
          <div className="rounded-2xl border ag-hairline bg-[#060E1B] p-3 overflow-x-auto">
            <svg
              viewBox="0 0 840 540"
              className="w-full min-w-[640px] h-auto select-none"
              role="img"
              aria-label={`Environmental data lineage diagram for ${graph.locationName}`}
            >
              <defs>
                <marker
                  id="cg-arrow-active"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="rgba(107, 234, 244, 0.7)" />
                </marker>
                <marker
                  id="cg-arrow-warn"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="rgba(242, 185, 111, 0.85)" />
                </marker>
              </defs>

              {/* Edges lines */}
              {graph.edges.map((edge) => {
                const from = nodeLookup.get(edge.from);
                const to = nodeLookup.get(edge.to);
                if (!from || !to) return null;
                const dimmed = !visibleNodeIds.has(from.id) || !visibleNodeIds.has(to.id);
                const isSelectedEdge = traceChain
                  ? tracedEdgeIds.has(edge.id)
                  : Boolean(selectedNode && (selectedNode.id === from.id || selectedNode.id === to.id));
                const chainMuted = traceChain && tracedEdgeIds.size > 0 && !isSelectedEdge;
                const stroke =
                  edge.status === 'incompatible'
                    ? '#f16d79'
                    : edge.status === 'warning'
                      ? '#f2b96f'
                      : '#6beaf4';
                const control =
                  edge.id === 'e8'
                    ? { x: 240, y: 420 }
                    : edge.id === 'e9'
                      ? { x: 495, y: 346 }
                      : null;
                return control ? (
                  <path
                    key={edge.id}
                    d={`M ${from.x} ${from.y} Q ${control.x} ${control.y} ${to.x} ${to.y}`}
                    fill="none"
                    opacity={dimmed ? 0.14 : isSelectedEdge ? 0.96 : chainMuted ? 0.24 : 0.55}
                    stroke={stroke}
                    strokeWidth={isSelectedEdge ? 2.3 : 1.35}
                    strokeDasharray={edge.status === 'active' ? undefined : '5 4'}
                    markerEnd={
                      edge.status === 'active' ? 'url(#cg-arrow-active)' : 'url(#cg-arrow-warn)'
                    }
                  />
                ) : (
                  <line
                    key={edge.id}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    opacity={dimmed ? 0.14 : isSelectedEdge ? 0.96 : chainMuted ? 0.24 : 0.55}
                    stroke={stroke}
                    strokeWidth={isSelectedEdge ? 2.3 : 1.35}
                    strokeDasharray={edge.status === 'active' ? undefined : '5 4'}
                    markerEnd={
                      edge.status === 'active' ? 'url(#cg-arrow-active)' : 'url(#cg-arrow-warn)'
                    }
                  />
                );
              })}

              {/* Nodes */}
              {graph.nodes.map((node) => {
                const isVisible = visibleNodeIds.has(node.id);
                const isSelected = selectedNode?.id === node.id;
                const inChain = traceChain && tracedNodeIds.has(node.id);
                const chainMuted = traceChain && tracedNodeIds.size > 0 && !inChain;
                const accent = statusHex(node.status);
                const boxW = 176;
                const boxH = 58;
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x - boxW / 2}, ${node.y - boxH / 2})`}
                    opacity={!isVisible ? 0.22 : chainMuted ? 0.42 : 1}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedNodeId(node.id)}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={boxW}
                      height={boxH}
                      rx={12}
                      fill={isSelected ? '#102238' : inChain ? '#0d1d31' : '#0A1726'}
                      stroke={isSelected ? '#6BEAF4' : accent}
                      strokeWidth={isSelected ? 2.3 : inChain ? 1.55 : 1.15}
                    />
                    <circle cx={14} cy={18} r={4} fill={accent} />
                    <text
                      x={24}
                      y={21}
                      fill="#EFF7FC"
                      fontSize="11.5"
                      fontWeight="600"
                      fontFamily="system-ui, -apple-system, sans-serif"
                    >
                      {node.label.slice(0, 20)}
                    </text>
                    <text
                      x={13}
                      y={36}
                      fill="#A5B8C9"
                      fontSize="9.5"
                      fontFamily="ui-monospace, SFMono-Regular, monospace"
                    >
                      {node.sublabel.slice(0, 24)}
                    </text>
                    <text
                      x={13}
                      y={49}
                      fill="#72899D"
                      fontSize="8.5"
                      fontFamily="ui-monospace, SFMono-Regular, monospace"
                    >
                      {node.completenessPct !== null ? `${node.completenessPct}% coverage` : 'On-demand'}
                      {node.missingFields.length > 0 ? ` · ${node.missingFields.length} null` : ''}
                    </text>
                  </g>
                );
              })}

              {/* Edge relation pills rendered above lines in open inter-node gaps */}
              {graph.edges.map((edge) => {
                const from = nodeLookup.get(edge.from);
                const to = nodeLookup.get(edge.to);
                if (!from || !to) return null;
                const dimmed = !visibleNodeIds.has(from.id) || !visibleNodeIds.has(to.id);
                const isSelectedEdge = traceChain
                  ? tracedEdgeIds.has(edge.id)
                  : Boolean(selectedNode && (selectedNode.id === from.id || selectedNode.id === to.id));
                const chainMuted = traceChain && tracedEdgeIds.size > 0 && !isSelectedEdge;
                const control =
                  edge.id === 'e8'
                    ? { x: 240, y: 420 }
                    : edge.id === 'e9'
                      ? { x: 495, y: 346 }
                      : null;
                const midX = control
                  ? 0.25 * from.x + 0.5 * control.x + 0.25 * to.x
                  : (from.x + to.x) / 2;
                const midY = control
                  ? 0.25 * from.y + 0.5 * control.y + 0.25 * to.y
                  : (from.y + to.y) / 2;
                return (
                  <g key={`${edge.id}-label`} opacity={dimmed ? 0.14 : isSelectedEdge ? 1 : chainMuted ? 0.26 : 0.85}>
                    <rect
                      x={midX - 42}
                      y={midY - 8}
                      width={84}
                      height={16}
                      rx={4}
                      fill="#060E1B"
                      stroke={isSelectedEdge ? 'rgba(107, 234, 244, 0.55)' : 'rgba(114, 137, 157, 0.42)'}
                      strokeWidth={0.75}
                    />
                    <text
                      x={midX}
                      y={midY + 3}
                      textAnchor="middle"
                      fill="#A5B8C9"
                      fontSize="8.5"
                      fontFamily="ui-monospace, SFMono-Regular, monospace"
                    >
                      {edge.relation}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          )}

          {/* Accessible keyboard node selector strip */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Select lineage entity">
            {visibleNodes.map((node) => {
              const active = selectedNode?.id === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedNodeId(node.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-cyan-500 bg-cyan-500/14 text-cyan-700 dark:text-cyan-300'
                      : 'ag-hairline text-slate-700 dark:text-slate-300 hover:border-cyan-500/40'
                  }`}
                >
                  {node.label}
                </button>
              );
            })}
          </div>

          <AttributionLine
            items={[
              `Nodes: ${graph.nodes.length}`,
              `Edges: ${graph.edges.length}`,
              `Snapshot: ${graph.generatedAt.slice(0, 19).replace('T', ' ')} UTC`,
            ]}
          />
        </Panel>

        <div className="xl:col-span-4 space-y-5">
          {selectedNode && (
            <Panel material="intelligence" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                    {kindLabel(selectedNode.kind)}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {selectedNode.label}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {selectedNode.sublabel}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-semibold uppercase ${statusBadgeClasses(
                    selectedNode.status
                  )}`}
                >
                  {selectedNode.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
                <div className="p-2.5 rounded-xl border ag-hairline ag-surface-1">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Units</div>
                  <div className="text-slate-900 dark:text-slate-100 mt-0.5 truncate" title={selectedNode.units}>
                    {selectedNode.units}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl border ag-hairline ag-surface-1">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Time Period</div>
                  <div className="text-slate-900 dark:text-slate-100 mt-0.5 truncate" title={selectedNode.period}>
                    {selectedNode.period}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-cyan-500" />
                  Provenance Details
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {selectedNode.details.map((line) => (
                    <li key={line} className="leading-snug flex items-start gap-2">
                      <span className="font-mono text-cyan-500 shrink-0" aria-hidden="true">—</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {lineageTrace && lineageTrace.orderedChainLabels.length > 1 && (
                <div className="p-3 rounded-xl border ag-hairline ag-surface-1 space-y-1.5">
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5" />
                    Multi-Hop Evidence Chain ({lineageTrace.upstreamNodeIds.length} upstream ·{' '}
                    {lineageTrace.downstreamNodeIds.length} downstream)
                  </div>
                  <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                    {lineageTrace.orderedChainLabels.map((lbl, idx) => (
                      <React.Fragment key={`${lbl}-${idx}`}>
                        {idx > 0 && <span aria-hidden="true" className="opacity-45">→</span>}
                        <span
                          className={
                            lbl === selectedNode.label
                              ? 'text-cyan-700 dark:text-cyan-300 font-semibold'
                              : ''
                          }
                        >
                          {lbl}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              {selectedNode.missingFields.length > 0 && (
                <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/8 space-y-1.5">
                  <div className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Missing / On-Demand Fields
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedNode.missingFields.map((field) => (
                      <span
                        key={field}
                        className="px-2 py-0.5 rounded border border-amber-500/35 bg-amber-500/12 text-[11px] font-mono text-amber-800 dark:text-amber-200"
                      >
                        {field}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t ag-hairline">
                {selectedNode.targetModule && (
                  <button
                    type="button"
                    onClick={() => onNavigate(selectedNode.targetModule!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold transition-colors"
                  >
                    Open Module
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {onAskCopilot && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskCopilot(
                        `@ARCHIVIST Explain provenance, unit compatibility, and reliability for node "${selectedNode.label}" at ${bundle.location.name}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ag-hairline text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                    Inspect in Copilot
                  </button>
                )}
              </div>
            </Panel>
          )}

          <Panel surface={2} className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <ShieldAlert className="w-4 h-4 text-amber-500" />
              Compatibility & Missing-Field Audit
            </div>
            {graph.warnings.length === 0 ? (
              <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/8 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  All active telemetry matrices are live, complete, and time-window aligned.
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {graph.warnings.map((w) => (
                  <div
                    key={w.id}
                    className={`p-3 rounded-xl border text-xs space-y-1 ${
                      w.severity === 'missing'
                        ? 'border-rose-500/40 bg-rose-500/8 text-rose-800 dark:text-rose-200'
                        : 'border-amber-500/40 bg-amber-500/8 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    <div className="font-semibold">{w.title}</div>
                    <div className="opacity-90 leading-relaxed">{w.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
