import React, { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { Bookmark, ChevronLeft, ChevronRight, Download, Pause, Play, Plus, Trash2 } from 'lucide-react';
import type {
  EnvironmentBundle,
  GeoLocation,
  HistoricalResponse,
  SavedComparisonItem,
  TempUnit,
  WindUnit,
} from '../../types/aethergrid';
import {
  computeSeriesCompleteness,
  convertTemperature,
  formatTemperature,
  formatWindSpeed,
  normalizePollutantComparisonAxes,
  simulateGhgTemperatureAnomalies,
  type GhgScenarioId,
} from '../../lib/analytics';
import {
  deleteSavedComparison,
  fetchSavedComparisons,
  saveComparisonToCloud,
} from '../../lib/firebase';
import {
  buildCsvReport,
  buildHistoricalCsv,
  buildJsonReport,
  buildReportFilename,
  triggerFileDownload,
} from '../../lib/exporters';
import { GLOBAL_MONITORING_CITIES } from '../globe/earthData';
import { AttributionLine, ErrorBanner, LoadingSkeleton, MetricTile, Panel, SectionHeader } from '../ui/Primitives';
import {
  BarSeriesChart,
  CalendarHeatmapChart,
  DualLineChart,
  MultiStationPollutantRadar,
} from '../charts/TelemetryCharts';

export function ClimateHistoryModule({
  location,
  tempUnit,
  history,
  onHistoryLoaded,
}: {
  location: GeoLocation;
  tempUnit: TempUnit;
  history: HistoricalResponse | null;
  onHistoryLoaded: (h: HistoricalResponse) => void;
}) {
  const defaultEnd = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
  const defaultStart = new Date(Date.now() - 32 * 86400_000).toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Environmental Time Machine playback state
  const [playIndex, setPlayIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeedMs, setPlaybackSpeedMs] = useState(700);

  // IPCC SSP GHG Temperature Anomaly Projection Simulator state
  const [ghgScenario, setGhgScenario] = useState<GhgScenarioId | 'compare_all'>('compare_all');

  const ssp1 = React.useMemo(
    () =>
      simulateGhgTemperatureAnomalies({
        lat: location.lat,
        baselineMeanC: history?.summary.meanTempC ?? null,
        scenario: 'ssp1_26',
      }),
    [location.lat, history?.summary.meanTempC]
  );
  const ssp2 = React.useMemo(
    () =>
      simulateGhgTemperatureAnomalies({
        lat: location.lat,
        baselineMeanC: history?.summary.meanTempC ?? null,
        scenario: 'ssp2_45',
      }),
    [location.lat, history?.summary.meanTempC]
  );
  const ssp5 = React.useMemo(
    () =>
      simulateGhgTemperatureAnomalies({
        lat: location.lat,
        baselineMeanC: history?.summary.meanTempC ?? null,
        scenario: 'ssp5_85',
      }),
    [location.lat, history?.summary.meanTempC]
  );

  const loadHistory = async (start: string, end: string) => {
    setLoading(true);
    setError(null);
    setIsPlaying(false);
    try {
      const url = `/api/history?lat=${location.lat}&lon=${location.lon}&name=${encodeURIComponent(location.name)}&country=${encodeURIComponent(location.country)}&start=${start}&end=${end}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as HistoricalResponse;
      onHistoryLoaded(data);
      setPlayIndex(Math.max(0, (data.days?.length ?? 1) - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load historical data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory(startDate, endDate);
  }, [location.lat, location.lon]);

  useEffect(() => {
    if (!isPlaying || !history || history.days.length <= 1) return;
    const timer = window.setInterval(() => {
      setPlayIndex((prev) => (prev + 1 >= history.days.length ? 0 : prev + 1));
    }, playbackSpeedMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, history, playbackSpeedMs]);

  const applyPresetWindow = (daysBack: number) => {
    const end = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
    const start = new Date(Date.now() - (daysBack + 2) * 86400_000).toISOString().slice(0, 10);
    setStartDate(start);
    setEndDate(end);
    loadHistory(start, end);
  };

  const completeness = history
    ? computeSeriesCompleteness(history.days.map((d) => d.tempMeanC))
    : null;
  const activeDay = history?.days[Math.min(playIndex, Math.max(0, (history?.days.length ?? 1) - 1))];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="ERA5 Reanalysis Archive"
        title={`Environmental Time Machine & History — ${location.name}`}
        subtitle="ERA5 historical reanalysis records with temporal playback, daily thermal heatmap, and completeness audit"
        action={
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              loadHistory(startDate, endDate);
            }}
          >
            <div className="flex items-center gap-1 text-xs">
              {[14, 30, 60, 90].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => applyPresetWindow(d)}
                  className="px-2 py-1 rounded-md border ag-hairline font-mono text-[11px] hover:border-cyan-500/50 transition-colors"
                >
                  {d}d
                </button>
              ))}
            </div>
            <input
              type="date"
              aria-label="Historical start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-1 text-xs font-mono rounded-lg border ag-hairline ag-surface-1"
            />
            <span className="text-xs text-slate-500">to</span>
            <input
              type="date"
              aria-label="Historical end date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-1 text-xs font-mono rounded-lg border ag-hairline ag-surface-1"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white whitespace-nowrap"
            >
              Query Archive
            </button>
            {history && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const filename = buildReportFilename(location.name, 'historical', 'csv', history);
                    triggerFileDownload(
                      filename,
                      'text/csv;charset=utf-8;',
                      buildHistoricalCsv(history)
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-500" />
                  Export Historical CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const filename = buildReportFilename(location.name, 'historical', 'json', history);
                    const syntheticBundle = {
                      location,
                      fetchedAt: history.fetchedAt,
                      dataFreshnessMinutes: 0,
                      isFallback: history.isFallback,
                      current: {
                        time: history.fetchedAt,
                        temperatureC: history.summary.meanTempC,
                        apparentTemperatureC: null,
                        humidityPct: null,
                        windSpeedKmh: null,
                        windDirectionDeg: null,
                        windGustsKmh: null,
                        pressureHpa: null,
                        precipitationMm: history.summary.totalPrecipMm,
                        cloudCoverPct: null,
                        visibilityMeters: null,
                        uvIndex: null,
                        weatherCode: null,
                        weatherLabel: 'Historical archive',
                        isDay: true,
                        source: history.source,
                      },
                      hourly: [],
                      daily: [],
                      airQuality: {
                        time: history.fetchedAt,
                        usAqi: null,
                        aqiCategory: 'Unavailable',
                        aqiAdvisory: '',
                        aqiScale: 'US EPA AQI (0-500)' as const,
                        pm25: null,
                        pm10: null,
                        no2: null,
                        o3: null,
                        so2: null,
                        co: null,
                        hourly: [],
                        source: history.source,
                      },
                      risk: {
                        overallScore: null,
                        overallLevel: 'Unavailable' as const,
                        generatedAt: history.fetchedAt,
                        methodologySummary: 'Historical reanalysis archive',
                        disclaimer: 'Advisory archive export.',
                        dimensions: [],
                      },
                      sources: {
                        weather: history.source,
                        airQuality: 'Unavailable',
                        geocoding: 'Open-Meteo Geocoding API',
                      },
                    };
                    triggerFileDownload(
                      filename,
                      'application/json;charset=utf-8;',
                      buildJsonReport('historical', syntheticBundle, history)
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-500" />
                  Export Historical JSON
                </button>
              </>
            )}
          </form>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => loadHistory(startDate, endDate)} />
      ) : history ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile
              label="Period Mean Temperature"
              value={formatTemperature(history.summary.meanTempC, tempUnit)}
              detail={`${history.summary.observationCount} daily observations`}
              source={history.source}
              tone="cyan"
            />
            <MetricTile
              label="Observed Period High"
              value={formatTemperature(history.summary.maxTempC, tempUnit)}
              detail={`Low ${formatTemperature(history.summary.minTempC, tempUnit)}`}
              source={history.source}
            />
            <MetricTile
              label="Cumulative Precipitation"
              value={history.summary.totalPrecipMm !== null ? `${history.summary.totalPrecipMm.toFixed(1)}` : '—'}
              unit="mm"
              detail={`${history.summary.rainyDays} days >= 1.0 mm`}
              source={history.source}
            />
            <MetricTile
              label="Data Completeness Audit"
              value={completeness ? `${completeness.completenessPct}%` : '—'}
              detail={
                completeness
                  ? `${completeness.present}/${completeness.total} valid days · ${history.summary.observationCount >= 365 ? 'Multi-Year' : 'Weather History'}`
                  : history.startDate
              }
              source={history.source}
            />
          </div>

          {/* Interactive Time Machine Playback Bar */}
          {history.days.length > 0 && activeDay && (
            <Panel className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Temporal Playback Inspector — {activeDay.date}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Step through verified ERA5 historical daily observations chronologically
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <button
                    type="button"
                    aria-label="Previous day"
                    onClick={() => {
                      setIsPlaying(false);
                      setPlayIndex((p) => Math.max(0, p - 1));
                    }}
                    className="p-1.5 rounded-lg border ag-hairline hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPlaying((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-medium whitespace-nowrap"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? 'Pause' : 'Play Archive'}
                  </button>
                  <button
                    type="button"
                    aria-label="Next day"
                    onClick={() => {
                      setIsPlaying(false);
                      setPlayIndex((p) => Math.min(history.days.length - 1, p + 1));
                    }}
                    className="p-1.5 rounded-lg border ag-hairline hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <select
                    aria-label="Playback speed"
                    value={playbackSpeedMs}
                    onChange={(e) => setPlaybackSpeedMs(Number(e.target.value))}
                    className="px-2 py-1 rounded-lg border ag-hairline ag-surface-1 text-xs"
                  >
                    <option value={1100}>0.5x</option>
                    <option value={700}>1x</option>
                    <option value={320}>2x</option>
                  </select>
                </div>
              </div>

              <input
                type="range"
                min={0}
                max={Math.max(0, history.days.length - 1)}
                value={playIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setPlayIndex(Number(e.target.value));
                }}
                aria-label="Scrub historical timeline day"
                className="w-full accent-cyan-500 cursor-pointer"
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums pt-1 border-t ag-hairline">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Mean Temp: </span>
                  <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                    {formatTemperature(activeDay.tempMeanC, tempUnit)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">High / Low: </span>
                  <span>
                    {formatTemperature(activeDay.tempMaxC, tempUnit)} / {formatTemperature(activeDay.tempMinC, tempUnit)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Rainfall: </span>
                  <span>{activeDay.precipitationMm !== null ? `${activeDay.precipitationMm.toFixed(1)} mm` : '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Max Wind: </span>
                  <span>{activeDay.windMaxKmh !== null ? `${activeDay.windMaxKmh.toFixed(1)} km/h` : '—'}</span>
                </div>
              </div>

              <CalendarHeatmapChart
                cells={history.days.map((d) => ({
                  label: d.date,
                  value: d.tempMeanC !== null ? convertTemperature(d.tempMeanC, tempUnit) : null,
                  detail: d.precipitationMm !== null ? `Rain ${d.precipitationMm.toFixed(1)} mm` : undefined,
                }))}
                unit={`°${tempUnit}`}
                selectedIndex={playIndex}
                onSelectIndex={(idx) => {
                  setIsPlaying(false);
                  setPlayIndex(idx);
                }}
              />
            </Panel>
          )}

          <Panel className="space-y-4">
            <SectionHeader
              title="Historical Daily Temperature Envelope"
              subtitle={history.temporalNote}
            />
            <DualLineChart
              title={`Historical Temperature Envelope (${location.name})`}
              labels={history.days.map((d) => d.date.slice(5))}
              yUnit={` °${tempUnit}`}
              meta={{
                location: `${location.name}, ${location.country}`,
                period: `${history.startDate} to ${history.endDate} (${history.days.length}d)`,
                unit: `°${tempUnit}`,
                source: history.source,
                limitation: history.temporalNote,
              }}
              series={[
                {
                  name: `Max (°${tempUnit})`,
                  color: '#F59E0B',
                  values: history.days.map((d) => (d.tempMaxC !== null ? convertTemperature(d.tempMaxC, tempUnit) : null)),
                  unit: `°${tempUnit}`,
                },
                {
                  name: `Mean (°${tempUnit})`,
                  color: '#06B6D4',
                  values: history.days.map((d) => (d.tempMeanC !== null ? convertTemperature(d.tempMeanC, tempUnit) : null)),
                  unit: `°${tempUnit}`,
                },
                {
                  name: `Min (°${tempUnit})`,
                  color: '#64748B',
                  dashed: true,
                  values: history.days.map((d) => (d.tempMinC !== null ? convertTemperature(d.tempMinC, tempUnit) : null)),
                  unit: `°${tempUnit}`,
                },
              ]}
            />
          </Panel>

          <Panel className="space-y-4">
            <SectionHeader title="Historical Daily Precipitation" subtitle="Accumulated daily rainfall (mm)" />
            <BarSeriesChart
              items={history.days.map((d) => ({
                label: d.date.slice(5),
                value: d.precipitationMm,
                color: '#0284C7',
              }))}
              unit="mm"
            />
            <AttributionLine items={[history.source, history.temporalNote]} />
          </Panel>

          {/* Greenhouse Gas Emission Trajectory & Long-Term Anomaly Simulator (2025–2100) */}
          <Panel className="space-y-4">
            <SectionHeader
              eyebrow="CMIP6 / IPCC Radiative Pathways"
              title={`GHG Emission Trajectory Simulator (2025–2100) — ${location.name}`}
              subtitle="Latitude-weighted polar-amplification temperature anomaly simulator calibrated to observed station baseline"
              action={
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg ag-surface-1 border ag-hairline text-xs font-mono">
                  {(
                    [
                      { id: 'compare_all', lbl: 'Compare All' },
                      { id: 'ssp1_26', lbl: 'SSP1-2.6' },
                      { id: 'ssp2_45', lbl: 'SSP2-4.5' },
                      { id: 'ssp5_85', lbl: 'SSP5-8.5' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGhgScenario(opt.id)}
                      className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                        ghgScenario === opt.id
                          ? 'bg-cyan-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300'
                      }`}
                    >
                      {opt.lbl}
                    </button>
                  ))}
                </div>
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { proj: ssp1, tone: 'text-emerald-600 dark:text-emerald-400', border: 'border-emerald-500/30' },
                { proj: ssp2, tone: 'text-amber-600 dark:text-amber-400', border: 'border-amber-500/30' },
                { proj: ssp5, tone: 'text-rose-600 dark:text-rose-400', border: 'border-rose-500/30' },
              ].map(({ proj, tone, border }) => {
                const pt2100 = proj.points[proj.points.length - 1];
                const deltaDisplay =
                  tempUnit === 'F'
                    ? `+${(proj.endOfCenturyDeltaC * 1.8).toFixed(2)} °F`
                    : `+${proj.endOfCenturyDeltaC.toFixed(2)} °C`;
                const activeCard = ghgScenario === 'compare_all' || ghgScenario === proj.id;
                return (
                  <div
                    key={proj.id}
                    className={`p-3 rounded-xl border ag-surface-1 transition-opacity ${border} ${
                      activeCard ? 'opacity-100' : 'opacity-45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className={`font-semibold ${tone}`}>{proj.shortLabel}</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {proj.radiativeForcingWm2} W/m² · {proj.co2Ppm2100} ppm CO₂
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {deltaDisplay}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        Global +{pt2100.globalWarmingAbovePreIndustrialC.toFixed(2)}°C vs 1850
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <DualLineChart
              title={`${location.name} GHG Temperature Anomaly 2025-2100`}
              labels={ssp2.points.map((p) => String(p.year))}
              yUnit={tempUnit === 'F' ? ' °F' : ' °C'}
              meta={{
                location: `${location.name} (Lat ${location.lat.toFixed(1)}°)`,
                period: '2025–2100 Scenario Horizon',
                unit: `Δ°${tempUnit}`,
                source: 'Analytical IPCC SSP1-2.6 / SSP2-4.5 / SSP5-8.5 Radiative Pathway Model',
                limitation: 'Hypothetical emissions scenario simulation only (not an observed forecast or CMIP6 GCM grid)',
              }}
              series={[
                ...(ghgScenario === 'compare_all' || ghgScenario === 'ssp1_26'
                  ? [
                      {
                        name: `SSP1-2.6 Anomaly (${tempUnit === 'F' ? '°F' : '°C'})`,
                        color: '#10B981',
                        values: ssp1.points.map((p) =>
                          Number((tempUnit === 'F' ? p.anomalyDeltaFrom2025C * 1.8 : p.anomalyDeltaFrom2025C).toFixed(2))
                        ),
                        unit: tempUnit === 'F' ? ' °F' : ' °C',
                      },
                    ]
                  : []),
                ...(ghgScenario === 'compare_all' || ghgScenario === 'ssp2_45'
                  ? [
                      {
                        name: `SSP2-4.5 Anomaly (${tempUnit === 'F' ? '°F' : '°C'})`,
                        color: '#F59E0B',
                        values: ssp2.points.map((p) =>
                          Number((tempUnit === 'F' ? p.anomalyDeltaFrom2025C * 1.8 : p.anomalyDeltaFrom2025C).toFixed(2))
                        ),
                        unit: tempUnit === 'F' ? ' °F' : ' °C',
                      },
                    ]
                  : []),
                ...(ghgScenario === 'compare_all' || ghgScenario === 'ssp5_85'
                  ? [
                      {
                        name: `SSP5-8.5 Anomaly (${tempUnit === 'F' ? '°F' : '°C'})`,
                        color: '#EF4444',
                        dashed: ghgScenario === 'compare_all',
                        values: ssp5.points.map((p) =>
                          Number((tempUnit === 'F' ? p.anomalyDeltaFrom2025C * 1.8 : p.anomalyDeltaFrom2025C).toFixed(2))
                        ),
                        unit: tempUnit === 'F' ? ' °F' : ' °C',
                      },
                    ]
                  : []),
              ]}
            />
            <AttributionLine
              items={[
                `Modeled IPCC SSP1-2.6 / SSP2-4.5 / SSP5-8.5 latitude response (lat ${location.lat.toFixed(1)}°)`,
                'Analytical trajectory model (separate from verified ERA5 archive records above)',
              ]}
            />
          </Panel>
        </div>
      ) : null}
    </div>
  );
}

export function CityIntelligenceModule({
  currentLocation,
  tempUnit,
  windUnit,
  comparisonBundles,
  onComparisonUpdated,
  user = null,
}: {
  currentLocation: GeoLocation;
  tempUnit: TempUnit;
  windUnit: WindUnit;
  comparisonBundles: EnvironmentBundle[];
  onComparisonUpdated: (b: EnvironmentBundle[]) => void;
  user?: FirebaseUser | null;
}) {
  const [selectedCities, setSelectedCities] = useState<GeoLocation[]>(() => {
    const base = [currentLocation];
    for (const c of GLOBAL_MONITORING_CITIES) {
      if (base.length >= 4) break;
      if (c.name !== currentLocation.name) base.push(c);
    }
    return base;
  });
  const [rankBy, setRankBy] = useState<'aqi' | 'temp' | 'risk'>('aqi');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cityToAdd, setCityToAdd] = useState(GLOBAL_MONITORING_CITIES[1].id);
  const [savedPresets, setSavedPresets] = useState<SavedComparisonItem[]>([]);
  const [presetNotice, setPresetNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchSavedComparisons(user.uid)
        .then(setSavedPresets)
        .catch(() => {});
    } else {
      try {
        const raw = localStorage.getItem('aethergrid_saved_comparisons');
        if (raw) setSavedPresets(JSON.parse(raw) as SavedComparisonItem[]);
      } catch {
        // ignore
      }
    }
  }, [user]);

  const handleSaveComparisonSet = async () => {
    const title = selectedCities.map((c) => c.name).join(' vs ').slice(0, 115);
    const cityKeys = selectedCities.map((c) => c.id || c.name);
    if (user) {
      try {
        const id = await saveComparisonToCloud(user.uid, title, cityKeys);
        setSavedPresets((prev) => [{ id, title, cityKeys }, ...prev].slice(0, 15));
        setPresetNotice('Saved comparison set to Cloud Firestore.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to save comparison set');
      }
      return;
    }
    const item: SavedComparisonItem = { id: `cmp_${Date.now()}`, title, cityKeys };
    const next = [item, ...savedPresets].slice(0, 15);
    setSavedPresets(next);
    setPresetNotice('Saved comparison set locally.');
    try {
      localStorage.setItem('aethergrid_saved_comparisons', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleApplySavedSet = (preset: SavedComparisonItem) => {
    const resolved = preset.cityKeys
      .map((key) => GLOBAL_MONITORING_CITIES.find((c) => c.id === key || c.name === key))
      .filter((c): c is GeoLocation => Boolean(c));
    if (resolved.length >= 2) {
      setSelectedCities(resolved);
      setPresetNotice(`Loaded preset: ${preset.title}`);
    }
  };

  const handleDeleteSavedSet = async (id: string) => {
    if (user) {
      await deleteSavedComparison(user.uid, id).catch(() => {});
    }
    const next = savedPresets.filter((p) => p.id !== id);
    setSavedPresets(next);
    try {
      localStorage.setItem('aethergrid_saved_comparisons', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const runComparison = async (cities: GeoLocation[]) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cities }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      onComparisonUpdated(json.bundles ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compare cities');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runComparison(selectedCities);
  }, [selectedCities]);

  const sorted = [...comparisonBundles].sort((a, b) => {
    if (rankBy === 'aqi') return (b.airQuality.usAqi ?? -1) - (a.airQuality.usAqi ?? -1);
    if (rankBy === 'temp') return (b.current.temperatureC ?? -999) - (a.current.temperatureC ?? -999);
    return (b.risk.overallScore ?? -1) - (a.risk.overallScore ?? -1);
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Global Station Mesh"
        title="City Intelligence & Multi-City Benchmarking"
        subtitle="Synchronized comparison across selected urban stations using identical Open-Meteo protocols"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select city to add to comparison"
              value={cityToAdd}
              onChange={(e) => setCityToAdd(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border ag-hairline ag-surface-1"
            >
              {GLOBAL_MONITORING_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.country}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const candidate = GLOBAL_MONITORING_CITIES.find((c) => c.id === cityToAdd);
                if (candidate && selectedCities.length < 6 && !selectedCities.some((s) => s.name === candidate.name)) {
                  setSelectedCities((prev) => [...prev, candidate]);
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add City
            </button>
            <button
              type="button"
              onClick={handleSaveComparisonSet}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 whitespace-nowrap"
            >
              <Bookmark className="w-3.5 h-3.5 text-cyan-500" />
              Save Preset
            </button>
            {comparisonBundles.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const anchor = comparisonBundles[0];
                    const filename = buildReportFilename(anchor.location.name, 'comparison', 'csv');
                    triggerFileDownload(
                      filename,
                      'text/csv;charset=utf-8;',
                      buildCsvReport('comparison', anchor, null, comparisonBundles)
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-500" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const anchor = comparisonBundles[0];
                    const filename = buildReportFilename(anchor.location.name, 'comparison', 'json');
                    triggerFileDownload(
                      filename,
                      'application/json;charset=utf-8;',
                      buildJsonReport('comparison', anchor, null, comparisonBundles)
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-500" />
                  Export JSON
                </button>
              </>
            )}
          </div>
        }
      />

      {presetNotice && (
        <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">{presetNotice}</div>
      )}

      {savedPresets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Saved Comparison Sets:</span>
          {savedPresets.map((preset) => (
            <div
              key={preset.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ag-hairline ag-surface-1"
            >
              <button
                type="button"
                onClick={() => handleApplySavedSet(preset)}
                className="font-medium hover:text-cyan-600 dark:hover:text-cyan-400"
              >
                {preset.title}
              </button>
              <button
                type="button"
                aria-label={`Delete preset ${preset.title}`}
                onClick={() => handleDeleteSavedSet(preset.id)}
                className="text-slate-400 hover:text-rose-500"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Active Comparison Chips + Ranking Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {selectedCities.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => {
                if (selectedCities.length > 2) {
                  setSelectedCities((prev) => prev.filter((x) => x.name !== c.name));
                }
              }}
              title={selectedCities.length > 2 ? `Remove ${c.name}` : 'Minimum 2 cities required'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg border ag-hairline ag-surface-1 hover:border-rose-400 transition-colors"
            >
              <span>{c.name}</span>
              {selectedCities.length > 2 && <Trash2 className="w-3 h-3 text-slate-400" />}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg ag-surface-1 border ag-hairline text-xs">
          <span className="px-2 text-slate-500">Rank by:</span>
          {(['aqi', 'temp', 'risk'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setRankBy(k)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                rankBy === k
                  ? 'ag-surface-3 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {k === 'aqi' ? 'US AQI' : k === 'temp' ? 'Temperature' : 'Risk Index'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => runComparison(selectedCities)} />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {sorted.map((b, idx) => (
              <Panel key={b.location.name} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      Rank #{idx + 1} ({rankBy.toUpperCase()})
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {b.location.name}, {b.location.country}
                    </h3>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-lg font-bold text-cyan-600 dark:text-cyan-400">
                      {formatTemperature(b.current.temperatureC, tempUnit)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      AQI {b.airQuality.usAqi ?? '—'}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs font-mono tabular-nums">
                  <div>Humidity: {b.current.humidityPct ?? '—'}%</div>
                  <div>Wind: {formatWindSpeed(b.current.windSpeedKmh, windUnit)}</div>
                  <div>PM2.5: {b.airQuality.pm25 ?? '—'} µg/m³</div>
                  <div>Risk: {b.risk.overallScore ?? '—'}/100</div>
                </div>
                <AttributionLine items={[b.current.weatherLabel, new Date(b.current.time).toLocaleTimeString()]} />
              </Panel>
            ))}
          </div>

          <Panel className="space-y-4">
            <SectionHeader
              title="Comparative US EPA AQI & Particulate Load"
              subtitle="Direct cross-city benchmark (timestamps aligned to current hour)"
            />
            <BarSeriesChart
              items={sorted.map((b) => ({
                label: b.location.name,
                value: b.airQuality.usAqi,
                color: (b.airQuality.usAqi ?? 0) > 150 ? '#EF4444' : (b.airQuality.usAqi ?? 0) > 100 ? '#F59E0B' : '#06B6D4',
              }))}
              unit="US AQI"
            />
          </Panel>

          <Panel className="space-y-4">
            <SectionHeader
              eyebrow="6-Pollutant Spectral Comparison"
              title="Regional Monitoring Station Particulate & Gas Radar"
              subtitle="Normalized comparative burden across PM2.5, PM10, NO₂, SO₂, CO, and Ozone (O₃)"
            />
            <MultiStationPollutantRadar
              profiles={normalizePollutantComparisonAxes(sorted)}
              highlightName={currentLocation.name}
            />
            <AttributionLine items={['Open-Meteo Air Quality Model Grids', `${sorted.length} stations synchronized`]} />
          </Panel>
        </>
      )}
    </div>
  );
}
