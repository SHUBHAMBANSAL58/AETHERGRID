import type { EnvironmentBundle, HistoricalResponse, ModuleId } from '../types/aethergrid';

export type CsvReportType =
  | 'weather'
  | 'air_quality'
  | 'comparison'
  | 'risk'
  | 'historical'
  | 'full_bundle';

export interface CurrentViewExportScope {
  reportType: CsvReportType;
  label: string;
  description: string;
}

export function resolveExportScopeForModule(
  moduleId: ModuleId,
  hasHistory = false,
  comparisonCount = 0
): CurrentViewExportScope {
  switch (moduleId) {
    case 'weather':
      return {
        reportType: 'weather',
        label: 'Surface Weather',
        description: 'Current observation, 48h hourly series, and daily outlook',
      };
    case 'air-quality':
      return {
        reportType: 'air_quality',
        label: 'Air Quality & Pollutants',
        description: 'US EPA AQI, PM2.5/PM10/NO₂/O₃/SO₂/CO & 36h hourly trajectory',
      };
    case 'risk-center':
      return {
        reportType: 'risk',
        label: 'Risk Analysis',
        description: '5-dimension hazard scores, methods, and uncertainty notes',
      };
    case 'city-intelligence':
      if (comparisonCount > 0) {
        return {
          reportType: 'comparison',
          label: 'City Comparison',
          description: `Multi-station telemetry comparison (${comparisonCount} cities)`,
        };
      }
      break;
    case 'climate-history':
      if (hasHistory) {
        return {
          reportType: 'historical',
          label: 'Historical Archive',
          description: 'ERA5 daily reanalysis window and period climate summary',
        };
      }
      break;
    default:
      break;
  }
  return {
    reportType: 'full_bundle',
    label: 'Full Telemetry Bundle',
    description: 'Current conditions, risk breakdown, 48h hourly, daily & loaded history',
  };
}

export function buildReportFilename(
  locationName: string,
  reportType: CsvReportType,
  ext: 'csv' | 'json',
  history?: HistoricalResponse | null
): string {
  const safeLoc = locationName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'station';
  if (reportType === 'historical' && history) {
    return `${safeLoc}_historical_${history.startDate}_${history.endDate}.${ext}`;
  }
  const suffix = reportType === 'full_bundle' ? 'telemetry_bundle' : reportType;
  return `${safeLoc}_${suffix}.${ext}`;
}

