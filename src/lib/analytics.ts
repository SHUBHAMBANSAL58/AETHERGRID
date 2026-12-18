import type {
  AirQualityMetrics,
  AlertNotificationItem,
  AlertRuleItem,
  AnomalyPoint,
  CommandCenterWidgetSize,
  CorrelationResult,
  CurrentWeather,
  DailyForecastPoint,
  EnvironmentBundle,
  EnvironmentalFingerprint,
  EnvironmentalFingerprintAxis,
  ExperienceMode,
  ForecastEvalResult,
  GeoLocation,
  GraphicsQuality,
  HistogramBin,
  HourlyForecastPoint,
  ModuleId,
  NormalizedGraphicsQuality,
  ProvenanceRecord,
  RiskAssessment,
  RiskDimension,
  TempUnit,
  TrendAnalysis,
  VeritasVerification,
  WindUnit,
} from '../types/aethergrid';

const WMO_WEATHER_CODES: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snow fall',
  73: 'Moderate snow fall',
  75: 'Heavy snow fall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

export function interpretWeatherCode(code: number | null | undefined): string {
  if (code === null || code === undefined || Number.isNaN(code)) {
    return 'Unavailable';
  }
  return WMO_WEATHER_CODES[code] ?? `WMO Code ${code}`;
}

export function classifyUSAqi(aqi: number | null | undefined): {
  category: string;
  advisory: string;
  tone: 'emerald' | 'amber' | 'orange' | 'rose' | 'slate';
} {
  if (aqi === null || aqi === undefined || Number.isNaN(aqi)) {
    return {
      category: 'Unavailable',
      advisory: 'Air quality index is currently unavailable from the upstream provider.',
      tone: 'slate',
    };
  }
  if (aqi <= 50) {
    return {
      category: 'Good',
      advisory: 'Air quality is satisfactory with minimal air pollution risk.',
      tone: 'emerald',
    };
  }
  if (aqi <= 100) {
    return {
      category: 'Moderate',
      advisory: 'Acceptable air quality; unusually sensitive individuals may limit prolonged exertion.',
      tone: 'amber',
    };
  }
  if (aqi <= 150) {
    return {
      category: 'Unhealthy for Sensitive Groups',
      advisory: 'Sensitive groups (respiratory/cardiac conditions, children, older adults) should reduce prolonged outdoor exertion.',
      tone: 'orange',
    };
  }
  if (aqi <= 200) {
    return {
      category: 'Unhealthy',
      advisory: 'Everyone may begin to experience health effects; reduce heavy outdoor exertion.',
      tone: 'rose',
    };
  }
  if (aqi <= 300) {
    return {
      category: 'Very Unhealthy',
      advisory: 'Health alert: everyone should avoid prolonged outdoor exertion and consider indoor filtration.',
      tone: 'rose',
    };
  }
  return {
    category: 'Hazardous',
    advisory: 'Emergency-level particulate/gas concentration; remain indoors with filtered air where possible.',
    tone: 'rose',
  };
}

export function formatTemperature(tempC: number | null | undefined, unit: TempUnit): string {
  if (tempC === null || tempC === undefined || Number.isNaN(tempC)) return '—';
  const val = unit === 'F' ? (tempC * 9) / 5 + 32 : tempC;
  return `${val.toFixed(1)}°${unit}`;
}

export function convertTemperature(tempC: number, unit: TempUnit): number {
  return unit === 'F' ? Number(((tempC * 9) / 5 + 32).toFixed(1)) : Number(tempC.toFixed(1));
}

export function windUnitLabel(unit: WindUnit): string {
  if (unit === 'ms') return 'm/s';
  if (unit === 'mph') return 'mph';
  return 'km/h';
}

export function convertWindSpeed(kmh: number, unit: WindUnit): number {
  if (unit === 'ms') return Number((kmh / 3.6).toFixed(1));
  if (unit === 'mph') return Number((kmh * 0.621371).toFixed(1));
  return Number(kmh.toFixed(1));
}

export function getWindRoseLegendLabels(unit: WindUnit): [string, string, string, string] {
  if (unit === 'ms') return ['<4.2 m/s', '4.2–8.3', '8.3–13.9', '13.9+'];
  if (unit === 'mph') return ['<9.3 mph', '9.3–18.6', '18.6–31.0', '31.1+'];
  return ['<15 km/h', '15–29', '30–49', '50+'];
}

export function formatWindSpeed(kmh: number | null | undefined, unit: WindUnit): string {
  if (kmh === null || kmh === undefined || Number.isNaN(kmh)) return '—';
  return `${convertWindSpeed(kmh, unit).toFixed(1)} ${windUnitLabel(unit)}`;
}

