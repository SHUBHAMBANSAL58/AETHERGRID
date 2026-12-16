import type {
  AlertNotificationItem,
  AlertRuleItem,
  DatasetValidationResponse,
  EnvironmentBundle,
  HistoricalResponse,
  ModuleId,
} from '../types/aethergrid';
import { computeSeriesCompleteness, formatCoordsDMS } from './analytics';

export type ContextNodeKind =
  | 'location'
  | 'station'
  | 'measurement'
  | 'provider'
  | 'period'
  | 'investigation'
  | 'alert';

export type ContextNodeStatus = 'verified' | 'partial' | 'unavailable' | 'advisory';

export interface ContextGraphNode {
  id: string;
  kind: ContextNodeKind;
  label: string;
  sublabel: string;
  status: ContextNodeStatus;
  x: number;
  y: number;
  units: string;
  period: string;
  completenessPct: number | null;
  missingFields: string[];
  details: string[];
  targetModule?: ModuleId;
}

export interface ContextGraphEdge {
  id: string;
  from: string;
  to: string;
  relation: string;
  status: 'active' | 'warning' | 'incompatible';
}

export interface ContextCompatibilityWarning {
  id: string;
  severity: 'caution' | 'missing';
  title: string;
  detail: string;
}

export interface EnvironmentalContextGraph {
  locationName: string;
  generatedAt: string;
  nodes: ContextGraphNode[];
  edges: ContextGraphEdge[];
  warnings: ContextCompatibilityWarning[];
  overallCompletenessPct: number;
  verifiedNodeCount: number;
  missingFieldCount: number;
}

