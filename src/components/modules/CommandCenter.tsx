import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Bot,
  Check,
  Circle,
  Clock,
  Download,
  FileText,
  Fingerprint,
  Globe,
  MapPin,
  Mic,
  MicOff,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AlertNotificationItem,
  CommandCenterWidgetSize,
  EnvironmentBundle,
  ExperienceMode,
  GeoLocation,
  GraphicsQuality,
  HistoricalResponse,
  ModuleId,
  MotionProfilePreference,
  SavedLocationItem,
  TempUnit,
  ThemeMode,
  UserRolePreset,
  WindUnit,
} from '../../types/aethergrid';
import {
  DEFAULT_COMMAND_WIDGET_ORDER,
  EXPERIENCE_MODES,
  classifyUSAqi,
  computeEnvironmentalFingerprint,
  computeSolarSubpoint,
  convertTemperature,
  estimateUrbanAcousticProfile,
  formatCompassDirection,
  formatLocalSolarTime,
  formatTemperature,
  formatWindSpeed,
  haversineDistanceKm,
  normalizeWidgetOrder,
} from '../../lib/analytics';
import {
  buildJsonReport,
  buildReportFilename,
  buildTelemetryBundleCsv,
  triggerFileDownload,
} from '../../lib/exporters';
import {
  AG_EASE_SETTLE,
  getEnterTransition,
  getMotionDuration,
  resolveMotionProfile,
} from '../../lib/motion';
import { playSpatialFromEvent } from '../../lib/sound';
import { CONTINENT_POLYGONS, GLOBAL_MONITORING_CITIES } from '../globe/earthData';
import { AqiStatusBadge, AttributionLine, MetricTile, Panel, SectionHeader } from '../ui/Primitives';
import { TickerValue } from '../ui/TickerValue';
import { BarSeriesChart, DualLineChart, WindRoseChart } from '../charts/TelemetryCharts';
import { RechartsTemperatureChart } from '../charts/RechartsTemperatureChart';

const StageEarthGlobe = React.lazy(() =>
  import('../globe/EarthGlobe').then((m) => ({ default: m.EarthGlobe }))
);

