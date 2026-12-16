import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { ObservatorySurfaceMaterial } from '../../types/aethergrid';
import { TickerValue } from './TickerValue';

export function Panel({
  children,
  className = '',
  interactive = false,
  spotlight = false,
  surface,
  material,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  spotlight?: boolean;
  surface?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  material?: ObservatorySurfaceMaterial;
  style?: React.CSSProperties;
}) {
  const surfaceClass = material
    ? `ag-surface-${material}`
    : surface !== undefined
      ? `ag-surface-${surface}`
      : interactive
        ? 'ag-surface-interactive'
        : 'ag-surface';

  const handleMouseMove = spotlight
    ? (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = `${Math.round(e.clientX - rect.left)}px`;
        const y = `${Math.round(e.clientY - rect.top)}px`;
        e.currentTarget.style.setProperty('--ag-ptr-x', x);
        e.currentTarget.style.setProperty('--ag-ptr-y', y);
      }
    : undefined;

  return (
    <div
      style={style}
      onMouseMove={handleMouseMove}
      className={`rounded-2xl border ${surfaceClass} ${spotlight ? 'ag-spotlight-card ' : ''}p-5 transition-colors duration-200 ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b ag-hairline">
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 mb-1">
            {eyebrow}
          </div>
        )}
        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
        )}
      </div>
      {action && <div className="min-w-0 max-w-full">{action}</div>}
    </div>
  );
}

export function MetricTile({
  label,
  value,
  unit,
  detail,
  source,
  tone = 'default',
  sparkline,
}: {
  label: string;
  value: string;
  unit?: string;
  detail?: string;
  source?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'rose' | 'cyan';
  sparkline?: number[];
}) {
  const toneClass =
    tone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'amber'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'rose'
          ? 'text-rose-600 dark:text-rose-400'
          : tone === 'cyan'
            ? 'text-cyan-600 dark:text-cyan-400'
            : 'text-slate-900 dark:text-slate-100';

  const strokeColor =
    tone === 'emerald'
      ? '#10b981'
      : tone === 'amber'
        ? '#f59e0b'
        : tone === 'rose'
          ? '#f43f5e'
          : '#06b6d4';

  const sparkMeta = React.useMemo(() => {
    if (!sparkline || sparkline.length < 2) return null;
    const min = Math.min(...sparkline);
    const max = Math.max(...sparkline);
    const span = Math.max(1e-3, max - min);
    const pts = sparkline.map((v, idx) => ({
      x: (idx / (sparkline.length - 1)) * 72,
      y: 22 - ((v - min) / span) * 18,
    }));
    const linePath = pts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
    const last = pts[pts.length - 1];
    const areaPath = `${linePath} L ${last.x.toFixed(1)} 24 L 0 24 Z`;
    return { linePath, areaPath, last };
  }, [sparkline]);

  return (
    <div className="rounded-2xl border ag-surface-interactive p-4 flex flex-col justify-between gap-2.5 hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {label}
        </div>
        {sparkMeta && (
          <svg
            viewBox="0 0 72 24"
            className="w-16 h-6 shrink-0 opacity-90"
            aria-hidden="true"
          >
            <path d={sparkMeta.areaPath} fill={strokeColor} fillOpacity={0.12} />
            <path
              d={sparkMeta.linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx={sparkMeta.last.x} cy={sparkMeta.last.y} r="2.1" fill={strokeColor} />
          </svg>
        )}
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className={`text-2xl font-semibold font-mono tabular-nums tracking-tight ${toneClass}`}>
          <TickerValue value={value} />
        </span>
        {unit && (
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {unit}
          </span>
        )}
      </div>

      {(detail || source) && (
        <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5 pt-2 border-t ag-hairline">
          {detail && <div className="leading-snug">{detail}</div>}
          {source && (
            <div className="truncate text-[11px] text-slate-500 dark:text-slate-500">{source}</div>
          )}
        </div>
      )}
    </div>
  );
}

export function AqiStatusBadge({
  category,
  usAqi,
  tone = 'slate',
  active = true,
  size = 'sm',
  showValue = true,
}: {
  category: string;
  usAqi?: number | null;
  tone?: 'emerald' | 'amber' | 'orange' | 'rose' | 'slate';
  active?: boolean;
  size?: 'sm' | 'md';
  showValue?: boolean;
}) {
  const palette =
    tone === 'emerald'
      ? {
          wrap: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
          glyphColor: 'text-emerald-500',
          glyph: '●',
        }
      : tone === 'amber'
        ? {
            wrap: 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300',
            glyphColor: 'text-amber-500',
            glyph: '◆',
          }
        : tone === 'orange'
          ? {
              wrap: 'border-orange-500/45 bg-orange-500/12 text-orange-800 dark:text-orange-300',
              glyphColor: 'text-orange-500',
              glyph: '▲',
            }
          : tone === 'rose'
            ? {
                wrap: 'border-rose-500/45 bg-rose-500/12 text-rose-700 dark:text-rose-300',
                glyphColor: 'text-rose-500',
                glyph: '▲',
              }
            : {
                wrap: 'border-slate-400/35 bg-slate-500/10 text-slate-700 dark:text-slate-300',
                glyphColor: 'text-slate-400',
                glyph: '○',
              };

  const isCalibrated = active && tone !== 'slate';
  const sizeClass =
    size === 'md' ? 'px-3 py-1.5 text-xs gap-2' : 'px-2.5 py-1 text-[11px] gap-1.5';

  return (
    <span
      data-testid="aqi-status-badge"
      data-active={isCalibrated ? 'true' : 'false'}
      className={`inline-flex items-center rounded-lg border font-mono font-semibold tabular-nums whitespace-nowrap ${sizeClass} ${palette.wrap}`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center text-[10px] leading-none shrink-0 ${palette.glyphColor}`}
      >
        {palette.glyph}
      </span>
      <span>{category}</span>
      {showValue && usAqi !== undefined && usAqi !== null && (
        <span className="opacity-85">· {Math.round(usAqi)} AQI</span>
      )}
    </span>
  );
}

export function AttributionLine({
  items,
}: {
  items: (string | null | undefined)[];
}) {
  const filtered = items.filter((x): x is string => Boolean(x));
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
      {filtered.map((item, idx) => (
        <span key={`${item}-${idx}`} className="inline-flex items-center gap-2">
          {idx > 0 && <span aria-hidden="true" className="opacity-60">·</span>}
          <span>{item}</span>
        </span>
      ))}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4 opacity-85" aria-label="Loading environmental data">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border ag-hairline ag-surface-1"
          />
        ))}
      </div>
      <div className="rounded-2xl border ag-hairline ag-surface-1 p-5 space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-4 rounded bg-slate-300/50 dark:bg-slate-800/80 w-full" />
        ))}
      </div>
    </div>
  );
}

export function ErrorBanner({
  title = 'Telemetry Retrieval Error',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-rose-300 dark:border-rose-900/70 bg-rose-50/90 dark:bg-rose-950/35 p-4 flex flex-wrap items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-rose-900 dark:text-rose-200">{title}</h3>
          <p className="text-sm text-rose-700 dark:text-rose-300 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-300 dark:border-rose-800 ag-surface-1 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center ag-surface">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