export function buildEnvironmentalContextGraph(params: {
  bundle: EnvironmentBundle | null;
  history?: HistoricalResponse | null;
  validation?: DatasetValidationResponse | null;
  rules?: AlertRuleItem[];
  notifications?: AlertNotificationItem[];
}): EnvironmentalContextGraph {
  const { bundle, history = null, validation = null, rules = [], notifications = [] } = params;
  const generatedAt = bundle?.fetchedAt ?? new Date().toISOString();

  if (!bundle) {
    return {
      locationName: 'Unselected Station',
      generatedAt,
      nodes: [],
      edges: [],
      warnings: [
        {
          id: 'no-bundle',
          severity: 'missing',
          title: 'Active Telemetry Bundle Unavailable',
          detail: 'Select or refresh a monitoring station to assemble the live context graph.',
        },
      ],
      overallCompletenessPct: 0,
      verifiedNodeCount: 0,
      missingFieldCount: 0,
    };
  }

  const dms = formatCoordsDMS(bundle.location.lat, bundle.location.lon);
  const weatherSeriesComp = computeSeriesCompleteness(bundle.hourly.map((h) => h.temperatureC));
  const aqiSeriesComp = computeSeriesCompleteness(bundle.airQuality.hourly.map((h) => h.usAqi));

  const weatherMissing: string[] = [];
  if (bundle.current.temperatureC === null) weatherMissing.push('temperatureC');
  if (bundle.current.humidityPct === null) weatherMissing.push('humidityPct');
  if (bundle.current.windSpeedKmh === null) weatherMissing.push('windSpeedKmh');
  if (bundle.current.pressureHpa === null) weatherMissing.push('pressureHpa');
  if (bundle.current.uvIndex === null) weatherMissing.push('uvIndex');

  const aqiMissing: string[] = [];
  if (bundle.airQuality.usAqi === null) aqiMissing.push('usAqi');
  if (bundle.airQuality.pm25 === null) aqiMissing.push('pm25');
  if (bundle.airQuality.pm10 === null) aqiMissing.push('pm10');
  if (bundle.airQuality.no2 === null) aqiMissing.push('no2');
  if (bundle.airQuality.o3 === null) aqiMissing.push('o3');
  if (bundle.airQuality.so2 === null) aqiMissing.push('so2');
  if (bundle.airQuality.co === null) aqiMissing.push('co');

  const riskMissing = bundle.risk.dimensions
    .filter((d) => d.score === null)
    .map((d) => d.label);

  const locationRules = rules.filter(
    (r) =>
      r.locationName.toLowerCase() === bundle.location.name.toLowerCase() ||
      (Math.abs(r.lat - bundle.location.lat) < 0.25 && Math.abs(r.lon - bundle.location.lon) < 0.25)
  );
  const locationAlerts = notifications.filter(
    (n) => n.locationName.toLowerCase() === bundle.location.name.toLowerCase()
  );

  const historyLoaded = Boolean(history && history.days.length > 0);
  const nasaLoaded = Boolean(validation && validation.nasaPower.status === 'available');

  const nodes: ContextGraphNode[] = [
    {
      id: 'loc-active',
      kind: 'location',
      label: bundle.location.name,
      sublabel: `${bundle.location.country} · ${dms.formatted}`,
      status: bundle.isFallback ? 'partial' : 'verified',
      x: 420,
      y: 80,
      units: 'WGS84 DD/DMS',
      period: 'Station Anchor',
      completenessPct: 100,
      missingFields: [],
      details: [
        `Coordinates: ${bundle.location.lat.toFixed(4)}°, ${bundle.location.lon.toFixed(4)}°`,
        `Elevation: ${bundle.location.elevation !== null && bundle.location.elevation !== undefined ? `${bundle.location.elevation} m` : 'Unavailable'}`,
        `Timezone: ${bundle.location.timezone ?? 'UTC'}`,
      ],
      targetModule: 'planetary-explorer',
    },
    {
      id: 'prov-openmeteo-met',
      kind: 'provider',
      label: 'Open-Meteo Forecast',
      sublabel: bundle.isFallback ? 'Fallback Adapter' : 'Primary Meteorology API',
      status: bundle.isFallback ? 'partial' : 'verified',
      x: 130,
      y: 205,
      units: '°C, km/h, hPa, mm',
      period: `Live + ${bundle.hourly.length}h NWP`,
      completenessPct: weatherSeriesComp.completenessPct,
      missingFields: weatherMissing,
      details: [
        `Adapter: ${bundle.sources.weather}`,
        `Freshness: ${bundle.dataFreshnessMinutes} min`,
        `Hourly coverage: ${weatherSeriesComp.present}/${weatherSeriesComp.total} steps`,
      ],
      targetModule: 'data-sources',
    },
    {
      id: 'prov-openmeteo-aqi',
      kind: 'provider',
      label: 'Open-Meteo AQI',
      sublabel: 'CAMS / EPA Assimilation',
      status: aqiMissing.length === 7 ? 'unavailable' : aqiMissing.length > 0 ? 'partial' : 'verified',
      x: 420,
      y: 205,
      units: 'US AQI, µg/m³',
      period: `Live + ${bundle.airQuality.hourly.length}h grid`,
      completenessPct: aqiSeriesComp.completenessPct,
      missingFields: aqiMissing,
      details: [
        `Adapter: ${bundle.sources.airQuality}`,
        `Scale: ${bundle.airQuality.aqiScale}`,
        `Hourly coverage: ${aqiSeriesComp.present}/${aqiSeriesComp.total} steps`,
      ],
      targetModule: 'data-sources',
    },
    {
      id: 'prov-nasa-power',
      kind: 'provider',
      label: 'NASA POWER / ERA5',
      sublabel: nasaLoaded ? 'Satellite Cross-Validated' : historyLoaded ? 'ERA5 Archive Loaded' : 'On-Demand Validation',
      status: nasaLoaded || historyLoaded ? 'verified' : 'advisory',
      x: 710,
      y: 205,
      units: 'kWh/m²/d, °C (T2M)',
      period: historyLoaded && history ? `${history.startDate} → ${history.endDate}` : 'Trailing 14–90d Window',
      completenessPct: historyLoaded && history ? Math.min(100, Math.round((history.summary.observationCount / Math.max(1, history.days.length)) * 100)) : null,
      missingFields: historyLoaded || nasaLoaded ? [] : ['Run History or Research Cross-Check to populate'],
      details: [
        historyLoaded && history
          ? `ERA5 Observations: ${history.summary.observationCount} days (Mean ${history.summary.meanTempC ?? '—'}°C)`
          : 'ERA5 Historical Reanalysis: open Climate & History to load archive',
        nasaLoaded && validation
          ? `NASA POWER T2M: ${validation.nasaPower.meanTemp2mC ?? '—'}°C (Δ ${validation.openMeteoComparison.tempDeltaC ?? '—'}°C vs ERA5)`
          : 'NASA POWER CERES/MERRA-2: open Research Workspace to cross-validate',
      ],
      targetModule: 'research-workspace',
    },
    {
      id: 'meas-weather',
      kind: 'measurement',
      label: 'Surface Weather',
      sublabel: `${bundle.current.temperatureC !== null ? `${bundle.current.temperatureC.toFixed(1)}°C` : '—'} · ${bundle.current.weatherLabel}`,
      status: weatherMissing.length === 0 ? 'verified' : weatherMissing.length >= 4 ? 'unavailable' : 'partial',
      x: 130,
      y: 345,
      units: '°C / km/h / hPa / %',
      period: `Observed ${bundle.current.time.slice(11, 16)} UTC`,
      completenessPct: Math.round(((5 - weatherMissing.length) / 5) * 100),
      missingFields: weatherMissing,
      details: [
        `Temperature: ${bundle.current.temperatureC ?? 'Unavailable'} °C`,
        `Wind: ${bundle.current.windSpeedKmh ?? 'Unavailable'} km/h @ ${bundle.current.windDirectionDeg ?? '—'}°`,
        `Pressure: ${bundle.current.pressureHpa ?? 'Unavailable'} hPa · Humidity: ${bundle.current.humidityPct ?? 'Unavailable'}%`,
      ],
      targetModule: 'weather',
    },
    {
      id: 'meas-aqi',
      kind: 'measurement',
      label: 'Air Quality Matrix',
      sublabel: `US AQI ${bundle.airQuality.usAqi ?? '—'} (${bundle.airQuality.aqiCategory})`,
      status: aqiMissing.length === 0 ? 'verified' : aqiMissing.length >= 5 ? 'unavailable' : 'partial',
      x: 420,
      y: 345,
      units: 'US AQI (0–500) + µg/m³',
      period: `Observed ${bundle.airQuality.time.slice(11, 16)} UTC`,
      completenessPct: Math.round(((7 - aqiMissing.length) / 7) * 100),
      missingFields: aqiMissing,
      details: [
        `PM2.5: ${bundle.airQuality.pm25 ?? 'Unavailable'} µg/m³ · PM10: ${bundle.airQuality.pm10 ?? 'Unavailable'} µg/m³`,
        `NO₂: ${bundle.airQuality.no2 ?? 'Unavailable'} µg/m³ · O₃: ${bundle.airQuality.o3 ?? 'Unavailable'} µg/m³`,
        `SO₂: ${bundle.airQuality.so2 ?? 'Unavailable'} µg/m³ · CO: ${bundle.airQuality.co ?? 'Unavailable'} µg/m³`,
      ],
      targetModule: 'air-quality',
    },
    {
      id: 'meas-risk',
      kind: 'investigation',
      label: 'Explainable Risk',
      sublabel: `${bundle.risk.overallScore ?? '—'}/100 (${bundle.risk.overallLevel})`,
      status: bundle.risk.overallScore === null ? 'unavailable' : riskMissing.length > 0 ? 'partial' : 'verified',
      x: 275,
      y: 470,
      units: 'Normalized 0–100 Index',
      period: 'Instantaneous Calibration',
      completenessPct: Math.round(((5 - riskMissing.length) / 5) * 100),
      missingFields: riskMissing,
      details: [
        `Dimensions computed: ${5 - riskMissing.length}/5`,
        bundle.risk.methodologySummary,
        bundle.risk.disclaimer,
      ],
      targetModule: 'risk-center',
    },
    {
      id: 'period-horizon',
      kind: 'period',
      label: '4D Forecast Horizon',
      sublabel: `${bundle.hourly.length}h Hourly · ${bundle.daily.length}d Daily`,
      status: bundle.hourly.length >= 48 ? 'verified' : bundle.hourly.length > 0 ? 'partial' : 'unavailable',
      x: 565,
      y: 470,
      units: 'Hourly / Daily NWP',
      period: `${bundle.hourly[0]?.time.slice(0, 10) ?? '—'} → ${bundle.daily[bundle.daily.length - 1]?.date ?? '—'}`,
      completenessPct: weatherSeriesComp.completenessPct,
      missingFields: bundle.hourly.length === 0 ? ['hourly forecast series'] : [],
      details: [
        `Hourly grid points: ${bundle.hourly.length}`,
        `Daily outlook points: ${bundle.daily.length}`,
        'Forecast horizon represents NWP guidance, distinct from measured station history.',
      ],
      targetModule: 'forecast',
    },
    {
      id: 'ops-alerts',
      kind: 'alert',
      label: 'Rules & Dossiers',
      sublabel: `${locationRules.length} Rule(s) · ${locationAlerts.length} Triggered`,
      status: locationAlerts.length > 0 ? 'advisory' : 'verified',
      x: 710,
      y: 345,
      units: 'User Thresholds & PDF/CSV',
      period: `Synced ${bundle.fetchedAt.slice(11, 16)} UTC`,
      completenessPct: 100,
      missingFields: [],
      details: [
        `Active station rules: ${locationRules.length}`,
        `Triggered alerts logged: ${locationAlerts.length}`,
        'PDF, CSV, and JSON telemetry exports preserve exact missing-field flags.',
      ],
      targetModule: 'alerts',
    },
  ];

  const warnings: ContextCompatibilityWarning[] = [];

  if (bundle.isFallback) {
    warnings.push({
      id: 'warn-fallback',
      severity: 'caution',
      title: 'Upstream Fallback Telemetry Active',
      detail: bundle.fallbackReason ?? 'Live provider request fell back to cached or resilient telemetry.',
    });
  }

  const allMissing = [...weatherMissing, ...aqiMissing, ...riskMissing];
  if (allMissing.length > 0) {
    warnings.push({
      id: 'warn-missing-fields',
      severity: 'missing',
      title: `${allMissing.length} Sensor Field(s) Null / Unreported`,
      detail: `Preserved as null without zero-coercion: ${allMissing.join(', ')}.`,
    });
  }

  if (historyLoaded && history && history.days.length < 365) {
    warnings.push({
      id: 'warn-period-compat',
      severity: 'caution',
      title: 'Time-Window Compatibility Guard',
      detail: `Loaded archive spans ${history.days.length} day(s) (${history.startDate} to ${history.endDate}). Do not equate short-window synoptic weather with 30-year climatological normals.`,
    });
  }

  if (bundle.hourly.length > 0 && bundle.airQuality.hourly.length > 0 && bundle.hourly.length !== bundle.airQuality.hourly.length) {
    warnings.push({
      id: 'warn-horizon-length',
      severity: 'caution',
      title: 'Asymmetric Forecast Horizon Length',
      detail: `Weather grid covers ${bundle.hourly.length}h while AQI chemistry grid covers ${bundle.airQuality.hourly.length}h; cross-domain correlation truncates strictly to overlapping timestamps.`,
    });
  }

  const edges: ContextGraphEdge[] = [
    { id: 'e1', from: 'loc-active', to: 'prov-openmeteo-met', relation: 'queries weather', status: bundle.isFallback ? 'warning' : 'active' },
    { id: 'e2', from: 'loc-active', to: 'prov-openmeteo-aqi', relation: 'queries chemistry', status: aqiMissing.length > 0 ? 'warning' : 'active' },
    { id: 'e3', from: 'loc-active', to: 'prov-nasa-power', relation: 'cross-validates', status: nasaLoaded || historyLoaded ? 'active' : 'warning' },
    { id: 'e4', from: 'prov-openmeteo-met', to: 'meas-weather', relation: 'delivers °C/hPa/wind', status: weatherMissing.length > 0 ? 'warning' : 'active' },
    { id: 'e5', from: 'prov-openmeteo-aqi', to: 'meas-aqi', relation: 'delivers EPA AQI', status: aqiMissing.length > 0 ? 'warning' : 'active' },
    { id: 'e6', from: 'meas-weather', to: 'meas-risk', relation: 'calibrates hazard', status: riskMissing.length > 0 ? 'warning' : 'active' },
    { id: 'e7', from: 'meas-aqi', to: 'meas-risk', relation: 'weights aerosol', status: bundle.airQuality.usAqi === null ? 'warning' : 'active' },
    { id: 'e8', from: 'prov-openmeteo-met', to: 'period-horizon', relation: 'projects NWP', status: bundle.hourly.length > 0 ? 'active' : 'warning' },
    { id: 'e9', from: 'prov-nasa-power', to: 'period-horizon', relation: historyLoaded ? 'contrasts period' : 'awaiting archive', status: historyLoaded ? 'incompatible' : 'warning' },
    { id: 'e10', from: 'meas-risk', to: 'ops-alerts', relation: 'evaluates thresholds', status: locationAlerts.length > 0 ? 'warning' : 'active' },
  ];

  const pcts = nodes.map((n) => n.completenessPct).filter((v): v is number => v !== null);
  const overallCompletenessPct = pcts.length
    ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length)
    : 0;

  return {
    locationName: bundle.location.name,
    generatedAt,
    nodes,
    edges,
    warnings,
    overallCompletenessPct,
    verifiedNodeCount: nodes.filter((n) => n.status === 'verified').length,
    missingFieldCount: allMissing.length,
  };
}