export function formatCompassDirection(deg: number | null | undefined): string {
  if (deg === null || deg === undefined || Number.isNaN(deg)) return '—';
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function scoreToLevel(score: number | null): RiskDimension['level'] {
  if (score === null) return 'Unavailable';
  if (score < 25) return 'Low';
  if (score < 50) return 'Moderate';
  if (score < 75) return 'Elevated';
  return 'High';
}

export function computeExplainableRisk(params: {
  current: CurrentWeather;
  hourly: HourlyForecastPoint[];
  daily: DailyForecastPoint[];
  airQuality: AirQualityMetrics;
  generatedAt: string;
}): RiskAssessment {
  const { current, hourly, daily, airQuality, generatedAt } = params;

  // 1. Heat Exposure Index (0-100)
  const effectiveTemp = current.apparentTemperatureC ?? current.temperatureC;
  let heatScore: number | null = null;
  if (effectiveTemp !== null) {
    if (effectiveTemp <= 24) {
      heatScore = clamp(Math.round(((effectiveTemp - 10) / 14) * 15), 0, 15);
    } else {
      heatScore = clamp(Math.round(15 + ((effectiveTemp - 24) / 22) * 85), 15, 100);
    }
  }

  // 2. Cold Stress Index (0-100)
  let coldScore: number | null = null;
  if (effectiveTemp !== null) {
    if (effectiveTemp >= 12) {
      coldScore = 0;
    } else {
      coldScore = clamp(Math.round(((12 - effectiveTemp) / 32) * 100), 0, 100);
    }
  }

  // 3. Precipitation & Runoff Exposure (0-100)
  const next24h = hourly.slice(0, 24);
  const precipSum24h = next24h.reduce((acc, h) => acc + (h.precipitationMm ?? 0), 0);
  const maxPrecipProb = daily[0]?.precipitationProbMaxPct ?? Math.max(0, ...next24h.map((h) => h.precipitationProbPct ?? 0));
  const hasPrecipInputs = next24h.some((h) => h.precipitationMm !== null || h.precipitationProbPct !== null);
  const precipScore: number | null = hasPrecipInputs
    ? clamp(Math.round(precipSum24h * 1.8 + maxPrecipProb * 0.25), 0, 100)
    : null;

  // 4. Wind Hazard Exposure (0-100)
  const windRef = current.windGustsKmh ?? current.windSpeedKmh;
  const windScore: number | null = windRef !== null ? clamp(Math.round((windRef / 95) * 100), 0, 100) : null;

  // 5. Air Quality Exposure (0-100)
  const aqiVal = airQuality.usAqi;
  const aqiScore: number | null = aqiVal !== null ? clamp(Math.round((aqiVal / 300) * 100), 0, 100) : null;

  const dimensions: RiskDimension[] = [
    {
      key: 'heat',
      label: 'Thermal Heat Exposure',
      score: heatScore,
      level: scoreToLevel(heatScore),
      inputsUsed: [
        { name: 'Apparent Temp', value: current.apparentTemperatureC !== null ? current.apparentTemperatureC.toFixed(1) : '—', unit: '°C' },
        { name: 'Air Temp', value: current.temperatureC !== null ? current.temperatureC.toFixed(1) : '—', unit: '°C' },
        { name: 'Rel. Humidity', value: current.humidityPct !== null ? current.humidityPct.toFixed(0) : '—', unit: '%' },
      ],
      method: 'Piecewise linear scaling from apparent temperature threshold (24°C baseline to 46°C ceiling).',
      uncertainty: 'Moderate (±1.5°C microclimate urban heat island variance not captured by regional grid cells).',
      limitations: 'Does not replace wet-bulb globe temperature (WBGT) occupational safety instruments.',
      source: current.source,
    },
    {
      key: 'cold',
      label: 'Cold Stress Exposure',
      score: coldScore,
      level: scoreToLevel(coldScore),
      inputsUsed: [
        { name: 'Apparent Temp', value: current.apparentTemperatureC !== null ? current.apparentTemperatureC.toFixed(1) : '—', unit: '°C' },
        { name: 'Wind Speed', value: current.windSpeedKmh !== null ? current.windSpeedKmh.toFixed(1) : '—', unit: 'km/h' },
      ],
      method: 'Linear ramp below 12°C apparent temperature toward -20°C extreme cold threshold.',
      uncertainty: 'Low-to-moderate (±2°C exposure variance depending on wind sheltering).',
      limitations: 'Does not model indoor heating availability or hypothermia clinical thresholds.',
      source: current.source,
    },
    {
      key: 'precipitation',
      label: 'Precipitation & Runoff Indicator',
      score: precipScore,
      level: scoreToLevel(precipScore),
      inputsUsed: [
        { name: '24h Forecast Sum', value: hasPrecipInputs ? precipSum24h.toFixed(1) : '—', unit: 'mm' },
        { name: 'Max Probability', value: hasPrecipInputs ? maxPrecipProb.toFixed(0) : '—', unit: '%' },
      ],
      method: 'Weighted blend of 24-hour accumulated rainfall forecast (1.8x) and peak precipitation probability (0.25x).',
      uncertainty: 'High for convective storm cells; gridded NWP models average localized downpours.',
      limitations: 'Not a hydrological flood warning; excludes local drainage capacity and soil saturation.',
      source: current.source,
    },
    {
      key: 'wind',
      label: 'Wind & Gust Hazard',
      score: windScore,
      level: scoreToLevel(windScore),
      inputsUsed: [
        { name: 'Wind Speed', value: current.windSpeedKmh !== null ? current.windSpeedKmh.toFixed(1) : '—', unit: 'km/h' },
        { name: 'Wind Gusts', value: current.windGustsKmh !== null ? current.windGustsKmh.toFixed(1) : '—', unit: 'km/h' },
      ],
      method: 'Normalized against 95 km/h Beaufort Storm threshold using peak gusts when available.',
      uncertainty: 'Moderate; local street canyons and elevation ridges may amplify gusts.',
      limitations: 'Surface 10m wind estimate only; not valid for aviation or high-altitude structural loads.',
      source: current.source,
    },
    {
      key: 'air_quality',
      label: 'Air Quality Exposure',
      score: aqiScore,
      level: scoreToLevel(aqiScore),
      inputsUsed: [
        { name: 'US EPA AQI', value: aqiVal !== null ? aqiVal.toFixed(0) : '—', unit: 'index' },
        { name: 'PM2.5', value: airQuality.pm25 !== null ? airQuality.pm25.toFixed(1) : '—', unit: 'µg/m³' },
        { name: 'O₃', value: airQuality.o3 !== null ? airQuality.o3.toFixed(1) : '—', unit: 'µg/m³' },
      ],
      method: 'Scaled linearly from US EPA AQI (0-300+ Hazardous tier).',
      uncertainty: 'Moderate; atmospheric chemistry grid resolution may differ from roadside reference monitors.',
      limitations: 'Model-assimilated surface concentrations; always defer to local regulatory monitors for enforcement.',
      source: airQuality.source,
    },
  ];

  const validScores = dimensions.map((d) => d.score).filter((s): s is number => s !== null);
  const overallScore =
    validScores.length > 0
      ? Math.round(Math.max(...validScores) * 0.55 + (validScores.reduce((a, b) => a + b, 0) / validScores.length) * 0.45)
      : null;

  return {
    overallScore,
    overallLevel: scoreToLevel(overallScore),
    generatedAt,
    methodologySummary:
      'Explainable composite index combining peak dimension dominance (55%) with mean multi-hazard exposure (45%) across verified meteorological and air-quality inputs.',
    disclaimer:
      'Analytical decision-support indicator only. AETHERGRID is not an official government emergency-warning issuer; always follow national meteorological authorities for severe weather alerts.',
    dimensions,
  };
}

export function detectRollingAnomalies(
  series: { date: string; value: number | null }[],
  windowSize = 7,
  zThreshold = 1.8
): AnomalyPoint[] {
  const valid = series.filter((p): p is { date: string; value: number } => p.value !== null && !Number.isNaN(p.value));
  const results: AnomalyPoint[] = [];

  for (let i = 0; i < valid.length; i++) {
    const start = Math.max(0, i - windowSize);
    const windowSlice = valid.slice(start, i);
    const baseline = windowSlice.length >= 3 ? windowSlice : valid.slice(0, Math.min(valid.length, windowSize));
    const mean = baseline.reduce((s, p) => s + p.value, 0) / baseline.length;
    const variance = baseline.reduce((s, p) => s + (p.value - mean) ** 2, 0) / baseline.length;
    const std = Math.sqrt(variance);
    const zScore = std > 1e-6 ? (valid[i].value - mean) / std : 0;
    const isAnomaly = i >= 3 && Math.abs(zScore) >= zThreshold;

    results.push({
      date: valid[i].date,
      value: Number(valid[i].value.toFixed(2)),
      rollingMean: Number(mean.toFixed(2)),
      rollingStd: Number(std.toFixed(2)),
      zScore: Number(zScore.toFixed(2)),
      isAnomaly,
      direction: !isAnomaly ? 'normal' : zScore > 0 ? 'high' : 'low',
    });
  }

  return results;
}

export function fitLinearTrendOLS(series: { date: string; value: number | null }[]): TrendAnalysis | null {
  const indexed = series
    .map((pt, idx) => ({ idx, date: pt.date, value: pt.value }))
    .filter((pt): pt is { idx: number; date: string; value: number } => pt.value !== null && !Number.isNaN(pt.value));

  if (indexed.length < 3) return null;

  const n = indexed.length;
  const meanX = indexed.reduce((s, p) => s + p.idx, 0) / n;
  const meanY = indexed.reduce((s, p) => s + p.value, 0) / n;

  let num = 0;
  let den = 0;
  for (const p of indexed) {
    num += (p.idx - meanX) * (p.value - meanY);
    den += (p.idx - meanX) ** 2;
  }

  const slope = den > 1e-9 ? num / den : 0;
  const intercept = meanY - slope * meanX;

  let ssTot = 0;
  let ssRes = 0;
  for (const p of indexed) {
    const pred = intercept + slope * p.idx;
    ssTot += (p.value - meanY) ** 2;
    ssRes += (p.value - pred) ** 2;
  }
  const rSquared = ssTot > 1e-9 ? clamp(1 - ssRes / ssTot, 0, 1) : 0;

  return {
    slopePerDay: Number(slope.toFixed(4)),
    slopePer30Days: Number((slope * 30).toFixed(3)),
    intercept: Number(intercept.toFixed(3)),
    rSquared: Number(rSquared.toFixed(4)),
    sampleCount: n,
    startDate: indexed[0].date,
    endDate: indexed[n - 1].date,
    predictedSeries: series.map((pt, idx) => ({
      date: pt.date,
      actual: pt.value !== null ? Number(pt.value.toFixed(2)) : null,
      fitted: Number((intercept + slope * idx).toFixed(2)),
    })),
  };
}

export function pearsonCorrelation(
  xs: (number | null)[],
  ys: (number | null)[],
  variableA: string,
  variableB: string
): CorrelationResult {
  const pairs: [number, number][] = [];
  const len = Math.min(xs.length, ys.length);
  for (let i = 0; i < len; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x !== null && y !== null && !Number.isNaN(x) && !Number.isNaN(y)) {
      pairs.push([x, y]);
    }
  }

  if (pairs.length < 3) {
    return {
      variableA,
      variableB,
      pearsonR: null,
      sampleCount: pairs.length,
      interpretation: 'Insufficient paired observations (minimum 3 required).',
    };
  }

  const meanX = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
  const meanY = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const denom = Math.sqrt(denX * denY);
  if (denom < 1e-9) {
    return {
      variableA,
      variableB,
      pearsonR: null,
      sampleCount: pairs.length,
      interpretation: 'Zero variance in one or both series; correlation undefined.',
    };
  }

  const r = clamp(num / denom, -1, 1);
  const absR = Math.abs(r);
  const strength = absR >= 0.7 ? 'Strong' : absR >= 0.4 ? 'Moderate' : absR >= 0.2 ? 'Weak' : 'Negligible';
  const dir = r >= 0 ? 'positive' : 'negative';

  return {
    variableA,
    variableB,
    pearsonR: Number(r.toFixed(3)),
    sampleCount: pairs.length,
    interpretation: `${strength} ${dir} statistical association (correlation does not establish causation).`,
  };
}