function PlanetaryObservatoryFocal({
  location,
  usAqi,
  tempLabel,
  onExploreGlobe,
}: {
  location: GeoLocation;
  usAqi: number | null;
  tempLabel: string;
  onExploreGlobe: () => void;
}) {
  // Orthographic projection centered on the selected station
  const cx = 180;
  const cy = 140;
  const r = 108;
  const lam0 = (location.lon * Math.PI) / 180;
  const phi1 = (location.lat * Math.PI) / 180;

  const project = (lonDeg: number, latDeg: number) => {
    const lam = (lonDeg * Math.PI) / 180;
    const phi = (latDeg * Math.PI) / 180;
    const cosC =
      Math.sin(phi1) * Math.sin(phi) +
      Math.cos(phi1) * Math.cos(phi) * Math.cos(lam - lam0);
    const x = cx + r * Math.cos(phi) * Math.sin(lam - lam0);
    const y =
      cy -
      r *
        (Math.cos(phi1) * Math.sin(phi) -
          Math.sin(phi1) * Math.cos(phi) * Math.cos(lam - lam0));
    return { x, y, visible: cosC >= 0 };
  };

  const now = new Date();
  const solar = computeSolarSubpoint(now);
  const localSolar = formatLocalSolarTime(now, location.lon);
  const solarPt = project(solar.lon, solar.lat);
  const solarDx = solarPt.x - cx;
  const solarDy = solarPt.y - cy;
  const solarLen = Math.hypot(solarDx, solarDy) || 1;
  const sunUx = solarPt.visible ? solarDx / solarLen : -solarDx / solarLen;
  const sunUy = solarPt.visible ? solarDy / solarLen : -solarDy / solarLen;
  const lightCxPct = Math.round(50 + sunUx * 28);
  const lightCyPct = Math.round(50 + sunUy * 28);

  const visibleCities = GLOBAL_MONITORING_CITIES.map((city) => ({
    city,
    pt: project(city.lon, city.lat),
  })).filter(
    (item) =>
      item.pt.visible &&
      (Math.abs(item.city.lat - location.lat) > 0.2 || Math.abs(item.city.lon - location.lon) > 0.2)
  );

  return (
    <button
      type="button"
      onClick={onExploreGlobe}
      aria-label={`Open 3D Planetary Explorer centered on ${location.name}`}
      className="group relative w-full h-full min-h-[268px] rounded-2xl border ag-surface-cosmos overflow-hidden flex flex-col justify-between p-4 text-left transition-all duration-200 hover:border-cyan-400/60"
    >
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-200">
        <span className="text-cyan-300 font-medium">Orthographic Hemisphere</span>
        <span className="text-slate-300 tabular-nums">
          {localSolar} · {location.lat.toFixed(1)}°, {location.lon.toFixed(1)}°
        </span>
      </div>

      <svg
        viewBox="0 0 360 280"
        className="w-full h-56 mx-auto select-none"
        role="img"
        aria-label={`Orbital hemisphere centered at ${location.name}`}
      >
        <defs>
          <radialGradient id="ag-hemi-ocean" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#123a5e" />
            <stop offset="65%" stopColor="#081a30" />
            <stop offset="100%" stopColor="#030914" />
          </radialGradient>
          <radialGradient
            id="ag-hemi-solar"
            cx={`${lightCxPct}%`}
            cy={`${lightCyPct}%`}
            r="68%"
          >
            <stop offset="0%" stopColor="rgba(56, 189, 248, 0.24)" />
            <stop offset="52%" stopColor="rgba(245, 158, 11, 0.08)" />
            <stop offset="100%" stopColor="rgba(2, 6, 16, 0.64)" />
          </radialGradient>
          <radialGradient id="ag-hemi-rim" cx="50%" cy="50%" r="52%">
            <stop offset="80%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="96%" stopColor="#38bdf8" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#14b8a6" stopOpacity="0" />
          </radialGradient>
          <clipPath id="ag-hemi-clip">
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
        </defs>

        {/* Orbital reference arcs */}
        <ellipse
          cx={cx}
          cy={cy}
          rx={r + 24}
          ry={r * 0.42}
          transform={`rotate(-18 ${cx} ${cy})`}
          fill="none"
          stroke="rgba(34, 211, 238, 0.28)"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <ellipse
          cx={cx}
          cy={cy}
          rx={r + 32}
          ry={r * 0.3}
          transform={`rotate(22 ${cx} ${cy})`}
          fill="none"
          stroke="rgba(45, 212, 191, 0.16)"
          strokeWidth="0.9"
        />

        {/* Atmospheric limb halo */}
        <circle cx={cx} cy={cy} r={r + 13} fill="url(#ag-hemi-rim)" />

        {/* Planet sphere */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="url(#ag-hemi-ocean)"
          stroke="rgba(56, 189, 248, 0.42)"
          strokeWidth="1.2"
        />

        <g clipPath="url(#ag-hemi-clip)">
          {/* Subtle graticule lines */}
          {[-60, -30, 0, 30, 60].map((lat) => {
            const pts: string[] = [];
            for (let lon = -180; lon <= 180; lon += 12) {
              const p = project(lon, lat);
              if (p.visible) pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
            }
            if (pts.length < 2) return null;
            return (
              <polyline
                key={`lat-${lat}`}
                points={pts.join(' ')}
                fill="none"
                stroke={lat === 0 ? 'rgba(34, 211, 238, 0.26)' : 'rgba(148, 163, 184, 0.12)'}
                strokeWidth="0.9"
              />
            );
          })}

          {/* Continental landmasses visible on hemisphere */}
          {CONTINENT_POLYGONS.map((poly, idx) => {
            const projected = poly.map(([lon, lat]) => project(lon, lat));
            if (projected.every((p) => !p.visible)) return null;
            return (
              <polygon
                key={idx}
                points={projected.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                fill="#173844"
                stroke="rgba(103, 232, 249, 0.46)"
                strokeWidth="0.95"
              />
            );
          })}

          {/* Real-time Solar Terminator Hemisphere Shading */}
          <circle cx={cx} cy={cy} r={r} fill="url(#ag-hemi-solar)" />

          {/* Great-circle quadratic links from centered station to visible hubs */}
          {visibleCities.map(({ city, pt }) => {
            const midX = (cx + pt.x) / 2;
            const midY = (cy + pt.y) / 2 - 12;
            return (
              <g key={city.id}>
                <path
                  d={`M ${cx} ${cy} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`}
                  fill="none"
                  stroke="rgba(56, 189, 248, 0.28)"
                  strokeWidth="0.9"
                />
                <circle cx={pt.x} cy={pt.y} r={2.4} fill="#22d3ee" />
              </g>
            );
          })}
        </g>

        {/* Active target reticle & precision meridian crosshairs */}
        <line x1={cx - 19} y1={cy} x2={cx - 11} y2={cy} stroke="rgba(245, 158, 11, 0.45)" strokeWidth="1" />
        <line x1={cx + 11} y1={cy} x2={cx + 19} y2={cy} stroke="rgba(245, 158, 11, 0.45)" strokeWidth="1" />
        <line x1={cx} y1={cy - 19} x2={cx} y2={cy - 11} stroke="rgba(245, 158, 11, 0.45)" strokeWidth="1" />
        <line x1={cx} y1={cy + 11} x2={cx} y2={cy + 19} stroke="rgba(245, 158, 11, 0.45)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={14} fill="none" stroke="rgba(245, 158, 11, 0.24)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={9} fill="none" stroke="rgba(245, 158, 11, 0.55)" strokeWidth="1" />
        <circle cx={cx} cy={cy} r={4.2} fill="#f59e0b" stroke="#ffffff" strokeWidth="1.2" />
      </svg>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200 pt-2 border-t border-slate-700/70">
        <span className="font-mono tabular-nums text-slate-200">
          {tempLabel} · {usAqi !== null ? `AQI ${Math.round(usAqi)}` : 'AQI —'}
        </span>
        <span className="font-mono tabular-nums text-[11px] text-slate-300">
          Solar {solar.lat >= 0 ? '+' : ''}{solar.lat.toFixed(1)}°, {solar.lon.toFixed(1)}°
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-cyan-300 group-hover:text-cyan-200 transition-colors">
          <Globe className="w-3.5 h-3.5" />
          Launch 3D Globe
        </span>
      </div>
    </button>
  );
}

export function CommandCenter({
  bundle,
  history = null,
  tempUnit,
  windUnit,
  theme = 'dark',
  graphicsQuality = 'balanced',
  rolePreset = 'researcher',
  onSelectRolePreset,
  experienceMode = 'command',
  onChangeExperienceMode,
  isSaved,
  onToggleSaveLocation,
  savedLocations = [],
  onSelectLocation,
  visibleWidgets,
  widgetOrder,
  widgetSizes = {},
  onToggleWidget,
  onMoveWidget,
  onCycleWidgetSize,
  onResetLayout,
  notifications,
  motionProfile,
  soundEnabled = false,
  onNavigate,
  onAskCopilot,
}: {
  bundle: EnvironmentBundle;
  history?: HistoricalResponse | null;
  tempUnit: TempUnit;
  windUnit: WindUnit;
  theme?: ThemeMode;
  graphicsQuality?: GraphicsQuality;
  rolePreset?: UserRolePreset;
  onSelectRolePreset?: (preset: UserRolePreset) => void;
  experienceMode?: ExperienceMode;
  onChangeExperienceMode?: (mode: ExperienceMode) => void;
  isSaved: boolean;
  onToggleSaveLocation: () => void;
  savedLocations?: SavedLocationItem[];
  onSelectLocation?: (loc: GeoLocation) => void;
  visibleWidgets: string[];
  widgetOrder?: string[];
  widgetSizes?: Record<string, CommandCenterWidgetSize>;
  onToggleWidget: (id: string) => void;
  onMoveWidget?: (id: string, dir: 'up' | 'down') => void;
  onCycleWidgetSize?: (id: string) => void;
  onResetLayout?: () => void;
  notifications: AlertNotificationItem[];
  motionProfile?: MotionProfilePreference;
  soundEnabled?: boolean;
  onNavigate: (m: ModuleId) => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const [customizing, setCustomizing] = useState(false);
  const [showStudioControls, setShowStudioControls] = useState(false);
  const [timelineHour, setTimelineHour] = useState(0);
  const [playingTimeline, setPlayingTimeline] = useState(false);
  const [tempChartMode, setTempChartMode] = useState<'recharts' | 'dual'>('recharts');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [quickStartDismissed, setQuickStartDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aethergrid_quickstart_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const maxHour = Math.max(0, Math.min(47, bundle.hourly.length - 1));

  const handleExportTelemetryCsv = (e: React.MouseEvent<HTMLButtonElement>) => {
    playSpatialFromEvent('confirm', soundEnabled, e);
    const filename = buildReportFilename(bundle.location.name, 'full_bundle', 'csv', history);
    const csv = buildTelemetryBundleCsv(bundle, history);
    triggerFileDownload(filename, 'text/csv;charset=utf-8;', csv);
    setExportNotice(
      history && history.days.length > 0
        ? `Exported ${filename} (current + risk analysis + 48h hourly + ${history.days.length}d history).`
        : `Exported ${filename} (current observation + risk analysis + 48h hourly + daily outlook).`
    );
  };

  const handleExportTelemetryJson = (e: React.MouseEvent<HTMLButtonElement>) => {
    playSpatialFromEvent('confirm', soundEnabled, e);
    const filename = buildReportFilename(bundle.location.name, 'full_bundle', 'json', history);
    const json = buildJsonReport('full_bundle', bundle, history);
    triggerFileDownload(filename, 'application/json;charset=utf-8;', json);
    setExportNotice(
      history && history.days.length > 0
        ? `Exported ${filename} (structured JSON bundle + ${history.days.length}d history).`
        : `Exported ${filename} (structured JSON telemetry & risk bundle).`
    );
  };

  const handleExportTelemetryPdf = async (e: React.MouseEvent<HTMLButtonElement>) => {
    playSpatialFromEvent('confirm', soundEnabled, e);
    try {
      const { exportExecutiveAssessmentPdf } = await import('../../lib/pdfExporter');
      const filename = exportExecutiveAssessmentPdf('full_bundle', bundle, history);
      setExportNotice(`Exported ${filename} (telemetry bundle & 5-dimension risk dossier).`);
    } catch (err) {
      setExportNotice(
        `PDF export unavailable: ${err instanceof Error ? err.message : 'Canvas context blocked'}`
      );
    }
  };

  useEffect(() => {
    setTimelineHour(0);
    setPlayingTimeline(false);
  }, [bundle.location.lat, bundle.location.lon, bundle.fetchedAt]);

  useEffect(() => {
    if (!playingTimeline || maxHour === 0) return;
    const timer = window.setInterval(() => {
      setTimelineHour((h) => {
        if (h >= maxHour) {
          setPlayingTimeline(false);
          return 0;
        }
        return h + 1;
      });
    }, 900);
    return () => window.clearInterval(timer);
  }, [playingTimeline, maxHour]);

  const isForecastStep = timelineHour > 0 && bundle.hourly[timelineHour];
  const activeHour = isForecastStep ? bundle.hourly[timelineHour] : null;
  const activeAqHour = isForecastStep ? bundle.airQuality.hourly[timelineHour] ?? null : null;

  const displayTempC = activeHour ? activeHour.temperatureC : bundle.current.temperatureC;
  const displayApparentC = activeHour ? activeHour.apparentTemperatureC : bundle.current.apparentTemperatureC;
  const displayWindKmh = activeHour ? activeHour.windSpeedKmh : bundle.current.windSpeedKmh;
  const displayWindDir = activeHour ? activeHour.windDirectionDeg : bundle.current.windDirectionDeg;
  const displayPressure = activeHour ? activeHour.pressureHpa : bundle.current.pressureHpa;
  const displayHumidity = activeHour ? activeHour.humidityPct : bundle.current.humidityPct;
  const displayPrecipMm = activeHour ? activeHour.precipitationMm : bundle.current.precipitationMm;
  const displayUsAqi = activeAqHour?.usAqi !== undefined && activeAqHour?.usAqi !== null ? activeAqHour.usAqi : bundle.airQuality.usAqi;
  const displayPm25 = activeAqHour?.pm25 !== undefined && activeAqHour?.pm25 !== null ? activeAqHour.pm25 : bundle.airQuality.pm25;

  const aqiMeta = classifyUSAqi(displayUsAqi);
  const today = bundle.daily[0];
  const next24h = bundle.hourly.slice(0, 24);
  const fingerprint = React.useMemo(() => computeEnvironmentalFingerprint(bundle), [bundle]);

  const tempSpark = next24h
    .map((h) => (h.temperatureC !== null ? convertTemperature(h.temperatureC, tempUnit) : null))
    .filter((v): v is number => v !== null);
  const windSpark = next24h
    .map((h) => h.windSpeedKmh)
    .filter((v): v is number => v !== null);
  const humiditySpark = next24h
    .map((h) => h.humidityPct)
    .filter((v): v is number => v !== null);
  const aqiSpark = bundle.airQuality.hourly
    .slice(0, 24)
    .map((h) => h.pm25)
    .filter((v): v is number => v !== null);

  const widgetMeta: Record<string, { label: string }> = {
    watchlist: { label: 'Planetary Watchlist' },
    fingerprint: { label: 'Environmental Fingerprint' },
    kpis: { label: 'Core Atmospheric KPIs' },
    'forecast-curve': { label: '24-Hour Thermal & Humidity Curve' },
    'air-quality': { label: 'US EPA Air Quality & Pollutants' },
    'risk-alerts': { label: 'Explainable Risk & Alerts' },
    'daily-outlook': { label: '7-Day Meteorological Outlook' },
  };

  const orderedWidgetIds = React.useMemo(
    () => normalizeWidgetOrder(widgetOrder, DEFAULT_COMMAND_WIDGET_ORDER),
    [widgetOrder]
  );

  const showWidget = (id: string) => visibleWidgets.includes(id);

  const resolvedMotion = resolveMotionProfile(
    graphicsQuality,
    false,
    experienceMode,
    motionProfile
  );
  const isCalmMotion = resolvedMotion.intensity === 'reduced';
  const widgetDuration = getMotionDuration('standard', graphicsQuality, motionProfile);
  const widgetMotionProps = {
    layout: !isCalmMotion,
    initial: isCalmMotion
      ? { opacity: 1, y: 0, scale: 1 }
      : { opacity: 0, y: 12, scale: 0.985 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: isCalmMotion
      ? { opacity: 0 }
      : { opacity: 0, y: -10, scale: 0.985 },
    transition: isCalmMotion
      ? { duration: 0.01 }
      : {
          duration: widgetDuration,
          ease: AG_EASE_SETTLE,
          layout: { duration: widgetDuration, ease: AG_EASE_SETTLE },
        },
  } as const;

  const workflowStages: { label: string; module: ModuleId }[] = [
    { label: 'Discover', module: 'command-center' },
    { label: 'Explore', module: 'planetary-explorer' },
    { label: 'Compare', module: 'city-intelligence' },
    { label: 'Analyze', module: 'ml-lab' },
    { label: 'Interpret', module: 'copilot' },
    { label: 'Verify', module: 'research-workspace' },
    { label: 'Decide (EDRG)', module: 'decision-intelligence' },
    { label: 'Present', module: 'reports' },
  ];

  return (
    <div className="space-y-6">
      {/* Grand Opening Composition: Central 3D Planetary Stage + Synchronized Intelligence Panel */}
      <motion.section
        {...getEnterTransition('slow', undefined, motionProfile)}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
      >
        {/* Central Interactive 3D Earth Viewport */}
        <div className="lg:col-span-7 flex flex-col">
          <Suspense
            fallback={
              <PlanetaryObservatoryFocal
                location={bundle.location}
                usAqi={bundle.airQuality.usAqi}
                tempLabel={formatTemperature(bundle.current.temperatureC, tempUnit)}
                onExploreGlobe={() => onNavigate('planetary-explorer')}
              />
            }
          >
            <StageEarthGlobe
              variant="stage"
              currentLocation={bundle.location}
              savedLocations={savedLocations}
              onSelectLocation={(loc) => onSelectLocation?.(loc)}
              theme={theme}
              graphicsQuality={graphicsQuality}
              bundle={bundle}
              tempUnit={tempUnit}
              windUnit={windUnit}
              timelineHour={timelineHour}
              onTimelineHourChange={setTimelineHour}
              onNavigateModule={onNavigate}
              onAskCopilot={onAskCopilot}
            />
          </Suspense>
        </div>

        {/* Synchronized Station Intelligence Panel */}
        <Panel material="observatory" spotlight className="lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono text-cyan-600 dark:text-cyan-400">
                Planetary Observatory · Station Intelligence
              </div>
              <AqiStatusBadge
                category={aqiMeta.category}
                usAqi={displayUsAqi}
                tone={aqiMeta.tone}
                active={displayUsAqi !== null}
                size="sm"
              />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance leading-tight">
                {bundle.location.name}
                {bundle.location.admin1 ? `, ${bundle.location.admin1}` : ''}, {bundle.location.country}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {bundle.current.weatherLabel} surface conditions with live EPA AQI ({aqiMeta.category}) and multi-hazard environmental risk diagnostics.
              </p>
            </div>

            <div className="rounded-xl border ag-hairline ag-surface-1 overflow-hidden grid grid-cols-2 divide-x divide-y divide-slate-200/80 dark:divide-slate-800/80 mt-1">
              <div className="px-3.5 py-2.5 flex flex-col justify-between">
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                  Surface Temp
                </div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  <TickerValue value={formatTemperature(bundle.current.temperatureC, tempUnit)} />
                </div>
              </div>
              <div className="px-3.5 py-2.5 flex flex-col justify-between">
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                  US EPA AQI
                </div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  <TickerValue value={bundle.airQuality.usAqi !== null ? String(Math.round(bundle.airQuality.usAqi)) : '—'} />
                </div>
              </div>
              <div className="px-3.5 py-2.5 flex flex-col justify-between">
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                  Composite Risk
                </div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  <TickerValue value={bundle.risk.overallScore !== null ? `${bundle.risk.overallScore}/100` : '—'} />
                </div>
              </div>
              <div className="px-3.5 py-2.5 flex flex-col justify-between">
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                  Wind Vector
                </div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5 truncate">
                  <TickerValue value={formatWindSpeed(bundle.current.windSpeedKmh, windUnit)} />
                </div>
              </div>
            </div>

            <AttributionLine
              items={[
                `${bundle.location.lat.toFixed(3)}°, ${bundle.location.lon.toFixed(3)}°`,
                bundle.location.elevation !== null && bundle.location.elevation !== undefined
                  ? `Elev ${bundle.location.elevation} m`
                  : null,
                `Freshness ${bundle.dataFreshnessMinutes} min`,
                bundle.sources.weather,
              ]}
            />
            {bundle.isFallback && (
              <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                Fallback telemetry active ({bundle.fallbackReason}). Live upstream provider could not be reached.
              </div>
            )}
          </div>

          <div className="space-y-3 pt-3 border-t ag-hairline">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('planetary-explorer')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white transition-colors whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5" />
                  3D Planetary Explorer
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('decision-intelligence')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-cyan-500/45 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 transition-colors whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-cyan-500" />
                  Decision &amp; EDRG
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('copilot')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5 text-cyan-500" />
                  Ask AI Copilot
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    playSpatialFromEvent('confirm', soundEnabled, e);
                    onToggleSaveLocation();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/50 transition-colors whitespace-nowrap shrink-0"
                >
                  {isSaved ? <BookmarkCheck className="w-3.5 h-3.5 text-cyan-500" /> : <Bookmark className="w-3.5 h-3.5" />}
                  {isSaved ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  aria-expanded={showStudioControls}
                  onClick={(e) => {
                    playSpatialFromEvent('click', soundEnabled, e);
                    setShowStudioControls((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                    showStudioControls
                      ? 'border-cyan-500 bg-cyan-500/12 text-cyan-600 dark:text-cyan-300'
                      : 'ag-hairline hover:border-cyan-500/50'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Studio
                </button>
                <button
                  type="button"
                  aria-expanded={customizing}
                  onClick={(e) => {
                    playSpatialFromEvent('click', soundEnabled, e);
                    setCustomizing((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                    customizing
                      ? 'border-cyan-500 bg-cyan-500/12 text-cyan-600 dark:text-cyan-300'
                      : 'ag-hairline hover:border-cyan-500/50'
                  }`}
                >
                  Widgets
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t ag-hairline/60">
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Telemetry &amp; Risk Dossier
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportTelemetryPdf}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5 text-cyan-500" />
                  Export PDF
                </button>
                <button
                  type="button"
                  onClick={handleExportTelemetryCsv}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-500" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportTelemetryJson}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-500" />
                  Export JSON
                </button>
              </div>
            </div>
            {exportNotice && (
              <div role="status" className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                {exportNotice}
              </div>
            )}

            {showStudioControls && (
              <div className="pt-3 border-t ag-hairline space-y-2.5">
                {onSelectRolePreset && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-slate-500 dark:text-slate-400 mr-1">Lens:</span>
                      {(
                        [
                          { id: 'researcher', label: 'Researcher' },
                          { id: 'climate', label: 'Climate' },
                          { id: 'urban', label: 'Urban' },
                          { id: 'operations', label: 'Operations' },
                        ] as const
                      ).map((role) => (
                        <button
                          key={role.id}
                          type="button"
                          onClick={(e) => {
                            playSpatialFromEvent('switch', soundEnabled, e);
                            onSelectRolePreset(role.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg border transition-colors ${
                            rolePreset === role.id
                              ? 'border-cyan-500 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 font-medium'
                              : 'ag-hairline text-slate-600 dark:text-slate-400 hover:border-cyan-500/40'
                          }`}
                        >
                          {role.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(
                          rolePreset === 'researcher'
                            ? 'research-workspace'
                            : rolePreset === 'climate'
                              ? 'ml-lab'
                              : rolePreset === 'urban'
                                ? 'air-quality'
                                : 'alerts'
                        )
                      }
                      className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                    >
                      {rolePreset === 'researcher'
                        ? 'Open Research & NASA Cross-Check'
                        : rolePreset === 'climate'
                          ? 'Open Statistical ML Lab'
                          : rolePreset === 'urban'
                            ? 'Open Particulate & AQI Lab'
                            : 'Open Threshold Alerts'}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <div className="flex flex-wrap items-center gap-1 text-slate-500 dark:text-slate-400">
                    <span className="text-slate-700 dark:text-slate-300 font-semibold mr-1">Flow:</span>
                    {workflowStages.map((st, idx) => (
                      <React.Fragment key={st.label}>
                        {idx > 0 && <span aria-hidden="true" className="opacity-40">→</span>}
                        <button
                          type="button"
                          onClick={() => onNavigate(st.module)}
                          className={`px-1.5 py-0.5 rounded hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors ${
                            st.module === 'command-center'
                              ? 'text-cyan-600 dark:text-cyan-400 font-semibold'
                              : ''
                          }`}
                        >
                          {st.label}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                  {onChangeExperienceMode && (
                    <div className="flex items-center gap-1">
                      {EXPERIENCE_MODES.slice(0, 4).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onChangeExperienceMode(m.id)}
                          className={`px-2 py-0.5 rounded border text-[10px] transition-colors ${
                            experienceMode === m.id
                              ? 'border-cyan-500/60 bg-cyan-500/12 text-cyan-600 dark:text-cyan-300'
                              : 'ag-hairline text-slate-500 dark:text-slate-400 hover:border-cyan-500/40'
                          }`}
                        >
                          {m.shortLabel}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </Panel>
      </motion.section>

      {!quickStartDismissed && (
        <Panel surface={1} className="!py-3 !px-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
            <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400">Observatory Guide:</span>
            <span>Search any global city (⌘K), inspect</span>
            <button
              type="button"
              onClick={() => onNavigate('decision-intelligence')}
              className="font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
            >
              10-Stage Decision &amp; EDRG
            </button>
            <span>or benchmark</span>
            <button
              type="button"
              onClick={() => onNavigate('benchmark-lab')}
              className="inline-flex items-center gap-1 font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
            >
              <Scale className="w-3 h-3" />
              Gemini vs. VERITAS Evals
            </button>
            <span className="text-slate-400">· Press ? for shortcuts</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss observatory guide"
            onClick={() => {
              setQuickStartDismissed(true);
              try {
                localStorage.setItem('aethergrid_quickstart_dismissed', '1');
              } catch {
                // ignore storage failures
              }
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border ag-hairline text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            <X className="w-3 h-3" />
            Dismiss
          </button>
        </Panel>
      )}

      {customizing && (
        <Panel surface={3} className="!p-0 overflow-hidden">
          <div className="px-4 py-3.5 border-b ag-hairline flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Command Center Studio Layout (Saved Locally)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Toggle visibility, reorder telemetry bands, or cycle card span density.
              </div>
            </div>
            {onResetLayout && (
              <button
                type="button"
                onClick={onResetLayout}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default Preset
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/70 dark:divide-slate-800/70">
            {orderedWidgetIds.map((wId, idx) => {
              const active = showWidget(wId);
              const size = widgetSizes[wId] ?? 'standard';
              return (
                <div
                  key={wId}
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs border-b ag-hairline transition-colors ${
                    active ? 'bg-cyan-500/6' : 'opacity-70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      playSpatialFromEvent('click', soundEnabled, e);
                      onToggleWidget(wId);
                    }}
                    className="inline-flex items-center gap-1.5 text-left font-medium truncate flex-1 text-slate-800 dark:text-slate-200 hover:text-cyan-600 dark:hover:text-cyan-300"
                  >
                    {active ? (
                      <Check className="w-3.5 h-3.5 text-cyan-500 shrink-0" aria-hidden="true" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{widgetMeta[wId]?.label ?? wId}</span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {onCycleWidgetSize && (
                      <button
                        type="button"
                        onClick={(e) => {
                          playSpatialFromEvent('switch', soundEnabled, e);
                          onCycleWidgetSize(wId);
                        }}
                        title="Cycle widget span density"
                        className="px-1.5 py-0.5 rounded border ag-hairline font-mono text-[10px] text-slate-600 dark:text-slate-300 hover:border-cyan-500/50"
                      >
                        {size}
                      </button>
                    )}
                    {onMoveWidget && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            playSpatialFromEvent('click', soundEnabled, e);
                            onMoveWidget(wId, 'up');
                          }}
                          aria-label={`Move ${widgetMeta[wId]?.label ?? wId} up`}
                          className="p-1 rounded border ag-hairline disabled:opacity-35 hover:border-cyan-500/50"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedWidgetIds.length - 1}
                          onClick={(e) => {
                            playSpatialFromEvent('click', soundEnabled, e);
                            onMoveWidget(wId, 'down');
                          }}
                          aria-label={`Move ${widgetMeta[wId]?.label ?? wId} down`}
                          className="p-1 rounded border ag-hairline disabled:opacity-35 hover:border-cyan-500/50"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {/* Ordered Customizable Observatory Sections */}
      <AnimatePresence mode="popLayout" initial={false}>
        {orderedWidgetIds
          .filter((wId) => showWidget(wId))
          .map((wId) => {
            const size = widgetSizes[wId] ?? 'standard';
            const content = (() => {
              if (wId === 'watchlist') {
                return (
                  <Panel surface={2} className="!p-0 overflow-hidden">
                    <div className="px-4 py-3 border-b ag-hairline flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                        <MapPin className="w-3.5 h-3.5 text-cyan-500" />
                        Planetary Watchlist
                        <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                          · {savedLocations.length} pinned stations
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('saved-locations')}
                        className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                      >
                        Manage Stations
                      </button>
                    </div>
                    {savedLocations.length === 0 ? (
                      <div className="px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                        Save stations from Station Intelligence to pin quick-jump planetary targets here.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/75 dark:divide-slate-800/75">
                        {savedLocations.slice(0, size === 'wide' ? 8 : 4).map((loc) => {
                          const isActive =
                            Math.abs(loc.lat - bundle.location.lat) < 0.05 &&
                            Math.abs(loc.lon - bundle.location.lon) < 0.05;
                          const distKm = isActive
                            ? 0
                            : haversineDistanceKm(bundle.location.lat, bundle.location.lon, loc.lat, loc.lon);
                          return (
                            <button
                              key={loc.id}
                              type="button"
                              onClick={(e) => {
                                playSpatialFromEvent('switch', soundEnabled, e);
                                onSelectLocation?.(loc);
                              }}
                              className={`px-4 py-3 text-left transition-colors ${
                                isActive
                                  ? 'bg-cyan-500/10 text-slate-900 dark:text-white'
                                  : 'hover:bg-slate-200/40 dark:hover:bg-slate-800/45 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold truncate">{loc.name}</span>
                                <span className="text-[11px] font-mono tabular-nums text-cyan-600 dark:text-cyan-400 shrink-0">
                                  {isActive ? '● Active' : `${distKm.toLocaleString()} km`}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1 truncate">
                                {loc.country} · {loc.lat.toFixed(2)}°, {loc.lon.toFixed(2)}°
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Panel>
                );
              }

        if (wId === 'fingerprint') {
          const validAxes = fingerprint.axes;
          const svgCenter = 90;
          const svgRadius = 64;
          const angleFor = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / validAxes.length;
          const polygonPoints = validAxes
            .map((ax, i) => {
              const r = svgRadius * ((ax.score ?? 10) / 100);
              const px = svgCenter + Math.cos(angleFor(i)) * r;
              const py = svgCenter + Math.sin(angleFor(i)) * r;
              return `${px.toFixed(1)},${py.toFixed(1)}`;
            })
            .join(' ');

          return (
            <Panel key="fingerprint" surface={5} className="space-y-4">
              <SectionHeader
                eyebrow="Atmospheric Signature"
                title={`Environmental Fingerprint — ${fingerprint.locationName}`}
                subtitle={`Multi-axis normalized telemetry signature · Dominant signal: ${fingerprint.dominantDriver}`}
                action={
                  <button
                    type="button"
                    onClick={() =>
                      onAskCopilot
                        ? onAskCopilot(
                            `@SYNAPSE Interpret the 5-axis environmental fingerprint for ${fingerprint.locationName}, where the dominant signal is ${fingerprint.dominantDriver}.`
                          )
                        : onNavigate('copilot')
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-600 dark:text-violet-300 hover:underline whitespace-nowrap"
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    Interpret with SYNAPSE AI
                  </button>
                }
              />
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                <div className="md:col-span-4 flex items-center justify-center">
                  <svg
                    viewBox="0 0 180 180"
                    className="w-44 h-44 select-none"
                    role="img"
                    aria-label={`Environmental fingerprint signature for ${fingerprint.locationName}`}
                  >
                    {[0.33, 0.66, 1].map((ring) => (
                      <polygon
                        key={ring}
                        points={validAxes
                          .map((_, i) => {
                            const r = svgRadius * ring;
                            return `${(svgCenter + Math.cos(angleFor(i)) * r).toFixed(1)},${(
                              svgCenter +
                              Math.sin(angleFor(i)) * r
                            ).toFixed(1)}`;
                          })
                          .join(' ')}
                        fill="none"
                        stroke="rgba(148, 163, 184, 0.24)"
                        strokeWidth={1}
                      />
                    ))}
                    {validAxes.map((_, i) => (
                      <line
                        key={i}
                        x1={svgCenter}
                        y1={svgCenter}
                        x2={(svgCenter + Math.cos(angleFor(i)) * svgRadius).toFixed(1)}
                        y2={(svgCenter + Math.sin(angleFor(i)) * svgRadius).toFixed(1)}
                        stroke="rgba(148, 163, 184, 0.22)"
                        strokeWidth={1}
                      />
                    ))}
                    <polygon
                      points={polygonPoints}
                      fill="rgba(34, 211, 238, 0.22)"
                      stroke="#22d3ee"
                      strokeWidth={1.8}
                    />
                    {validAxes.map((ax, i) => {
                      const r = svgRadius * ((ax.score ?? 10) / 100);
                      return (
                        <circle
                          key={ax.key}
                          cx={svgCenter + Math.cos(angleFor(i)) * r}
                          cy={svgCenter + Math.sin(angleFor(i)) * r}
                          r={3.2}
                          fill="#a78bfa"
                          stroke="#ffffff"
                          strokeWidth={1}
                        />
                      );
                    })}
                  </svg>
                </div>

                <div className="md:col-span-8 space-y-2.5">
                  {fingerprint.axes.map((ax) => (
                    <div key={ax.key} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{ax.label}</span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {ax.rawLabel} {ax.score !== null ? `· ${ax.score}/100` : ''}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800/80 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-cyan-500 transition-all duration-300"
                          style={{ width: `${ax.score ?? 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  <AttributionLine
                    items={[
                      `${fingerprint.validAxisCount}/5 axes observed`,
                      bundle.sources.weather,
                      bundle.sources.airQuality,
                    ]}
                  />
                </div>
              </div>
            </Panel>
          );
        }

        if (wId === 'kpis') {
          return (
            <div key="kpis" className="space-y-4">
              {maxHour > 0 && (
                <Panel surface={3} className="!py-3 !px-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs">
                    <Clock className="w-4 h-4 text-cyan-500 shrink-0" />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {timelineHour === 0
                        ? 'Live Surface Observation'
                        : `Forecast Projection (+${timelineHour}h)`}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {activeHour
                        ? new Date(activeHour.time).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                        : new Date(bundle.current.time).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 flex-1 min-w-[240px] max-w-md">
                    <button
                      type="button"
                      onClick={(e) => {
                        playSpatialFromEvent('switch', soundEnabled, e);
                        setPlayingTimeline((p) => !p);
                      }}
                      aria-label={playingTimeline ? 'Pause timeline playback' : 'Play 48-hour forecast timeline'}
                      className="p-1.5 rounded-lg border ag-hairline text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 transition-colors"
                    >
                      {playingTimeline ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={maxHour}
                      step={1}
                      value={timelineHour}
                      onChange={(e) => {
                        setPlayingTimeline(false);
                        setTimelineHour(Number(e.target.value));
                      }}
                      aria-label="Scrub 48-hour atmospheric forecast timeline"
                      className="flex-1 accent-cyan-500 cursor-pointer"
                    />
                    <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 w-10 text-right">
                      {timelineHour === 0 ? 'NOW' : `+${timelineHour}h`}
                    </span>
                    {timelineHour !== 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlayingTimeline(false);
                          setTimelineHour(0);
                        }}
                        aria-label="Reset timeline to live observation"
                        className="p-1.5 rounded-lg border ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </Panel>
              )}

              <div
                className={`grid gap-4 ${
                  size === 'compact'
                    ? 'grid-cols-2 lg:grid-cols-4'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                }`}
              >
                <MetricTile
                  label={timelineHour === 0 ? 'Ambient Temperature' : `Projected Temp (+${timelineHour}h)`}
                  value={formatTemperature(displayTempC, tempUnit)}
                  detail={`Feels like ${formatTemperature(displayApparentC, tempUnit)} · ${bundle.current.weatherLabel}`}
                  source={timelineHour === 0 ? bundle.current.source : 'Open-Meteo Hourly Forecast'}
                  tone="cyan"
                  sparkline={tempSpark}
                />
                <MetricTile
                  label={timelineHour === 0 ? 'Air Quality (US EPA AQI)' : `Projected AQI (+${timelineHour}h)`}
                  value={displayUsAqi !== null ? String(Math.round(displayUsAqi)) : '—'}
                  unit="US AQI"
                  detail={`${aqiMeta.category} · PM2.5 ${displayPm25 !== null ? `${displayPm25.toFixed(1)} µg/m³` : '—'}`}
                  source={bundle.airQuality.source}
                  tone={aqiMeta.tone === 'slate' ? 'default' : aqiMeta.tone === 'orange' ? 'amber' : aqiMeta.tone}
                  sparkline={aqiSpark}
                />
                <MetricTile
                  label="Wind & Barometric Pressure"
                  value={formatWindSpeed(displayWindKmh, windUnit)}
                  detail={`Dir ${formatCompassDirection(displayWindDir)} · ${displayPressure !== null ? `${displayPressure.toFixed(0)} hPa` : 'Pressure —'}`}
                  source={timelineHour === 0 ? bundle.current.source : 'Open-Meteo Hourly Forecast'}
                  sparkline={windSpark}
                />
                <MetricTile
                  label="Humidity, Visibility & Solar"
                  value={displayHumidity !== null ? `${displayHumidity.toFixed(0)}%` : '—'}
                  detail={`Vis ${bundle.current.visibilityMeters !== null ? `${(bundle.current.visibilityMeters / 1000).toFixed(1)} km` : '—'} · Precip ${displayPrecipMm !== null ? `${displayPrecipMm.toFixed(1)} mm` : '—'} · Peak UV ${today?.uvIndexMax !== null && today?.uvIndexMax !== undefined ? today.uvIndexMax.toFixed(1) : '—'}`}
                  source={today?.sunrise ? `Sun ${today.sunrise.slice(11, 16)}–${today.sunset?.slice(11, 16) ?? '—'}` : bundle.current.source}
                  tone="emerald"
                  sparkline={humiditySpark}
                />
              </div>

              <UrbanAcousticAndFeedStrip
                bundle={bundle}
                motionProfile={motionProfile}
                soundEnabled={soundEnabled}
              />
            </div>
          );
        }

        if (wId === 'forecast-curve') {
          return (
            <div key="forecast-curve" className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
              <Panel surface={2} className="xl:col-span-7 space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  <SectionHeader
                    eyebrow="Hourly Projection"
                    title="24-Hour Interactive Temperature Trend"
                    subtitle="Hourly provider forecast with apparent temperature, humidity, and rain probability inspection"
                    action={
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-lg border ag-hairline p-0.5 text-[11px] font-mono">
                          <button
                            type="button"
                            onClick={(e) => {
                              playSpatialFromEvent('switch', soundEnabled, e);
                              setTempChartMode('recharts');
                            }}
                            className={`px-2 py-1 rounded transition-colors ${
                              tempChartMode === 'recharts'
                                ? 'bg-cyan-600 text-white'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            24h Thermal
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              playSpatialFromEvent('switch', soundEnabled, e);
                              setTempChartMode('dual');
                            }}
                            className={`px-2 py-1 rounded transition-colors ${
                              tempChartMode === 'dual'
                                ? 'bg-cyan-600 text-white'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            Temp &amp; Humidity
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('forecast')}
                          className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                        >
                          Forecast Lab
                        </button>
                      </div>
                    }
                  />
                  {tempChartMode === 'recharts' ? (
                    <RechartsTemperatureChart
                      hourly={bundle.hourly}
                      tempUnit={tempUnit}
                      activeHourIndex={timelineHour}
                      height={264}
                    />
                  ) : (
                    <DualLineChart
                      title={`${bundle.location.name} 24h Temp & Humidity`}
                      labels={next24h.map((h) => h.time.slice(11, 16))}
                      dualAxis
                      meta={{
                        location: `${bundle.location.name}, ${bundle.location.country}`,
                        period: 'Next 24 Hours (Hourly NWP)',
                        unit: `°${tempUnit} / %`,
                        source: bundle.sources.weather,
                        limitation: 'Hourly surface projection; missing fields stay omitted',
                      }}
                      series={[
                        {
                          name: `Temp (°${tempUnit})`,
                          color: '#06B6D4',
                          values: next24h.map((h) =>
                            h.temperatureC !== null ? convertTemperature(h.temperatureC, tempUnit) : null
                          ),
                          unit: `°${tempUnit}`,
                        },
                        {
                          name: 'Humidity (%)',
                          color: '#F59E0B',
                          dashed: true,
                          values: next24h.map((h) => h.humidityPct),
                          unit: '%',
                        },
                      ]}
                    />
                  )}
                </div>
                <AttributionLine items={[bundle.sources.weather, 'Interactive 24h hourly curve']} />
              </Panel>

              <Panel surface={2} className="xl:col-span-5 space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  <SectionHeader
                    eyebrow="Surface Circulation"
                    title="Wind Direction & Speed Rose"
                    subtitle="8-sector directional flow & Beaufort intensity bins"
                    action={
                      <button
                        type="button"
                        onClick={() => onNavigate('weather')}
                        className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                      >
                        Weather View
                      </button>
                    }
                  />
                  <WindRoseChart hourly={bundle.hourly} windUnit={windUnit} />
                </div>
                <AttributionLine items={[bundle.sources.weather, `${bundle.hourly.length}h wind vectors`]} />
              </Panel>
            </div>
          );
        }

        if (wId === 'air-quality') {
          return (
            <Panel key="air-quality" surface={2} className="space-y-4">
              <SectionHeader
                eyebrow="Particulate & Gas Telemetry"
                title="Pollutant Breakdown"
                subtitle={bundle.airQuality.aqiScale}
                action={
                  <div className="flex flex-wrap items-center gap-2.5">
                    <AqiStatusBadge
                      category={aqiMeta.category}
                      usAqi={displayUsAqi}
                      tone={aqiMeta.tone}
                      active={displayUsAqi !== null}
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={() => onNavigate('air-quality')}
                      className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                    >
                      Details
                    </button>
                  </div>
                }
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 divide-y sm:divide-y-0 text-sm">
                {[
                  { label: 'PM2.5 (Fine Particulate)', value: bundle.airQuality.pm25, unit: 'µg/m³' },
                  { label: 'PM10 (Coarse Particulate)', value: bundle.airQuality.pm10, unit: 'µg/m³' },
                  { label: 'NO₂ (Nitrogen Dioxide)', value: bundle.airQuality.no2, unit: 'µg/m³' },
                  { label: 'O₃ (Ground Ozone)', value: bundle.airQuality.o3, unit: 'µg/m³' },
                  { label: 'SO₂ (Sulphur Dioxide)', value: bundle.airQuality.so2, unit: 'µg/m³' },
                  { label: 'CO (Carbon Monoxide)', value: bundle.airQuality.co, unit: 'µg/m³' },
                ].map((row) => (
                  <div key={row.label} className="py-2 flex items-center justify-between gap-2 border-b ag-hairline">
                    <span className="text-slate-600 dark:text-slate-400 text-xs">{row.label}</span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {row.value !== null ? `${row.value.toFixed(1)} ${row.unit}` : 'Unavailable'}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {bundle.airQuality.aqiAdvisory}
              </p>
            </Panel>
          );
        }

        if (wId === 'risk-alerts') {
          return (
            <div key="risk-alerts" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Panel surface={2} className="space-y-4">
                <SectionHeader
                  eyebrow="Hazard Diagnostics"
                  title="Explainable Environmental Risk"
                  subtitle={`Composite Index: ${bundle.risk.overallScore !== null ? `${bundle.risk.overallScore}/100 (${bundle.risk.overallLevel})` : 'Unavailable'}`}
                  action={
                    <button
                      type="button"
                      onClick={() => onNavigate('risk-center')}
                      className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                    >
                      Inspect Methodology
                    </button>
                  }
                />
                <div className="space-y-3">
                  {bundle.risk.dimensions.map((dim) => (
                    <div key={dim.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">{dim.label}</span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {dim.score !== null ? `${dim.score}/100 · ${dim.level}` : 'Unavailable'}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            (dim.score ?? 0) >= 75
                              ? 'bg-rose-500'
                              : (dim.score ?? 0) >= 50
                                ? 'bg-amber-500'
                                : 'bg-cyan-500'
                          }`}
                          style={{ width: `${dim.score ?? 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {bundle.risk.disclaimer}
                </p>
              </Panel>

              <Panel surface={2} className="space-y-4">
                <SectionHeader
                  eyebrow="Threshold Evaluations"
                  title="Recent Rule Alerts"
                  subtitle="Threshold evaluations triggered by your active rules"
                  action={
                    <button
                      type="button"
                      onClick={() => onNavigate('alerts')}
                      className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                    >
                      Manage Rules
                    </button>
                  }
                />
                {notifications.length === 0 ? (
                  <div className="py-6 text-sm text-slate-500 dark:text-slate-400">
                    No user-configured alert thresholds have been exceeded for current observations.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                    {notifications.slice(0, 4).map((n) => (
                      <div key={n.id} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-amber-600 dark:text-amber-400">
                            User Rule · {n.severity}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {new Date(n.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300">{n.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>
            </div>
          );
        }

        if (wId === 'daily-outlook') {
          return (
            <Panel key="daily-outlook" surface={2} className="space-y-4">
              <SectionHeader
                eyebrow="Synoptic Forecast"
                title="7-Day Meteorological Outlook & Precipitation"
                subtitle="Provider daily forecast range and rainfall probability"
              />
              <BarSeriesChart
                items={bundle.daily.slice(0, 7).map((d) => ({
                  label: d.date.slice(5),
                  value: d.precipitationProbMaxPct,
                  color: '#06B6D4',
                }))}
                unit="% precip prob"
              />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b ag-hairline text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-4 font-medium">Date</th>
                      <th className="py-2 pr-4 font-medium">Condition</th>
                      <th className="py-2 pr-4 font-medium text-right">Low / High</th>
                      <th className="py-2 pr-4 font-medium text-right">Precip Sum</th>
                      <th className="py-2 pr-4 font-medium text-right">Rain Prob</th>
                      <th className="py-2 font-medium text-right">Max Wind</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
                    {bundle.daily.slice(0, 7).map((d) => (
                      <tr key={d.date} className="hover:bg-slate-100/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 pr-4 font-mono tabular-nums">{d.date}</td>
                        <td className="py-2.5 pr-4">{d.weatherLabel}</td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-right">
                          {formatTemperature(d.tempMinC, tempUnit)} / {formatTemperature(d.tempMaxC, tempUnit)}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-right">
                          {d.precipitationSumMm !== null ? `${d.precipitationSumMm.toFixed(1)} mm` : '—'}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-right">
                          {d.precipitationProbMaxPct !== null ? `${d.precipitationProbMaxPct}%` : '—'}
                        </td>
                        <td className="py-2.5 font-mono tabular-nums text-right">
                          {formatWindSpeed(d.windSpeedMaxKmh, windUnit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </Panel>
                );
              }

              return null;
            })();

            if (!content) return null;
            return (
              <motion.div
                key={wId}
                data-widget-card={wId}
                {...widgetMotionProps}
              >
                {content}
              </motion.div>
            );
          })}
      </AnimatePresence>
    </div>
  );
}

function UrbanAcousticAndFeedStrip({
  bundle,
  motionProfile = 'standard',
  soundEnabled,
}: {
  bundle: EnvironmentBundle;
  motionProfile?: MotionProfilePreference;
  soundEnabled: boolean;
}) {
  const acoustic = useMemo(() => estimateUrbanAcousticProfile(bundle), [bundle]);
  const [micActive, setMicActive] = useState(false);
  const [liveMicDb, setLiveMicDb] = useState<number | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopLiveMic = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicActive(false);
    setLiveMicDb(null);
  };

  useEffect(() => stopLiveMic, []);

  const toggleLiveMic = async (e: React.MouseEvent<HTMLButtonElement>) => {
    playSpatialFromEvent('click', soundEnabled, e);
    if (micActive) {
      stopLiveMic();
      return;
    }
    setMicError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Browser microphone API unavailable in this context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      setMicActive(true);

      const samples = new Float32Array(analyser.fftSize);
      const tick = () => {
        analyser.getFloatTimeDomainData(samples);
        let sumSq = 0;
        for (let i = 0; i < samples.length; i++) {
          sumSq += samples[i] * samples[i];
        }
        const rms = Math.sqrt(sumSq / samples.length);
        const dbFs = 20 * Math.log10(Math.max(1e-5, rms));
        const approxDbA = Number(Math.max(28, Math.min(108, dbFs + 96)).toFixed(1));
        setLiveMicDb(approxDbA);
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      setMicError(
        err instanceof Error ? err.message : 'Microphone permission declined or hardware unavailable.'
      );
      stopLiveMic();
    }
  };

  const telemetryChannels = [
    { name: 'Surface Met', source: 'Open-Meteo Forecast', cadence: `${bundle.hourly.length}h grid` },
    { name: 'Aerosol Chemistry', source: 'CAMS / EPA AQI', cadence: `${bundle.airQuality.hourly.length}h grid` },
    { name: 'Risk Engine', source: 'Explainable 5-Axis', cadence: `${bundle.risk.dimensions.length} indices` },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
      <Panel surface={3} className="xl:col-span-6 space-y-3 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Radio className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
            <span>Live Telemetry Ingestion Streams</span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Synced {new Date(bundle.fetchedAt).toLocaleTimeString()} · Freshness {bundle.dataFreshnessMinutes}m
          </span>
        </div>

        <div className="space-y-2">
          {telemetryChannels.map((ch, idx) => (
            <div key={ch.name} className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-700 dark:text-slate-200 font-medium">{ch.name}</span>
                <span className="text-slate-500 dark:text-slate-400">
                  {ch.source} · {ch.cadence}
                </span>
              </div>
              <div className="relative h-1 rounded-full bg-slate-200/80 dark:bg-slate-800/85 overflow-hidden">
                {motionProfile !== 'calm' ? (
                  <div
                    className="ag-stream-packet absolute inset-y-0 w-1/3 rounded-full bg-gradient-to-r from-transparent via-cyan-400 to-transparent"
                    style={{ animationDelay: `${idx * 0.85}s` }}
                  />
                ) : (
                  <div className="h-full w-full bg-cyan-500/45" />
                )}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel surface={3} className="xl:col-span-6 space-y-2.5 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Volume2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>Ambient Acoustic &amp; Decibel Monitor</span>
          </div>
          <button
            type="button"
            onClick={toggleLiveMic}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono transition-colors ${
              micActive
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : 'ag-hairline text-slate-700 dark:text-slate-200 hover:border-cyan-500/50'
            }`}
          >
            {micActive ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3 text-cyan-500" />}
            {micActive ? 'Stop Live Mic' : 'Sample Live Mic (dBA)'}
          </button>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
              {micActive && liveMicDb !== null ? liveMicDb.toFixed(1) : acoustic.estimatedDbA.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {micActive ? 'dBA (Local Mic Uncalibrated)' : 'dBA (Modelled Acoustic Proxy)'}
            </span>
          </div>
          <span className="text-xs font-mono font-medium text-cyan-700 dark:text-cyan-300">
            {acoustic.bandLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 border-t ag-hairline pt-2">
          <span>Wind term: {acoustic.windComponentDb} dB</span>
          <span>Rain term: +{acoustic.rainComponentDb} dB</span>
          <span>Phase: +{acoustic.diurnalOffsetDb} dB</span>
        </div>

        {micError && (
          <div role="status" className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
            {micError}
          </div>
        )}
      </Panel>
    </div>
  );
}

