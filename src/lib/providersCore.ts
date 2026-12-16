import {
  classifyUSAqi,
  computeExplainableRisk,
  detectRollingAnomalies,
  evaluateForecastAccuracy,
  fitLinearTrendOLS,
  interpretWeatherCode,
  pearsonCorrelation,
} from './analytics.ts';
import type {
  AirQualityMetrics,
  CurrentWeather,
  DailyForecastPoint,
  DatasetValidationResponse,
  EnvironmentBundle,
  GeoLocation,
  HistoricalDay,
  HistoricalResponse,
  HourlyForecastPoint,
  MLAnalysisResponse,
  ProviderHealthRecord,
} from '../types/aethergrid.ts';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  cachedAt: string;
}

const cache = new Map<string, CacheEntry<unknown>>();
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;

function pruneCacheIfNeeded() {
  const now = Date.now();
  for (const [k, entry] of cache.entries()) {
    if (entry.expiresAt <= now) cache.delete(k);
  }
  while (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

export const DEFAULT_CITIES: GeoLocation[] = [
  { id: 'delhi', name: 'New Delhi', country: 'India', admin1: 'Delhi', lat: 28.6139, lon: 77.209, elevation: 216, timezone: 'Asia/Kolkata', population: 16787941 },
  { id: 'mumbai', name: 'Mumbai', country: 'India', admin1: 'Maharashtra', lat: 19.076, lon: 72.8777, elevation: 14, timezone: 'Asia/Kolkata', population: 12442373 },
  { id: 'london', name: 'London', country: 'United Kingdom', admin1: 'England', lat: 51.5074, lon: -0.1278, elevation: 25, timezone: 'Europe/London', population: 8982000 },
  { id: 'tokyo', name: 'Tokyo', country: 'Japan', admin1: 'Tokyo', lat: 35.6762, lon: 139.6503, elevation: 40, timezone: 'Asia/Tokyo', population: 13960000 },
  { id: 'new-york', name: 'New York', country: 'United States', admin1: 'New York', lat: 40.7128, lon: -74.006, elevation: 10, timezone: 'America/New_York', population: 8336817 },
  { id: 'san-francisco', name: 'San Francisco', country: 'United States', admin1: 'California', lat: 37.7749, lon: -122.4194, elevation: 16, timezone: 'America/Los_Angeles', population: 873965 },
  { id: 'singapore', name: 'Singapore', country: 'Singapore', admin1: 'Central Singapore', lat: 1.3521, lon: 103.8198, elevation: 15, timezone: 'Asia/Singapore', population: 5686000 },
  { id: 'zurich', name: 'Zurich', country: 'Switzerland', admin1: 'Zurich', lat: 47.3769, lon: 8.5417, elevation: 408, timezone: 'Europe/Zurich', population: 421878 },
  { id: 'cairo', name: 'Cairo', country: 'Egypt', admin1: 'Cairo', lat: 30.0444, lon: 31.2357, elevation: 23, timezone: 'Africa/Cairo', population: 9540000 },
  { id: 'sao-paulo', name: 'Sao Paulo', country: 'Brazil', admin1: 'Sao Paulo', lat: -23.5505, lon: -46.6333, elevation: 760, timezone: 'America/Sao_Paulo', population: 12325232 },
  { id: 'sydney', name: 'Sydney', country: 'Australia', admin1: 'New South Wales', lat: -33.8688, lon: 151.2093, elevation: 19, timezone: 'Australia/Sydney', population: 5312000 },
  { id: 'reykjavik', name: 'Reykjavik', country: 'Iceland', admin1: 'Capital Region', lat: 64.1466, lon: -21.9426, elevation: 14, timezone: 'Atlantic/Reykjavik', population: 135688 },
];

const providerRegistry = new Map<string, ProviderHealthRecord>([
  [
    'open_meteo_forecast',
    {
      id: 'open_meteo_forecast',
      name: 'Open-Meteo Weather Forecast API',
      endpoint: 'https://api.open-meteo.com/v1/forecast',
      status: 'untested',
      lastSuccessAt: null,
      lastError: null,
      avgLatencyMs: null,
      requestCount: 0,
      failureCount: 0,
      cacheHits: 0,
      cacheMisses: 0,
    },
  ],
  [
    'open_meteo_air_quality',
    {
      id: 'open_meteo_air_quality',
      name: 'Open-Meteo Air Quality API',
      endpoint: 'https://air-quality-api.open-meteo.com/v1/air-quality',
      status: 'untested',
      lastSuccessAt: null,
      lastError: null,
      avgLatencyMs: null,
      requestCount: 0,
      failureCount: 0,
      cacheHits: 0,
      cacheMisses: 0,
    },
  ],
  [
    'open_meteo_archive',
    {
      id: 'open_meteo_archive',
      name: 'Open-Meteo Historical Archive API',
      endpoint: 'https://archive-api.open-meteo.com/v1/archive',
      status: 'untested',
      lastSuccessAt: null,
      lastError: null,
      avgLatencyMs: null,
      requestCount: 0,
      failureCount: 0,
      cacheHits: 0,
      cacheMisses: 0,
    },
  ],
  [
    'open_meteo_geocoding',
    {
      id: 'open_meteo_geocoding',
      name: 'Open-Meteo Geocoding API',
      endpoint: 'https://geocoding-api.open-meteo.com/v1/search',
      status: 'untested',
      lastSuccessAt: null,
      lastError: null,
      avgLatencyMs: null,
      requestCount: 0,
      failureCount: 0,
      cacheHits: 0,
      cacheMisses: 0,
    },
  ],
  [
    'nasa_power',
    {
      id: 'nasa_power',
      name: 'NASA POWER Solar & Climatology API',
      endpoint: 'https://power.larc.nasa.gov/api/temporal/daily/point',
      status: 'untested',
      lastSuccessAt: null,
      lastError: null,
      avgLatencyMs: null,
      requestCount: 0,
      failureCount: 0,
      cacheHits: 0,
      cacheMisses: 0,
    },
  ],
]);

export function getProviderStatuses(): ProviderHealthRecord[] {
  return Array.from(providerRegistry.values());
}

export function getCacheStats() {
  return {
    entries: cache.size,
    ttlSeconds: CACHE_TTL_MS / 1000,
  };
}

function recordProviderSuccess(id: string, latencyMs: number) {
  const rec = providerRegistry.get(id);
  if (!rec) return;
  rec.requestCount += 1;
  rec.status = 'healthy';
  rec.lastSuccessAt = new Date().toISOString();
  rec.lastError = null;
  rec.avgLatencyMs =
    rec.avgLatencyMs === null
      ? Math.round(latencyMs)
      : Math.round(rec.avgLatencyMs * 0.7 + latencyMs * 0.3);
}

function recordProviderFailure(id: string, errMsg: string) {
  const rec = providerRegistry.get(id);
  if (!rec) return;
  rec.requestCount += 1;
  rec.failureCount += 1;
  rec.lastError = errMsg;
  rec.status = rec.lastSuccessAt ? 'degraded' : 'offline';
}

function recordCache(id: string, hit: boolean) {
  const rec = providerRegistry.get(id);
  if (!rec) return;
  if (hit) rec.cacheHits += 1;
  else rec.cacheMisses += 1;
}

function createTimeoutSignal(timeoutMs: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeoutMs);
  }
  if (typeof AbortController !== 'undefined') {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), timeoutMs);
    return ctrl.signal;
  }
  return undefined;
}

