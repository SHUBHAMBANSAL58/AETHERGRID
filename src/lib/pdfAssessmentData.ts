import type {
  EnvironmentBundle,
  HistoricalResponse,
  TempUnit,
  WindUnit,
} from '../types/aethergrid';
import {
  convertTemperature,
  convertWindSpeed,
  windUnitLabel,
} from './analytics';

export type ExecutiveReportType =
  | 'full_bundle'
  | 'weather'
  | 'air_quality'
  | 'comparison'
  | 'risk'
  | 'historical';

export interface PdfReportSections {
  kpis: boolean;
  synthesis: boolean;
  outlookChart: boolean;
  riskChart: boolean;
  pollutantChart: boolean;
  findings: boolean;
  dataTable: boolean;
  provenance: boolean;
}

export interface PdfExportOptions {
  reportType: ExecutiveReportType;
  orientation: 'portrait' | 'landscape';
  tempUnit: TempUnit;
  windUnit: WindUnit;
  includeSections: PdfReportSections;
  operatorNotes?: string;
  customTitle?: string;
}

export const DEFAULT_PDF_SECTIONS: PdfReportSections = {
  kpis: true,
  synthesis: true,
  outlookChart: true,
  riskChart: true,
  pollutantChart: true,
  findings: true,
  dataTable: true,
  provenance: true,
};

export function createDefaultPdfExportOptions(
  reportType: ExecutiveReportType = 'full_bundle',
  tempUnit: TempUnit = 'C',
  windUnit: WindUnit = 'kmh'
): PdfExportOptions {
  return {
    reportType,
    orientation: 'portrait',
    tempUnit,
    windUnit,
    includeSections: { ...DEFAULT_PDF_SECTIONS },
    operatorNotes: '',
    customTitle: '',
  };
}

export interface ExecutiveKpi {
  label: string;
  value: string;
  sublabel: string;
}

export interface OutlookSeriesPoint {
  label: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  precipMm: number | null;
}

export interface PollutantBarPoint {
  label: string;
  value: number | null;
  unit: string;
  color: string;
}

export interface RiskBarPoint {
  label: string;
  score: number | null;
  level: string;
  color: string;
}

export interface ExecutiveTableSpec {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface ExecutiveAssessmentModel {
  title: string;
  subtitle: string;
  reportType: ExecutiveReportType;
  tempUnit: TempUnit;
  windUnit: WindUnit;
  generatedIso: string;
  locationLabel: string;
  coordsLabel: string;
  overallRiskScore: number | null;
  overallRiskLevel: string;
  kpis: ExecutiveKpi[];
  narrative: string;
  operatorNotes: string;
  findings: string[];
  outlookSeries: OutlookSeriesPoint[];
  riskBars: RiskBarPoint[];
  pollutantBars: PollutantBarPoint[];
  comparisonRows: {
    name: string;
    tempC: number | null;
    usAqi: number | null;
    riskScore: number | null;
  }[];
  table: ExecutiveTableSpec;
  sourcesLine: string;
  methodologyNote: string;
  disclaimerNote: string;
}

const REPORT_TITLES: Record<ExecutiveReportType, string> = {
  full_bundle: 'Executive Environmental Telemetry Bundle & Risk Dossier',
  weather: 'Executive Meteorological & Surface Outlook Assessment',
  air_quality: 'Executive Air Quality & Particulate Exposure Assessment',
  risk: 'Executive Multi-Hazard Environmental Risk Assessment',
  comparison: 'Executive Multi-Station Environmental Benchmark',
  historical: 'Executive Historical Climate & Anomaly Assessment',
};

function fmtNum(v: number | null | undefined, digits = 1, unit = ''): string {
  if (v === null || v === undefined || Number.isNaN(v)) return 'Unavailable';
  return `${v.toFixed(digits)}${unit ? ` ${unit}` : ''}`;
}

function fmtTempValue(tempC: number | null | undefined, unit: TempUnit, includeUnit = true): string {
  if (tempC === null || tempC === undefined || Number.isNaN(tempC)) {
    return includeUnit ? 'Unavailable' : '—';
  }
  const val = convertTemperature(tempC, unit);
  return includeUnit ? `${val.toFixed(1)} ${unit}` : val.toFixed(1);
}

function fmtWindValue(kmh: number | null | undefined, unit: WindUnit, includeUnit = true): string {
  if (kmh === null || kmh === undefined || Number.isNaN(kmh)) {
    return includeUnit ? 'Unavailable' : '—';
  }
  const val = convertWindSpeed(kmh, unit);
  return includeUnit ? `${val.toFixed(1)} ${windUnitLabel(unit)}` : val.toFixed(1);
}

export function sanitizeOperatorNotes(notes: string | undefined): string {
  if (!notes) return '';
  return notes
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 1200);
}

