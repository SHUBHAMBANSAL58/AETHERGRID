import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileText, RefreshCw, SlidersHorizontal } from 'lucide-react';
import type { EnvironmentBundle, TempUnit, WindUnit } from '../../types/aethergrid';
import {
  classifyUSAqi,
  computeSeriesCompleteness,
  convertTemperature,
  convertWindSpeed,
  formatCompassDirection,
  formatTemperature,
  formatWindSpeed,
  getUsAqiScalePosition,
  haversineDistanceKm,
  normalizePollutantComparisonAxes,
  runHypotheticalRiskScenario,
  windUnitLabel,
} from '../../lib/analytics';
import {
  buildCsvReport,
  buildJsonReport,
  buildReportFilename,
  triggerFileDownload,
} from '../../lib/exporters';
import { exportExecutiveAssessmentPdf } from '../../lib/pdfExporter';
import { playSpatialFromEvent } from '../../lib/sound';
import { GLOBAL_MONITORING_CITIES } from '../globe/earthData';
import { AqiStatusBadge, AttributionLine, ErrorBanner, LoadingSkeleton, MetricTile, Panel, SectionHeader } from '../ui/Primitives';
import { TickerValue } from '../ui/TickerValue';
import {
  BarSeriesChart,
  DualLineChart,
  HourlyHeatmapChart,
  MultiStationPollutantRadar,
  RadarRiskChart,
  WindRoseChart,
} from '../charts/TelemetryCharts';

function WindVectorDial({
  directionDeg,
  speedLabel,
  gustLabel,
}: {
  directionDeg: number | null;
  speedLabel: string;
  gustLabel: string;
}) {
  const deg = directionDeg ?? 0;
  return (
    <div className="flex flex-col items-center justify-center p-4 rounded-xl border ag-hairline ag-surface-1">
      <svg
        viewBox="0 0 140 140"
        className="w-32 h-32 select-none"
        role="img"
        aria-label={`Wind compass vector pointing ${formatCompassDirection(directionDeg)}`}
      >
        <circle cx={70} cy={70} r={54} fill="none" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1.2} />
        <circle cx={70} cy={70} r={36} fill="none" className="stroke-slate-200 dark:stroke-slate-800" strokeDasharray="3 3" strokeWidth={1} />
        {[
          { lbl: 'N', x: 70, y: 12 },
          { lbl: 'E', x: 130, y: 73 },
          { lbl: 'S', x: 70, y: 134 },
          { lbl: 'W', x: 10, y: 73 },
        ].map((c) => (
          <text key={c.lbl} x={c.x} y={c.y} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono font-semibold">
            {c.lbl}
          </text>
        ))}
        {directionDeg !== null && (
          <g transform={`rotate(${deg} 70 70)`}>
            <line x1={70} y1={98} x2={70} y2={28} stroke="#06b6d4" strokeWidth={2.4} strokeLinecap="round" />
            <polygon points="70,22 64,34 76,34" fill="#06b6d4" />
          </g>
        )}
        <circle cx={70} cy={70} r={4} fill="#f59e0b" />
      </svg>
      <div className="text-xs font-mono tabular-nums text-center mt-2">
        <div className="font-semibold text-slate-900 dark:text-slate-100">
          {formatCompassDirection(directionDeg)} ({directionDeg !== null ? `${Math.round(directionDeg)}°` : '—'})
        </div>
        <div className="text-slate-500 dark:text-slate-400">
          Sustained {speedLabel} · Gusts {gustLabel}
        </div>
      </div>
    </div>
  );
}