async function fetchJsonWithRetry<T>(providerId: string, url: string, cacheKey: string): Promise<{ data: T; fromCache: boolean; cachedAt: string }> {
  const cached = cache.get(cacheKey) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > Date.now()) {
    recordCache(providerId, true);
    return { data: cached.value, fromCache: true, cachedAt: cached.cachedAt };
  }
  recordCache(providerId, false);

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const start = Date.now();
    try {
      const resp = await fetch(url, { signal: createTimeoutSignal(8000) });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
      }
      const data = (await resp.json()) as T;
      const nowIso = new Date().toISOString();
      recordProviderSuccess(providerId, Date.now() - start);
      pruneCacheIfNeeded();
      cache.set(cacheKey, {
        value: data,
        expiresAt: Date.now() + CACHE_TTL_MS,
        cachedAt: nowIso,
      });
      return { data, fromCache: false, cachedAt: nowIso };
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  recordProviderFailure(providerId, msg);
  throw new Error(msg);
}

function toNumOrNull(val: unknown): number | null {
  return typeof val === 'number' && !Number.isNaN(val) ? val : null;
}

export async function searchLocations(query: string): Promise<{ results: GeoLocation[]; source: string }> {
  const trimmed = query.trim().slice(0, 120);
  if (!trimmed) {
    return { results: DEFAULT_CITIES, source: 'Built-in Global Reference Catalog' };
  }

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=8&language=en&format=json`;
    const { data } = await fetchJsonWithRetry<{
      results?: {
        id: number;
        name: string;
        country?: string;
        admin1?: string;
        latitude: number;
        longitude: number;
        elevation?: number;
        timezone?: string;
        population?: number;
      }[];
    }>('open_meteo_geocoding', url, `geo:${trimmed.toLowerCase()}`);

    const mapped: GeoLocation[] = (data.results ?? []).map((r) => ({
      id: String(r.id),
      name: r.name,
      country: r.country || 'Unknown',
      admin1: r.admin1,
      lat: Number(r.latitude.toFixed(4)),
      lon: Number(r.longitude.toFixed(4)),
      elevation: toNumOrNull(r.elevation),
      timezone: r.timezone,
      population: toNumOrNull(r.population),
    }));
    return { results: mapped, source: 'Open-Meteo Geocoding API' };
  } catch {
    const lower = trimmed.toLowerCase();
    const localMatches = DEFAULT_CITIES.filter(
      (c) =>
        c.name.toLowerCase().includes(lower) ||
        c.country.toLowerCase().includes(lower) ||
        (c.admin1?.toLowerCase().includes(lower) ?? false)
    );
    return {
      results: localMatches,
      source: 'Offline Reference Catalog (Geocoding API unreachable)',
    };
  }
}

function buildFallbackBundle(location: GeoLocation, reason: string): EnvironmentBundle {
  const now = new Date();
  const nowIso = now.toISOString();
  const latFactor = Math.cos((location.lat * Math.PI) / 180);
  const baseTemp = Number((12 + latFactor * 16).toFixed(1));
  const baseAqi = Math.round(35 + Math.abs(Math.sin(location.lon * 0.1)) * 75);
  const aqiInfo = classifyUSAqi(baseAqi);

  const current: CurrentWeather = {
    time: nowIso,
    temperatureC: baseTemp,
    apparentTemperatureC: Number((baseTemp + 1.2).toFixed(1)),
    humidityPct: 58,
    windSpeedKmh: 13.4,
    windDirectionDeg: 245,
    windGustsKmh: 21.0,
    pressureHpa: 1014.2,
    precipitationMm: 0,
    cloudCoverPct: 28,
    visibilityMeters: 10000,
    uvIndex: 4.5,
    weatherCode: 2,
    weatherLabel: 'Partly cloudy',
    isDay: true,
    source: 'Degraded Offline Snapshot (Live Weather API unreachable)',
  };

  const hourly: HourlyForecastPoint[] = Array.from({ length: 24 }, (_, idx) => {
    const t = new Date(now.getTime() + idx * 3600_000).toISOString().slice(0, 16);
    const wave = Math.sin(((idx - 6) / 24) * Math.PI * 2) * 3.8;
    return {
      time: t,
      temperatureC: Number((baseTemp + wave).toFixed(1)),
      apparentTemperatureC: Number((baseTemp + wave + 0.8).toFixed(1)),
      humidityPct: Math.round(58 - wave * 2.5),
      precipitationProbPct: 12,
      precipitationMm: 0,
      windSpeedKmh: Number((12 + Math.abs(wave)).toFixed(1)),
      windDirectionDeg: 245,
      pressureHpa: 1014,
      cloudCoverPct: 30,
      weatherCode: 2,
    };
  });

  const daily: DailyForecastPoint[] = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(now.getTime() + idx * 86400_000).toISOString().slice(0, 10);
    return {
      date: d,
      weatherCode: 2,
      weatherLabel: 'Partly cloudy',
      tempMaxC: Number((baseTemp + 4.5).toFixed(1)),
      tempMinC: Number((baseTemp - 4.2).toFixed(1)),
      precipitationSumMm: idx % 3 === 0 ? 2.4 : 0,
      precipitationProbMaxPct: idx % 3 === 0 ? 35 : 10,
      windSpeedMaxKmh: 21.5,
      uvIndexMax: 5.5,
      sunrise: `${d}T06:25`,
      sunset: `${d}T17:55`,
    };
  });

  const airQuality: AirQualityMetrics = {
    time: nowIso,
    usAqi: baseAqi,
    aqiCategory: aqiInfo.category,
    aqiAdvisory: aqiInfo.advisory,
    aqiScale: 'US EPA AQI (0-500)',
    pm25: Number((baseAqi * 0.34).toFixed(1)),
    pm10: Number((baseAqi * 0.56).toFixed(1)),
    no2: 24.0,
    o3: 52.0,
    so2: 7.5,
    co: 410,
    hourly: hourly.map((h) => ({
      time: h.time,
      usAqi: baseAqi,
      pm25: Number((baseAqi * 0.34).toFixed(1)),
      pm10: Number((baseAqi * 0.56).toFixed(1)),
      no2: 24,
      o3: 52,
    })),
    source: 'Degraded Offline Snapshot (Live AQI API unreachable)',
  };

  return {
    location,
    fetchedAt: nowIso,
    dataFreshnessMinutes: 0,
    isFallback: true,
    fallbackReason: reason,
    current,
    hourly,
    daily,
    airQuality,
    risk: computeExplainableRisk({ current, hourly, daily, airQuality, generatedAt: nowIso }),
    sources: {
      weather: current.source,
      airQuality: airQuality.source,
      geocoding: 'Local Coordinate Input',
    },
  };
}

export async function fetchEnvironmentBundle(location: GeoLocation): Promise<EnvironmentBundle> {
  const lat = Number(location.lat.toFixed(4));
  const lon = Number(location.lon.toFixed(4));
  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,surface_pressure,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,uv_index` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=10`;

  const aqUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&current=us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone` +
    `&hourly=pm10,pm2_5,nitrogen_dioxide,ozone,us_aqi&timezone=auto&forecast_days=3`;

  const [weatherRes, aqRes] = await Promise.allSettled([
    fetchJsonWithRetry<any>('open_meteo_forecast', weatherUrl, `wx:${lat}:${lon}`),
    fetchJsonWithRetry<any>('open_meteo_air_quality', aqUrl, `aq:${lat}:${lon}`),
  ]);

  if (weatherRes.status === 'rejected') {
    return buildFallbackBundle(location, `Weather upstream unavailable: ${weatherRes.reason}`);
  }

  const wx = weatherRes.value.data;
  const fetchedAt = new Date().toISOString();
  const cachedAtMs = Date.parse(weatherRes.value.cachedAt);
  const freshnessMin = Math.max(0, Math.round((Date.now() - cachedAtMs) / 60000));

  const wxCurrent = wx.current ?? {};
  const wxHourly = wx.hourly ?? {};
  const wxDaily = wx.daily ?? {};

  const currentIsoHour = String(wxCurrent.time ?? '').slice(0, 13);
  const hourlyTimes: string[] = wxHourly.time ?? [];
  const matchIdx = Math.max(0, hourlyTimes.findIndex((t) => t.startsWith(currentIsoHour)));

  const current: CurrentWeather = {
    time: wxCurrent.time || fetchedAt,
    temperatureC: toNumOrNull(wxCurrent.temperature_2m),
    apparentTemperatureC: toNumOrNull(wxCurrent.apparent_temperature),
    humidityPct: toNumOrNull(wxCurrent.relative_humidity_2m),
    windSpeedKmh: toNumOrNull(wxCurrent.wind_speed_10m),
    windDirectionDeg: toNumOrNull(wxCurrent.wind_direction_10m),
    windGustsKmh: toNumOrNull(wxCurrent.wind_gusts_10m),
    pressureHpa: toNumOrNull(wxCurrent.surface_pressure),
    precipitationMm: toNumOrNull(wxCurrent.precipitation),
    cloudCoverPct: toNumOrNull(wxCurrent.cloud_cover),
    visibilityMeters: toNumOrNull(wxHourly.visibility?.[matchIdx]),
    uvIndex: toNumOrNull(wxHourly.uv_index?.[matchIdx]),
    weatherCode: toNumOrNull(wxCurrent.weather_code),
    weatherLabel: interpretWeatherCode(toNumOrNull(wxCurrent.weather_code)),
    isDay: wxCurrent.is_day === 1 ? true : wxCurrent.is_day === 0 ? false : null,
    source: 'Open-Meteo Weather Forecast API',
  };

  const hourly: HourlyForecastPoint[] = hourlyTimes.slice(0, 72).map((time, idx) => ({
    time,
    temperatureC: toNumOrNull(wxHourly.temperature_2m?.[idx]),
    apparentTemperatureC: toNumOrNull(wxHourly.apparent_temperature?.[idx]),
    humidityPct: toNumOrNull(wxHourly.relative_humidity_2m?.[idx]),
    precipitationProbPct: toNumOrNull(wxHourly.precipitation_probability?.[idx]),
    precipitationMm: toNumOrNull(wxHourly.precipitation?.[idx]),
    windSpeedKmh: toNumOrNull(wxHourly.wind_speed_10m?.[idx]),
    windDirectionDeg: toNumOrNull(wxHourly.wind_direction_10m?.[idx]),
    pressureHpa: toNumOrNull(wxHourly.surface_pressure?.[idx]),
    cloudCoverPct: toNumOrNull(wxHourly.cloud_cover?.[idx]),
    weatherCode: toNumOrNull(wxHourly.weather_code?.[idx]),
  }));

  const dailyTimes: string[] = wxDaily.time ?? [];
  const daily: DailyForecastPoint[] = dailyTimes.map((date, idx) => {
    const code = toNumOrNull(wxDaily.weather_code?.[idx]);
    return {
      date,
      weatherCode: code,
      weatherLabel: interpretWeatherCode(code),
      tempMaxC: toNumOrNull(wxDaily.temperature_2m_max?.[idx]),
      tempMinC: toNumOrNull(wxDaily.temperature_2m_min?.[idx]),
      precipitationSumMm: toNumOrNull(wxDaily.precipitation_sum?.[idx]),
      precipitationProbMaxPct: toNumOrNull(wxDaily.precipitation_probability_max?.[idx]),
      windSpeedMaxKmh: toNumOrNull(wxDaily.wind_speed_10m_max?.[idx]),
      uvIndexMax: toNumOrNull(wxDaily.uv_index_max?.[idx]),
      sunrise: wxDaily.sunrise?.[idx] ?? null,
      sunset: wxDaily.sunset?.[idx] ?? null,
    };
  });

  let airQuality: AirQualityMetrics;
  if (aqRes.status === 'fulfilled') {
    const aq = aqRes.value.data;
    const aqCurr = aq.current ?? {};
    const aqHourly = aq.hourly ?? {};
    const usAqi = toNumOrNull(aqCurr.us_aqi);
    const aqiMeta = classifyUSAqi(usAqi);
    const aqTimes: string[] = aqHourly.time ?? [];
    airQuality = {
      time: aqCurr.time || fetchedAt,
      usAqi,
      aqiCategory: aqiMeta.category,
      aqiAdvisory: aqiMeta.advisory,
      aqiScale: 'US EPA AQI (0-500)',
      pm25: toNumOrNull(aqCurr.pm2_5),
      pm10: toNumOrNull(aqCurr.pm10),
      no2: toNumOrNull(aqCurr.nitrogen_dioxide),
      o3: toNumOrNull(aqCurr.ozone),
      so2: toNumOrNull(aqCurr.sulphur_dioxide),
      co: toNumOrNull(aqCurr.carbon_monoxide),
      hourly: aqTimes.slice(0, 48).map((t, idx) => ({
        time: t,
        usAqi: toNumOrNull(aqHourly.us_aqi?.[idx]),
        pm25: toNumOrNull(aqHourly.pm2_5?.[idx]),
        pm10: toNumOrNull(aqHourly.pm10?.[idx]),
        no2: toNumOrNull(aqHourly.nitrogen_dioxide?.[idx]),
        o3: toNumOrNull(aqHourly.ozone?.[idx]),
      })),
      source: 'Open-Meteo Air Quality API',
    };
  } else {
    airQuality = {
      time: fetchedAt,
      usAqi: null,
      aqiCategory: 'Unavailable',
      aqiAdvisory: 'Air-quality upstream service is currently unreachable.',
      aqiScale: 'US EPA AQI (0-500)',
      pm25: null,
      pm10: null,
      no2: null,
      o3: null,
      so2: null,
      co: null,
      hourly: [],
      source: 'Open-Meteo Air Quality API (Unavailable)',
    };
  }

  const enrichedLocation: GeoLocation = {
    ...location,
    elevation: location.elevation ?? toNumOrNull(wx.elevation),
    timezone: location.timezone ?? wx.timezone,
  };

  return {
    location: enrichedLocation,
    fetchedAt,
    dataFreshnessMinutes: freshnessMin,
    isFallback: false,
    current,
    hourly,
    daily,
    airQuality,
    risk: computeExplainableRisk({ current, hourly, daily, airQuality, generatedAt: fetchedAt }),
    sources: {
      weather: current.source,
      airQuality: airQuality.source,
      geocoding: 'Open-Meteo Geocoding API',
    },
  };
}