export interface ContextNodeLineageTrace {
  focusNodeId: string;
  upstreamNodeIds: string[];
  downstreamNodeIds: string[];
  connectedNodeIds: string[];
  pathEdgeIds: string[];
  orderedChainLabels: string[];
}

/**
 * Computes full deterministic upstream & downstream evidence chain for a given node ID
 * without cycles, enabling multi-hop provenance highlighting in the Context Graph.
 */
export function traceContextNodeLineage(
  graph: EnvironmentalContextGraph,
  nodeId: string
): ContextNodeLineageTrace {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(nodeId)) {
    return {
      focusNodeId: nodeId,
      upstreamNodeIds: [],
      downstreamNodeIds: [],
      connectedNodeIds: [],
      pathEdgeIds: [],
      orderedChainLabels: [],
    };
  }

  const upstreamSet = new Set<string>();
  const downstreamSet = new Set<string>();
  const edgeSet = new Set<string>();

  // Upstream BFS: edges where edge.to === current
  const upQueue: string[] = [nodeId];
  const upVisited = new Set<string>([nodeId]);
  while (upQueue.length > 0) {
    const curr = upQueue.shift()!;
    for (const edge of graph.edges) {
      if (edge.to === curr) {
        edgeSet.add(edge.id);
        if (!upVisited.has(edge.from)) {
          upVisited.add(edge.from);
          upstreamSet.add(edge.from);
          upQueue.push(edge.from);
        }
      }
    }
  }

  // Downstream BFS: edges where edge.from === current
  const downQueue: string[] = [nodeId];
  const downVisited = new Set<string>([nodeId]);
  while (downQueue.length > 0) {
    const curr = downQueue.shift()!;
    for (const edge of graph.edges) {
      if (edge.from === curr) {
        edgeSet.add(edge.id);
        if (!downVisited.has(edge.to)) {
          downVisited.add(edge.to);
          downstreamSet.add(edge.to);
          downQueue.push(edge.to);
        }
      }
    }
  }

  const upstreamNodeIds = Array.from(upstreamSet).reverse();
  const downstreamNodeIds = Array.from(downstreamSet);
  const connectedNodeIds = Array.from(new Set([...upstreamNodeIds, nodeId, ...downstreamNodeIds]));
  const orderedChainLabels = connectedNodeIds
    .map((id) => nodeMap.get(id)?.label)
    .filter((lbl): lbl is string => Boolean(lbl));

  return {
    focusNodeId: nodeId,
    upstreamNodeIds,
    downstreamNodeIds,
    connectedNodeIds,
    pathEdgeIds: Array.from(edgeSet),
    orderedChainLabels,
  };
}

/**
 * Serializes the environmental context graph into a structured provenance manifest JSON string.
 */
export function serializeContextGraphManifest(graph: EnvironmentalContextGraph): string {
  return JSON.stringify(
    {
      schema: 'aethergrid.context_graph.v1',
      locationName: graph.locationName,
      generatedAt: graph.generatedAt,
      summary: {
        overallCompletenessPct: graph.overallCompletenessPct,
        verifiedNodeCount: graph.verifiedNodeCount,
        totalNodes: graph.nodes.length,
        totalEdges: graph.edges.length,
        missingFieldCount: graph.missingFieldCount,
        warningCount: graph.warnings.length,
      },
      warnings: graph.warnings,
      nodes: graph.nodes,
      edges: graph.edges,
    },
    null,
    2
  );
}
