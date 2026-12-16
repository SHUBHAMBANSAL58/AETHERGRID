import React, { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Table2 } from 'lucide-react';
import type { HourlyForecastPoint, TempUnit } from '../../types/aethergrid';
import {
  buildHourlyTemperatureSeries,
  summarizeHourlyTemperatureInsights,
  type HourlyTemperaturePoint,
} from '../../lib/analytics';

interface TooltipPayloadEntry {
  payload?: HourlyTemperaturePoint;
}

function TemperatureTooltip({
  active,
  payload,
  unitLabel,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  unitLabel: string;
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const pt = payload[0].payload;

  return (
    <div className="rounded-xl border ag-hairline ag-surface-elevated px-3.5 py-2.5 shadow-xl text-xs font-mono tabular-nums space-y-1">
      <div className="font-semibold text-slate-900 dark:text-slate-100 border-b ag-hairline pb-1">
        {pt.isoTime.replace('T', ' ')}
      </div>
      <div className="flex items-center justify-between gap-4 text-cyan-700 dark:text-cyan-300">
        <span>Air Temp</span>
        <span className="font-semibold">
          {pt.temperature !== null ? `${pt.temperature.toFixed(1)}${unitLabel}` : 'Unavailable'}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-amber-700 dark:text-amber-300">
        <span>Apparent</span>
        <span className="font-semibold">
          {pt.apparentTemperature !== null
            ? `${pt.apparentTemperature.toFixed(1)}${unitLabel}`
            : 'Unavailable'}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300">
        <span>Humidity</span>
        <span>{pt.humidityPct !== null ? `${Math.round(pt.humidityPct)}%` : '—'}</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300">
        <span>Rain Prob</span>
        <span>
          {pt.precipitationProbPct !== null ? `${Math.round(pt.precipitationProbPct)}%` : '—'}
        </span>
      </div>
    </div>
  );
}

export function RechartsTemperatureChart({
  hourly,
  tempUnit = 'C',
  activeHourIndex = 0,
  height = 270,
}: {
  hourly: HourlyForecastPoint[];
  tempUnit?: TempUnit;
  activeHourIndex?: number;
  height?: number;
}) {
  const [showTable, setShowTable] = useState(false);

  const series = useMemo(
    () => buildHourlyTemperatureSeries(hourly, tempUnit, 24),
    [hourly, tempUnit]
  );

  const insights = useMemo(
    () => summarizeHourlyTemperatureInsights(hourly, tempUnit, 24),
    [hourly, tempUnit]
  );

  if (series.points.length === 0 || series.validCount === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed ag-hairline rounded-xl">
        24-hour temperature telemetry unavailable from provider.
      </div>
    );
  }

  const activePoint =
    activeHourIndex > 0 && activeHourIndex < series.points.length
      ? series.points[activeHourIndex]
      : null;

  return (
    <div className="space-y-3" data-testid="recharts-24h-temperature">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-cyan-500 inline-block rounded-full" />
            Air Temp ({series.unitLabel})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 border-t-2 border-dashed border-amber-500 inline-block" />
            Apparent ({series.unitLabel})
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Min {series.minTemp !== null ? `${series.minTemp}${series.unitLabel}` : '—'} · Max{' '}
            {series.maxTemp !== null ? `${series.maxTemp}${series.unitLabel}` : '—'} · Mean{' '}
            {series.meanTemp !== null ? `${series.meanTemp}${series.unitLabel}` : '—'}
          </span>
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

      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ComposedChart
            data={series.points}
            margin={{ top: 12, right: 14, left: -10, bottom: 4 }}
          >
            <defs>
              <linearGradient id="agRechartsTempGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.34} />
                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 4"
              stroke="rgba(148, 163, 184, 0.2)"
              vertical={false}
            />
            <XAxis
              dataKey="timeLabel"
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              tickLine={false}
              axisLine={{ stroke: 'rgba(148, 163, 184, 0.25)' }}
              minTickGap={22}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              tickLine={false}
              axisLine={false}
              domain={['auto', 'auto']}
              tickFormatter={(val: number) => `${val}°`}
            />
            <Tooltip
              content={<TemperatureTooltip unitLabel={series.unitLabel} />}
              cursor={{ stroke: 'rgba(34, 211, 238, 0.45)', strokeWidth: 1, strokeDasharray: '3 3' }}
            />
            {series.meanTemp !== null && (
              <ReferenceLine
                y={series.meanTemp}
                stroke="rgba(148, 163, 184, 0.45)"
                strokeDasharray="4 4"
              />
            )}
            {activePoint && (
              <ReferenceLine
                x={activePoint.timeLabel}
                stroke="#f59e0b"
                strokeWidth={1.5}
              />
            )}
            <Area
              type="monotone"
              dataKey="temperature"
              name={`Air Temp (${series.unitLabel})`}
              stroke="#06b6d4"
              strokeWidth={2.3}
              fillOpacity={1}
              fill="url(#agRechartsTempGrad)"
              dot={false}
              activeDot={{ r: 4.5, fill: '#22d3ee', stroke: '#ffffff', strokeWidth: 1.5 }}
              connectNulls={false}
            />
            <Line
              type="monotone"
              dataKey="apparentTemperature"
              name={`Apparent Temp (${series.unitLabel})`}
              stroke="#f59e0b"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4, fill: '#f59e0b', stroke: '#ffffff', strokeWidth: 1.2 }}
              connectNulls={false}
            />
            {insights.peakHourLabel && insights.peakTemp !== null && (
              <ReferenceDot
                x={insights.peakHourLabel}
                y={insights.peakTemp}
                r={4}
                fill="#f59e0b"
                stroke="#ffffff"
                strokeWidth={1.2}
              />
            )}
            {insights.troughHourLabel && insights.troughTemp !== null && (
              <ReferenceDot
                x={insights.troughHourLabel}
                y={insights.troughTemp}
                r={4}
                fill="#38bdf8"
                stroke="#ffffff"
                strokeWidth={1.2}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Deterministic 24h Thermal Insight Strip */}
      <div
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t ag-hairline text-[11px] font-mono tabular-nums"
        data-testid="thermal-insight-strip"
      >
        <div className="rounded-lg bg-slate-100/75 dark:bg-slate-900/55 px-2.5 py-1.5">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">Diurnal Swing</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {insights.diurnalSwing !== null ? `${insights.diurnalSwing.toFixed(1)}${insights.unitLabel}` : '—'}
          </div>
        </div>
        <div className="rounded-lg bg-slate-100/75 dark:bg-slate-900/55 px-2.5 py-1.5">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">24h Peak / Trough</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
            {insights.peakHourLabel && insights.peakTemp !== null ? `${insights.peakTemp}${insights.unitLabel}@${insights.peakHourLabel}` : '—'}
            {' / '}
            {insights.troughHourLabel && insights.troughTemp !== null ? `${insights.troughTemp}${insights.unitLabel}@${insights.troughHourLabel}` : '—'}
          </div>
        </div>
        <div className="rounded-lg bg-slate-100/75 dark:bg-slate-900/55 px-2.5 py-1.5">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">Max Apparent Spread</div>
          <div className="font-semibold text-amber-700 dark:text-amber-300">
            {insights.maxApparentSpread !== null
              ? `${insights.maxApparentSpread >= 0 ? '+' : ''}${insights.maxApparentSpread}${insights.unitLabel}`
              : '—'}
          </div>
        </div>
        <div className="rounded-lg bg-slate-100/75 dark:bg-slate-900/55 px-2.5 py-1.5">
          <div className="text-[10px] text-slate-500 dark:text-slate-400">Thresholds &amp; Rain</div>
          <div className="font-semibold text-cyan-700 dark:text-cyan-300 truncate">
            {insights.freezingCrossings > 0
              ? `${insights.freezingCrossings}h <=0°C`
              : insights.heatThresholdHours > 0
                ? `${insights.heatThresholdHours}h >=32°C`
                : 'Normal range'}
            {insights.peakRainProbPct !== null ? ` · Rain <=${insights.peakRainProbPct}%` : ''}
          </div>
        </div>
      </div>

      {showTable && (
        <div className="max-h-52 overflow-auto rounded-xl border ag-hairline bg-slate-100/50 dark:bg-slate-900/55">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <caption className="sr-only">24-hour hourly temperature and apparent temperature table</caption>
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-900 border-b ag-hairline text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-1.5 px-2.5">Hour</th>
                <th className="py-1.5 px-2.5 text-right">Air Temp</th>
                <th className="py-1.5 px-2.5 text-right">Apparent</th>
                <th className="py-1.5 px-2.5 text-right">Humidity</th>
                <th className="py-1.5 px-2.5 text-right">Rain Prob</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
              {series.points.map((pt) => (
                <tr key={pt.isoTime}>
                  <td className="py-1 px-2.5">{pt.timeLabel}</td>
                  <td className="py-1 px-2.5 text-right">
                    {pt.temperature !== null ? `${pt.temperature.toFixed(1)}${series.unitLabel}` : '—'}
                  </td>
                  <td className="py-1 px-2.5 text-right">
                    {pt.apparentTemperature !== null
                      ? `${pt.apparentTemperature.toFixed(1)}${series.unitLabel}`
                      : '—'}
                  </td>
                  <td className="py-1 px-2.5 text-right">
                    {pt.humidityPct !== null ? `${Math.round(pt.humidityPct)}%` : '—'}
                  </td>
                  <td className="py-1 px-2.5 text-right">
                    {pt.precipitationProbPct !== null ? `${Math.round(pt.precipitationProbPct)}%` : '—'}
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