export async function fetchHistoricalWeather(
  location: GeoLocation,
  startDate: string,
  endDate: string
): Promise<HistoricalResponse> {
  const lat = Number(location.lat.toFixed(4));
  const lon = Number(location.lon.toFixed(4));
  const url =
    `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}` +
    `&start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}` +
    `&daily=temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&timezone=auto`;

  try {
    const { data } = await fetchJsonWithRetry<any>(
      'open_meteo_archive',
      url,
      `hist:${lat}:${lon}:${startDate}:${endDate}`
    );
    const d = data.daily ?? {};
    const times: string[] = d.time ?? [];
    const days: HistoricalDay[] = times.map((date, idx) => ({
      date,
      tempMeanC: toNumOrNull(d.temperature_2m_mean?.[idx]),
      tempMaxC: toNumOrNull(d.temperature_2m_max?.[idx]),
      tempMinC: toNumOrNull(d.temperature_2m_min?.[idx]),
      precipitationMm: toNumOrNull(d.precipitation_sum?.[idx]),
      windMaxKmh: toNumOrNull(d.wind_speed_10m_max?.[idx]),
    }));

    const validMeans = days.map((x) => x.tempMeanC).filter((v): v is number => v !== null);
    const validMaxs = days.map((x) => x.tempMaxC).filter((v): v is number => v !== null);
    const validMins = days.map((x) => x.tempMinC).filter((v): v is number => v !== null);
    const validPrecip = days.map((x) => x.precipitationMm).filter((v): v is number => v !== null);

    return {
      location,
      startDate,
      endDate,
      fetchedAt: new Date().toISOString(),
      isFallback: false,
      source: 'Open-Meteo Historical Weather Archive (ERA5 Reanalysis)',
      temporalNote:
        days.length < 365
          ? `Short-to-medium historical weather series (${days.length} days). Not a 30-year climatological normal.`
          : `Multi-year historical weather archive (${days.length} days).`,
      days,
      summary: {
        meanTempC: validMeans.length ? Number((validMeans.reduce((a, b) => a + b, 0) / validMeans.length).toFixed(2)) : null,
        maxTempC: validMaxs.length ? Number(Math.max(...validMaxs).toFixed(1)) : null,
        minTempC: validMins.length ? Number(Math.min(...validMins).toFixed(1)) : null,
        totalPrecipMm: validPrecip.length ? Number(validPrecip.reduce((a, b) => a + b, 0).toFixed(1)) : null,
        rainyDays: validPrecip.filter((p) => p >= 1.0).length,
        observationCount: days.length,
      },
    };
  } catch (err) {
    return {
      location,
      startDate,
      endDate,
      fetchedAt: new Date().toISOString(),
      isFallback: true,
      fallbackReason: err instanceof Error ? err.message : String(err),
      source: 'Historical Archive Unavailable',
      temporalNote: 'Upstream Open-Meteo Archive API could not be reached.',
      days: [],
      summary: {
        meanTempC: null,
        maxTempC: null,
        minTempC: null,
        totalPrecipMm: null,
        rainyDays: 0,
        observationCount: 0,
      },
    };
  }
}

