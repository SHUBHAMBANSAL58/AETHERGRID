import React, { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { Download, FlaskConical, Save } from 'lucide-react';
import type { EnvironmentBundle, MLAnalysisResponse, TempUnit, WindUnit } from '../../types/aethergrid';
import {
  computeSeriesCompleteness,
  convertTemperature,
  convertWindSpeed,
  formatTemperature,
  formatWindSpeed,
  windUnitLabel,
} from '../../lib/analytics';
import {
  buildCsvReport,
  buildJsonReport,
  buildReportFilename,
  triggerFileDownload,
} from '../../lib/exporters';
import { logMLExperimentToCloud } from '../../lib/firebase';
import { AttributionLine, ErrorBanner, LoadingSkeleton, MetricTile, Panel, SectionHeader } from '../ui/Primitives';
import {
  BarSeriesChart,
  DistributionHistogramChart,
  DualLineChart,
  ScatterRegressionChart,
  WindRoseChart,
} from '../charts/TelemetryCharts';

export function ForecastIntelligenceModule({
  bundle,
  tempUnit,
  windUnit,
  onOpenMLLab,
}: {
  bundle: EnvironmentBundle;
  tempUnit: TempUnit;
  windUnit: WindUnit;
  onOpenMLLab?: () => void;
}) {
  const next48 = bundle.hourly.slice(0, 48);
  const next24 = bundle.hourly.slice(0, 24);
  const peakRainProb = next24.reduce((m, h) => Math.max(m, h.precipitationProbPct ?? 0), 0);
  const total24hRain = next24.reduce((s, h) => s + (h.precipitationMm ?? 0), 0);
  const maxDay = bundle.daily[0];
  const windLabel = windUnitLabel(windUnit);

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Numerical Weather Prediction"
        title={`Forecast Intelligence — ${bundle.location.name}`}
        subtitle="Short-range 48-hour atmospheric projections and 10-day Numerical Weather Prediction outlook"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const filename = buildReportFilename(bundle.location.name, 'weather', 'csv');
                triggerFileDownload(filename, 'text/csv;charset=utf-8;', buildCsvReport('weather', bundle));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                const filename = buildReportFilename(bundle.location.name, 'weather', 'json');
                triggerFileDownload(filename, 'application/json;charset=utf-8;', buildJsonReport('weather', bundle));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export JSON
            </button>
            {onOpenMLLab && (
              <button
                type="button"
                onClick={onOpenMLLab}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-colors whitespace-nowrap"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                Evaluate in AI/ML Lab
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="24h Temperature Range"
          value={
            maxDay
              ? `${formatTemperature(maxDay.tempMinC, tempUnit)} – ${formatTemperature(maxDay.tempMaxC, tempUnit)}`
              : '—'
          }
          detail={maxDay?.weatherLabel ?? 'Daily summary'}
          source={bundle.sources.weather}
          tone="cyan"
        />
        <MetricTile
          label="Peak 24h Rain Probability"
          value={`${peakRainProb}%`}
          detail={`24h projected sum ${total24hRain.toFixed(1)} mm`}
          source={bundle.sources.weather}
          tone={peakRainProb >= 60 ? 'amber' : 'default'}
        />
        <MetricTile
          label="48h Peak Wind Projection"
          value={formatWindSpeed(
            next48.reduce((m, h) => Math.max(m, h.windSpeedKmh ?? 0), 0),
            windUnit
          )}
          detail="10m surface forecast"
          source={bundle.sources.weather}
        />
        <MetricTile
          label="Forecast Horizon"
          value={`${bundle.daily.length} Days`}
          detail={`48 hourly · ${bundle.daily.length} daily steps`}
          source={bundle.sources.weather}
        />
      </div>

      {/* 48-Hour Temperature & Rain Probability */}
      <Panel className="space-y-4">
        <SectionHeader
          title="48-Hour Temperature & Precipitation Probability"
          subtitle={`Hourly NWP trajectory · ${bundle.sources.weather}`}
        />
        <DualLineChart
          title={`${bundle.location.name} 48h Thermal & Rain Probability`}
          labels={next48.filter((_, i) => i % 2 === 0).map((h) => h.time.slice(5, 16).replace('T', ' '))}
          dualAxis
          meta={{
            location: `${bundle.location.name}, ${bundle.location.country}`,
            period: 'Next 48 Hours (2h step)',
            unit: `°${tempUnit} / %`,
            source: bundle.sources.weather,
            limitation: 'Gridded NWP surface projection; sub-grid convective rainfall can diverge locally',
          }}
          series={[
            {
              name: `Temp (°${tempUnit})`,
              color: '#06B6D4',
              values: next48
                .filter((_, i) => i % 2 === 0)
                .map((h) => (h.temperatureC !== null ? convertTemperature(h.temperatureC, tempUnit) : null)),
              unit: `°${tempUnit}`,
            },
            {
              name: 'Rain Prob (%)',
              color: '#F59E0B',
              dashed: true,
              values: next48.filter((_, i) => i % 2 === 0).map((h) => h.precipitationProbPct),
              unit: '%',
            },
          ]}
        />
      </Panel>

      {/* Wind Direction & Speed Rose + Hourly Wind Projection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Panel className="lg:col-span-5 space-y-4">
          <SectionHeader
            title="Wind Direction & Speed Rose"
            subtitle="8-sector directional frequency across 48-hour forecast"
          />
          <WindRoseChart hourly={next48} windUnit={windUnit} />
          <AttributionLine items={[bundle.sources.weather, `${next48.length}h forecast vectors`]} />
        </Panel>
        <Panel className="lg:col-span-7 space-y-4">
          <SectionHeader
            title="24-Hour Projected Wind Speed Magnitude"
            subtitle={`Hourly surface 10m wind speed projection (${windLabel})`}
          />
          <BarSeriesChart
            items={next24.map((h) => ({
              label: h.time.slice(11, 16),
              value: h.windSpeedKmh !== null ? convertWindSpeed(h.windSpeedKmh, windUnit) : null,
              color: '#0EA5E9',
            }))}
            unit={windLabel}
            height={210}
          />
          <AttributionLine items={[bundle.sources.weather, 'Missing readings preserved cleanly']} />
        </Panel>
      </div>

      {/* Provider 10-day Forecast */}
      <Panel className="space-y-4">
        <SectionHeader
          title="10-Day Temperature Envelope & Daily Precipitation"
          subtitle={`Source: ${bundle.sources.weather} (Numerical Weather Prediction)`}
        />
        <DualLineChart
          title={`${bundle.location.name} 10-Day Temperature Envelope`}
          labels={bundle.daily.map((d) => d.date.slice(5))}
          meta={{
            location: bundle.location.name,
            period: `${bundle.daily.length}-Day NWP Horizon`,
            unit: `°${tempUnit}`,
            source: bundle.sources.weather,
            limitation: 'Forecast spread widens beyond Day 5 synoptic horizon',
          }}
          series={[
            {
              name: `Daily Max (°${tempUnit})`,
              color: '#F59E0B',
              values: bundle.daily.map((d) => (d.tempMaxC !== null ? convertTemperature(d.tempMaxC, tempUnit) : null)),
              unit: `°${tempUnit}`,
            },
            {
              name: `Daily Min (°${tempUnit})`,
              color: '#06B6D4',
              values: bundle.daily.map((d) => (d.tempMinC !== null ? convertTemperature(d.tempMinC, tempUnit) : null)),
              unit: `°${tempUnit}`,
            },
          ]}
        />
        <BarSeriesChart
          items={bundle.daily.map((d) => ({
            label: d.date.slice(5),
            value: d.precipitationSumMm,
            color: '#0284C7',
          }))}
          unit="mm"
        />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2">
          {bundle.daily.slice(0, 10).map((d) => (
            <div key={d.date} className="p-2.5 rounded-lg border ag-hairline ag-surface-1 text-xs">
              <div className="font-mono text-slate-500 dark:text-slate-400">{d.date}</div>
              <div className="font-medium mt-0.5 truncate">{d.weatherLabel}</div>
              <div className="font-mono tabular-nums mt-1">
                {formatTemperature(d.tempMinC, tempUnit)} – {formatTemperature(d.tempMaxC, tempUnit)}
              </div>
              <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                Rain {d.precipitationProbMaxPct ?? '—'}% · {formatWindSpeed(d.windSpeedMaxKmh, windUnit)}
              </div>
            </div>
          ))}
        </div>
        <AttributionLine items={[bundle.sources.weather, `Fetched ${new Date(bundle.fetchedAt).toLocaleString()}`]} />
      </Panel>
    </div>
  );
}

export function MLLabModule({
  bundle,
  tempUnit,
  windUnit = 'kmh',
  user,
}: {
  bundle: EnvironmentBundle;
  tempUnit: TempUnit;
  windUnit?: WindUnit;
  user: FirebaseUser | null;
}) {
  const [windowDays, setWindowDays] = useState(45);
  const [mlData, setMlData] = useState<MLAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const runAnalysis = async (days: number) => {
    setLoading(true);
    setError(null);
    setSavedNotice(null);
    try {
      const res = await fetch('/api/ml/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location: bundle.location, windowDays: days }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const json = (await res.json()) as MLAnalysisResponse;
      setMlData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ML computation failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runAnalysis(windowDays);
  }, [bundle.location.lat, bundle.location.lon, windowDays]);

  const handleLogExperiment = async () => {
    if (!user || !mlData) return;
    const summary = `Window=${mlData.windowDays}d, Anomalies=${mlData.anomalies.filter((a) => a.isAnomaly).length}, Slope=${mlData.trend?.slopePer30Days ?? 'N/A'}C/30d, RMSE=${mlData.forecastEval?.rmse ?? 'N/A'}`;
    await logMLExperimentToCloud(user.uid, {
      modelType: 'forecast_eval',
      modelVersion: mlData.modelVersions.forecastEval,
      locationName: bundle.location.name,
      summary,
    });
    setSavedNotice('Experiment snapshot logged to Firestore.');
  };

  const flaggedAnomalies = mlData?.anomalies.filter((a) => a.isAnomaly) ?? [];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Statistical Diagnostics"
        title={`AI/ML Intelligence Lab — ${bundle.location.name}`}
        subtitle="Statistical anomaly detection, OLS trend modeling, weather–pollutant correlation, and 7-day holdout evaluation"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              Window
              <select
                value={windowDays}
                onChange={(e) => setWindowDays(Number(e.target.value))}
                className="px-2 py-1 rounded-lg border ag-hairline ag-surface-1 text-xs font-mono"
              >
                <option value={30}>30 Days</option>
                <option value={45}>45 Days</option>
                <option value={90}>90 Days</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => runAnalysis(windowDays)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-colors whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Recompute Models
            </button>
            {user && mlData && (
              <button
                type="button"
                onClick={handleLogExperiment}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Log Run
              </button>
            )}
          </div>
        }
      />

      {savedNotice && (
        <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{savedNotice}</div>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => runAnalysis(windowDays)} />
      ) : mlData ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile
              label="Detected Thermal Anomalies"
              value={String(flaggedAnomalies.length)}
              detail={`Threshold |z| >= 1.8 over ${mlData.windowDays}d`}
              source={mlData.modelVersions.anomaly}
              tone={flaggedAnomalies.length > 0 ? 'amber' : 'emerald'}
            />
            <MetricTile
              label="30-Day OLS Trend Slope"
              value={mlData.trend ? `${mlData.trend.slopePer30Days > 0 ? '+' : ''}${mlData.trend.slopePer30Days}` : '—'}
              unit="°C / 30d"
              detail={mlData.trend ? `R² = ${mlData.trend.rSquared.toFixed(3)} · n=${mlData.trend.sampleCount}` : 'Insufficient data'}
              source={mlData.modelVersions.trend}
            />
            <MetricTile
              label="7-Day Holdout MAE"
              value={mlData.forecastEval?.mae !== null && mlData.forecastEval?.mae !== undefined ? `${mlData.forecastEval.mae}` : '—'}
              unit="°C"
              detail={mlData.forecastEval?.rmse !== null && mlData.forecastEval?.rmse !== undefined ? `RMSE ${mlData.forecastEval.rmse} °C` : 'Insufficient holdout'}
              source={mlData.modelVersions.forecastEval}
            />
            <MetricTile
              label="7-Day Holdout MAPE"
              value={mlData.forecastEval?.mapePct !== null && mlData.forecastEval?.mapePct !== undefined ? `${mlData.forecastEval.mapePct}%` : '—'}
              detail="Evaluated against ERA5 reanalysis"
              source={mlData.modelVersions.forecastEval}
            />
          </div>

          {mlData.trend && (
            <Panel className="space-y-4">
              <SectionHeader
                title="Experimental OLS Temperature Trend vs. Observed ERA5 Mean"
                subtitle={`${mlData.trend.startDate} to ${mlData.trend.endDate} · Model: ${mlData.modelVersions.trend}`}
              />
              <DualLineChart
                title={`${bundle.location.name} ${mlData.windowDays}-Day OLS Temperature Trend`}
                labels={mlData.trend.predictedSeries.map((p) => p.date.slice(5))}
                yUnit={` °${tempUnit}`}
                meta={{
                  location: `${bundle.location.name}, ${bundle.location.country}`,
                  period: `${mlData.trend.startDate} to ${mlData.trend.endDate}`,
                  unit: `°${tempUnit}`,
                  source: 'Open-Meteo Historical ERA5 + Deterministic OLS Linear Fit',
                  limitation: `Short-window synoptic slope (R²=${mlData.trend.rSquared.toFixed(3)}, n=${mlData.trend.sampleCount}); does not represent multi-decadal climate normals`,
                }}
                series={[
                  {
                    name: `Observed Mean (°${tempUnit})`,
                    color: '#06B6D4',
                    values: mlData.trend.predictedSeries.map((p) =>
                      p.actual !== null ? convertTemperature(p.actual, tempUnit) : null
                    ),
                    unit: `°${tempUnit}`,
                  },
                  {
                    name: `OLS Linear Fit (°${tempUnit})`,
                    color: '#F59E0B',
                    dashed: true,
                    values: mlData.trend.predictedSeries.map((p) => convertTemperature(p.fitted, tempUnit)),
                    unit: `°${tempUnit}`,
                  },
                ]}
              />
              {(() => {
                const comp = computeSeriesCompleteness(mlData.trend.predictedSeries.map((p) => p.actual));
                return (
                  <AttributionLine
                    items={[
                      'Open-Meteo Historical ERA5',
                      `ERA5 Coverage ${comp.completenessPct}% (${comp.present}/${comp.total}d valid)`,
                      `R² = ${mlData.trend.rSquared.toFixed(3)}`,
                    ]}
                  />
                );
              })()}
            </Panel>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Panel className="space-y-3">
              <SectionHeader
                title="Wind Speed vs. PM2.5 Scatter & Regression Fit"
                subtitle="48-hour paired Open-Meteo surface wind & particulate observations (linear co-variation)"
              />
              <ScatterRegressionChart
                points={bundle.hourly.slice(0, 48).map((h, i) => ({
                  label: h.time.slice(5, 16).replace('T', ' '),
                  x: h.windSpeedKmh !== null ? convertWindSpeed(h.windSpeedKmh, windUnit) : null,
                  y: bundle.airQuality.hourly[i]?.pm25 ?? null,
                }))}
                xLabel="Hourly Wind Speed"
                yLabel="PM2.5"
                xUnit={windUnitLabel(windUnit)}
                yUnit="µg/m³"
              />
            </Panel>

            <Panel className="space-y-3">
              <SectionHeader
                title="Thermal Frequency Distribution (ERA5 Window)"
                subtitle={`Daily mean temperature histogram (°${tempUnit}) over ${mlData.windowDays} days`}
              />
              <DistributionHistogramChart
                values={
                  mlData.trend?.predictedSeries.map((p) =>
                    p.actual !== null ? convertTemperature(p.actual, tempUnit) : null
                  ) ?? []
                }
                unit={`°${tempUnit}`}
              />
            </Panel>
          </div>

          {mlData.forecastEval && mlData.forecastEval.pairs.length > 0 && (
            <Panel className="space-y-4">
              <SectionHeader
                title="7-Day Holdout Backtest: OLS Baseline vs. Observed ERA5"
                subtitle={`Out-of-sample generalization error · MAE ${mlData.forecastEval.mae ?? '—'} °C · RMSE ${mlData.forecastEval.rmse ?? '—'} °C`}
              />
              <DualLineChart
                title="7-Day Holdout Evaluation"
                labels={mlData.forecastEval.pairs.map((p) => p.label.slice(5))}
                meta={{
                  location: bundle.location.name,
                  period: '7-Day Out-of-Sample Holdout',
                  unit: `°${tempUnit}`,
                  source: 'Open-Meteo ERA5 Historical Archive',
                  limitation: 'Linear OLS baseline evaluated against trailing 7 ERA5 days; excludes seasonal regime shifts',
                }}
                series={[
                  {
                    name: `Observed ERA5 (°${tempUnit})`,
                    color: '#14B8A6',
                    values: mlData.forecastEval.pairs.map((p) => convertTemperature(p.observed, tempUnit)),
                    unit: `°${tempUnit}`,
                  },
                  {
                    name: `OLS Baseline Prediction (°${tempUnit})`,
                    color: '#F59E0B',
                    dashed: true,
                    values: mlData.forecastEval.pairs.map((p) => convertTemperature(p.forecast, tempUnit)),
                    unit: `°${tempUnit}`,
                  },
                ]}
              />
            </Panel>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Panel className="space-y-3">
              <SectionHeader
                title="Weather–Pollutant Statistical Correlations"
                subtitle="Pearson r over paired time-series (association only, not causation)"
              />
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {mlData.correlations.map((c) => (
                  <div key={`${c.variableA}-${c.variableB}`} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {c.variableA} vs. {c.variableB}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-cyan-600 dark:text-cyan-400">
                        {c.pearsonR !== null ? `r = ${c.pearsonR.toFixed(3)}` : 'Undefined'} (n={c.sampleCount})
                      </span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">{c.interpretation}</div>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel className="space-y-3">
              <SectionHeader
                title="Flagged Statistical Anomalies"
                subtitle="Dates exceeding |z| >= 1.8 vs. 7-day rolling baseline"
              />
              {flaggedAnomalies.length === 0 ? (
                <div className="py-6 text-sm text-slate-500 dark:text-slate-400">
                  No daily mean temperature anomalies detected above |z| = 1.8 during this window.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs max-h-64 overflow-y-auto">
                  {flaggedAnomalies.map((a) => (
                    <div key={a.date} className="py-2 flex items-center justify-between gap-2">
                      <span className="font-mono tabular-nums">{a.date}</span>
                      <span className="font-mono tabular-nums">
                        Obs {formatTemperature(a.value, tempUnit)} (Baseline {formatTemperature(a.rollingMean, tempUnit)})
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                        z = {a.zScore > 0 ? '+' : ''}{a.zScore}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>

          <Panel className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Model Explainability & Methodological Limitations
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
              {mlData.limitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
            <AttributionLine
              items={[
                `Generated ${new Date(mlData.generatedAt).toLocaleString()}`,
                mlData.modelVersions.anomaly,
                mlData.modelVersions.trend,
              ]}
            />
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
