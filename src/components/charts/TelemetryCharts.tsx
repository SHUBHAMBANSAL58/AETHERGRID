import React, { useEffect, useId, useState } from 'react';
import { Download, Maximize2, Table2, X } from 'lucide-react';
import {
  buildChartMetadataItems,
  buildHourlyHeatGrid,
  computeChartBounds,
  computeHistogramBins,
  computeWindRoseBins,
  formatWindSpeed,
  getWindRoseLegendLabels,
  isNonNegativeMetricLabel,
  summarizeWindRoseInsights,
  windUnitLabel,
  type StationPollutantRadarProfile,
} from '../../lib/analytics';
import { escapeCsvCell, triggerFileDownload } from '../../lib/exporters';
import type { HourlyForecastPoint, TempUnit, WindUnit } from '../../types/aethergrid';

export interface ChartSeries {
  name: string;
  color: string;
  dashed?: boolean;
  values: (number | null)[];
  unit?: string;
}

export interface ChartMetadata {
  location?: string;
  period?: string;
  unit?: string;
  source?: string;
  limitation?: string;
}

export function DualLineChart({
  labels,
  series,
  height = 228,
  yUnit = '',
  dualAxis = false,
  title = 'Telemetry Series',
  meta,
}: {
  labels: string[];
  series: ChartSeries[];
  height?: number;
  yUnit?: string;
  dualAxis?: boolean;
  title?: string;
  meta?: ChartMetadata;
}) {
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [zoomPreset, setZoomPreset] = useState<'all' | 'first-half' | 'second-half' | 'tail-25'>('all');

  useEffect(() => {
    setZoomPreset('all');
  }, [labels.length]);

  const sliceRange = React.useMemo(() => {
    const n = labels.length;
    if (n < 12 || zoomPreset === 'all') return { start: 0, end: n };
    if (zoomPreset === 'first-half') return { start: 0, end: Math.max(4, Math.ceil(n / 2)) };
    if (zoomPreset === 'second-half') return { start: Math.floor(n / 2), end: n };
    const tailLen = Math.max(4, Math.ceil(n * 0.3));
    return { start: n - tailLen, end: n };
  }, [labels.length, zoomPreset]);

  const zoomedLabels = React.useMemo(
    () => labels.slice(sliceRange.start, sliceRange.end),
    [labels, sliceRange]
  );
  const zoomedSeries = React.useMemo(
    () => series.map((s) => ({ ...s, values: s.values.slice(sliceRange.start, sliceRange.end) })),
    [series, sliceRange]
  );

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);
  const width = 760;
  const padL = 48;
  const padR = dualAxis ? 46 : 16;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const visibleSeries = zoomedSeries.filter((s) => !hiddenSeries[s.name]);
  const activeSeries = visibleSeries.length > 0 ? visibleSeries : zoomedSeries;

  const allVals = activeSeries
    .flatMap((s) => s.values)
    .filter((v): v is number => v !== null && !Number.isNaN(v));

  if (zoomedLabels.length === 0 || allVals.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed ag-hairline rounded-xl">
        No numeric observations available for this interval.
      </div>
    );
  }

  const computeBoundsOrSmart = (
    vals: (number | null | undefined)[],
    nonNeg: boolean,
    isPct = false
  ) =>
    computeChartBounds(vals, {
      nonNegative: nonNeg,
      flatZeroUpper: isPct ? 100 : 10,
    });

  const primaryNonNeg =
    isNonNegativeMetricLabel(yUnit) ||
    isNonNegativeMetricLabel(activeSeries[0]?.unit) ||
    isNonNegativeMetricLabel(activeSeries[0]?.name);

  const primaryBounds = dualAxis
    ? computeBoundsOrSmart(activeSeries[0]?.values ?? [], primaryNonNeg)
    : computeBoundsOrSmart(allVals, activeSeries.every((s) => isNonNegativeMetricLabel(s.unit ?? s.name)));

  const secondarySeries = activeSeries.slice(1);
  const secondaryNonNeg =
    secondarySeries.length > 0 &&
    secondarySeries.every((s) => isNonNegativeMetricLabel(s.unit ?? s.name));
  const secondaryIsPct =
    secondarySeries.length > 0 &&
    secondarySeries.some((s) => (s.unit ?? s.name).includes('%'));

  const secondaryBounds =
    dualAxis && secondarySeries.length > 0
      ? computeBoundsOrSmart(
          secondarySeries.flatMap((s) => s.values),
          secondaryNonNeg,
          secondaryIsPct
        )
      : primaryBounds;

  const xFor = (i: number) =>
    zoomedLabels.length === 1 ? padL + innerW / 2 : padL + (i / (zoomedLabels.length - 1)) * innerW;
  const yForSeries = (v: number, sIdx: number) => {
    const b = dualAxis && sIdx > 0 ? secondaryBounds : primaryBounds;
    return padT + innerH - ((v - b.lo) / (b.hi - b.lo)) * innerH;
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    y: padT + innerH * t,
    val: primaryBounds.lo + (primaryBounds.hi - primaryBounds.lo) * (1 - t),
    valRight: secondaryBounds.lo + (secondaryBounds.hi - secondaryBounds.lo) * (1 - t),
  }));

  const stepLabel = Math.max(1, Math.floor(zoomedLabels.length / 6));

  const toggleSeries = (name: string) => {
    setHiddenSeries((prev) => {
      const next = { ...prev, [name]: !prev[name] };
      const remaining = series.filter((s) => !next[s.name]);
      if (remaining.length === 0) return prev;
      return next;
    });
  };

  const handleDownloadCsv = () => {
    const header = ['Label', ...series.map((s) => s.name)].map(escapeCsvCell).join(',');
    const rows = labels.map((lbl, idx) =>
      [lbl, ...series.map((s) => s.values[idx] ?? '')].map(escapeCsvCell).join(',')
    );
    triggerFileDownload(
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_series.csv`,
      'text/csv;charset=utf-8;',
      [header, ...rows].join('\n')
    );
  };

  const handleDownloadSvg = (svgDomId: string) => {
    const svgEl = document.getElementById(svgDomId);
    if (!svgEl) return;
    const isDark = document.documentElement.classList.contains('dark');
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '1520');
    clone.setAttribute('height', String(Math.round((Number(svgEl.getAttribute('viewBox')?.split(' ')[3] || height) / 760) * 1520)));

    // Resolve Tailwind utility classes to explicit inline attributes for standalone SVG viewers
    clone.querySelectorAll('text').forEach((node) => {
      const cls = node.getAttribute('class') || '';
      if (cls.includes('amber')) {
        node.setAttribute('fill', isDark ? '#fbbf24' : '#d97706');
      } else {
        node.setAttribute('fill', isDark ? '#94a3b8' : '#475569');
      }
      node.setAttribute('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace');
      node.setAttribute('font-size', '10');
    });
    clone.querySelectorAll('line').forEach((node) => {
      if (!node.getAttribute('stroke')) {
        node.setAttribute('stroke', isDark ? 'rgba(51, 65, 85, 0.7)' : 'rgba(203, 213, 225, 0.85)');
      }
    });

    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('width', '100%');
    bgRect.setAttribute('height', '100%');
    bgRect.setAttribute('rx', '12');
    bgRect.setAttribute('fill', isDark ? '#071020' : '#f8fafc');
    clone.insertBefore(bgRect, clone.firstChild);

    const serializer = new XMLSerializer();
    const svgString = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
    triggerFileDownload(
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_chart.svg`,
      'image/svg+xml;charset=utf-8;',
      svgString
    );
  };

  const renderChartBody = (chartHeight: number, prefix: string) => (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {series.map((s) => {
            const isHidden = Boolean(hiddenSeries[s.name]);
            return (
              <button
                key={s.name}
                type="button"
                onClick={() => toggleSeries(s.name)}
                aria-pressed={!isHidden}
                className={`inline-flex items-center gap-1.5 transition-opacity ${
                  isHidden ? 'opacity-40' : 'opacity-100'
                } text-slate-700 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300`}
                title={`Toggle ${s.name} visibility`}
              >
                <span
                  className="inline-block w-3.5 h-0.5 rounded-full"
                  style={{
                    backgroundColor: s.dashed ? 'transparent' : s.color,
                    borderTop: s.dashed ? `2px dashed ${s.color}` : undefined,
                  }}
                />
                <span>{s.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {labels.length >= 12 && (
            <div className="flex items-center gap-1 rounded-lg border ag-hairline p-0.5 text-[10px] font-mono">
              {(
                [
                  { id: 'all', lbl: 'All' },
                  { id: 'first-half', lbl: '1st Half' },
                  { id: 'second-half', lbl: '2nd Half' },
                  { id: 'tail-25', lbl: 'Recent' },
                ] as const
              ).map((zp) => (
                <button
                  key={zp.id}
                  type="button"
                  onClick={() => {
                    setZoomPreset(zp.id);
                    setHoverIdx(null);
                  }}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    zoomPreset === zp.id
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {zp.lbl}
                </button>
              ))}
            </div>
          )}
          {hoverIdx !== null && zoomedLabels[hoverIdx] ? (
            <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-2.5">
              <span className="text-slate-500 dark:text-slate-400">{zoomedLabels[hoverIdx]}</span>
              {activeSeries.map((s) => {
                const v = s.values[hoverIdx];
                return (
                  <span key={s.name} style={{ color: s.color }} className="font-semibold">
                    {s.name}: {v !== null && v !== undefined ? `${v.toFixed(1)}${s.unit ?? yUnit}` : '—'}
                  </span>
                );
              })}
            </div>
          ) : (
            <div className="hidden sm:block text-[11px] font-mono text-slate-400 dark:text-slate-500">
              Hover for crosshair · Click legend to filter
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
            aria-label="Toggle accessible chart data table"
            title="Toggle data table view"
            className={`p-1 rounded-md transition-colors ${
              showTable
                ? 'text-cyan-600 dark:text-cyan-300 bg-cyan-500/15'
                : 'text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            aria-label="Export chart series as CSV"
            title="Export chart CSV"
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-mono text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownloadSvg(`${prefix}-svg`)}
            aria-label="Export high-resolution SVG chart"
            title="Export high-resolution SVG"
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-mono text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>SVG</span>
          </button>
          {!expanded && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Expand chart focus view"
              title="Expand chart focus view"
              className="p-1 rounded-md text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <svg
        id={`${prefix}-svg`}
        viewBox={`0 0 ${width} ${chartHeight}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label={`${title} time-series chart`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          {activeSeries.map((s, idx) => (
            <linearGradient
              key={`grad-${s.name}`}
              id={`${prefix}-area-${idx}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor={s.color} stopOpacity={idx === 0 ? 0.24 : 0.1} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>

        {yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={padL}
              x2={width - padR}
              y1={t.y}
              y2={t.y}
              className="stroke-slate-200/80 dark:stroke-slate-800/90"
              strokeWidth={1}
            />
            <text
              x={padL - 7}
              y={t.y + 3.5}
              textAnchor="end"
              className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
            >
              {t.val.toFixed(1)}
            </text>
            {dualAxis && activeSeries.length > 1 && (
              <text
                x={width - padR + 7}
                y={t.y + 3.5}
                textAnchor="start"
                className="fill-amber-500/80 dark:fill-amber-400/80 text-[10px] font-mono"
              >
                {secondaryBounds.hi - secondaryBounds.lo <= 8
                  ? t.valRight.toFixed(1)
                  : Math.round(t.valRight).toString()}
              </text>
            )}
          </g>
        ))}

        {activeSeries.map((s, sIdx) => {
          const segments: { path: string; areaPath: string }[] = [];
          let currentPts: { x: number; y: number }[] = [];

          const flush = () => {
            if (currentPts.length === 0) return;
            const path = currentPts
              .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
              .join(' ');
            const first = currentPts[0];
            const last = currentPts[currentPts.length - 1];
            const baseY = (padT + innerH).toFixed(1);
            const areaPath = `${path} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
            segments.push({ path, areaPath });
            currentPts = [];
          };

          s.values.forEach((v, idx) => {
            if (v === null || Number.isNaN(v)) {
              flush();
            } else {
              currentPts.push({ x: xFor(idx), y: yForSeries(v, sIdx) });
            }
          });
          flush();

          return segments.map((seg, segIdx) => (
            <g key={`${s.name}-${segIdx}`}>
              {!s.dashed && (
                <path d={seg.areaPath} fill={`url(#${prefix}-area-${sIdx})`} />
              )}
              <path
                d={seg.path}
                fill="none"
                stroke={s.color}
                strokeWidth={2.2}
                strokeDasharray={s.dashed ? '5 4' : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          ));
        })}

        {zoomedLabels.map((lbl, idx) => {
          const x = xFor(idx);
          const showLbl = idx % stepLabel === 0 || idx === zoomedLabels.length - 1;
          return (
            <g key={idx}>
              {showLbl && (
                <text
                  x={x}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                >
                  {lbl}
                </text>
              )}
              <rect
                x={x - innerW / Math.max(zoomedLabels.length * 2, 1)}
                y={padT}
                width={Math.max(8, innerW / Math.max(zoomedLabels.length, 1))}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            </g>
          );
        })}

        {hoverIdx !== null && (
          <g pointerEvents="none">
            <line
              x1={xFor(hoverIdx)}
              x2={xFor(hoverIdx)}
              y1={padT}
              y2={padT + innerH}
              className="stroke-cyan-500/60"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            {activeSeries.map((s, sIdx) => {
              const v = s.values[hoverIdx];
              if (v === null || v === undefined || Number.isNaN(v)) return null;
              const cx = xFor(hoverIdx);
              const cy = yForSeries(v, sIdx);
              return (
                <g key={s.name}>
                  <circle cx={cx} cy={cy} r={6.5} fill={s.color} fillOpacity={0.22} />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={3.5}
                    fill={s.color}
                    className="stroke-white dark:stroke-[#0A0F1B]"
                    strokeWidth={1.6}
                  />
                </g>
              );
            })}
          </g>
        )}
      </svg>

      {showTable && (
        <div className="mt-3 max-h-52 overflow-auto rounded-xl border ag-hairline ag-surface-1">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <caption className="sr-only">{title} tabular observations</caption>
            <thead className="sticky top-0 ag-surface-2 border-b ag-hairline text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 px-3 font-medium">Interval</th>
                {activeSeries.map((s) => (
                  <th key={s.name} className="py-2 px-3 font-medium">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
              {zoomedLabels.map((lbl, idx) => (
                <tr key={`${lbl}-${idx}`}>
                  <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{lbl}</td>
                  {activeSeries.map((s) => {
                    const val = s.values[idx];
                    return (
                      <td key={s.name} className="py-1.5 px-3 text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {val !== null && val !== undefined && !Number.isNaN(val)
                          ? `${val.toFixed(1)}${s.unit ?? yUnit}`
                          : 'Unavailable'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );

  const metaItems = buildChartMetadataItems(meta);

  return (
    <div className="w-full">
      {renderChartBody(height, uid)}
      {metaItems.length > 0 && (
        <div className="mt-2 pt-2 border-t ag-hairline flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
          {metaItems.map((item, idx) => (
            <span key={`${item}-${idx}`} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true" className="opacity-60">·</span>}
              <span>{item}</span>
            </span>
          ))}
        </div>
      )}

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-label="Expanded chart focus view"
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-5xl rounded-2xl border ag-surface-elevated p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b ag-hairline pb-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {title} — Focus Inspection
              </div>
              <button
                type="button"
                aria-label="Close expanded chart"
                onClick={() => setExpanded(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderChartBody(340, `${uid}-exp`)}
          </div>
        </div>
      )}
    </div>
  );
}

export function BarSeriesChart({
  items,
  height = 176,
  unit = '',
  barColor = '#06B6D4',
}: {
  items: { label: string; value: number | null; color?: string }[];
  height?: number;
  unit?: string;
  barColor?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 760;
  const padL = 44;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const valid = items.map((x) => x.value).filter((v): v is number => v !== null && !Number.isNaN(v));
  if (items.length === 0 || valid.length === 0) {
    return (
      <div className="h-36 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed ag-hairline rounded-xl">
        No measurements available for bar distribution.
      </div>
    );
  }

  const maxV = Math.max(1, ...valid) * 1.12;
  const slotW = innerW / items.length;
  const barW = Math.max(5, Math.min(36, slotW * 0.64));
  const stepLabel = Math.max(1, Math.floor(items.length / 8));

  return (
    <div className="w-full">
      <div className="h-5 mb-1.5 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
        {hoverIdx !== null && items[hoverIdx]
          ? `${items[hoverIdx].label}: ${items[hoverIdx].value !== null ? `${items[hoverIdx].value?.toFixed(1)} ${unit}` : 'Unavailable'}`
          : 'Hover any bar to inspect exact measurement'}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label="Bar distribution chart"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={`${uid}-bar-default`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={barColor} stopOpacity={0.95} />
            <stop offset="100%" stopColor={barColor} stopOpacity={0.45} />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t, i) => {
          const y = padT + innerH * (1 - t);
          return (
            <g key={i}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                className="stroke-slate-200/80 dark:stroke-slate-800/90"
                strokeWidth={1}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                {(maxV * t).toFixed(0)}
              </text>
            </g>
          );
        })}

        {items.map((item, idx) => {
          const x = padL + idx * slotW + (slotW - barW) / 2;
          const v = item.value ?? 0;
          const h = item.value !== null ? (Math.max(0, v) / maxV) * innerH : 0;
          const y = padT + innerH - h;
          const showLbl = idx % stepLabel === 0 || idx === items.length - 1;
          const isHover = hoverIdx === idx;
          return (
            <g key={`${item.label}-${idx}`} onMouseEnter={() => setHoverIdx(idx)}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(2, h)}
                rx={3}
                fill={item.color ?? `url(#${uid}-bar-default)`}
                opacity={hoverIdx === null || isHover ? 0.95 : 0.42}
              />
              {showLbl && (
                <text
                  x={x + barW / 2}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                >
                  {item.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function RadarRiskChart({
  axes,
}: {
  axes: { label: string; value: number | null }[];
}) {
  const uid = useId().replace(/:/g, '');
  const size = 290;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 92;
  const count = axes.length;

  const pointAt = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  const vertices = axes.map((a, idx) => pointAt(idx, (a.value ?? 0) / 100));
  const polygonPoints = vertices.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-full max-w-[290px] mx-auto h-auto select-none"
      role="img"
      aria-label="Multi-hazard environmental risk radar chart"
    >
      <defs>
        <radialGradient id={`${uid}-radar-fill`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#0891b2" stopOpacity="0.34" />
        </radialGradient>
      </defs>

      {[0.25, 0.5, 0.75, 1].map((ring) => {
        const pts = axes
          .map((_, idx) => {
            const p = pointAt(idx, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <polygon
            key={ring}
            points={pts}
            fill="none"
            className="stroke-slate-300 dark:stroke-slate-700/80"
            strokeWidth={1}
          />
        );
      })}

      {axes.map((a, idx) => {
        const edge = pointAt(idx, 1);
        const lbl = pointAt(idx, 1.24);
        return (
          <g key={a.label}>
            <line
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              className="stroke-slate-300 dark:stroke-slate-700/80"
              strokeWidth={1}
            />
            <text
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-slate-600 dark:fill-slate-300 text-[10px] font-mono"
            >
              {a.label}
            </text>
          </g>
        );
      })}

      <polygon
        points={polygonPoints}
        fill={`url(#${uid}-radar-fill)`}
        stroke="#06b6d4"
        strokeWidth={2}
      />

      {vertices.map((pt, idx) => (
        <circle
          key={axes[idx].label}
          cx={pt.x}
          cy={pt.y}
          r={3.4}
          fill="#22d3ee"
          className="stroke-white dark:stroke-[#0A0F1B]"
          strokeWidth={1.4}
        />
      ))}
    </svg>
  );
}

export function CalendarHeatmapChart({
  cells,
  unit = '',
  selectedIndex = null,
  onSelectIndex,
}: {
  cells: { label: string; value: number | null; detail?: string }[];
  unit?: string;
  selectedIndex?: number | null;
  onSelectIndex?: (idx: number) => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const valid = cells.map((c) => c.value).filter((v): v is number => v !== null && !Number.isNaN(v));
  const minV = valid.length ? Math.min(...valid) : 0;
  const maxV = valid.length ? Math.max(...valid) : 1;
  const span = Math.max(0.1, maxV - minV);

  const colorFor = (val: number | null) => {
    if (val === null || Number.isNaN(val)) return 'rgba(100, 116, 139, 0.22)';
    const t = Math.max(0, Math.min(1, (val - minV) / span));
    if (t < 0.33) return `rgba(14, 165, 233, ${(0.28 + t * 1.4).toFixed(2)})`;
    if (t < 0.66) return `rgba(20, 184, 166, ${(0.4 + (t - 0.33) * 1.3).toFixed(2)})`;
    return `rgba(245, 158, 11, ${(0.45 + (t - 0.66) * 1.4).toFixed(2)})`;
  };

  const activeIdx = hoverIdx ?? selectedIndex;
  const activeCell = activeIdx !== null && activeIdx !== undefined ? cells[activeIdx] : null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
        <div>
          {activeCell
            ? `${activeCell.label}: ${activeCell.value !== null ? `${activeCell.value.toFixed(1)}${unit}` : 'Unavailable'}${activeCell.detail ? ` · ${activeCell.detail}` : ''}`
            : 'Select or hover any day tile to inspect historical observation'}
        </div>
        {valid.length > 0 && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Range: {minV.toFixed(1)}{unit} to {maxV.toFixed(1)}{unit}
          </div>
        )}
      </div>

      <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-15 gap-1.5">
        {cells.map((cell, idx) => {
          const isSelected = selectedIndex === idx;
          return (
            <button
              key={`${cell.label}-${idx}`}
              type="button"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => onSelectIndex?.(idx)}
              aria-label={`${cell.label}: ${cell.value !== null ? `${cell.value.toFixed(1)}${unit}` : 'Unavailable'}`}
              title={`${cell.label}: ${cell.value !== null ? `${cell.value.toFixed(1)}${unit}` : 'Unavailable'}`}
              className={`h-8 rounded-md border text-[10px] font-mono tabular-nums flex items-center justify-center transition-transform ${
                isSelected
                  ? 'border-cyan-400 ring-2 ring-cyan-400/50 scale-105 text-slate-900 dark:text-white font-semibold'
                  : 'border-slate-300/40 dark:border-slate-700/60 text-slate-800 dark:text-slate-200 hover:scale-105'
              }`}
              style={{ backgroundColor: colorFor(cell.value) }}
            >
              {cell.label.slice(-2)}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm inline-block bg-sky-500/45 border border-sky-400/40" />
            Cooler ({valid.length > 0 ? `${minV.toFixed(1)}${unit}` : '—'})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm inline-block bg-teal-500/55 border border-teal-400/40" />
            Mid ({valid.length > 0 ? `${((minV + maxV) / 2).toFixed(1)}${unit}` : '—'})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm inline-block bg-amber-500/65 border border-amber-400/40" />
            Warmer ({valid.length > 0 ? `${maxV.toFixed(1)}${unit}` : '—'})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm inline-block bg-slate-500/25 border border-slate-500/40" />
            Missing
          </span>
        </div>
        <span>Click any day tile to scrub</span>
      </div>
    </div>
  );
}

export function ScatterRegressionChart({
  points,
  xLabel,
  yLabel,
  xUnit = '',
  yUnit = '',
  height = 220,
}: {
  points: { label: string; x: number | null; y: number | null }[];
  xLabel: string;
  yLabel: string;
  xUnit?: string;
  yUnit?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const valid = points.filter(
    (p): p is { label: string; x: number; y: number } =>
      p.x !== null && p.y !== null && Number.isFinite(p.x) && Number.isFinite(p.y)
  );

  if (valid.length < 3) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed ag-hairline rounded-xl">
        Insufficient paired non-null observations for scatter correlation plot.
      </div>
    );
  }

  const width = 620;
  const padL = 48;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const xs = valid.map((p) => p.x);
  const ys = valid.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(1e-3, maxX - minX);
  const spanY = Math.max(1e-3, maxY - minY);

  const xFor = (x: number) => padL + ((x - minX) / spanX) * innerW;
  const yFor = (y: number) => padT + innerH - ((y - minY) / spanY) * innerH;

  // Compute least-squares linear fit over valid pairs
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  for (const p of valid) {
    num += (p.x - meanX) * (p.y - meanY);
    den += (p.x - meanX) ** 2;
  }
  const slope = den > 1e-9 ? num / den : 0;
  const intercept = meanY - slope * meanX;
  const lineY1 = intercept + slope * minX;
  const lineY2 = intercept + slope * maxX;

  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
        <span>
          {hoverIdx !== null && valid[hoverIdx]
            ? `${valid[hoverIdx].label} · ${xLabel}: ${valid[hoverIdx].x.toFixed(1)}${xUnit} | ${yLabel}: ${valid[hoverIdx].y.toFixed(1)}${yUnit}`
            : `n = ${valid.length} paired hourly points · Slope ${slope.toFixed(2)} ${yUnit}/${xUnit || 'unit'}`}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label={`${xLabel} vs ${yLabel} scatter regression plot`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0, 0.5, 1].map((t, idx) => {
          const y = padT + innerH * (1 - t);
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                className="stroke-slate-200/80 dark:stroke-slate-800/90"
                strokeWidth={1}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                {(minY + spanY * t).toFixed(1)}
              </text>
            </g>
          );
        })}

        <line
          x1={xFor(minX)}
          y1={yFor(Math.max(minY, Math.min(maxY, lineY1)))}
          x2={xFor(maxX)}
          y2={yFor(Math.max(minY, Math.min(maxY, lineY2)))}
          stroke="#f59e0b"
          strokeWidth={1.8}
          strokeDasharray="5 4"
        />

        {valid.map((pt, idx) => {
          const isHover = hoverIdx === idx;
          return (
            <circle
              key={`${pt.label}-${idx}`}
              cx={xFor(pt.x)}
              cy={yFor(pt.y)}
              r={isHover ? 5.5 : 3.6}
              fill={isHover ? '#f59e0b' : '#06b6d4'}
              fillOpacity={0.82}
              className="stroke-white dark:stroke-[#0A0F1B] cursor-pointer"
              strokeWidth={1.2}
              onMouseEnter={() => setHoverIdx(idx)}
            />
          );
        })}

        <text
          x={padL}
          y={height - 8}
          className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
        >
          {minX.toFixed(1)} {xUnit}
        </text>
        <text
          x={padL + innerW / 2}
          y={height - 8}
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
        >
          {xLabel}
        </text>
        <text
          x={width - padR}
          y={height - 8}
          textAnchor="end"
          className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
        >
          {maxX.toFixed(1)} {xUnit}
        </text>
      </svg>
    </div>
  );
}

export function DistributionHistogramChart({
  values,
  unit = '',
  binCount = 6,
  barColor = '#14B8A6',
}: {
  values: (number | null | undefined)[];
  unit?: string;
  binCount?: number;
  barColor?: string;
}) {
  const bins = React.useMemo(() => computeHistogramBins(values, binCount), [values, binCount]);
  return (
    <BarSeriesChart
      items={bins.map((b) => ({
        label: b.label,
        value: b.count,
        color: barColor,
      }))}
      unit={`days (${unit || 'count'})`}
      barColor={barColor}
      height={165}
    />
  );
}

export function WindRoseChart({
  hourly,
  windUnit = 'kmh',
}: {
  hourly: HourlyForecastPoint[];
  windUnit?: WindUnit;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const rose = React.useMemo(() => computeWindRoseBins(hourly), [hourly]);
  const windInsights = React.useMemo(
    () => summarizeWindRoseInsights(hourly, windUnit),
    [hourly, windUnit]
  );

  if (rose.totalObservations === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed ag-hairline rounded-xl">
        No hourly wind direction &amp; speed observations available for wind rose binning.
      </div>
    );
  }

  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 96;
  const maxPct = Math.max(15, ...rose.sectors.map((s) => s.pct));
  const halfAngleRad = (17 * Math.PI) / 180; // 34° petal arc so 8 petals breathe cleanly

  const makeWedgePath = (angleDeg: number, innerFrac: number, outerFrac: number) => {
    const theta = ((angleDeg - 90) * Math.PI) / 180;
    const a1 = theta - halfAngleRad;
    const a2 = theta + halfAngleRad;
    const rIn = innerFrac * maxR;
    const rOut = outerFrac * maxR;
    if (rOut <= rIn) return '';
    const x1 = cx + Math.cos(a1) * rIn;
    const y1 = cy + Math.sin(a1) * rIn;
    const x2 = cx + Math.cos(a1) * rOut;
    const y2 = cy + Math.sin(a1) * rOut;
    const x3 = cx + Math.cos(a2) * rOut;
    const y3 = cy + Math.sin(a2) * rOut;
    const x4 = cx + Math.cos(a2) * rIn;
    const y4 = cy + Math.sin(a2) * rIn;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} A ${rOut.toFixed(1)} ${rOut.toFixed(1)} 0 0 1 ${x3.toFixed(1)} ${y3.toFixed(1)} L ${x4.toFixed(1)} ${y4.toFixed(1)} A ${rIn.toFixed(1)} ${rIn.toFixed(1)} 0 0 0 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
  };

  const activeBin = hoverIdx !== null ? rose.sectors[hoverIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
        <div>
          {activeBin
            ? `${activeBin.sector}: ${activeBin.pct}% (${activeBin.totalCount}/${rose.totalObservations}h) · Max ${formatWindSpeed(activeBin.maxSpeedKmh, windUnit)}`
            : `Dominant: ${rose.dominantSector ?? '—'} · ${rose.totalObservations} hourly vectors binned`}
        </div>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          aria-pressed={showTable}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] transition-colors ${
            showTable
              ? 'border-cyan-500 text-cyan-600 dark:text-cyan-300 bg-cyan-500/10'
              : 'ag-hairline text-slate-500 dark:text-slate-400 hover:border-cyan-500/40'
          }`}
        >
          <Table2 className="w-3 h-3" />
          {showTable ? 'Hide Table' : 'Table'}
        </button>
      </div>

      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[280px] mx-auto h-auto select-none"
        role="img"
        aria-label={`8-sector wind rose showing dominant flow from ${rose.dominantSector ?? 'unknown'}`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0.33, 0.66, 1].map((ring) => (
          <circle
            key={ring}
            cx={cx}
            cy={cy}
            r={maxR * ring}
            fill="none"
            className="stroke-slate-300/80 dark:stroke-slate-700/80"
            strokeDasharray={ring < 1 ? '3 3' : undefined}
            strokeWidth={1}
          />
        ))}

        {[0, 45, 90, 135].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const dx = Math.cos(rad) * maxR;
          const dy = Math.sin(rad) * maxR;
          return (
            <line
              key={deg}
              x1={cx - dx}
              y1={cy - dy}
              x2={cx + dx}
              y2={cy + dy}
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth={1}
            />
          );
        })}

        {rose.sectors.map((bin, idx) => {
          const theta = ((bin.angleDeg - 90) * Math.PI) / 180;
          const lx = cx + Math.cos(theta) * (maxR + 16);
          const ly = cy + Math.sin(theta) * (maxR + 16);
          const totalFrac = bin.pct / maxPct;
          const fLight = totalFrac * (bin.totalCount > 0 ? bin.lightCount / bin.totalCount : 0);
          const fMod = fLight + totalFrac * (bin.totalCount > 0 ? bin.moderateCount / bin.totalCount : 0);
          const fFresh = fMod + totalFrac * (bin.totalCount > 0 ? bin.freshCount / bin.totalCount : 0);
          const fStrong = totalFrac;
          const isDim = hoverIdx !== null && hoverIdx !== idx;

          return (
            <g
              key={bin.sector}
              opacity={isDim ? 0.45 : 1}
              className="cursor-pointer transition-opacity"
              onMouseEnter={() => setHoverIdx(idx)}
            >
              {bin.lightCount > 0 && (
                <path d={makeWedgePath(bin.angleDeg, 0.06, Math.max(0.08, fLight))} fill="#06b6d4" fillOpacity={0.85} />
              )}
              {bin.moderateCount > 0 && (
                <path d={makeWedgePath(bin.angleDeg, Math.max(0.06, fLight), fMod)} fill="#14b8a6" fillOpacity={0.88} />
              )}
              {bin.freshCount > 0 && (
                <path d={makeWedgePath(bin.angleDeg, Math.max(0.06, fMod), fFresh)} fill="#f59e0b" fillOpacity={0.9} />
              )}
              {bin.strongCount > 0 && (
                <path d={makeWedgePath(bin.angleDeg, Math.max(0.06, fFresh), fStrong)} fill="#f43f5e" fillOpacity={0.92} />
              )}
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-slate-600 dark:fill-slate-300 text-[10px] font-mono font-semibold"
              >
                {bin.sector}
              </text>
            </g>
          );
        })}

        <circle cx={cx} cy={cy} r={5} className="fill-slate-900 dark:fill-slate-100" />
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-mono text-slate-500 dark:text-slate-400">
        {getWindRoseLegendLabels(windUnit).map((label, idx) => {
          const swatches = ['bg-cyan-500', 'bg-teal-500', 'bg-amber-500', 'bg-rose-500'];
          return (
            <span key={label} className="inline-flex items-center gap-1">
              <span className={`w-2.5 h-2.5 rounded-sm ${swatches[idx]}`} /> {label}
            </span>
          );
        })}
      </div>

      <div
        className="rounded-lg border ag-hairline ag-surface-1 px-2.5 py-1.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 text-center"
        data-testid="wind-rose-insights"
      >
        {windInsights.summaryLine}
      </div>

      {showTable && (
        <div className="max-h-48 overflow-auto rounded-xl border ag-hairline ag-surface-1">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <caption className="sr-only">8-sector wind rose frequency breakdown</caption>
            <thead className="sticky top-0 ag-surface-2 border-b ag-hairline text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-1.5 px-2.5">Sector</th>
                <th className="py-1.5 px-2.5 text-right">Share</th>
                <th className="py-1.5 px-2.5 text-right">Hours</th>
                <th className="py-1.5 px-2.5 text-right">Peak Speed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
              {rose.sectors.map((bin) => (
                <tr key={bin.sector}>
                  <td className="py-1 px-2.5 font-semibold">{bin.sector}</td>
                  <td className="py-1 px-2.5 text-right">{bin.pct}%</td>
                  <td className="py-1 px-2.5 text-right">{bin.totalCount}</td>
                  <td className="py-1 px-2.5 text-right">
                    {formatWindSpeed(bin.maxSpeedKmh, windUnit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function HourlyHeatmapChart({
  hourly,
  tempUnit = 'C',
  windUnit = 'kmh',
}: {
  hourly: HourlyForecastPoint[];
  tempUnit?: TempUnit;
  windUnit?: WindUnit;
}) {
  const [metric, setMetric] = useState<'temperature' | 'precipitation' | 'wind'>('temperature');
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);

  const grid = React.useMemo(
    () => buildHourlyHeatGrid(hourly, metric, tempUnit, windUnit),
    [hourly, metric, tempUnit, windUnit]
  );

  if (grid.rows.length === 0 || grid.minValue === null || grid.maxValue === null) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed ag-hairline rounded-xl">
        No multi-day hourly forecast intervals available for diurnal matrix.
      </div>
    );
  }

  const span = Math.max(0.5, grid.maxValue - grid.minValue);
  const cellBg = (val: number | null) => {
    if (val === null) return 'rgba(100, 116, 139, 0.16)';
    const t = Math.max(0, Math.min(1, (val - grid.minValue!) / span));
    if (metric === 'precipitation') {
      return `rgba(14, 165, 233, ${(0.14 + t * 0.72).toFixed(2)})`;
    }
    if (metric === 'wind') {
      return `rgba(20, 184, 166, ${(0.16 + t * 0.72).toFixed(2)})`;
    }
    if (t < 0.45) return `rgba(6, 182, 212, ${(0.22 + t * 1.1).toFixed(2)})`;
    return `rgba(245, 158, 11, ${(0.3 + (t - 0.45) * 1.1).toFixed(2)})`;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
          {hoverInfo ?? `Range: ${grid.minValue}${grid.unit} to ${grid.maxValue}${grid.unit} across 3-hour blocks`}
        </div>
        <div className="inline-flex rounded-lg border ag-hairline p-0.5 text-[11px] font-mono">
          {(
            [
              { id: 'temperature', lbl: `Temp (°${tempUnit})` },
              { id: 'precipitation', lbl: 'Rain %' },
              { id: 'wind', lbl: `Wind ${windUnitLabel(windUnit)}` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setMetric(opt.id);
                setHoverInfo(null);
              }}
              className={`px-2 py-1 rounded transition-colors ${
                metric === opt.id
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[460px] space-y-1.5">
          <div className="grid grid-cols-[64px_repeat(8,minmax(0,1fr))] gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
            <div>Day</div>
            {grid.hourBlocks.map((hb) => (
              <div key={hb} className="text-center">
                {hb}:00
              </div>
            ))}
          </div>
          {grid.rows.map((row) => (
            <div key={row.dayLabel} className="grid grid-cols-[64px_repeat(8,minmax(0,1fr))] gap-1.5 items-center">
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                {row.dayLabel}
              </div>
              {row.cells.map((cell, idx) => {
                const displayVal =
                  cell && cell.value !== null ? `${cell.value.toFixed(metric === 'precipitation' ? 0 : 1)}` : '—';
                const info = cell
                  ? `${row.dayLabel} ${cell.hourLabel}: ${cell.value !== null ? `${cell.value}${grid.unit}` : 'Unavailable'}`
                  : `${row.dayLabel} ${grid.hourBlocks[idx]}:00: Unavailable`;
                return (
                  <button
                    key={`${row.dayLabel}-${idx}`}
                    type="button"
                    onMouseEnter={() => setHoverInfo(info)}
                    onFocus={() => setHoverInfo(info)}
                    onMouseLeave={() => setHoverInfo(null)}
                    aria-label={info}
                    title={info}
                    className="h-8 rounded-md border border-slate-300/40 dark:border-slate-700/60 text-[11px] font-mono tabular-nums text-slate-900 dark:text-slate-100 flex items-center justify-center transition-transform hover:scale-[1.03]"
                    style={{ backgroundColor: cellBg(cell?.value ?? null) }}
                  >
                    {displayVal}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const RADAR_STATION_PALETTE = [
  '#06B6D4', // Cyan (Primary)
  '#F59E0B', // Amber
  '#8B5CF6', // Violet
  '#10B981', // Emerald
  '#EC4899', // Rose/Pink
  '#3B82F6', // Royal Blue
];

export function MultiStationPollutantRadar({
  profiles,
  highlightName,
}: {
  profiles: StationPollutantRadarProfile[];
  highlightName?: string;
}) {
  const [hiddenStations, setHiddenStations] = useState<Record<string, boolean>>({});
  const [hoverAxisKey, setHoverAxisKey] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);

  if (profiles.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed ag-hairline rounded-xl">
        No regional monitoring station pollutant telemetry available yet.
      </div>
    );
  }

  const orderedProfiles = highlightName
    ? [
        ...profiles.filter((p) => p.locationName === highlightName),
        ...profiles.filter((p) => p.locationName !== highlightName),
      ]
    : profiles;

  const axes = orderedProfiles[0].scores;
  const cx = 160;
  const cy = 148;
  const radius = 104;
  const angleFor = (idx: number) => -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;

  const activeProfiles = orderedProfiles.filter((p) => !hiddenStations[p.locationName]);
  const visibleProfiles = activeProfiles.length > 0 ? activeProfiles : [orderedProfiles[0]];

  const toggleStation = (name: string) => {
    setHiddenStations((prev) => {
      const next = { ...prev, [name]: !prev[name] };
      if (orderedProfiles.filter((p) => !next[p.locationName]).length === 0) return prev;
      return next;
    });
  };

  const focusedAxis = axes.find((a) => a.key === hoverAxisKey) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {orderedProfiles.map((p, idx) => {
            const color = RADAR_STATION_PALETTE[idx % RADAR_STATION_PALETTE.length];
            const isHidden = Boolean(hiddenStations[p.locationName]);
            return (
              <button
                key={p.locationName}
                type="button"
                aria-pressed={!isHidden}
                onClick={() => toggleStation(p.locationName)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ag-hairline transition-opacity ${
                  isHidden ? 'opacity-40' : 'opacity-100 ag-surface-1'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                <span className="font-medium text-slate-800 dark:text-slate-200">{p.locationName}</span>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {p.usAqi !== null ? `AQI ${Math.round(p.usAqi)}` : 'AQI —'}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          aria-pressed={showTable}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ag-hairline text-xs font-mono transition-colors ${
            showTable
              ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-600 dark:text-cyan-300'
              : 'text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
          }`}
        >
          <Table2 className="w-3.5 h-3.5" />
          {showTable ? 'Hide Table' : 'Data Table'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-6 flex justify-center">
          <svg
            viewBox="0 0 320 296"
            className="w-full max-w-[320px] h-auto select-none"
            role="img"
            aria-label="Multi-station 6-pollutant normalized radar comparison"
            onMouseLeave={() => setHoverAxisKey(null)}
          >
            {[0.25, 0.5, 0.75, 1].map((ring) => (
              <polygon
                key={ring}
                points={axes
                  .map((_, i) => {
                    const r = radius * ring;
                    return `${(cx + Math.cos(angleFor(i)) * r).toFixed(1)},${(cy + Math.sin(angleFor(i)) * r).toFixed(1)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="rgba(148, 163, 184, 0.24)"
                strokeWidth={1}
              />
            ))}

            {axes.map((ax, i) => {
              const theta = angleFor(i);
              const x2 = cx + Math.cos(theta) * radius;
              const y2 = cy + Math.sin(theta) * radius;
              const lx = cx + Math.cos(theta) * (radius + 22);
              const ly = cy + Math.sin(theta) * (radius + 20);
              const isFocused = hoverAxisKey === ax.key;
              return (
                <g key={ax.key}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={x2.toFixed(1)}
                    y2={y2.toFixed(1)}
                    stroke={isFocused ? '#06B6D4' : 'rgba(148, 163, 184, 0.25)'}
                    strokeWidth={isFocused ? 1.6 : 1}
                  />
                  <text
                    x={lx.toFixed(1)}
                    y={(ly + 4).toFixed(1)}
                    textAnchor="middle"
                    onMouseEnter={() => setHoverAxisKey(ax.key)}
                    className={`text-[11px] font-mono cursor-pointer ${
                      isFocused
                        ? 'fill-cyan-600 dark:fill-cyan-300 font-bold'
                        : 'fill-slate-600 dark:fill-slate-300'
                    }`}
                  >
                    {ax.label}
                  </text>
                </g>
              );
            })}

            {visibleProfiles.map((profile) => {
              const colorIdx = orderedProfiles.findIndex((o) => o.locationName === profile.locationName);
              const color = RADAR_STATION_PALETTE[Math.max(0, colorIdx) % RADAR_STATION_PALETTE.length];
              const pts = profile.scores.map((sc, i) => {
                const r = radius * ((sc.normalizedScore ?? 4) / 100);
                return {
                  x: cx + Math.cos(angleFor(i)) * r,
                  y: cy + Math.sin(angleFor(i)) * r,
                  key: sc.key,
                };
              });
              return (
                <g key={profile.locationName}>
                  <polygon
                    points={pts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')}
                    fill={color}
                    fillOpacity={profile.locationName === highlightName ? 0.2 : 0.1}
                    stroke={color}
                    strokeWidth={profile.locationName === highlightName ? 2.2 : 1.6}
                  />
                  {pts.map((pt) => (
                    <circle
                      key={`${profile.locationName}-${pt.key}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={hoverAxisKey === pt.key ? 4.5 : 3}
                      fill={color}
                      onMouseEnter={() => setHoverAxisKey(pt.key)}
                      className="stroke-white dark:stroke-[#0A0F1B] cursor-pointer"
                      strokeWidth={1.2}
                    />
                  ))}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="lg:col-span-6 space-y-2.5">
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {focusedAxis
              ? `Inspecting ${focusedAxis.label} (${focusedAxis.unit}) across ${visibleProfiles.length} stations`
              : 'Normalized 0–100 burden scale relative to high-load guidelines · Hover vertex or axis'}
          </div>
          <div className="space-y-2">
            {axes.map((ax) => {
              const isFocused = hoverAxisKey === ax.key;
              return (
                <div
                  key={ax.key}
                  onMouseEnter={() => setHoverAxisKey(ax.key)}
                  className={`p-2 rounded-lg border transition-colors ${
                    isFocused
                      ? 'border-cyan-500/50 bg-cyan-500/8'
                      : 'ag-hairline ag-surface-1'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {ax.label}
                    </span>
                    <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
                      {visibleProfiles.map((p) => {
                        const colorIdx = orderedProfiles.findIndex((o) => o.locationName === p.locationName);
                        const color = RADAR_STATION_PALETTE[Math.max(0, colorIdx) % RADAR_STATION_PALETTE.length];
                        const s = p.scores.find((x) => x.key === ax.key);
                        return (
                          <span key={p.locationName} className="inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
                            <span className="text-slate-500 dark:text-slate-400">{p.locationName}:</span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {s?.rawValue !== null && s?.rawValue !== undefined ? `${s.rawValue}` : '—'}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {showTable && (
        <div className="overflow-x-auto rounded-xl border ag-hairline ag-surface-1">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead className="border-b ag-hairline ag-surface-2 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-2 px-3">Station</th>
                <th className="py-2 px-3">US AQI</th>
                {axes.map((ax) => (
                  <th key={ax.key} className="py-2 px-3">
                    {ax.label} ({ax.unit})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
              {orderedProfiles.map((p) => (
                <tr key={p.locationName}>
                  <td className="py-2 px-3 font-semibold text-slate-900 dark:text-slate-100">{p.locationName}</td>
                  <td className="py-2 px-3">{p.usAqi !== null ? Math.round(p.usAqi) : '—'}</td>
                  {p.scores.map((sc) => (
                    <td key={sc.key} className="py-2 px-3">
                      {sc.rawValue !== null ? sc.rawValue : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