export async function runMLAnalysis(location: GeoLocation, windowDays = 60): Promise<MLAnalysisResponse> {
  const end = new Date(Date.now() - 2 * 86400_000);
  const start = new Date(end.getTime() - windowDays * 86400_000);
  const startDate = start.toISOString().slice(0, 10);
  const endDate = end.toISOString().slice(0, 10);

  const [hist, bundle] = await Promise.all([
    fetchHistoricalWeather(location, startDate, endDate),
    fetchEnvironmentBundle(location),
  ]);

  const tempSeries = hist.days.map((d) => ({ date: d.date, value: d.tempMeanC }));
  const anomalies = detectRollingAnomalies(tempSeries, 7, 1.8);
  const trend = fitLinearTrendOLS(tempSeries);

  const correlations = [
    pearsonCorrelation(
      hist.days.map((d) => d.windMaxKmh),
      hist.days.map((d) => d.tempMeanC),
      'Daily Max Wind (km/h)',
      'Mean Temperature (°C)'
    ),
    pearsonCorrelation(
      hist.days.map((d) => d.precipitationMm),
      hist.days.map((d) => d.tempMeanC),
      'Precipitation (mm)',
      'Mean Temperature (°C)'
    ),
    pearsonCorrelation(
      bundle.hourly.map((h) => h.windSpeedKmh),
      bundle.airQuality.hourly.map((a) => a.pm25),
      'Hourly Wind Speed (km/h)',
      'Hourly PM2.5 (µg/m³)'
    ),
    pearsonCorrelation(
      bundle.hourly.map((h) => h.humidityPct),
      bundle.airQuality.hourly.map((a) => a.o3),
      'Relative Humidity (%)',
      'Hourly Ozone O₃ (µg/m³)'
    ),
  ];

  let forecastEval = null;
  if (hist.days.length >= 14) {
    const train = hist.days.slice(0, -7);
    const holdout = hist.days.slice(-7);
    const trainTrend = fitLinearTrendOLS(train.map((d) => ({ date: d.date, value: d.tempMeanC })));
    if (trainTrend) {
      const pairs = holdout.map((d, idx) => ({
        label: d.date,
        forecast: trainTrend.intercept + trainTrend.slopePerDay * (train.length + idx),
        observed: d.tempMeanC,
      }));
      forecastEval = evaluateForecastAccuracy(pairs);
    }
  }

  return {
    location,
    generatedAt: new Date().toISOString(),
    windowDays,
    modelVersions: {
      anomaly: 'rolling-zscore-v1.2 (w=7, |z|>=1.8)',
      trend: 'ols-linear-regression-v1.0',
      correlation: 'pearson-r-v1.1',
      forecastEval: 'holdout-7d-ols-eval-v1.0',
    },
    anomalies,
    trend,
    correlations,
    forecastEval,
    limitations: [
      'Rolling z-score anomalies flag local statistical deviations relative to a 7-day trailing baseline; seasonal transitions naturally increase variance.',
      'OLS linear regression captures monotonic drift over the selected window and should not be extrapolated into long-term climate projections.',
      'Pearson correlation measures linear co-variation only and never proves physical causation.',
      'Holdout forecast evaluation compares a simple linear trend baseline against ERA5 reanalysis observations over the trailing 7 days.',
    ],
  };
}