export function LiveWeatherModule({
  bundle,
  tempUnit,
  windUnit,
}: {
  bundle: EnvironmentBundle;
  tempUnit: TempUnit;
  windUnit: WindUnit;
}) {
  const next48h = bundle.hourly.slice(0, 48);
  const today = bundle.daily[0];
  const windLabel = windUnitLabel(windUnit);
  const thermalCompleteness = computeSeriesCompleteness(next48h.map((h) => h.temperatureC));
  const [weatherExportNotice, setWeatherExportNotice] = useState<string | null>(null);
  const handleExportWeatherCsv = () => {
    const filename = buildReportFilename(bundle.location.name, 'weather', 'csv');
    triggerFileDownload(
      filename,
      'text/csv;charset=utf-8;',
      buildCsvReport('weather', bundle)
    );
    setWeatherExportNotice(`Exported ${filename}`);
  };
  const handleExportWeatherJson = () => {
    const filename = buildReportFilename(bundle.location.name, 'weather', 'json');
    triggerFileDownload(
      filename,
      'application/json;charset=utf-8;',
      buildJsonReport('weather', bundle)
    );
    setWeatherExportNotice(`Exported ${filename}`);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Surface Meteorology"
        title={`Live Weather Intelligence — ${bundle.location.name}`}
        subtitle="Verified meteorological telemetry and 48-hour atmospheric variables"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportWeatherCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export Weather CSV
            </button>
            <button
              type="button"
              onClick={handleExportWeatherJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export Weather JSON
            </button>
          </div>
        }
      />
      {weatherExportNotice && (
        <div role="status" className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
          {weatherExportNotice}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="Air Temperature"
          value={formatTemperature(bundle.current.temperatureC, tempUnit)}
          detail={`Apparent ${formatTemperature(bundle.current.apparentTemperatureC, tempUnit)}`}
          source={bundle.current.source}
          tone="cyan"
        />
        <MetricTile
          label="Wind Speed & Gusts"
          value={formatWindSpeed(bundle.current.windSpeedKmh, windUnit)}
          detail={`Gusts ${formatWindSpeed(bundle.current.windGustsKmh, windUnit)} · ${formatCompassDirection(bundle.current.windDirectionDeg)}`}
          source={bundle.current.source}
        />
        <MetricTile
          label="Surface Pressure & Cloud"
          value={bundle.current.pressureHpa !== null ? `${bundle.current.pressureHpa.toFixed(1)}` : '—'}
          unit="hPa"
          detail={`Cloud Cover ${bundle.current.cloudCoverPct !== null ? `${bundle.current.cloudCoverPct}%` : '—'} · Humidity ${bundle.current.humidityPct !== null ? `${bundle.current.humidityPct}%` : '—'}`}
          source={bundle.current.source}
        />
        <MetricTile
          label="UV Index & Visibility"
          value={bundle.current.uvIndex !== null ? bundle.current.uvIndex.toFixed(1) : '—'}
          detail={`Vis ${bundle.current.visibilityMeters !== null ? `${(bundle.current.visibilityMeters / 1000).toFixed(1)} km` : '—'} · Rain ${bundle.current.precipitationMm !== null ? `${bundle.current.precipitationMm} mm` : '—'}`}
          source={bundle.current.source}
        />
      </div>

      <Panel className="space-y-4">
        <SectionHeader
          title="48-Hour Temperature & Apparent Temperature Curve"
          subtitle="Provider hourly forecast series"
        />
        <DualLineChart
          title={`${bundle.location.name} 48h Thermal Curve`}
          labels={next48h.map((h) => h.time.slice(5, 16).replace('T', ' '))}
          meta={{
            location: `${bundle.location.name}, ${bundle.location.country}`,
            period: '48-Hour Hourly Horizon',
            unit: `°${tempUnit}`,
            source: bundle.sources.weather,
            limitation: `Coverage ${thermalCompleteness.completenessPct}% (${thermalCompleteness.present}/${thermalCompleteness.total}h valid); nulls preserved`,
          }}
          series={[
            {
              name: `Air Temp (°${tempUnit})`,
              color: '#06B6D4',
              values: next48h.map((h) => (h.temperatureC !== null ? convertTemperature(h.temperatureC, tempUnit) : null)),
              unit: `°${tempUnit}`,
            },
            {
              name: `Apparent (°${tempUnit})`,
              color: '#F59E0B',
              dashed: true,
              values: next48h.map((h) =>
                h.apparentTemperatureC !== null ? convertTemperature(h.apparentTemperatureC, tempUnit) : null
              ),
              unit: `°${tempUnit}`,
            },
          ]}
        />
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel className="lg:col-span-2 space-y-4">
          <SectionHeader
            title="48-Hour Wind Speed Profile"
            subtitle={`Surface 10m wind speed (${windLabel})`}
          />
          <BarSeriesChart
            items={next48h.slice(0, 24).map((h) => ({
              label: h.time.slice(11, 16),
              value: h.windSpeedKmh !== null ? convertWindSpeed(h.windSpeedKmh, windUnit) : null,
              color: '#0284C7',
            }))}
            unit={windLabel}
          />
          <AttributionLine items={[bundle.sources.weather, `Observed at ${bundle.current.time}`]} />
        </Panel>

        <Panel className="space-y-4 flex flex-col justify-between">
          <SectionHeader
            title="Surface Wind & Daylight"
            subtitle="Direction, gusts & solar window"
          />
          <WindVectorDial
            directionDeg={bundle.current.windDirectionDeg}
            speedLabel={formatWindSpeed(bundle.current.windSpeedKmh, windUnit)}
            gustLabel={formatWindSpeed(bundle.current.windGustsKmh, windUnit)}
          />
          <div className="grid grid-cols-2 gap-2 pt-2 border-t ag-hairline text-xs font-mono tabular-nums">
            <div className="p-2 rounded-lg ag-surface-1 border ag-hairline">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Sunrise</div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {today?.sunrise ? today.sunrise.slice(11, 16) : '—'}
              </div>
            </div>
            <div className="p-2 rounded-lg ag-surface-1 border ag-hairline">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Sunset</div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {today?.sunset ? today.sunset.slice(11, 16) : '—'}
              </div>
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <Panel className="lg:col-span-2 space-y-4">
          <SectionHeader
            title="Directional Wind Rose"
            subtitle="8-sector frequency & Beaufort speed distribution across forecast horizon"
          />
          <WindRoseChart hourly={bundle.hourly} windUnit={windUnit} />
          <AttributionLine items={[bundle.sources.weather, `${bundle.hourly.length}h forecast window`]} />
        </Panel>

        <Panel className="lg:col-span-3 space-y-4">
          <SectionHeader
            title="Diurnal Cycle Intensity Matrix"
            subtitle="3-hour block thermal, precipitation probability, and wind heatmap"
          />
          <HourlyHeatmapChart hourly={bundle.hourly} tempUnit={tempUnit} windUnit={windUnit} />
          <AttributionLine items={[bundle.sources.weather, 'Null readings preserved as —']} />
        </Panel>
      </div>
    </div>
  );
}

const EPA_AQI_BANDS = [
  { label: 'Good', range: '0–50', color: 'bg-emerald-500/75 border-emerald-400/50' },
  { label: 'Moderate', range: '51–100', color: 'bg-amber-400/75 border-amber-300/50' },
  { label: 'Sensitive Groups', range: '101–150', color: 'bg-orange-500/75 border-orange-400/50' },
  { label: 'Unhealthy', range: '151–200', color: 'bg-rose-500/75 border-rose-400/50' },
  { label: 'Very Unhealthy', range: '201–300', color: 'bg-purple-500/75 border-purple-400/50' },
  { label: 'Hazardous', range: '301+', color: 'bg-rose-800/85 border-rose-500/50' },
];

export function AirQualityModule({
  bundle,
  comparisonBundles = [],
  onComparisonUpdated,
}: {
  bundle: EnvironmentBundle;
  comparisonBundles?: EnvironmentBundle[];
  onComparisonUpdated?: (b: EnvironmentBundle[]) => void;
}) {
  const aq = bundle.airQuality;
  const meta = classifyUSAqi(aq.usAqi);
  const scalePos = getUsAqiScalePosition(aq.usAqi);
  const hourly = aq.hourly.slice(0, 36);
  const aqiTone = meta.tone === 'slate' ? 'slate' : meta.tone;
  const aqCompleteness = computeSeriesCompleteness(hourly.map((h) => h.pm25));

  const [regionalBundles, setRegionalBundles] = useState<EnvironmentBundle[]>(comparisonBundles);
  const [loadingPeers, setLoadingPeers] = useState(false);
  const [peerError, setPeerError] = useState<string | null>(null);

  const regionalPeers = useMemo(() => {
    return [...GLOBAL_MONITORING_CITIES]
      .filter((c) => c.name !== bundle.location.name)
      .sort(
        (a, b) =>
          haversineDistanceKm(bundle.location.lat, bundle.location.lon, a.lat, a.lon) -
          haversineDistanceKm(bundle.location.lat, bundle.location.lon, b.lat, b.lon)
      )
      .slice(0, 3);
  }, [bundle.location.lat, bundle.location.lon, bundle.location.name]);

  const fetchPeerStationAirQuality = async () => {
    setLoadingPeers(true);
    setPeerError(null);
    try {
      const cities = [bundle.location, ...regionalPeers];
      const res = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cities }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const loaded = (json.bundles ?? []) as EnvironmentBundle[];
      setRegionalBundles(loaded);
      if (loaded.length > 0 && onComparisonUpdated) onComparisonUpdated(loaded);
    } catch (err) {
      setPeerError(err instanceof Error ? err.message : 'Unable to query regional peer stations');
    } finally {
      setLoadingPeers(false);
    }
  };

  useEffect(() => {
    const hasCurrentInComparison =
      comparisonBundles.length >= 3 &&
      comparisonBundles.some((b) => b.location.name === bundle.location.name);
    if (hasCurrentInComparison) {
      setRegionalBundles(comparisonBundles.slice(0, 4));
    } else {
      fetchPeerStationAirQuality();
    }
  }, [bundle.location.name, bundle.location.lat, bundle.location.lon]);

  const radarBundles = useMemo(() => {
    const others = regionalBundles.filter((b) => b.location.name !== bundle.location.name);
    return [bundle, ...others].slice(0, 4);
  }, [bundle, regionalBundles]);

  const [aqExportNotice, setAqExportNotice] = useState<string | null>(null);
  const handleExportAqiCsv = () => {
    const filename = buildReportFilename(bundle.location.name, 'air_quality', 'csv');
    triggerFileDownload(
      filename,
      'text/csv;charset=utf-8;',
      buildCsvReport('air_quality', bundle)
    );
    setAqExportNotice(`Exported ${filename}`);
  };
  const handleExportAqiJson = () => {
    const filename = buildReportFilename(bundle.location.name, 'air_quality', 'json');
    triggerFileDownload(
      filename,
      'application/json;charset=utf-8;',
      buildJsonReport('air_quality', bundle)
    );
    setAqExportNotice(`Exported ${filename}`);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Atmospheric Chemistry"
        title={`Air Quality Intelligence — ${bundle.location.name}`}
        subtitle={`Scale: ${aq.aqiScale} · Only pollutants returned by the provider are populated`}
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <AqiStatusBadge
              category={meta.category}
              usAqi={aq.usAqi}
              tone={aqiTone}
              active={aq.usAqi !== null}
              size="md"
            />
            <button
              type="button"
              onClick={handleExportAqiCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export AQI CSV
            </button>
            <button
              type="button"
              onClick={handleExportAqiJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export AQI JSON
            </button>
          </div>
        }
      />
      {aqExportNotice && (
        <div role="status" className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
          {aqExportNotice}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="US EPA Air Quality Index"
          value={aq.usAqi !== null ? String(Math.round(aq.usAqi)) : '—'}
          unit="US AQI"
          detail={meta.category}
          source={aq.source}
          tone={meta.tone === 'slate' ? 'default' : meta.tone === 'orange' ? 'amber' : meta.tone}
        />
        <MetricTile
          label="Fine Particulate (PM2.5)"
          value={aq.pm25 !== null ? aq.pm25.toFixed(1) : '—'}
          unit="µg/m³"
          detail="Aerodynamic diameter <= 2.5 µm"
          source={aq.source}
        />
        <MetricTile
          label="Coarse Particulate (PM10)"
          value={aq.pm10 !== null ? aq.pm10.toFixed(1) : '—'}
          unit="µg/m³"
          detail="Aerodynamic diameter <= 10 µm"
          source={aq.source}
        />
        <MetricTile
          label="Gaseous Pollutants & CO"
          value={aq.no2 !== null ? aq.no2.toFixed(1) : '—'}
          unit="µg/m³ NO₂"
          detail={`O₃ ${aq.o3 !== null ? `${aq.o3.toFixed(1)}` : '—'} · SO₂ ${aq.so2 !== null ? `${aq.so2.toFixed(1)}` : '—'} · CO ${aq.co !== null ? `${aq.co.toFixed(0)}` : '—'} µg/m³`}
          source={aq.source}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel className="space-y-4">
          <SectionHeader
            title="Current Particulate & Trace Gas Spectrum"
            subtitle="Side-by-side atmospheric burden (µg/m³) excluding higher-scale CO"
          />
          <BarSeriesChart
            items={[
              { label: 'PM2.5', value: aq.pm25, color: '#F59E0B' },
              { label: 'PM10', value: aq.pm10, color: '#06B6D4' },
              { label: 'NO₂', value: aq.no2, color: '#8B5CF6' },
              { label: 'O₃', value: aq.o3, color: '#10B981' },
              { label: 'SO₂', value: aq.so2, color: '#EC4899' },
            ]}
            unit="µg/m³"
            height={176}
          />
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
            Carbon Monoxide (CO): <strong className="text-slate-900 dark:text-slate-100">{aq.co !== null ? `${aq.co.toFixed(0)} µg/m³` : 'Unavailable'}</strong>
          </div>
        </Panel>

        <Panel className="space-y-4 flex flex-col justify-between">
          <SectionHeader
            title="US EPA AQI Band Reference"
            subtitle="Explicit non-hue-only category placement"
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {EPA_AQI_BANDS.map((band, idx) => {
              const active = scalePos.bandIndex === idx;
              return (
                <div
                  key={band.label}
                  data-active-band={active ? 'true' : 'false'}
                  className={`p-2.5 rounded-xl border transition-all ${
                    active
                      ? 'border-cyan-500 ring-2 ring-cyan-500/35 bg-cyan-500/10'
                      : 'ag-hairline ag-surface-1 opacity-85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="relative flex h-2.5 w-2.5 items-center justify-center shrink-0" aria-hidden="true">
                        <span className={`relative w-2.5 h-2.5 rounded-sm border ${band.color}`} />
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {band.range}
                      </span>
                    </div>
                    {active && (
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-[9px] font-mono font-semibold text-cyan-700 dark:text-cyan-300 uppercase">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1">
                    {band.label}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-2 border-t ag-hairline">
            <strong>Guidance ({meta.category}):</strong> {meta.advisory}
          </div>
        </Panel>
      </div>

      <Panel className="space-y-4">
        <SectionHeader
          title="36-Hour Particulate & Ozone Trajectory"
          subtitle="Hourly PM2.5, PM10, and Ground Ozone (µg/m³)"
        />
        <DualLineChart
          title={`${bundle.location.name} 36h AQI Pollutants`}
          labels={hourly.map((h) => h.time.slice(5, 16).replace('T', ' '))}
          yUnit=" µg/m³"
          meta={{
            location: `${bundle.location.name}, ${bundle.location.country}`,
            period: 'Next 36 Hours (Hourly Chemistry Grid)',
            unit: 'µg/m³',
            source: aq.source,
            limitation: `Coverage ${aqCompleteness.completenessPct}% (${aqCompleteness.present}/${aqCompleteness.total}h valid); model-assimilated surface grid, not regulatory monitor readings`,
          }}
          series={[
            { name: 'PM2.5 (µg/m³)', color: '#F59E0B', values: hourly.map((h) => h.pm25), unit: ' µg/m³' },
            { name: 'PM10 (µg/m³)', color: '#06B6D4', values: hourly.map((h) => h.pm10), unit: ' µg/m³' },
            { name: 'O₃ (µg/m³)', color: '#10B981', dashed: true, values: hourly.map((h) => h.o3), unit: ' µg/m³' },
          ]}
        />
        <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800/70">
          Note: Model-assimilated surface grids should not be conflated with direct local regulatory monitor readings.
        </div>
        <AttributionLine
          items={[
            aq.source,
            `PM2.5 Coverage ${aqCompleteness.completenessPct}% (${aqCompleteness.present}/${aqCompleteness.total}h valid)`,
            'Missing observations preserved as —',
          ]}
        />
      </Panel>

      <Panel className="space-y-4">
        <SectionHeader
          eyebrow="Regional Monitoring Network"
          title="Multi-Station 6-Pollutant Particulate & Gas Radar"
          subtitle={`Comparing ${bundle.location.name} against nearest active monitoring hubs (PM2.5, PM10, NO₂, SO₂, CO, O₃)`}
          action={
            <button
              type="button"
              onClick={fetchPeerStationAirQuality}
              disabled={loadingPeers}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-500 ${loadingPeers ? 'animate-spin' : ''}`} />
              {loadingPeers ? 'Syncing Peers...' : 'Refresh Regional Hubs'}
            </button>
          }
        />
        {peerError ? (
          <ErrorBanner message={peerError} onRetry={fetchPeerStationAirQuality} />
        ) : loadingPeers && radarBundles.length <= 1 ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <MultiStationPollutantRadar
            profiles={normalizePollutantComparisonAxes(radarBundles)}
            highlightName={bundle.location.name}
          />
        )}
        <AttributionLine
          items={[
            aq.source,
            `${radarBundles.length} synchronized monitoring stations`,
            'Normalized axis scaling (raw µg/m³ displayed on inspection)',
          ]}
        />
      </Panel>
    </div>
  );
}

export function RiskCenterModule({
  bundle,
  soundEnabled = false,
}: {
  bundle: EnvironmentBundle;
  soundEnabled?: boolean;
}) {
  const { risk } = bundle;
  const [tempDeltaC, setTempDeltaC] = useState(0);
  const [windDeltaKmh, setWindDeltaKmh] = useState(0);
  const [aqiDelta, setAqiDelta] = useState(0);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const hasScenario = tempDeltaC !== 0 || windDeltaKmh !== 0 || aqiDelta !== 0;
  const scenarioRisk = useMemo(
    () => runHypotheticalRiskScenario(bundle, { tempDeltaC, windDeltaKmh, aqiDelta }),
    [bundle, tempDeltaC, windDeltaKmh, aqiDelta]
  );

  const handleExportRiskCsv = (e: React.MouseEvent<HTMLButtonElement>) => {
    playSpatialFromEvent('confirm', soundEnabled, e);
    const filename = buildReportFilename(bundle.location.name, 'risk', 'csv');
    triggerFileDownload(
      filename,
      'text/csv;charset=utf-8;',
      buildCsvReport('risk', bundle)
    );
    setExportNotice(`Exported ${filename}`);
  };

  const handleExportRiskJson = (e: React.MouseEvent<HTMLButtonElement>) => {
    playSpatialFromEvent('confirm', soundEnabled, e);
    const filename = buildReportFilename(bundle.location.name, 'risk', 'json');
    triggerFileDownload(
      filename,
      'application/json;charset=utf-8;',
      buildJsonReport('risk', bundle)
    );
    setExportNotice(`Exported ${filename}`);
  };

  const handleExportRiskPdf = (e: React.MouseEvent<HTMLButtonElement>) => {
    playSpatialFromEvent('confirm', soundEnabled, e);
    try {
      const filename = exportExecutiveAssessmentPdf('risk', bundle);
      setExportNotice(`Exported ${filename}`);
    } catch (err) {
      setExportNotice(
        `PDF export unavailable: ${err instanceof Error ? err.message : 'Canvas context blocked'}`
      );
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Multi-Hazard Calibration"
        title={`Explainable Environmental Risk Center — ${bundle.location.name}`}
        subtitle={risk.methodologySummary}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportRiskPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              Export Risk PDF
            </button>
            <button
              type="button"
              onClick={handleExportRiskCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export Risk CSV
            </button>
            <button
              type="button"
              onClick={handleExportRiskJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export Risk JSON
            </button>
          </div>
        }
      />

      {exportNotice && (
        <div role="status" className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
          {exportNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="space-y-4">
          <Panel className="flex flex-col items-center justify-between space-y-3">
            <div className="text-center">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Composite Exposure Index
              </div>
              <div className="mt-0.5 text-3xl font-mono font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
                <TickerValue value={risk.overallScore !== null ? `${risk.overallScore}` : '—'} />
                <span className="text-base font-normal text-slate-500 dark:text-slate-400"> / 100</span>
              </div>
              <div className="mt-0.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                Classification: {risk.overallLevel}
              </div>
            </div>
            <RadarRiskChart
              axes={risk.dimensions.map((d) => ({
                label: d.key === 'air_quality' ? 'AQI' : d.key.toUpperCase(),
                value: d.score,
              }))}
            />
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 text-center">
              {risk.disclaimer}
            </p>
          </Panel>

          {/* Controlled Hypothetical Scenario Sandbox */}
          <Panel className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
                Hypothetical Scenario Sandbox
              </div>
              {hasScenario && (
                <button
                  type="button"
                  onClick={(e) => {
                    playSpatialFromEvent('click', soundEnabled, e);
                    setTempDeltaC(0);
                    setWindDeltaKmh(0);
                    setAqiDelta(0);
                  }}
                  className="text-xs font-mono text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Hypothetical what-if stress sensitivity using the deterministic explainable risk equations (not an official forecast).
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between font-mono mb-1">
                  <span>Temp Shift</span>
                  <span>{tempDeltaC >= 0 ? `+${tempDeltaC}` : tempDeltaC} °C</span>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={15}
                  step={1}
                  value={tempDeltaC}
                  onChange={(e) => setTempDeltaC(Number(e.target.value))}
                  aria-label="Hypothetical temperature delta Celsius"
                  className="w-full accent-cyan-500"
                />
              </div>
              <div>
                <div className="flex justify-between font-mono mb-1">
                  <span>Wind Shift</span>
                  <span>{windDeltaKmh >= 0 ? `+${windDeltaKmh}` : windDeltaKmh} km/h</span>
                </div>
                <input
                  type="range"
                  min={-20}
                  max={60}
                  step={5}
                  value={windDeltaKmh}
                  onChange={(e) => setWindDeltaKmh(Number(e.target.value))}
                  aria-label="Hypothetical wind speed delta km/h"
                  className="w-full accent-cyan-500"
                />
              </div>
              <div>
                <div className="flex justify-between font-mono mb-1">
                  <span>US AQI Shift</span>
                  <span>{aqiDelta >= 0 ? `+${aqiDelta}` : aqiDelta} AQI</span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={150}
                  step={10}
                  value={aqiDelta}
                  onChange={(e) => setAqiDelta(Number(e.target.value))}
                  aria-label="Hypothetical US AQI delta"
                  className="w-full accent-amber-500"
                />
              </div>
            </div>
            <div className="pt-3 border-t ag-hairline space-y-2 text-xs font-mono tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Scenario Result:</span>
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  {scenarioRisk.overallScore ?? '—'}/100 ({scenarioRisk.overallLevel})
                  {hasScenario && risk.overallScore !== null && scenarioRisk.overallScore !== null && (
                    <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      ({scenarioRisk.overallScore - risk.overallScore >= 0 ? '+' : ''}
                      {scenarioRisk.overallScore - risk.overallScore} pts vs baseline)
                    </span>
                  )}
                </span>
              </div>
              {hasScenario && (
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                  {scenarioRisk.dimensions.map((d) => (
                    <div key={d.key} className="flex justify-between gap-1">
                      <span className="truncate">{d.key === 'air_quality' ? 'AQI' : d.key}</span>
                      <span>{d.score ?? '—'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Panel>
        </div>

        <div className="lg:col-span-2 space-y-4">
          {risk.dimensions.map((dim) => (
            <Panel key={dim.key} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {dim.label}
                </h3>
                <span className="text-xs font-mono tabular-nums font-semibold text-cyan-600 dark:text-cyan-400">
                  {dim.score !== null ? `${dim.score}/100 · ${dim.level}` : 'Unavailable'}
                </span>
              </div>
              <div className="flex flex-wrap gap-4 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {dim.inputsUsed.map((inp) => (
                  <span key={inp.name}>
                    {inp.name}: <strong>{inp.value}</strong> {inp.unit}
                  </span>
                ))}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <div><strong>Method:</strong> {dim.method}</div>
                <div><strong>Uncertainty:</strong> {dim.uncertainty}</div>
                <div><strong>Limitations:</strong> {dim.limitations}</div>
              </div>
              <AttributionLine items={[dim.source, `Evaluated ${new Date(risk.generatedAt).toLocaleString()}`]} />
            </Panel>
          ))}
        </div>
      </div>
    </div>
  );
}