export function triggerFileDownload(filename: string, mimeType: string, content: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function escapeCsvCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const raw = String(val);
  const isNumeric = typeof val === 'number' || (raw.trim() !== '' && !Number.isNaN(Number(raw)));
  const str = !isNumeric && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildHistoricalCsv(history: HistoricalResponse): string {
  const lines: string[] = [];
  lines.push('# AETHERGRID Historical Environmental Telemetry Bundle');
  lines.push(`# Location,${escapeCsvCell(`${history.location.name}, ${history.location.country}`)}`);
  lines.push(`# Coordinates,${history.location.lat},${history.location.lon}`);
  lines.push(`# Window,${escapeCsvCell(history.startDate)},${escapeCsvCell(history.endDate)}`);
  lines.push(`# Source,${escapeCsvCell(history.source)}`);
  lines.push(`# Generated At,${escapeCsvCell(history.fetchedAt)}`);
  lines.push('');
  lines.push('PeriodMean_C,PeriodMax_C,PeriodMin_C,TotalPrecip_mm,RainyDays,ObservationCount');
  lines.push(
    [
      history.summary.meanTempC,
      history.summary.maxTempC,
      history.summary.minTempC,
      history.summary.totalPrecipMm,
      history.summary.rainyDays,
      history.summary.observationCount,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push('');
  lines.push('Date,TempMean_C,TempMax_C,TempMin_C,Precip_mm,WindMax_kmh');
  for (const d of history.days) {
    lines.push(
      [d.date, d.tempMeanC, d.tempMaxC, d.tempMinC, d.precipitationMm, d.windMaxKmh]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function buildTelemetryBundleCsv(
  bundle: EnvironmentBundle,
  history?: HistoricalResponse | null
): string {
  const lines: string[] = [];
  lines.push('# AETHERGRID Environmental Telemetry Bundle');
  lines.push(`# Location,${escapeCsvCell(`${bundle.location.name}, ${bundle.location.country}`)}`);
  lines.push(`# Coordinates,${bundle.location.lat},${bundle.location.lon}`);
  lines.push(`# Fetched At,${escapeCsvCell(bundle.fetchedAt)}`);
  lines.push(
    `# Sources,${escapeCsvCell(`${bundle.sources.weather} | ${bundle.sources.airQuality}`)}`
  );
  lines.push('');

  // Section 1: Current Surface Observation + AQI + Composite Risk
  lines.push('# [CURRENT OBSERVATION]');
  lines.push(
    'ObservedTime_ISO,Condition,Temp_C,ApparentTemp_C,Humidity_pct,WindSpeed_kmh,WindDir_deg,WindGusts_kmh,Pressure_hPa,Precip_mm,CloudCover_pct,Visibility_m,UV_Index,US_EPA_AQI,AQI_Category,PM2.5_ugm3,PM10_ugm3,NO2_ugm3,O3_ugm3,SO2_ugm3,CO_ugm3,RiskScore_0_100,RiskLevel'
  );
  lines.push(
    [
      bundle.current.time,
      bundle.current.weatherLabel,
      bundle.current.temperatureC,
      bundle.current.apparentTemperatureC,
      bundle.current.humidityPct,
      bundle.current.windSpeedKmh,
      bundle.current.windDirectionDeg,
      bundle.current.windGustsKmh,
      bundle.current.pressureHpa,
      bundle.current.precipitationMm,
      bundle.current.cloudCoverPct,
      bundle.current.visibilityMeters,
      bundle.current.uvIndex,
      bundle.airQuality.usAqi,
      bundle.airQuality.aqiCategory,
      bundle.airQuality.pm25,
      bundle.airQuality.pm10,
      bundle.airQuality.no2,
      bundle.airQuality.o3,
      bundle.airQuality.so2,
      bundle.airQuality.co,
      bundle.risk.overallScore,
      bundle.risk.overallLevel,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push('');

  // Section 1b: Explainable Multi-Hazard Risk Breakdown
  lines.push('# [RISK ANALYSIS]');
  lines.push('Dimension,Score_0_100,Level,Method,Uncertainty,Source');
  for (const dim of bundle.risk.dimensions) {
    lines.push(
      [dim.label, dim.score, dim.level, dim.method, dim.uncertainty, dim.source]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  lines.push('');

  // Section 2: Paired Hourly Meteorology + Air Quality Telemetry (48h)
  lines.push('# [HOURLY TELEMETRY]');
  lines.push(
    'Time_ISO,Temp_C,ApparentTemp_C,Humidity_pct,PrecipProb_pct,Precip_mm,WindSpeed_kmh,WindDir_deg,Pressure_hPa,CloudCover_pct,US_EPA_AQI,PM2.5_ugm3,PM10_ugm3,NO2_ugm3,O3_ugm3'
  );
  const aqByTime = new Map(bundle.airQuality.hourly.map((aq) => [aq.time, aq]));
  for (let i = 0; i < bundle.hourly.length; i++) {
    const h = bundle.hourly[i];
    const aq = aqByTime.get(h.time) ?? bundle.airQuality.hourly[i];
    lines.push(
      [
        h.time,
        h.temperatureC,
        h.apparentTemperatureC,
        h.humidityPct,
        h.precipitationProbPct,
        h.precipitationMm,
        h.windSpeedKmh,
        h.windDirectionDeg,
        h.pressureHpa,
        h.cloudCoverPct,
        aq?.usAqi ?? null,
        aq?.pm25 ?? null,
        aq?.pm10 ?? null,
        aq?.no2 ?? null,
        aq?.o3 ?? null,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  lines.push('');

  // Section 3: Daily Synoptic Outlook
  lines.push('# [DAILY OUTLOOK]');
  lines.push(
    'Date,Condition,TempMax_C,TempMin_C,PrecipSum_mm,PrecipProbMax_pct,WindMax_kmh,UV_Max'
  );
  for (const d of bundle.daily) {
    lines.push(
      [
        d.date,
        d.weatherLabel,
        d.tempMaxC,
        d.tempMinC,
        d.precipitationSumMm,
        d.precipitationProbMaxPct,
        d.windSpeedMaxKmh,
        d.uvIndexMax,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  // Section 4: Historical Climate Archive (if loaded)
  if (history && history.days.length > 0) {
    lines.push('');
    lines.push(`# [HISTORICAL ARCHIVE ${history.startDate}..${history.endDate}]`);
    lines.push(`# Historical Source,${escapeCsvCell(history.source)}`);
    lines.push('Date,TempMean_C,TempMax_C,TempMin_C,Precip_mm,WindMax_kmh');
    for (const d of history.days) {
      lines.push(
        [d.date, d.tempMeanC, d.tempMaxC, d.tempMinC, d.precipitationMm, d.windMaxKmh]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return lines.join('\n');
}

export function buildCsvReport(
  reportType: CsvReportType,
  bundle: EnvironmentBundle,
  history?: HistoricalResponse | null,
  comparison?: EnvironmentBundle[]
): string {
  if (reportType === 'full_bundle') {
    return buildTelemetryBundleCsv(bundle, history);
  }

  const lines: string[] = [];
  lines.push('# AETHERGRID Environmental Intelligence Report');
  lines.push(`# Report Type,${escapeCsvCell(reportType)}`);
  lines.push(`# Location,${escapeCsvCell(`${bundle.location.name}, ${bundle.location.country}`)}`);
  lines.push(`# Coordinates,${bundle.location.lat},${bundle.location.lon}`);
  lines.push(`# Generated At,${bundle.fetchedAt}`);
  lines.push(`# Sources,${escapeCsvCell(`${bundle.sources.weather} | ${bundle.sources.airQuality}`)}`);
  lines.push('');

  if (reportType === 'weather') {
    lines.push('# [CURRENT WEATHER OBSERVATION]');
    lines.push(
      'ObservedTime_ISO,Condition,Temp_C,ApparentTemp_C,Humidity_pct,WindSpeed_kmh,WindDir_deg,WindGusts_kmh,Pressure_hPa,Precip_mm'
    );
    lines.push(
      [
        bundle.current.time,
        bundle.current.weatherLabel,
        bundle.current.temperatureC,
        bundle.current.apparentTemperatureC,
        bundle.current.humidityPct,
        bundle.current.windSpeedKmh,
        bundle.current.windDirectionDeg,
        bundle.current.windGustsKmh,
        bundle.current.pressureHpa,
        bundle.current.precipitationMm,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    lines.push('');
    lines.push('# [HOURLY WEATHER TELEMETRY]');
    lines.push(
      'Time_ISO,Temp_C,ApparentTemp_C,Humidity_pct,PrecipProb_pct,Precip_mm,WindSpeed_kmh,WindDir_deg,Pressure_hPa'
    );
    for (const h of bundle.hourly) {
      lines.push(
        [
          h.time,
          h.temperatureC,
          h.apparentTemperatureC,
          h.humidityPct,
          h.precipitationProbPct,
          h.precipitationMm,
          h.windSpeedKmh,
          h.windDirectionDeg,
          h.pressureHpa,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
    lines.push('');
    lines.push('# [DAILY FORECAST]');
    lines.push('Date,Condition,TempMax_C,TempMin_C,PrecipSum_mm,PrecipProbMax_pct,WindMax_kmh,UV_Max');
    for (const d of bundle.daily) {
      lines.push(
        [
          d.date,
          d.weatherLabel,
          d.tempMaxC,
          d.tempMinC,
          d.precipitationSumMm,
          d.precipitationProbMaxPct,
          d.windSpeedMaxKmh,
          d.uvIndexMax,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  } else if (reportType === 'air_quality') {
    lines.push('# [CURRENT AIR QUALITY OBSERVATION]');
    lines.push('ObservedTime_ISO,US_EPA_AQI,Category,PM2.5_ugm3,PM10_ugm3,NO2_ugm3,O3_ugm3,SO2_ugm3,CO_ugm3');
    lines.push(
      [
        bundle.airQuality.time,
        bundle.airQuality.usAqi,
        bundle.airQuality.aqiCategory,
        bundle.airQuality.pm25,
        bundle.airQuality.pm10,
        bundle.airQuality.no2,
        bundle.airQuality.o3,
        bundle.airQuality.so2,
        bundle.airQuality.co,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    lines.push('');
    lines.push('# [HOURLY AIR QUALITY SERIES]');
    lines.push('Time_ISO,US_EPA_AQI,PM2.5_ugm3,PM10_ugm3,NO2_ugm3,O3_ugm3');
    for (const h of bundle.airQuality.hourly) {
      lines.push([h.time, h.usAqi, h.pm25, h.pm10, h.no2, h.o3].map(escapeCsvCell).join(','));
    }
  } else if (reportType === 'risk') {
    lines.push('Dimension,Score_0_100,Level,Method,Uncertainty,Source');
    for (const dim of bundle.risk.dimensions) {
      lines.push(
        [dim.label, dim.score, dim.level, dim.method, dim.uncertainty, dim.source]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  } else if (reportType === 'comparison') {
    lines.push('City,Country,Temp_C,Humidity_pct,Wind_kmh,US_AQI,PM2.5_ugm3,RiskScore');
    for (const b of comparison && comparison.length ? comparison : [bundle]) {
      lines.push(
        [
          b.location.name,
          b.location.country,
          b.current.temperatureC,
          b.current.humidityPct,
          b.current.windSpeedKmh,
          b.airQuality.usAqi,
          b.airQuality.pm25,
          b.risk.overallScore,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  } else if (reportType === 'historical') {
    if (history) {
      return buildHistoricalCsv(history);
    }
    lines.push('Date,TempMean_C,TempMax_C,TempMin_C,Precip_mm,WindMax_kmh');
  }

  return lines.join('\n');
}

export function buildJsonReport(
  reportType: CsvReportType,
  bundle: EnvironmentBundle,
  history?: HistoricalResponse | null,
  comparison?: EnvironmentBundle[]
) {
  return JSON.stringify(
    {
      platform: 'AETHERGRID',
      reportType,
      generatedAt: new Date().toISOString(),
      location: bundle.location,
      sources: bundle.sources,
      methodology:
        reportType === 'risk'
          ? bundle.risk.methodologySummary
          : 'Normalized telemetry retrieved from Open-Meteo APIs with missing values preserved as null.',
      limitations: [
        'Gridded weather and air-quality estimates may differ from hyper-local reference stations.',
        bundle.risk.disclaimer,
      ],
      data:
        reportType === 'full_bundle'
          ? {
              current: bundle.current,
              airQuality: bundle.airQuality,
              hourly: bundle.hourly,
              daily: bundle.daily,
              risk: bundle.risk,
              historical: history ?? null,
            }
          : reportType === 'weather'
            ? { current: bundle.current, daily: bundle.daily, hourly: bundle.hourly }
            : reportType === 'air_quality'
              ? bundle.airQuality
              : reportType === 'risk'
                ? bundle.risk
                : reportType === 'comparison'
                  ? comparison ?? [bundle]
                  : history ?? { note: 'No historical window loaded' },
    },
    null,
    2
  );
}