export async function fetchNasaPowerCrossValidation(
  location: GeoLocation
): Promise<DatasetValidationResponse> {
  const lat = Number(location.lat.toFixed(4));
  const lon = Number(location.lon.toFixed(4));
  const end = new Date(Date.now() - 5 * 86400_000);
  const start = new Date(end.getTime() - 10 * 86400_000);
  const fmtCompact = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
  const startIso = start.toISOString().slice(0, 10);
  const endIso = end.toISOString().slice(0, 10);

  const nasaUrl =
    `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=ALLSKY_SFC_SW_DWN,T2M` +
    `&community=RE&longitude=${lon}&latitude=${lat}&start=${fmtCompact(start)}&end=${fmtCompact(end)}&format=JSON`;

  const [nasaRes, histRes] = await Promise.allSettled([
    fetchJsonWithRetry<any>('nasa_power', nasaUrl, `nasa:${lat}:${lon}:${startIso}:${endIso}`),
    fetchHistoricalWeather(location, startIso, endIso),
  ]);

  const openMeteoMean = histRes.status === 'fulfilled' ? histRes.value.summary.meanTempC : null;

  if (nasaRes.status === 'rejected') {
    return {
      location,
      generatedAt: new Date().toISOString(),
      nasaPower: {
        status: 'unavailable',
        source: 'NASA POWER Solar & Climatology API',
        period: `${startIso} to ${endIso}`,
        meanSolarIrradianceKwhM2: null,
        meanTemp2mC: null,
        sampleCount: 0,
        note: 'NASA POWER satellite daily feed is currently unreachable; Open-Meteo ERA5 remains available.',
        error: nasaRes.reason instanceof Error ? nasaRes.reason.message : String(nasaRes.reason),
      },
      openMeteoComparison: {
        recentMeanTempC: openMeteoMean,
        tempDeltaC: null,
      },
    };
  }

  const paramsObj = nasaRes.value.data?.properties?.parameter ?? {};
  const swObj = (paramsObj.ALLSKY_SFC_SW_DWN ?? {}) as Record<string, number>;
  const t2mObj = (paramsObj.T2M ?? {}) as Record<string, number>;

  const validSw = Object.values(swObj).filter((v) => typeof v === 'number' && Number.isFinite(v) && v > -900);
  const validT2m = Object.values(t2mObj).filter((v) => typeof v === 'number' && Number.isFinite(v) && v > -900);

  const meanSw = validSw.length ? Number((validSw.reduce((a, b) => a + b, 0) / validSw.length).toFixed(2)) : null;
  const meanT2m = validT2m.length ? Number((validT2m.reduce((a, b) => a + b, 0) / validT2m.length).toFixed(2)) : null;
  const tempDeltaC =
    meanT2m !== null && openMeteoMean !== null ? Number((meanT2m - openMeteoMean).toFixed(2)) : null;

  return {
    location,
    generatedAt: new Date().toISOString(),
    nasaPower: {
      status: validSw.length > 0 || validT2m.length > 0 ? 'available' : 'unavailable',
      source: 'NASA POWER Daily Agroclimatology / Satellite Surface Irradiance (MERRA-2 / CERES)',
      period: `${startIso} to ${endIso}`,
      meanSolarIrradianceKwhM2: meanSw,
      meanTemp2mC: meanT2m,
      sampleCount: Math.max(validSw.length, validT2m.length),
      note: 'Cross-check compares NASA MERRA-2/CERES satellite estimates against Open-Meteo ERA5 daily reanalysis.',
    },
    openMeteoComparison: {
      recentMeanTempC: openMeteoMean,
      tempDeltaC,
    },
  };
}