export function countActivePdfSections(sections: PdfReportSections): number {
  return Object.values(sections).filter(Boolean).length;
}

export function buildExecutiveAssessmentModel(
  reportType: ExecutiveReportType,
  bundle: EnvironmentBundle,
  history?: HistoricalResponse | null,
  comparisonBundles?: EnvironmentBundle[],
  options?: Partial<Pick<PdfExportOptions, 'tempUnit' | 'windUnit' | 'operatorNotes' | 'customTitle'>>
): ExecutiveAssessmentModel {
  const tempUnit: TempUnit = options?.tempUnit ?? 'C';
  const windUnit: WindUnit = options?.windUnit ?? 'kmh';
  const operatorNotes = sanitizeOperatorNotes(options?.operatorNotes);
  const customTitle = options?.customTitle?.trim();

  const locationLabel = `${bundle.location.name}, ${bundle.location.country}`;
  const coordsLabel = `${bundle.location.lat.toFixed(3)} deg, ${bundle.location.lon.toFixed(3)} deg`;

  const kpis: ExecutiveKpi[] = [
    {
      label: 'Surface Temperature',
      value: fmtTempValue(bundle.current.temperatureC, tempUnit, true),
      sublabel: `Feels like ${fmtTempValue(bundle.current.apparentTemperatureC, tempUnit, true)}`,
    },
    {
      label: 'US EPA AQI',
      value: bundle.airQuality.usAqi !== null ? String(bundle.airQuality.usAqi) : 'Unavailable',
      sublabel: bundle.airQuality.aqiCategory,
    },
    {
      label: 'Wind & Pressure',
      value: fmtWindValue(bundle.current.windSpeedKmh, windUnit, true),
      sublabel: `Pressure ${fmtNum(bundle.current.pressureHpa, 0, 'hPa')}`,
    },
    {
      label: 'Composite Risk',
      value: bundle.risk.overallScore !== null ? `${bundle.risk.overallScore}/100` : 'Unavailable',
      sublabel: `${bundle.risk.overallLevel} Tier`,
    },
  ];

  // Primary 7-day daily outlook (falling back to historical days if daily missing)
  const outlookSeries: OutlookSeriesPoint[] =
    reportType === 'historical' && history && history.days.length > 0
      ? history.days.slice(-14).map((d) => ({
          label: d.date.slice(5),
          tempMaxC: d.tempMaxC,
          tempMinC: d.tempMinC,
          precipMm: d.precipitationMm,
        }))
      : bundle.daily.slice(0, 7).map((d) => ({
          label: d.date.slice(5),
          tempMaxC: d.tempMaxC,
          tempMinC: d.tempMinC,
          precipMm: d.precipitationSumMm,
        }));

  const levelColor = (level: string) => {
    if (level === 'High') return '#e11d48';
    if (level === 'Elevated') return '#ea580c';
    if (level === 'Moderate') return '#d97706';
    if (level === 'Low') return '#059669';
    return '#64748b';
  };

  const riskBars: RiskBarPoint[] = bundle.risk.dimensions.map((d) => ({
    label: d.label,
    score: d.score,
    level: d.level,
    color: levelColor(d.level),
  }));

  const pollutantBars: PollutantBarPoint[] = [
    { label: 'US AQI', value: bundle.airQuality.usAqi, unit: 'idx', color: '#0891b2' },
    { label: 'PM2.5', value: bundle.airQuality.pm25, unit: 'ug/m3', color: '#d97706' },
    { label: 'PM10', value: bundle.airQuality.pm10, unit: 'ug/m3', color: '#ea580c' },
    { label: 'NO2', value: bundle.airQuality.no2, unit: 'ug/m3', color: '#6d28d9' },
    { label: 'O3', value: bundle.airQuality.o3, unit: 'ug/m3', color: '#0d9488' },
  ];

  const stations =
    comparisonBundles && comparisonBundles.length > 0 ? comparisonBundles : [bundle];
  const comparisonRows = stations.slice(0, 6).map((b) => ({
    name: b.location.name,
    tempC: b.current.temperatureC,
    usAqi: b.airQuality.usAqi,
    riskScore: b.risk.overallScore,
  }));

  // Findings derived exclusively from present metrics
  const findings: string[] = [];
  if (bundle.current.temperatureC !== null) {
    findings.push(
      `Current surface air temperature at ${bundle.location.name} stands at ${fmtTempValue(bundle.current.temperatureC, tempUnit, true)} (${bundle.current.weatherLabel}) with ${fmtNum(bundle.current.humidityPct, 0, '%')} relative humidity.`
    );
  }
  if (bundle.airQuality.usAqi !== null) {
    findings.push(
      `Atmospheric particulate profile records US EPA AQI ${bundle.airQuality.usAqi} (${bundle.airQuality.aqiCategory}) with PM2.5 at ${fmtNum(bundle.airQuality.pm25, 1, 'ug/m3')} and Ozone (O3) at ${fmtNum(bundle.airQuality.o3, 1, 'ug/m3')}.`
    );
  }
  const topRisk = [...bundle.risk.dimensions]
    .filter((d) => d.score !== null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  if (topRisk) {
    findings.push(
      `Primary hazard driver is ${topRisk.label} (${topRisk.score}/100, ${topRisk.level} tier); composite station index is ${bundle.risk.overallScore ?? 'Unavailable'}/100.`
    );
  }
  if (reportType === 'historical' && history && history.summary.observationCount > 0) {
    findings.push(
      `Historical archive (${history.startDate} to ${history.endDate}, n=${history.summary.observationCount} days) observed mean ${fmtTempValue(history.summary.meanTempC, tempUnit, true)} and ${fmtNum(history.summary.totalPrecipMm, 1, 'mm')} cumulative precipitation across ${history.summary.rainyDays} rainy days.`
    );
  }
  if (reportType === 'comparison' && comparisonRows.length > 1) {
    const warmest = [...comparisonRows]
      .filter((r) => r.tempC !== null)
      .sort((a, b) => (b.tempC ?? -999) - (a.tempC ?? -999))[0];
    const highestAqi = [...comparisonRows]
      .filter((r) => r.usAqi !== null)
      .sort((a, b) => (b.usAqi ?? -1) - (a.usAqi ?? -1))[0];
    if (warmest && highestAqi) {
      findings.push(
        `Cross-station comparison (${comparisonRows.length} hubs): warmest station is ${warmest.name} (${fmtTempValue(warmest.tempC, tempUnit, true)}); peak particulate load is ${highestAqi.name} (US AQI ${highestAqi.usAqi}).`
      );
    }
  }
  if (findings.length === 0) {
    findings.push(
      'Telemetry synchronization is partial; unavailable metrics remain uninterpolated to preserve analytical integrity.'
    );
  }

  const narrative = findings.join(' ');
  const wLabel = windUnitLabel(windUnit);

  // Formatted table tailored to the selected report type
  let table: ExecutiveTableSpec;
  if (reportType === 'air_quality') {
    table = {
      title: 'Recent Hourly Air Quality & Trace Pollutant Readings',
      headers: ['Timestamp', 'US AQI', 'PM2.5 (ug/m3)', 'PM10 (ug/m3)', 'NO2 (ug/m3)', 'O3 (ug/m3)'],
      rows: bundle.airQuality.hourly.slice(0, 10).map((h) => [
        h.time.replace('T', ' '),
        h.usAqi !== null ? String(h.usAqi) : '—',
        h.pm25 !== null ? h.pm25.toFixed(1) : '—',
        h.pm10 !== null ? h.pm10.toFixed(1) : '—',
        h.no2 !== null ? h.no2.toFixed(1) : '—',
        h.o3 !== null ? h.o3.toFixed(1) : '—',
      ]),
    };
  } else if (reportType === 'risk') {
    table = {
      title: 'Explainable Multi-Dimension Risk Matrix',
      headers: ['Dimension', 'Score (/100)', 'Tier', 'Uncertainty', 'Primary Source'],
      rows: bundle.risk.dimensions.map((d) => [
        d.label,
        d.score !== null ? String(d.score) : '—',
        d.level,
        d.uncertainty,
        d.source,
      ]),
    };
  } else if (reportType === 'comparison') {
    table = {
      title: 'Multi-Station Telemetry & Risk Benchmark',
      headers: ['Station', `Temp (${tempUnit})`, 'Humidity (%)', `Wind (${wLabel})`, 'US AQI', 'Risk (/100)'],
      rows: stations.slice(0, 10).map((b) => [
        `${b.location.name}, ${b.location.country}`,
        fmtTempValue(b.current.temperatureC, tempUnit, false),
        b.current.humidityPct !== null ? b.current.humidityPct.toFixed(0) : '—',
        fmtWindValue(b.current.windSpeedKmh, windUnit, false),
        b.airQuality.usAqi !== null ? String(b.airQuality.usAqi) : '—',
        b.risk.overallScore !== null ? String(b.risk.overallScore) : '—',
      ]),
    };
  } else if (reportType === 'historical' && history && history.days.length > 0) {
    table = {
      title: `Historical Daily Archive (${history.startDate} to ${history.endDate})`,
      headers: ['Date', `Mean (${tempUnit})`, `Max (${tempUnit})`, `Min (${tempUnit})`, 'Precip (mm)', `Wind (${wLabel})`],
      rows: history.days.slice(-10).map((d) => [
        d.date,
        fmtTempValue(d.tempMeanC, tempUnit, false),
        fmtTempValue(d.tempMaxC, tempUnit, false),
        fmtTempValue(d.tempMinC, tempUnit, false),
        d.precipitationMm !== null ? d.precipitationMm.toFixed(1) : '—',
        fmtWindValue(d.windMaxKmh, windUnit, false),
      ]),
    };
  } else {
    table = {
      title: '7-Day Synoptic Forecast Summary',
      headers: ['Date', 'Condition', `Max / Min (${tempUnit})`, 'Precip (mm)', 'Precip Prob', `Wind (${wLabel})`],
      rows: bundle.daily.slice(0, 7).map((d) => [
        d.date,
        d.weatherLabel,
        `${fmtTempValue(d.tempMaxC, tempUnit, false)} / ${fmtTempValue(d.tempMinC, tempUnit, false)}`,
        d.precipitationSumMm !== null ? d.precipitationSumMm.toFixed(1) : '—',
        d.precipitationProbMaxPct !== null ? `${d.precipitationProbMaxPct.toFixed(0)}%` : '—',
        fmtWindValue(d.windSpeedMaxKmh, windUnit, true),
      ]),
    };
  }

  return {
    title: customTitle && customTitle.length > 0 ? customTitle : REPORT_TITLES[reportType],
    subtitle: `${locationLabel} · Verified Open-Meteo & US EPA Telemetry`,
    reportType,
    tempUnit,
    windUnit,
    generatedIso: bundle.fetchedAt,
    locationLabel,
    coordsLabel,
    overallRiskScore: bundle.risk.overallScore,
    overallRiskLevel: bundle.risk.overallLevel,
    kpis,
    narrative,
    operatorNotes,
    findings,
    outlookSeries,
    riskBars,
    pollutantBars,
    comparisonRows,
    table,
    sourcesLine: `${bundle.sources.weather} · ${bundle.sources.airQuality}`,
    methodologyNote: bundle.risk.methodologySummary,
    disclaimerNote: bundle.risk.disclaimer,
  };
}