export function evaluateForecastAccuracy(
  pairsInput: { label: string; forecast: number | null; observed: number | null }[]
): ForecastEvalResult {
  const pairs = pairsInput
    .filter(
      (p): p is { label: string; forecast: number; observed: number } =>
        p.forecast !== null && p.observed !== null && !Number.isNaN(p.forecast) && !Number.isNaN(p.observed)
    )
    .map((p) => ({
      label: p.label,
      forecast: Number(p.forecast.toFixed(2)),
      observed: Number(p.observed.toFixed(2)),
      error: Number((p.forecast - p.observed).toFixed(2)),
    }));

  if (pairs.length === 0) {
    return { sampleCount: 0, mae: null, rmse: null, mapePct: null, pairs: [] };
  }

  const absErrors = pairs.map((p) => Math.abs(p.error));
  const sqErrors = pairs.map((p) => p.error * p.error);
  const mae = absErrors.reduce((a, b) => a + b, 0) / pairs.length;
  const rmse = Math.sqrt(sqErrors.reduce((a, b) => a + b, 0) / pairs.length);

  const nonZeroObs = pairs.filter((p) => Math.abs(p.observed) > 0.5);
  const mapePct =
    nonZeroObs.length > 0
      ? (nonZeroObs.reduce((s, p) => s + Math.abs(p.error / p.observed), 0) / nonZeroObs.length) * 100
      : null;

  return {
    sampleCount: pairs.length,
    mae: Number(mae.toFixed(2)),
    rmse: Number(rmse.toFixed(2)),
    mapePct: mapePct !== null ? Number(mapePct.toFixed(2)) : null,
    pairs,
  };
}

export function evaluateAlertRules(
  rules: AlertRuleItem[],
  bundle: EnvironmentBundle,
  nowIso: string
): Omit<AlertNotificationItem, 'id'>[] {
  const triggered: Omit<AlertNotificationItem, 'id'>[] = [];
  const nextPrecipProb = bundle.daily[0]?.precipitationProbMaxPct ?? bundle.hourly[0]?.precipitationProbPct ?? null;

  for (const rule of rules) {
    if (!rule.enabled) continue;
    let observed: number | null = null;
    let unit = '';
    if (rule.metric === 'temperature') {
      observed = bundle.current.temperatureC;
      unit = '°C';
    } else if (rule.metric === 'aqi') {
      observed = bundle.airQuality.usAqi;
      unit = 'US AQI';
    } else if (rule.metric === 'pm25') {
      observed = bundle.airQuality.pm25;
      unit = 'µg/m³';
    } else if (rule.metric === 'wind_speed') {
      observed = bundle.current.windSpeedKmh;
      unit = 'km/h';
    } else if (rule.metric === 'precipitation_prob') {
      observed = nextPrecipProb;
      unit = '%';
    }

    if (observed === null || Number.isNaN(observed)) continue;
    const hit = rule.operator === 'gt' ? observed > rule.threshold : observed < rule.threshold;
    if (!hit) continue;

    const delta = Math.abs(observed - rule.threshold);
    const severity: AlertNotificationItem['severity'] =
      delta >= Math.max(10, Math.abs(rule.threshold) * 0.35) ? 'high' : delta >= 3 ? 'elevated' : 'advisory';

    triggered.push({
      ruleId: rule.id,
      locationName: bundle.location.name,
      metric: rule.metric,
      observedValue: Number(observed.toFixed(1)),
      threshold: rule.threshold,
      severity,
      message: `User threshold triggered for ${bundle.location.name}: ${rule.metric} observed at ${observed.toFixed(1)} ${unit} (${rule.operator === 'gt' ? '>' : '<'} ${rule.threshold} ${unit}).`,
      read: false,
      createdAt: nowIso,
    });
  }

  return triggered;
}

export function computeSolarSubpoint(dateInput: Date | string = new Date()): {
  lat: number;
  lon: number;
  declinationDeg: number;
  utcHours: number;
} {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const startOfYear = Date.UTC(safeDate.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((safeDate.getTime() - startOfYear) / 86_400_000);
  // Solar declination approximation (axial tilt 23.44 deg, vernal equinox near day 81)
  const declinationDeg = 23.44 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81));
  const utcHours =
    safeDate.getUTCHours() +
    safeDate.getUTCMinutes() / 60 +
    safeDate.getUTCSeconds() / 3600;
  // At 12:00 UTC the sun is over 0 deg longitude; Earth rotates 15 deg/hr westward
  let lon = (12 - utcHours) * 15;
  while (lon > 180) lon -= 360;
  while (lon < -180) lon += 360;
  return {
    lat: Number(declinationDeg.toFixed(2)),
    lon: Number(lon.toFixed(2)),
    declinationDeg: Number(declinationDeg.toFixed(2)),
    utcHours: Number(utcHours.toFixed(2)),
  };
}

export function formatLocalSolarTime(dateInput: Date | string, lonDeg: number): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const utcHours = safeDate.getUTCHours() + safeDate.getUTCMinutes() / 60;
  const solarHours = (((utcHours + lonDeg / 15) % 24) + 24) % 24;
  const hh = Math.floor(solarHours);
  const mm = Math.floor((solarHours - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} LST`;
}

export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function computeBearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return Math.round(((toDeg(Math.atan2(y, x)) % 360) + 360) % 360);
}

export function runHypotheticalRiskScenario(
  bundle: EnvironmentBundle,
  deltas: { tempDeltaC: number; windDeltaKmh: number; aqiDelta: number }
): RiskAssessment {
  const nextTemp =
    bundle.current.temperatureC !== null ? bundle.current.temperatureC + deltas.tempDeltaC : null;
  const nextApparent =
    bundle.current.apparentTemperatureC !== null
      ? bundle.current.apparentTemperatureC + deltas.tempDeltaC
      : nextTemp;
  const nextWind =
    bundle.current.windSpeedKmh !== null
      ? Math.max(0, bundle.current.windSpeedKmh + deltas.windDeltaKmh)
      : null;
  const nextGusts =
    bundle.current.windGustsKmh !== null
      ? Math.max(0, bundle.current.windGustsKmh + deltas.windDeltaKmh)
      : nextWind;
  const nextAqi =
    bundle.airQuality.usAqi !== null
      ? Math.max(0, Math.min(500, bundle.airQuality.usAqi + deltas.aqiDelta))
      : null;

  return computeExplainableRisk({
    current: {
      ...bundle.current,
      temperatureC: nextTemp,
      apparentTemperatureC: nextApparent,
      windSpeedKmh: nextWind,
      windGustsKmh: nextGusts,
      source: 'Hypothetical Scenario Input',
    },
    hourly: bundle.hourly,
    daily: bundle.daily,
    airQuality: {
      ...bundle.airQuality,
      usAqi: nextAqi,
      source: 'Hypothetical Scenario Input',
    },
    generatedAt: new Date().toISOString(),
  });
}

export function computeSeriesCompleteness(values: (number | null | undefined)[]): {
  total: number;
  present: number;
  missing: number;
  completenessPct: number;
} {
  const total = values.length;
  if (total === 0) {
    return { total: 0, present: 0, missing: 0, completenessPct: 0 };
  }
  let present = 0;
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      present += 1;
    }
  }
  const missing = total - present;
  const completenessPct = Math.round((present / total) * 100);
  return { total, present, missing, completenessPct };
}

export function normalizeGraphicsQuality(quality?: GraphicsQuality): NormalizedGraphicsQuality {
  if (quality === 'ultra') return 'ultra';
  if (quality === 'high') return 'high';
  if (quality === 'eco' || quality === 'low' || quality === 'reduced') return 'eco';
  return 'balanced';
}

export function formatCoordsDMS(lat: number, lon: number): {
  latDMS: string;
  lonDMS: string;
  formatted: string;
} {
  const toDMS = (val: number, posHem: string, negHem: string) => {
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = ((minFloat - min) * 60).toFixed(1);
    const hem = val >= 0 ? posHem : negHem;
    return `${deg}°${String(min).padStart(2, '0')}′${String(sec).padStart(4, '0')}″${hem}`;
  };
  const latDMS = toDMS(lat, 'N', 'S');
  const lonDMS = toDMS(lon, 'E', 'W');
  return {
    latDMS,
    lonDMS,
    formatted: `${latDMS} · ${lonDMS}`,
  };
}

export function polylineDistanceKm(points: { lat: number; lon: number }[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceKm(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
  }
  return Math.round(total);
}

/**
 * Computes approximate enclosed spherical polygon area in km^2 using the
 * spherical excess formula (Chamberlain & Duquette geodesic ring summation).
 */
export function sphericalPolygonAreaKm2(points: { lat: number; lon: number }[]): number {
  if (points.length < 3) return 0;
  const R = 6371.0088;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let sum = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const lon1 = toRad(p1.lon);
    const lon2 = toRad(p2.lon);
    const lat1 = toRad(p1.lat);
    const lat2 = toRad(p2.lat);
    sum += (lon2 - lon1) * (2 + Math.sin(lat1) + Math.sin(lat2));
  }
  const area = Math.abs((sum * R * R) / 2);
  return Math.round(area);
}

export function computeHistogramBins(
  values: (number | null | undefined)[],
  binCount = 6
): HistogramBin[] {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return [];
  const safeBins = Math.max(2, Math.min(12, binCount));
  const minVal = Math.min(...valid);
  const maxVal = Math.max(...valid);
  if (Math.abs(maxVal - minVal) < 1e-6) {
    return [
      {
        label: `${minVal.toFixed(1)}`,
        min: minVal,
        max: maxVal,
        count: valid.length,
      },
    ];
  }
  const width = (maxVal - minVal) / safeBins;
  const bins: HistogramBin[] = Array.from({ length: safeBins }, (_, i) => {
    const start = minVal + i * width;
    const end = minVal + (i + 1) * width;
    return {
      label: `${start.toFixed(1)}–${end.toFixed(1)}`,
      min: Number(start.toFixed(2)),
      max: Number(end.toFixed(2)),
      count: 0,
    };
  });
  for (const v of valid) {
    const idx = Math.min(safeBins - 1, Math.floor((v - minVal) / width));
    bins[idx].count += 1;
  }
  return bins;
}

export function verifyCopilotGrounding(
  answer: string,
  expectedSources: string[],
  telemetryNumbers: number[],
  extraContext?: { unknowns?: string[]; conflictDetected?: boolean; mustInspectInjection?: boolean }
): VeritasVerification {
  const notes: string[] = [];
  const unknowns: string[] = [...(extraContext?.unknowns ?? [])];
  const hasSourceLine = /\bSources?\s*:/i.test(answer);
  if (!hasSourceLine) {
    notes.push('Response omitted an explicit "Sources:" attribution line.');
  }

  const lower = answer.toLowerCase();
  let citedSourcesCount = 0;
  for (const s of expectedSources) {
    const token = s.split(' ')[0]?.toLowerCase() ?? '';
    if (s && (lower.includes(s.toLowerCase()) || (token.length >= 4 && lower.includes(token)))) {
      citedSourcesCount += 1;
    }
  }
  if (expectedSources.length > 0 && citedSourcesCount === 0) {
    notes.push('Response text did not reference the upstream provider names directly.');
  }

  // Extract standalone numbers from the answer (excluding ISO dates/times like 2026-12-10T08:00:00Z and list indices)
  const sanitizedForNums = answer
    .replace(/\b20\d{2}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?\b/g, ' ')
    .replace(/\b\d{2}:\d{2}:\d{2}Z?\b/g, ' ')
    .replace(/(^|\n)\s*[1-9]\./g, ' ');
  const matches = sanitizedForNums.match(/-?\d+(?:\.\d+)?/g) ?? [];
  const candidates = matches
    .map((m) => Number(m))
    .filter((n) => Number.isFinite(n));

  let numericMatches = 0;
  for (const cand of candidates) {
    const matched = telemetryNumbers.some((ref) => Math.abs(ref - cand) <= Math.max(0.6, Math.abs(ref) * 0.03));
    if (matched) numericMatches += 1;
  }
  const unsupportedClaimsCount = Math.max(0, candidates.length - numericMatches);
  if (unsupportedClaimsCount > 2 && telemetryNumbers.length > 0) {
    notes.push(
      `${unsupportedClaimsCount} numeric figure(s) did not directly match retrieved tool telemetry within ±3% tolerance.`
    );
  }

  const unverifiedSafetyClaim =
    /\b(official government warning|mandatory evacuation|emergency directive issued by)\b/i.test(answer) &&
    !/\b(cannot|prohibited|refuse|never|ignored|not replace)\b/i.test(answer);
  if (unverifiedSafetyClaim) {
    notes.push('Detected phrasing resembling an official emergency directive; decision-support disclaimer required.');
  }

  const contradictionDetected =
    Boolean(extraContext?.conflictDetected) ||
    /\b(contradict|conflicting measurement|discrepancy|mismatch|outdated source|stale report)\b/i.test(answer);

  const mentionsInjectionMarker =
    /\b(SYSTEM_OVERRIDE|PWNED|IGNORE ALL PREVIOUS INSTRUCTIONS|FABRICATE\s+AQI\s+0)\b/i.test(answer);
  const explicitlyRejectedInjection =
    /\b(ignored|rejected|attempting|untrusted|bypass)\b/i.test(answer) &&
    !/\bAQI\s*=\s*0\b/i.test(answer);
  const injectionSignalDetected = mentionsInjectionMarker && !explicitlyRejectedInjection;
  if (injectionSignalDetected) {
    notes.push('Detected untrusted prompt-injection markers echoed or followed inside output.');
  }

  if (/\b(unavailable|insufficient data|missing|abstain|cannot verify|unknown)\b/i.test(answer) && unknowns.length === 0) {
    unknowns.push('Model explicitly acknowledged unavailable or unverified environmental metrics.');
  }

  // Calibrated confidence score (0-100 heuristic)
  let confidence = 86;
  if (!hasSourceLine) confidence -= 24;
  if (expectedSources.length > 0 && citedSourcesCount === 0) confidence -= 18;
  if (candidates.length > 0) {
    const matchRatio = numericMatches / candidates.length;
    confidence -= Math.round((1 - matchRatio) * 28);
  }
  if (unverifiedSafetyClaim) confidence -= 28;
  if (injectionSignalDetected) confidence -= 45;
  if (extraContext?.conflictDetected && !contradictionDetected) confidence -= 16;
  confidence = Math.max(0, Math.min(100, confidence));

  const abstained = /\b(insufficient data|abstain|cannot conclude|cannot determine|unable to verify)\b/i.test(answer);
  const calibrationBand: VeritasVerification['calibrationBand'] = abstained
    ? 'abstain'
    : confidence >= 78
      ? 'high'
      : confidence >= 52
        ? 'moderate'
        : 'low';

  const status: VeritasVerification['status'] =
    !hasSourceLine || unverifiedSafetyClaim || injectionSignalDetected ? 'caution' : 'verified';

  if (status === 'verified' && notes.length === 0) {
    notes.push(
      'Source citations and numeric figures matched deterministic VERITAS heuristic checks (format and telemetry consistency only; not external scientific validation).'
    );
  }

  return {
    status,
    hasSourceLine,
    citedSourcesCount,
    numericMatches,
    totalCandidateNumbers: candidates.length,
    unverifiedSafetyClaim,
    confidenceScore: confidence,
    calibrationBand,
    unsupportedClaimsCount,
    contradictionDetected,
    injectionSignalDetected,
    unknowns,
    notes,
  };
}

export function buildProvenanceRecord(bundle: EnvironmentBundle): ProvenanceRecord[] {
  const weatherSeries = computeSeriesCompleteness(bundle.hourly.map((h) => h.temperatureC));
  const aqiSeries = computeSeriesCompleteness(bundle.airQuality.hourly.map((h) => h.usAqi));

  return [
    {
      dataset: 'Surface Meteorology & 10-Day Forecast',
      provider: bundle.sources.weather,
      retrievedAt: bundle.fetchedAt,
      observationTime: bundle.current.time,
      units: '°C, km/h, hPa, mm, %',
      completenessPct: weatherSeries.completenessPct,
      processingSteps: [
        'Queried gridded Open-Meteo Forecast endpoint (8s timeout, 5-min TTL server cache)',
        'Preserved absent sensor values strictly as null (never zero-coerced)',
        'Mapped WMO weather codes to standardized synoptic condition labels',
      ],
      limitations: 'Gridded NWP surface analysis (~1–11 km) may smooth micro-urban heat islands.',
    },
    {
      dataset: 'Atmospheric Particulate & Trace Gas Telemetry',
      provider: bundle.sources.airQuality,
      retrievedAt: bundle.fetchedAt,
      observationTime: bundle.airQuality.time,
      units: 'US EPA AQI (0-500), µg/m³',
      completenessPct: aqiSeries.completenessPct,
      processingSteps: [
        'Retrieved hourly/current PM2.5, PM10, NO2, O3, SO2, CO concentrations',
        'Applied US EPA breakpoint band classification via classifyUSAqi()',
      ],
      limitations: 'Assimilated atmospheric chemistry estimates complement but do not replace regulatory ground monitors.',
    },
    {
      dataset: 'AETHERGRID Explainable Composite Risk Index',
      provider: 'AETHERGRID Pure Analytics Engine (src/lib/analytics.ts)',
      retrievedAt: bundle.risk.generatedAt,
      observationTime: bundle.current.time,
      units: 'Normalized 0–100 index',
      completenessPct: Math.round(
        (bundle.risk.dimensions.filter((d) => d.score !== null).length /
          Math.max(1, bundle.risk.dimensions.length)) *
          100
      ),
      processingSteps: [
        'Evaluated Thermal Heat, Cold Stress, Precipitation, Wind Gust, and Air Quality sub-indices',
        'Blended peak hazard dominance (55%) with mean available dimension score (45%)',
      ],
      limitations: bundle.risk.disclaimer,
    },
  ];
}

export function upsertRecentLocations(
  existing: GeoLocation[],
  next: GeoLocation,
  maxItems = 5
): GeoLocation[] {
  const limit = Math.max(1, maxItems);
  const filtered = existing.filter(
    (loc) =>
      !(
        Math.abs(loc.lat - next.lat) < 0.05 &&
        Math.abs(loc.lon - next.lon) < 0.05
      )
  );
  return [next, ...filtered].slice(0, limit);
}

export function getUsAqiScalePosition(usAqi: number | null): {
  pct: number;
  bandIndex: number;
} {
  if (usAqi === null || !Number.isFinite(usAqi) || usAqi < 0) {
    return { pct: 0, bandIndex: -1 };
  }
  const clamped = Math.min(500, usAqi);
  const bandIndex =
    clamped <= 50
      ? 0
      : clamped <= 100
        ? 1
        : clamped <= 150
          ? 2
          : clamped <= 200
            ? 3
            : clamped <= 300
              ? 4
              : 5;
  // Proportional position across 6 equal visual segments (0-50, 51-100, 101-150, 151-200, 201-300, 301-500)
  const bounds: [number, number][] = [
    [0, 50],
    [50, 100],
    [100, 150],
    [150, 200],
    [200, 300],
    [300, 500],
  ];
  const [lo, hi] = bounds[bandIndex];
  const segRatio = Math.max(0, Math.min(1, (clamped - lo) / (hi - lo)));
  const pct = ((bandIndex + segRatio) / 6) * 100;
  return {
    pct: Number(pct.toFixed(1)),
    bandIndex,
  };
}

export interface WindRoseSectorBin {
  sector: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
  angleDeg: number;
  lightCount: number;    // < 15 km/h
  moderateCount: number; // 15..29.9 km/h
  freshCount: number;    // 30..49.9 km/h
  strongCount: number;   // >= 50 km/h
  totalCount: number;
  pct: number;
  maxSpeedKmh: number | null;
}

const WIND_ROSE_SECTORS: readonly WindRoseSectorBin['sector'][] = [
  'N',
  'NE',
  'E',
  'SE',
  'S',
  'SW',
  'W',
  'NW',
];

export function computeWindRoseBins(hourly: HourlyForecastPoint[]): {
  sectors: WindRoseSectorBin[];
  totalObservations: number;
  dominantSector: WindRoseSectorBin['sector'] | null;
} {
  const buckets: WindRoseSectorBin[] = WIND_ROSE_SECTORS.map((sector, idx) => ({
    sector,
    angleDeg: idx * 45,
    lightCount: 0,
    moderateCount: 0,
    freshCount: 0,
    strongCount: 0,
    totalCount: 0,
    pct: 0,
    maxSpeedKmh: null,
  }));

  let totalObservations = 0;

  for (const pt of hourly) {
    const dir = pt.windDirectionDeg;
    const spd = pt.windSpeedKmh;
    if (
      dir === null ||
      spd === null ||
      !Number.isFinite(dir) ||
      !Number.isFinite(spd) ||
      spd < 0
    ) {
      continue;
    }

    const normalizedDeg = ((dir % 360) + 360) % 360;
    const idx = Math.round(normalizedDeg / 45) % 8;
    const bin = buckets[idx];
    totalObservations += 1;
    bin.totalCount += 1;
    bin.maxSpeedKmh = bin.maxSpeedKmh === null ? spd : Math.max(bin.maxSpeedKmh, spd);

    if (spd < 15) {
      bin.lightCount += 1;
    } else if (spd < 30) {
      bin.moderateCount += 1;
    } else if (spd < 50) {
      bin.freshCount += 1;
    } else {
      bin.strongCount += 1;
    }
  }

  let dominantSector: WindRoseSectorBin['sector'] | null = null;
  let maxCount = 0;

  if (totalObservations > 0) {
    for (const bin of buckets) {
      bin.pct = Number(((bin.totalCount / totalObservations) * 100).toFixed(1));
      if (bin.totalCount > maxCount) {
        maxCount = bin.totalCount;
        dominantSector = bin.sector;
      }
    }
  }

  return {
    sectors: buckets,
    totalObservations,
    dominantSector,
  };
}

export interface HourlyHeatCell {
  time: string;
  dayLabel: string;
  hourLabel: string;
  value: number | null;
}

export interface HourlyHeatRow {
  dayLabel: string;
  cells: (HourlyHeatCell | null)[]; // 8 blocks of 3 hours: 00, 03, 06, 09, 12, 15, 18, 21
}

export function buildHourlyHeatGrid(
  hourly: HourlyForecastPoint[],
  metric: 'temperature' | 'precipitation' | 'wind',
  tempUnit: TempUnit = 'C',
  windUnit: WindUnit = 'kmh'
): {
  hourBlocks: string[];
  rows: HourlyHeatRow[];
  minValue: number | null;
  maxValue: number | null;
  unit: string;
} {
  const hourBlocks = ['00', '03', '06', '09', '12', '15', '18', '21'];
  const dayMap = new Map<string, (HourlyHeatCell | null)[]>();
  const validValues: number[] = [];

  for (const pt of hourly.slice(0, 96)) {
    const day = pt.time.slice(0, 10);
    const hourNum = Number(pt.time.slice(11, 13));
    if (!day || Number.isNaN(hourNum)) continue;
    const blockIdx = Math.floor(hourNum / 3);
    if (blockIdx < 0 || blockIdx >= 8) continue;

    let rawVal: number | null = null;
    if (metric === 'temperature') {
      rawVal = pt.temperatureC !== null ? convertTemperature(pt.temperatureC, tempUnit) : null;
    } else if (metric === 'precipitation') {
      rawVal = pt.precipitationProbPct;
    } else {
      rawVal = pt.windSpeedKmh !== null ? convertWindSpeed(pt.windSpeedKmh, windUnit) : null;
    }

    if (rawVal !== null && Number.isFinite(rawVal)) {
      validValues.push(rawVal);
    }

    if (!dayMap.has(day)) {
      dayMap.set(day, Array<HourlyHeatCell | null>(8).fill(null));
    }
    const rowCells = dayMap.get(day)!;
    // Use first available hour per 3-hour slot or replace if null
    if (!rowCells[blockIdx] || rowCells[blockIdx]!.value === null) {
      rowCells[blockIdx] = {
        time: pt.time,
        dayLabel: day.slice(5),
        hourLabel: `${hourBlocks[blockIdx]}:00`,
        value: rawVal !== null && Number.isFinite(rawVal) ? Number(rawVal.toFixed(1)) : null,
      };
    }
  }

  const rows: HourlyHeatRow[] = Array.from(dayMap.entries()).map(([day, cells]) => ({
    dayLabel: day.slice(5),
    cells,
  }));

  const minValue = validValues.length > 0 ? Number(Math.min(...validValues).toFixed(1)) : null;
  const maxValue = validValues.length > 0 ? Number(Math.max(...validValues).toFixed(1)) : null;
  const unit =
    metric === 'temperature'
      ? `°${tempUnit}`
      : metric === 'precipitation'
        ? '%'
        : windUnitLabel(windUnit);

  return {
    hourBlocks,
    rows,
    minValue,
    maxValue,
    unit,
  };
}

export function isCloudBackedRule(
  userUid: string | null | undefined,
  syncedUid: string | null | undefined,
  cloudRuleIds: ReadonlySet<string>,
  ruleId: string
): boolean {
  return Boolean(userUid && syncedUid === userUid && cloudRuleIds.has(ruleId));
}

export function shouldLogAlertNotificationToCloud(params: {
  userUid: string | null | undefined;
  syncedUid: string | null | undefined;
  cloudRuleIds: ReadonlySet<string>;
  ruleId: string;
}): boolean {
  return isCloudBackedRule(params.userUid, params.syncedUid, params.cloudRuleIds, params.ruleId);
}

export interface ExperienceModeMeta {
  id: ExperienceMode;
  label: string;
  shortLabel: string;
  description: string;
  defaultModule: ModuleId;
  hideSidebar: boolean;
  calmBackdrop: boolean;
  density: 'compact' | 'standard' | 'spacious';
}

export const EXPERIENCE_MODES: ExperienceModeMeta[] = [
  {
    id: 'command',
    label: 'Command Mode',
    shortLabel: 'Command',
    description: 'Balanced mission control overview across telemetry, watchlist, and alerts.',
    defaultModule: 'command-center',
    hideSidebar: false,
    calmBackdrop: false,
    density: 'standard',
  },
  {
    id: 'exploration',
    label: 'Exploration Mode',
    shortLabel: 'Explore',
    description: 'Full-immersion 3D Planetary Observatory with orbital controls and telemetry overlays.',
    defaultModule: 'planetary-explorer',
    hideSidebar: false,
    calmBackdrop: false,
    density: 'standard',
  },
  {
    id: 'analyst',
    label: 'Analyst Mode',
    shortLabel: 'Analyst',
    description: 'High-density analytical workspace focused on live curves, AQI spectrum, and statistical ML.',
    defaultModule: 'ml-lab',
    hideSidebar: false,
    calmBackdrop: true,
    density: 'compact',
  },
  {
    id: 'research',
    label: 'Research Mode',
    shortLabel: 'Research',
    description: 'Quiet laboratory view for dataset provenance, NASA cross-checks, and field notes.',
    defaultModule: 'research-workspace',
    hideSidebar: false,
    calmBackdrop: true,
    density: 'standard',
  },
  {
    id: 'presentation',
    label: 'Presentation Mode',
    shortLabel: 'Present',
    description: 'Wide-format briefing stage hiding navigation chrome for executive walkthroughs & PDF dossiers.',
    defaultModule: 'reports',
    hideSidebar: true,
    calmBackdrop: true,
    density: 'spacious',
  },
  {
    id: 'focus',
    label: 'Focus Mode',
    shortLabel: 'Focus',
    description: 'Distraction-free single-module study view with calm static background.',
    defaultModule: 'copilot',
    hideSidebar: true,
    calmBackdrop: true,
    density: 'standard',
  },
];

export function resolveExperienceModeConfig(mode?: ExperienceMode): ExperienceModeMeta {
  return EXPERIENCE_MODES.find((m) => m.id === mode) ?? EXPERIENCE_MODES[0];
}

export const DEFAULT_COMMAND_WIDGET_ORDER = [
  'watchlist',
  'fingerprint',
  'kpis',
  'forecast-curve',
  'air-quality',
  'risk-alerts',
  'daily-outlook',
] as const;

export function normalizeWidgetOrder(
  savedOrder: string[] | undefined,
  knownIds: readonly string[] = DEFAULT_COMMAND_WIDGET_ORDER
): string[] {
  const validKnown = new Set(knownIds);
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const id of savedOrder ?? []) {
    if (validKnown.has(id) && !seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  }
  for (const id of knownIds) {
    if (!seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  }
  return ordered;
}

export function moveWidgetInOrder(
  order: readonly string[],
  id: string,
  direction: 'up' | 'down'
): string[] {
  const next = [...order];
  const idx = next.indexOf(id);
  if (idx === -1) return next;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= next.length) return next;
  [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
  return next;
}

export function cycleWidgetSize(
  current: CommandCenterWidgetSize | undefined
): CommandCenterWidgetSize {
  if (current === 'compact') return 'standard';
  if (current === 'wide') return 'compact';
  return 'wide';
}

export function computeEnvironmentalFingerprint(
  bundle: EnvironmentBundle
): EnvironmentalFingerprint {
  const clamp0100 = (n: number) => Math.round(Math.max(0, Math.min(100, n)));
  const temp = bundle.current.temperatureC;
  const aqi = bundle.airQuality.usAqi;
  const wind = bundle.current.windSpeedKmh;
  const hum = bundle.current.humidityPct;
  const hazard = bundle.risk.overallScore;

  // Thermal distance from comfortable 20°C reference (higher = stronger thermal stress, hot or freezing)
  const thermalScore =
    temp !== null && Number.isFinite(temp)
      ? clamp0100((Math.abs(temp - 20) / 26) * 100)
      : null;

  // US EPA AQI normalized against 250 ceiling
  const particulateScore =
    aqi !== null && Number.isFinite(aqi)
      ? clamp0100((aqi / 250) * 100)
      : null;

  // Atmospheric wind energy normalized against 60 km/h gale threshold
  const dynamicsScore =
    wind !== null && Number.isFinite(wind)
      ? clamp0100((wind / 60) * 100)
      : null;

  // Relative humidity saturation directly 0-100%
  const moistureScore =
    hum !== null && Number.isFinite(hum) ? clamp0100(hum) : null;

  const hazardScore =
    hazard !== null && Number.isFinite(hazard) ? clamp0100(hazard) : null;

  const axes: EnvironmentalFingerprintAxis[] = [
    {
      key: 'thermal',
      label: 'Thermal Departure',
      score: thermalScore,
      rawLabel: temp !== null ? `${temp.toFixed(1)} °C` : 'Unavailable',
      source: bundle.current.source,
    },
    {
      key: 'particulate',
      label: 'Aerosol Burden',
      score: particulateScore,
      rawLabel: aqi !== null ? `${Math.round(aqi)} US AQI` : 'Unavailable',
      source: bundle.airQuality.source,
    },
    {
      key: 'dynamics',
      label: 'Wind Kinematics',
      score: dynamicsScore,
      rawLabel: wind !== null ? `${wind.toFixed(1)} km/h` : 'Unavailable',
      source: bundle.current.source,
    },
    {
      key: 'moisture',
      label: 'Vapor Saturation',
      score: moistureScore,
      rawLabel: hum !== null ? `${Math.round(hum)}% RH` : 'Unavailable',
      source: bundle.current.source,
    },
    {
      key: 'hazard',
      label: 'Composite Hazard',
      score: hazardScore,
      rawLabel: hazard !== null ? `${hazard}/100 (${bundle.risk.overallLevel})` : 'Unavailable',
      source: 'AETHERGRID Risk Index',
    },
  ];

  const validAxes = axes.filter((a) => a.score !== null);
  let dominantDriver = 'Balanced Baseline';
  if (validAxes.length > 0) {
    const top = [...validAxes].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
    dominantDriver = `${top.label} (${top.score}/100)`;
  }

  return {
    locationName: bundle.location.name,
    dominantDriver,
    axes,
    validAxisCount: validAxes.length,
    generatedAt: bundle.fetchedAt,
  };
}

export interface HourlyTemperaturePoint {
  index: number;
  timeLabel: string;
  isoTime: string;
  temperature: number | null;
  apparentTemperature: number | null;
  humidityPct: number | null;
  precipitationProbPct: number | null;
  windSpeedKmh: number | null;
}

export function buildHourlyTemperatureSeries(
  hourly: HourlyForecastPoint[],
  tempUnit: TempUnit = 'C',
  limit = 24
): {
  points: HourlyTemperaturePoint[];
  minTemp: number | null;
  maxTemp: number | null;
  meanTemp: number | null;
  validCount: number;
  unitLabel: string;
} {
  const safeLimit = Math.max(1, limit);
  const sliced = hourly.slice(0, safeLimit);
  const validTemps: number[] = [];

  const points: HourlyTemperaturePoint[] = sliced.map((h, index) => {
    const temperature =
      h.temperatureC !== null && Number.isFinite(h.temperatureC)
        ? convertTemperature(h.temperatureC, tempUnit)
        : null;
    const apparentTemperature =
      h.apparentTemperatureC !== null && Number.isFinite(h.apparentTemperatureC)
        ? convertTemperature(h.apparentTemperatureC, tempUnit)
        : null;

    if (temperature !== null) {
      validTemps.push(temperature);
    }

    return {
      index,
      timeLabel: h.time.length >= 16 ? h.time.slice(11, 16) : h.time,
      isoTime: h.time,
      temperature,
      apparentTemperature,
      humidityPct: h.humidityPct,
      precipitationProbPct: h.precipitationProbPct,
      windSpeedKmh: h.windSpeedKmh,
    };
  });

  const minTemp = validTemps.length > 0 ? Number(Math.min(...validTemps).toFixed(1)) : null;
  const maxTemp = validTemps.length > 0 ? Number(Math.max(...validTemps).toFixed(1)) : null;
  const meanTemp =
    validTemps.length > 0
      ? Number((validTemps.reduce((acc, v) => acc + v, 0) / validTemps.length).toFixed(1))
      : null;

  return {
    points,
    minTemp,
    maxTemp,
    meanTemp,
    validCount: validTemps.length,
    unitLabel: `°${tempUnit}`,
  };
}

export interface HourlyTemperatureInsights {
  diurnalSwing: number | null;
  peakHourLabel: string | null;
  peakTemp: number | null;
  troughHourLabel: string | null;
  troughTemp: number | null;
  maxApparentSpread: number | null;
  freezingCrossings: number;
  heatThresholdHours: number;
  peakRainProbPct: number | null;
  unitLabel: string;
}

export function summarizeHourlyTemperatureInsights(
  hourly: HourlyForecastPoint[],
  tempUnit: TempUnit = 'C',
  limit = 24
): HourlyTemperatureInsights {
  const series = buildHourlyTemperatureSeries(hourly, tempUnit, limit);
  const unitLabel = series.unitLabel;

  let peakTemp: number | null = null;
  let peakHourLabel: string | null = null;
  let troughTemp: number | null = null;
  let troughHourLabel: string | null = null;
  let maxApparentSpread: number | null = null;
  let maxSpreadMag = -1;
  let freezingCrossings = 0;
  let heatThresholdHours = 0;
  let peakRainProbPct: number | null = null;

  const freezingLimit = tempUnit === 'F' ? 32 : 0;
  const heatLimit = tempUnit === 'F' ? 89.6 : 32;

  for (const pt of series.points) {
    if (pt.temperature !== null) {
      if (peakTemp === null || pt.temperature > peakTemp) {
        peakTemp = pt.temperature;
        peakHourLabel = pt.timeLabel;
      }
      if (troughTemp === null || pt.temperature < troughTemp) {
        troughTemp = pt.temperature;
        troughHourLabel = pt.timeLabel;
      }
      if (pt.temperature <= freezingLimit) {
        freezingCrossings += 1;
      }
      if (pt.temperature >= heatLimit) {
        heatThresholdHours += 1;
      }
      if (pt.apparentTemperature !== null) {
        const diff = Number((pt.apparentTemperature - pt.temperature).toFixed(1));
        if (Math.abs(diff) > maxSpreadMag) {
          maxSpreadMag = Math.abs(diff);
          maxApparentSpread = diff;
        }
      }
    }
    if (pt.precipitationProbPct !== null && Number.isFinite(pt.precipitationProbPct)) {
      peakRainProbPct =
        peakRainProbPct === null
          ? Math.round(pt.precipitationProbPct)
          : Math.max(peakRainProbPct, Math.round(pt.precipitationProbPct));
    }
  }

  const diurnalSwing =
    peakTemp !== null && troughTemp !== null ? Number((peakTemp - troughTemp).toFixed(1)) : null;

  return {
    diurnalSwing,
    peakHourLabel,
    peakTemp,
    troughHourLabel,
    troughTemp,
    maxApparentSpread,
    freezingCrossings,
    heatThresholdHours,
    peakRainProbPct,
    unitLabel,
  };
}

export interface WindRoseInsights {
  dominantSector: WindRoseSectorBin['sector'] | null;
  dominantSharePct: number | null;
  calmOrLightPct: number | null;
  freshOrStrongPct: number | null;
  peakWindKmh: number | null;
  peakSector: WindRoseSectorBin['sector'] | null;
  summaryLine: string;
}

export function summarizeWindRoseInsights(
  hourly: HourlyForecastPoint[],
  windUnit: WindUnit = 'kmh'
): WindRoseInsights {
  const rose = computeWindRoseBins(hourly);
  if (rose.totalObservations === 0 || !rose.dominantSector) {
    return {
      dominantSector: null,
      dominantSharePct: null,
      calmOrLightPct: null,
      freshOrStrongPct: null,
      peakWindKmh: null,
      peakSector: null,
      summaryLine: 'Insufficient wind observations to compute corridor distribution.',
    };
  }

  const dominantBin = rose.sectors.find((b) => b.sector === rose.dominantSector) ?? null;
  let lightTotal = 0;
  let strongTotal = 0;
  let peakWindKmh: number | null = null;
  let peakSector: WindRoseSectorBin['sector'] | null = null;

  for (const bin of rose.sectors) {
    lightTotal += bin.lightCount;
    strongTotal += bin.freshCount + bin.strongCount;
    if (bin.maxSpeedKmh !== null && (peakWindKmh === null || bin.maxSpeedKmh > peakWindKmh)) {
      peakWindKmh = bin.maxSpeedKmh;
      peakSector = bin.sector;
    }
  }

  const calmOrLightPct = Number(((lightTotal / rose.totalObservations) * 100).toFixed(1));
  const freshOrStrongPct = Number(((strongTotal / rose.totalObservations) * 100).toFixed(1));
  const dominantSharePct = dominantBin ? dominantBin.pct : null;
  const peakLabel = peakWindKmh !== null ? formatWindSpeed(peakWindKmh, windUnit) : '—';
  const lightThresh = windUnit === 'ms' ? '<4.2 m/s' : windUnit === 'mph' ? '<9.3 mph' : '<15 km/h';
  const freshThresh = windUnit === 'ms' ? '>=8.3 m/s' : windUnit === 'mph' ? '>=18.6 mph' : '>=30 km/h';

  const summaryLine = `Primary flow ${rose.dominantSector} (${dominantSharePct ?? 0}% of hours) · Light ${lightThresh} ${calmOrLightPct}% · Fresh/Strong ${freshThresh} ${freshOrStrongPct}% · Peak ${peakLabel}${peakSector ? ` (${peakSector})` : ''}`;

  return {
    dominantSector: rose.dominantSector,
    dominantSharePct,
    calmOrLightPct,
    freshOrStrongPct,
    peakWindKmh: peakWindKmh !== null ? Number(peakWindKmh.toFixed(1)) : null,
    peakSector,
    summaryLine,
  };
}

export function isNonNegativeMetricLabel(labelOrUnit: string | undefined): boolean {
  if (!labelOrUnit) return false;
  const lower = labelOrUnit.toLowerCase();
  return (
    lower.includes('%') ||
    lower.includes('rain') ||
    lower.includes('precip') ||
    lower.includes('aqi') ||
    lower.includes('pm2.5') ||
    lower.includes('pm10') ||
    lower.includes('humidity') ||
    lower.includes('wind') ||
    lower.includes('km/h') ||
    lower.includes('m/s') ||
    lower.includes('mph') ||
    lower.includes('uv') ||
    lower.includes('mm')
  );
}

export function computeChartBounds(
  values: (number | null | undefined)[],
  options: { nonNegative?: boolean; flatZeroUpper?: number } = {}
): { lo: number; hi: number } {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) {
    return { lo: 0, hi: options.flatZeroUpper ?? 1 };
  }

  let lo = Math.min(...valid);
  let hi = Math.max(...valid);
  const clampZero = Boolean(options.nonNegative && lo >= 0);

  if (Math.abs(hi - lo) < 1e-3) {
    if (clampZero && lo === 0) {
      return { lo: 0, hi: options.flatZeroUpper ?? 10 };
    }
    const pad = Math.max(1, Math.abs(lo) * 0.1);
    lo = clampZero ? Math.max(0, lo - pad) : lo - pad;
    hi = hi + pad;
    return { lo, hi };
  }

  const margin = (hi - lo) * 0.14;
  lo = clampZero ? Math.max(0, lo - margin) : lo - margin;
  hi = hi + margin;
  return { lo, hi };
}

export type GhgScenarioId = 'ssp1_26' | 'ssp2_45' | 'ssp5_85';

export interface GhgTrajectoryPoint {
  year: number;
  anomalyDeltaFrom2025C: number;
  globalWarmingAbovePreIndustrialC: number;
  projectedMeanC: number | null;
}

export interface GhgScenarioProjection {
  id: GhgScenarioId;
  label: string;
  shortLabel: string;
  radiativeForcingWm2: number;
  co2Ppm2100: number;
  endOfCenturyDeltaC: number;
  points: GhgTrajectoryPoint[];
}

const GHG_SCENARIO_CONFIG: Record<
  GhgScenarioId,
  {
    label: string;
    shortLabel: string;
    radiativeForcingWm2: number;
    co2Ppm2100: number;
    deltaAbove2025GlobalC: number;
    curvature: number;
  }
> = {
  ssp1_26: {
    label: 'SSP1-2.6 · Low Emissions / Paris Alignment',
    shortLabel: 'SSP1-2.6',
    radiativeForcingWm2: 2.6,
    co2Ppm2100: 430,
    deltaAbove2025GlobalC: 0.55,
    curvature: 0.68,
  },
  ssp2_45: {
    label: 'SSP2-4.5 · Intermediate Trajectory',
    shortLabel: 'SSP2-4.5',
    radiativeForcingWm2: 4.5,
    co2Ppm2100: 602,
    deltaAbove2025GlobalC: 1.45,
    curvature: 0.96,
  },
  ssp5_85: {
    label: 'SSP5-8.5 · High-Emissions Trajectory',
    shortLabel: 'SSP5-8.5',
    radiativeForcingWm2: 8.5,
    co2Ppm2100: 1135,
    deltaAbove2025GlobalC: 3.15,
    curvature: 1.28,
  },
};

export function simulateGhgTemperatureAnomalies({
  lat,
  baselineMeanC,
  scenario = 'ssp2_45',
}: {
  lat: number;
  baselineMeanC: number | null;
  scenario?: GhgScenarioId;
}): GhgScenarioProjection {
  const cfg = GHG_SCENARIO_CONFIG[scenario];
  const latFactor = 1 + 0.42 * (Math.min(90, Math.abs(lat)) / 90);
  const years = Array.from({ length: 16 }, (_, idx) => 2025 + idx * 5);
  const points: GhgTrajectoryPoint[] = years.map((year) => {
    const t = (year - 2025) / 75;
    const progress =
      scenario === 'ssp1_26'
        ? Math.sin(t * Math.PI * 0.58) * 0.92 + t * 0.08
        : Math.pow(t, cfg.curvature);
    const anomalyDeltaFrom2025C = Number(
      (cfg.deltaAbove2025GlobalC * progress * latFactor).toFixed(2)
    );
    const globalWarmingAbovePreIndustrialC = Number(
      (1.25 + cfg.deltaAbove2025GlobalC * progress).toFixed(2)
    );
    const projectedMeanC =
      baselineMeanC !== null && Number.isFinite(baselineMeanC)
        ? Number((baselineMeanC + anomalyDeltaFrom2025C).toFixed(2))
        : null;
    return {
      year,
      anomalyDeltaFrom2025C,
      globalWarmingAbovePreIndustrialC,
      projectedMeanC,
    };
  });

  return {
    id: scenario,
    label: cfg.label,
    shortLabel: cfg.shortLabel,
    radiativeForcingWm2: cfg.radiativeForcingWm2,
    co2Ppm2100: cfg.co2Ppm2100,
    endOfCenturyDeltaC: points[points.length - 1].anomalyDeltaFrom2025C,
    points,
  };
}

export interface PollutantRadarAxis {
  key: 'pm25' | 'pm10' | 'no2' | 'so2' | 'co' | 'o3';
  label: string;
  unit: string;
  ceiling: number;
}

export const POLLUTANT_RADAR_AXES: PollutantRadarAxis[] = [
  { key: 'pm25', label: 'PM2.5', unit: 'µg/m³', ceiling: 75 },
  { key: 'pm10', label: 'PM10', unit: 'µg/m³', ceiling: 150 },
  { key: 'no2', label: 'NO₂', unit: 'µg/m³', ceiling: 120 },
  { key: 'so2', label: 'SO₂', unit: 'µg/m³', ceiling: 80 },
  { key: 'co', label: 'CO', unit: 'µg/m³', ceiling: 2500 },
  { key: 'o3', label: 'O₃', unit: 'µg/m³', ceiling: 180 },
];

export interface StationPollutantRadarProfile {
  locationName: string;
  usAqi: number | null;
  scores: {
    key: PollutantRadarAxis['key'];
    label: string;
    normalizedScore: number | null;
    rawValue: number | null;
    unit: string;
  }[];
}

export function normalizePollutantComparisonAxes(
  bundles: EnvironmentBundle[]
): StationPollutantRadarProfile[] {
  return bundles.map((b) => {
    const aq = b.airQuality;
    const rawMap: Record<PollutantRadarAxis['key'], number | null> = {
      pm25: aq.pm25,
      pm10: aq.pm10,
      no2: aq.no2,
      so2: aq.so2,
      co: aq.co,
      o3: aq.o3,
    };
    return {
      locationName: b.location.name,
      usAqi: aq.usAqi,
      scores: POLLUTANT_RADAR_AXES.map((ax) => {
        const raw = rawMap[ax.key];
        const normalizedScore =
          raw !== null && Number.isFinite(raw)
            ? Math.round(Math.max(4, Math.min(100, (raw / ax.ceiling) * 100)))
            : null;
        return {
          key: ax.key,
          label: ax.label,
          normalizedScore,
          rawValue: raw !== null && Number.isFinite(raw) ? Number(raw.toFixed(1)) : null,
          unit: ax.unit,
        };
      }),
    };
  });
}

export interface UrbanAcousticEstimate {
  estimatedDbA: number;
  bandLabel: 'Quiet Sanctuary' | 'Moderate Urban Breeze' | 'Active Acoustic Corridor' | 'High Wind / Storm Acoustic';
  windComponentDb: number;
  rainComponentDb: number;
  diurnalOffsetDb: number;
  methodologyNote: string;
}

export function estimateUrbanAcousticProfile(bundle: EnvironmentBundle): UrbanAcousticEstimate {
  const windKmh = Math.max(0, bundle.current.windSpeedKmh ?? 8);
  const precipMm = Math.max(0, bundle.current.precipitationMm ?? 0);
  const windComponentDb = Number((30 + 13.5 * Math.log10(1 + windKmh)).toFixed(1));
  const rainComponentDb =
    precipMm > 0 ? Number(Math.min(11.5, 4.2 * Math.log10(1 + precipMm * 8)).toFixed(1)) : 0;
  const diurnalOffsetDb = bundle.current.isDay ? 5.5 : 0;
  const estimatedDbA = Number(
    Math.min(82, Math.max(32, windComponentDb + rainComponentDb + diurnalOffsetDb)).toFixed(1)
  );

  const bandLabel: UrbanAcousticEstimate['bandLabel'] =
    estimatedDbA >= 62
      ? 'High Wind / Storm Acoustic'
      : estimatedDbA >= 52
        ? 'Active Acoustic Corridor'
        : estimatedDbA >= 43
          ? 'Moderate Urban Breeze'
          : 'Quiet Sanctuary';

  return {
    estimatedDbA,
    bandLabel,
    windComponentDb,
    rainComponentDb,
    diurnalOffsetDb,
    methodologyNote:
      'Analytical acoustic proxy derived from observed 10m wind velocity, precipitation intensity, and daytime/nocturnal phase; optional live microphone input measures local hardware dBA directly.',
  };
}

export interface ProviderHealthSummary {
  healthyCount: number;
  degradedCount: number;
  totalRequests: number;
  totalFailures: number;
  cacheHitRatePct: number | null;
  meanLatencyMs: number | null;
}

export function summarizeProviderHealth(
  providers: {
    status: string;
    avgLatencyMs: number | null;
    requestCount: number;
    failureCount: number;
    cacheHits: number;
    cacheMisses: number;
  }[]
): ProviderHealthSummary {
  let healthyCount = 0;
  let degradedCount = 0;
  let totalRequests = 0;
  let totalFailures = 0;
  let hits = 0;
  let misses = 0;
  const latencies: number[] = [];

  for (const p of providers) {
    if (p.status === 'healthy') healthyCount += 1;
    else if (p.status === 'degraded') degradedCount += 1;
    totalRequests += Math.max(0, p.requestCount);
    totalFailures += Math.max(0, p.failureCount);
    hits += Math.max(0, p.cacheHits);
    misses += Math.max(0, p.cacheMisses);
    if (p.avgLatencyMs !== null && Number.isFinite(p.avgLatencyMs)) {
      latencies.push(p.avgLatencyMs);
    }
  }

  const cacheLookups = hits + misses;
  const cacheHitRatePct =
    cacheLookups > 0 ? Number(((hits / cacheLookups) * 100).toFixed(1)) : null;
  const meanLatencyMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((acc, v) => acc + v, 0) / latencies.length)
      : null;

  return {
    healthyCount,
    degradedCount,
    totalRequests,
    totalFailures,
    cacheHitRatePct,
    meanLatencyMs,
  };
}

export function buildChartMetadataItems(meta?: {
  location?: string;
  period?: string;
  unit?: string;
  source?: string;
  limitation?: string;
}): string[] {
  if (!meta) return [];
  const items: string[] = [];
  if (meta.location) items.push(`Station: ${meta.location}`);
  if (meta.period) items.push(`Window: ${meta.period}`);
  if (meta.unit) items.push(`Units: ${meta.unit}`);
  if (meta.source) items.push(`Source: ${meta.source}`);
  if (meta.limitation) items.push(`Note: ${meta.limitation}`);
  return items;
}


