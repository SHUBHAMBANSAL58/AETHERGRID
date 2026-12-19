import React, { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  Bell,
  Download,
  FileText,
  MapPin,
  Plus,
  Printer,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type {
  AlertMetric,
  AlertNotificationItem,
  AlertRuleItem,
  CosmicPresetId,
  EnvironmentBundle,
  GeoLocation,
  GraphicsQuality,
  HistoricalResponse,
  MotionProfilePreference,
  ProviderHealthRecord,
  SavedLocationItem,
  TempUnit,
  UserPreferences,
  UserRolePreset,
  WindUnit,
} from '../../types/aethergrid';
import { normalizeGraphicsQuality, summarizeProviderHealth } from '../../lib/analytics';
import { COSMIC_PRESET_REGISTRY } from '../backgrounds/cosmicEngine';
import { buildCsvReport, buildJsonReport, triggerFileDownload, type CsvReportType } from '../../lib/exporters';
import { logReportToCloud } from '../../lib/firebase';
import { buildExecutiveAssessmentModel, type ExecutiveReportType } from '../../lib/pdfAssessmentData';
import { apiGetHealth } from '../../lib/apiClient';
import { DualLineChart } from '../charts/TelemetryCharts';
import { PdfExportDialog } from '../ui/PdfExportDialog';
import { AttributionLine, EmptyState, ErrorBanner, LoadingSkeleton, Panel, SectionHeader } from '../ui/Primitives';

export function AlertsModule({
  location,
  rules,
  notifications,
  onCreateRule,
  onToggleRule,
  onDeleteRule,
  onMarkAllRead,
}: {
  location: GeoLocation;
  rules: AlertRuleItem[];
  notifications: AlertNotificationItem[];
  onCreateRule: (r: Omit<AlertRuleItem, 'id'>) => void;
  onToggleRule: (r: AlertRuleItem) => void;
  onDeleteRule: (id: string) => void;
  onMarkAllRead: () => void;
}) {
  const [metric, setMetric] = useState<AlertMetric>('aqi');
  const [operator, setOperator] = useState<'gt' | 'lt'>('gt');
  const [threshold, setThreshold] = useState('150');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(threshold);
    if (Number.isNaN(num) || num < -100 || num > 1000) {
      setFormError('Threshold must be a valid number between -100 and 1000.');
      return;
    }
    setFormError(null);
    onCreateRule({
      locationName: location.name,
      lat: location.lat,
      lon: location.lon,
      metric,
      operator,
      threshold: num,
      enabled: true,
    });
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Alerts & Rule Engine"
        subtitle="Configure personal environmental thresholds evaluated against live verified observations (distinct from official emergency warnings)"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Create Threshold Rule ({location.name})
          </h3>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="ag-alert-metric" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Metric
              </label>
              <select
                id="ag-alert-metric"
                value={metric}
                onChange={(e) => setMetric(e.target.value as AlertMetric)}
                className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
              >
                <option value="aqi">US EPA AQI</option>
                <option value="pm25">PM2.5 (µg/m³)</option>
                <option value="temperature">Temperature (°C)</option>
                <option value="wind_speed">Wind Speed (km/h)</option>
                <option value="precipitation_prob">Precipitation Probability (%)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ag-alert-operator" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Condition
                </label>
                <select
                  id="ag-alert-operator"
                  value={operator}
                  onChange={(e) => setOperator(e.target.value as 'gt' | 'lt')}
                  className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
                >
                  <option value="gt">Greater than (&gt;)</option>
                  <option value="lt">Less than (&lt;)</option>
                </select>
              </div>
              <div>
                <label htmlFor="ag-alert-threshold" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Threshold
                </label>
                <input
                  id="ag-alert-threshold"
                  type="number"
                  step="any"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border ag-hairline ag-surface-1"
                />
              </div>
            </div>
            {formError && <p className="text-xs text-rose-600 dark:text-rose-400">{formError}</p>}
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Alert Rule
            </button>
          </form>
        </Panel>

        <Panel className="lg:col-span-2 space-y-4">
          <SectionHeader
            title={`Active Rules (${rules.length})`}
            subtitle="Evaluated automatically on location telemetry updates"
          />
          {rules.length === 0 ? (
            <EmptyState
              title="No alert rules configured"
              description="Add a temperature, AQI, PM2.5, wind, or precipitation threshold rule on the left."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {rules.map((r) => (
                <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {r.locationName} · {r.metric} {r.operator === 'gt' ? '>' : '<'} {r.threshold}
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {r.lat.toFixed(2)}°, {r.lon.toFixed(2)}° · {r.enabled ? 'Enabled' : 'Paused'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleRule(r)}
                      className="px-2.5 py-1 text-xs rounded-lg border ag-hairline ag-surface-1 hover:border-cyan-500/50 transition-colors"
                    >
                      {r.enabled ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete alert rule for ${r.locationName}`}
                      onClick={() => onDeleteRule(r.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel className="space-y-4">
        <SectionHeader
          title={`Alert History (${notifications.length})`}
          subtitle="Triggered threshold notifications with duplicate suppression"
          action={
            notifications.some((n) => !n.read) ? (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                Mark all read
              </button>
            ) : undefined
          }
        />
        {notifications.length === 0 ? (
          <div className="py-4 text-sm text-slate-500 dark:text-slate-400">
            No triggered alerts logged yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {notifications.map((n) => (
              <div key={n.id} className="py-3 flex items-start justify-between gap-4">
                <div className="flex items-start gap-2.5">
                  <Bell className={`w-4 h-4 mt-0.5 shrink-0 ${n.read ? 'text-slate-400' : 'text-amber-500'}`} />
                  <div>
                    <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
                      User Threshold · {n.severity}
                    </div>
                    <div className="text-sm text-slate-800 dark:text-slate-200 mt-0.5">{n.message}</div>
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                  {new Date(n.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

export function ReportsModule({
  bundle,
  history,
  comparisonBundles,
  tempUnit = 'C',
  windUnit = 'kmh',
  soundEnabled = false,
  user,
}: {
  bundle: EnvironmentBundle;
  history: HistoricalResponse | null;
  comparisonBundles: EnvironmentBundle[];
  tempUnit?: TempUnit;
  windUnit?: WindUnit;
  soundEnabled?: boolean;
  user: FirebaseUser | null;
}) {
  const [reportType, setReportType] = useState<CsvReportType>('full_bundle');
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfStudioOpen, setPdfStudioOpen] = useState(false);

  const executiveReportType: ExecutiveReportType = reportType;

  const assessment = React.useMemo(
    () =>
      buildExecutiveAssessmentModel(executiveReportType, bundle, history, comparisonBundles, {
        tempUnit,
        windUnit,
      }),
    [executiveReportType, bundle, history, comparisonBundles, tempUnit, windUnit]
  );

  const handleExport = async (format: 'pdf' | 'csv' | 'json' | 'pdf_print') => {
    const slug = `${bundle.location.name.toLowerCase().replace(/\s+/g, '_')}_${reportType}`;
    if (format === 'pdf') {
      setExportingPdf(true);
      try {
        const { exportExecutiveAssessmentPdfDetailed } = await import('../../lib/pdfExporter');
        const result = exportExecutiveAssessmentPdfDetailed(
          executiveReportType,
          bundle,
          history,
          comparisonBundles,
          { tempUnit, windUnit }
        );
        setExportStatus(
          `Exported formatted PDF summary (${result.filename}, ${result.pageCount} pages, ${result.sizeKb} KB).`
        );
      } catch (err) {
        setExportStatus(
          `PDF generation failed: ${err instanceof Error ? err.message : 'Unexpected canvas error'}`
        );
      } finally {
        setExportingPdf(false);
      }
    } else if (format === 'csv') {
      const csv = buildCsvReport(reportType, bundle, history, comparisonBundles);
      triggerFileDownload(`${slug}.csv`, 'text/csv;charset=utf-8;', csv);
      setExportStatus(`Exported ${slug}.csv`);
    } else if (format === 'json') {
      const json = buildJsonReport(reportType, bundle, history, comparisonBundles);
      triggerFileDownload(`${slug}.json`, 'application/json;charset=utf-8;', json);
      setExportStatus(`Exported ${slug}.json`);
    } else {
      window.print();
      setExportStatus('Opened printable executive assessment layout.');
    }

    if (user) {
      await logReportToCloud(user.uid, {
        reportType: executiveReportType === 'full_bundle' ? 'weather' : executiveReportType,
        format: format === 'pdf' ? 'pdf_print' : format,
        locationName: bundle.location.name,
        period: bundle.fetchedAt.slice(0, 10),
      }).catch(() => {});
    }
  };

  const maxPollutantBar = Math.max(
    100,
    ...assessment.pollutantBars.map((b) => (b.value !== null ? b.value : 0))
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Executive Reports & PDF Dossiers"
        subtitle="Generate formatted multi-page PDF summaries with embedded telemetry charts, or export raw CSV & JSON"
        action={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <select
              aria-label="Report type"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as typeof reportType)}
              className="px-3 py-1.5 text-xs rounded-lg border ag-hairline ag-surface-1"
            >
              <option value="full_bundle">Complete Telemetry Bundle (Current + Hourly + History)</option>
              <option value="weather">Weather Intelligence Report</option>
              <option value="air_quality">Air Quality Report</option>
              <option value="risk">Environmental Risk Report</option>
              <option value="comparison">City Comparison Report</option>
              <option value="historical">Historical Trend Report</option>
            </select>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-60 text-white whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              {exportingPdf ? 'Rendering PDF...' : 'Export Executive PDF'}
            </button>
            <button
              type="button"
              onClick={() => setPdfStudioOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-cyan-500/50 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/12 transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Customize PDF...
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline ag-surface-1 hover:border-cyan-500/50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('json')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline ag-surface-1 hover:border-cyan-500/50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => handleExport('pdf_print')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline ag-surface-1 hover:border-cyan-500/50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Layout
            </button>
            <a
              href="/aethergrid-standalone.html"
              download="aethergrid-standalone.html"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline ag-surface-1 hover:border-cyan-500/50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Offline HTML Edition
            </a>
          </div>
        }
      />

      <PdfExportDialog
        open={pdfStudioOpen}
        onClose={() => setPdfStudioOpen(false)}
        bundle={bundle}
        history={history}
        comparisonBundles={comparisonBundles}
        initialReportType={executiveReportType}
        defaultTempUnit={tempUnit}
        defaultWindUnit={windUnit}
        soundEnabled={soundEnabled}
        onExported={(rt, fmt) => {
          setExportStatus(`Exported ${rt} dossier as ${fmt.toUpperCase()}.`);
          if (user) {
            logReportToCloud(user.uid, {
              reportType: rt === 'full_bundle' ? 'weather' : rt,
              format: fmt === 'pdf' ? 'pdf_print' : fmt,
              locationName: bundle.location.name,
              period: bundle.fetchedAt.slice(0, 10),
            }).catch(() => {});
          }
        }}
      />

      {exportStatus && (
        <div
          role="status"
          className="text-xs font-mono text-emerald-600 dark:text-emerald-400 no-print"
        >
          {exportStatus}
        </div>
      )}

      {/* Executive Assessment Dossier Preview (matches multi-page PDF contents) */}
      <Panel material="presentation" className="space-y-6">
        <div className="border-b ag-hairline pb-4 flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-mono text-cyan-600 dark:text-cyan-400">
              AETHERGRID Executive Environmental Assessment Dossier
            </div>
            <h3 className="text-xl font-semibold mt-1">{assessment.title}</h3>
            <AttributionLine
              items={[
                assessment.locationLabel,
                `Coords ${assessment.coordsLabel}`,
                `UTC ${assessment.generatedIso}`,
                assessment.sourcesLine,
              ]}
            />
          </div>
          <div className="shrink-0 self-start rounded-xl border ag-hairline ag-surface-1 px-3.5 py-2 text-left md:text-right font-mono tabular-nums">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Composite Risk Index
            </div>
            <div className="text-lg font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {assessment.overallRiskScore !== null ? `${assessment.overallRiskScore}/100` : 'Unavailable'}
              <span className="ml-2 text-xs text-amber-600 dark:text-amber-400">
                {assessment.overallRiskLevel}
              </span>
            </div>
          </div>
        </div>

        {/* Executive KPI Hairline Strip (flush divided grid inside dossier panel) */}
        <div className="rounded-xl border ag-hairline ag-surface-1 overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-200/80 dark:divide-slate-800/80">
          {assessment.kpis.map((kpi) => (
            <div key={kpi.label} className="p-3.5">
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {kpi.label}
              </div>
              <div className="text-lg font-semibold font-mono tabular-nums mt-0.5 text-slate-900 dark:text-white">
                {kpi.value}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {kpi.sublabel}
              </div>
            </div>
          ))}
        </div>

        {/* Executive Narrative Synthesis */}
        <div className="border-y ag-hairline py-3.5 space-y-1.5">
          <div className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
            Executive Assessment Synthesis
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {assessment.narrative}
          </p>
        </div>

        {/* Embedded Charts Included in PDF Summary */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 pt-1">
          <div className="space-y-3 xl:pr-6 xl:border-r ag-hairline">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {reportType === 'historical'
                  ? 'Chart 1: Historical Temperature Envelope'
                  : 'Chart 1: 7-Day Temperature Envelope'}
              </div>
              <span className="text-[11px] font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                Total Precip: {assessment.outlookSeries.reduce((sum, p) => sum + (p.precipMm ?? 0), 0).toFixed(1)} mm
              </span>
            </div>
            <DualLineChart
              title={`${bundle.location.name} Executive Outlook`}
              labels={assessment.outlookSeries.map((p) => p.label)}
              meta={{
                location: assessment.locationLabel,
                period: reportType === 'historical' ? 'Trailing 14 Days' : '7-Day Horizon',
                unit: '°C',
                source: bundle.sources.weather,
                limitation: 'Derived directly from synced station forecast or ERA5 archive without interpolation',
              }}
              series={[
                {
                  name: 'Max Temp',
                  color: '#06b6d4',
                  unit: '°C',
                  values: assessment.outlookSeries.map((p) => p.tempMaxC),
                },
                {
                  name: 'Min Temp',
                  color: '#f59e0b',
                  dashed: true,
                  unit: '°C',
                  values: assessment.outlookSeries.map((p) => p.tempMinC),
                },
              ]}
              height={210}
              yUnit="°C"
            />
          </div>

          <div className="space-y-4">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Chart 2 &amp; 3: Hazard Risk Matrix &amp; Atmospheric Pollutant Profile
            </div>
            <div className="space-y-2.5">
              {assessment.riskBars.map((bar) => (
                <div key={bar.label} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="text-slate-700 dark:text-slate-300">{bar.label}</span>
                    <span className="font-semibold">
                      {bar.score !== null ? `${bar.score}/100 (${bar.level})` : 'Unavailable'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${bar.score !== null ? Math.max(4, Math.min(100, bar.score)) : 0}%`,
                        backgroundColor: bar.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t ag-hairline">
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-2">
                Pollutant Profile (Normalized Bar Summary)
              </div>
              <div className="grid grid-cols-5 gap-2 items-end h-24 pt-2">
                {assessment.pollutantBars.map((p) => {
                  const pct = p.value !== null ? Math.max(8, Math.round((p.value / maxPollutantBar) * 100)) : 4;
                  return (
                    <div key={p.label} className="flex flex-col items-center justify-end h-full gap-1">
                      <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {p.value !== null ? p.value.toFixed(0) : 'N/A'}
                      </span>
                      <div className="w-full max-w-[34px] flex-1 flex items-end bg-slate-100 dark:bg-slate-800/70 rounded">
                        <div
                          className="w-full rounded"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: p.value !== null ? p.color : '#64748b',
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                        {p.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Structured Telemetry Table Preview */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {assessment.table.title}
          </div>
          <div className="overflow-x-auto rounded-xl border ag-hairline">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
                <tr>
                  {assessment.table.headers.map((hdr) => (
                    <th key={hdr} className="px-3 py-2 font-semibold whitespace-nowrap">
                      {hdr}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {assessment.table.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 whitespace-nowrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <strong>Methodology:</strong> {assessment.methodologyNote}
          </div>
          <div>
            <strong>Limitations:</strong> {assessment.disclaimerNote}
          </div>
        </div>
      </Panel>
    </div>
  );
}

export function SavedLocationsModule({
  savedLocations,
  currentLocation,
  onSelectLocation,
  onSaveCurrent,
  onRemoveLocation,
}: {
  savedLocations: SavedLocationItem[];
  currentLocation: GeoLocation;
  onSelectLocation: (loc: GeoLocation) => void;
  onSaveCurrent: () => void;
  onRemoveLocation: (id: string) => void;
}) {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Saved Monitoring Locations"
        subtitle="Bookmarked cities synchronized to your account or local workspace"
        action={
          <button
            type="button"
            onClick={onSaveCurrent}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Bookmark {currentLocation.name}
          </button>
        }
      />

      {savedLocations.length === 0 ? (
        <EmptyState
          title="No saved locations yet"
          description="Bookmark any city from the Command Center or click above to add the current location."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {savedLocations.map((loc) => (
            <Panel key={loc.id} className="flex items-start justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectLocation(loc)}
                className="text-left min-w-0 flex-1 group"
              >
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-cyan-600 dark:group-hover:text-cyan-400">
                  <MapPin className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                  <span className="truncate">{loc.name}</span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {[loc.admin1, loc.country].filter(Boolean).join(', ')}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                  {loc.lat.toFixed(3)}°, {loc.lon.toFixed(3)}°
                </div>
              </button>
              <button
                type="button"
                aria-label={`Remove ${loc.name} from saved locations`}
                onClick={() => onRemoveLocation(loc.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}

export function DataSourcesAndAdminModule({ mode }: { mode: 'sources' | 'admin' }) {
  const [providers, setProviders] = useState<ProviderHealthRecord[]>([]);
  const [cacheInfo, setCacheInfo] = useState<{ entries: number; ttlSeconds: number } | null>(null);
  const [geminiReady, setGeminiReady] = useState<boolean | null>(null);
  const [runtimeMode, setRuntimeMode] = useState<'backend' | 'static-client' | null>(null);
  const [lastCheckedIso, setLastCheckedIso] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGetHealth(true);
      setProviders(data.providers ?? []);
      setCacheInfo(data.cache ?? null);
      setGeminiReady(Boolean(data.geminiConfigured));
      setRuntimeMode(data.runtimeMode ?? 'backend');
      setLastCheckedIso(data.timestamp ?? new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch provider telemetry');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const healthSummary = React.useMemo(() => summarizeProviderHealth(providers), [providers]);

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={mode === 'sources' ? 'Upstream Attribution' : 'Observability & Adapter Health'}
        title={mode === 'sources' ? 'Data Sources & Reliability' : 'Administration & System Monitoring'}
        subtitle={
          mode === 'sources'
            ? 'Transparent attribution, endpoint documentation, and upstream freshness policies'
            : 'Real-time backend adapter latency, cache efficiency, and failure telemetry'
        }
        action={
          <div className="flex items-center gap-3">
            {lastCheckedIso && (
              <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Checked {lastCheckedIso.slice(11, 19)} UTC
              </span>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={loadStatus}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline ag-surface-1 hover:border-cyan-500/50 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {loading ? 'Refreshing...' : 'Refresh Telemetry'}
            </button>
          </div>
        }
      />

      {error && <ErrorBanner title="System Health Check Failed" message={error} onRetry={loadStatus} />}

      {loading && providers.length === 0 ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Panel>
              <div className="text-xs text-slate-500 dark:text-slate-400">Healthy Adapters</div>
              <div className="text-2xl font-mono font-semibold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
                {healthSummary.healthyCount}/{providers.length}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {healthSummary.degradedCount > 0
                  ? `${healthSummary.degradedCount} degraded adapter(s)`
                  : 'All queried adapters nominal'}
              </div>
            </Panel>
            <Panel>
              <div className="text-xs text-slate-500 dark:text-slate-400">Mean Adapter Latency</div>
              <div className="text-2xl font-mono font-semibold tabular-nums mt-1">
                {healthSummary.meanLatencyMs !== null ? `${healthSummary.meanLatencyMs} ms` : '—'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {healthSummary.totalRequests} requests · {healthSummary.totalFailures} failures
              </div>
            </Panel>
            <Panel>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {runtimeMode === 'static-client' ? 'Browser Cache Hit Rate' : 'Server Cache Hit Rate'}
              </div>
              <div className="text-2xl font-mono font-semibold tabular-nums mt-1 text-cyan-600 dark:text-cyan-400">
                {healthSummary.cacheHitRatePct !== null ? `${healthSummary.cacheHitRatePct}%` : 'Warming'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {cacheInfo ? `${cacheInfo.entries} cached · TTL ${cacheInfo.ttlSeconds}s` : 'In-memory cache'}
              </div>
            </Panel>
            <Panel>
              <div className="text-xs text-slate-500 dark:text-slate-400">Gemini Copilot Runtime</div>
              <div className="text-2xl font-mono font-semibold mt-1">
                {runtimeMode === 'static-client'
                  ? 'Static Mode'
                  : geminiReady === null
                    ? '—'
                    : geminiReady
                      ? 'Configured'
                      : 'Key Missing'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {runtimeMode === 'static-client'
                  ? 'Direct Open-Meteo & NASA POWER active'
                  : 'Server proxy /api/copilot/chat'}
              </div>
            </Panel>
          </div>

          <Panel className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 font-medium">Provider Adapter</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium text-right">Avg Latency</th>
                  <th className="py-2 pr-4 font-medium text-right">Requests / Failures</th>
                  <th className="py-2 font-medium text-right">Cache Hits / Misses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {providers.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{p.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.endpoint}</div>
                    </td>
                    <td className="py-3 pr-4 font-mono uppercase">
                      <span
                        className={
                          p.status === 'healthy'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : p.status === 'degraded'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500'
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-right">
                      {p.avgLatencyMs !== null ? `${p.avgLatencyMs} ms` : '—'}
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-right">
                      {p.requestCount} / {p.failureCount}
                    </td>
                    <td className="py-3 font-mono tabular-nums text-right">
                      {p.cacheHits} / {p.cacheMisses}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </>
      )}
    </div>
  );
}

export function ProfilePreferencesModule({
  user,
  prefs,
  onUpdatePrefs,
  onSignIn,
  onSignOut,
}: {
  user: FirebaseUser | null;
  prefs: UserPreferences;
  onUpdatePrefs: (next: UserPreferences) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="User Profile & Preferences"
        subtitle="Manage measurement units, visual theme, and Firebase cloud synchronization"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel className="space-y-4">
          <h3 className="text-sm font-semibold">Account & Cloud Persistence</h3>
          {user ? (
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-xs text-slate-500">Signed in as</div>
                <div className="font-semibold">{user.displayName || 'AETHERGRID Researcher'}</div>
                <div className="text-xs font-mono text-slate-500">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="px-4 py-2 text-xs font-medium rounded-lg border ag-hairline ag-surface-1 hover:border-cyan-500/50 transition-colors"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Sign in with Google to persist saved locations, threshold alert rules, ML experiment logs, and unit preferences across sessions in Firebase Firestore.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white"
              >
                Sign In with Google
              </button>
            </div>
          )}
        </Panel>

        <Panel className="space-y-4">
          <h3 className="text-sm font-semibold">Display, Telemetry & Rendering Profile</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ag-pref-temp-unit" className="block text-xs font-medium text-slate-500 mb-1">Temperature</label>
              <select
                id="ag-pref-temp-unit"
                aria-label="Temperature Unit"
                value={prefs.tempUnit}
                onChange={(e) => onUpdatePrefs({ ...prefs, tempUnit: e.target.value as 'C' | 'F' })}
                className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
              >
                <option value="C">Celsius (°C)</option>
                <option value="F">Fahrenheit (°F)</option>
              </select>
            </div>
            <div>
              <label htmlFor="ag-pref-wind-unit" className="block text-xs font-medium text-slate-500 mb-1">Wind Speed</label>
              <select
                id="ag-pref-wind-unit"
                aria-label="Wind Speed Unit"
                value={prefs.windUnit}
                onChange={(e) => onUpdatePrefs({ ...prefs, windUnit: e.target.value as 'kmh' | 'ms' | 'mph' })}
                className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
              >
                <option value="kmh">km/h</option>
                <option value="ms">m/s</option>
                <option value="mph">mph</option>
              </select>
            </div>
            <div>
              <label htmlFor="ag-pref-theme" className="block text-xs font-medium text-slate-500 mb-1">Theme</label>
              <select
                id="ag-pref-theme"
                aria-label="Color Theme"
                value={prefs.theme}
                onChange={(e) => onUpdatePrefs({ ...prefs, theme: e.target.value as 'dark' | 'light' })}
                className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
              >
                <option value="dark">Obsidian Dark</option>
                <option value="light">Clinical Light</option>
              </select>
            </div>
            <div>
              <label htmlFor="ag-pref-quality" className="block text-xs font-medium text-slate-500 mb-1">Visual Quality Profile</label>
              <select
                id="ag-pref-quality"
                aria-label="Visual Quality Profile"
                value={normalizeGraphicsQuality(prefs.graphicsQuality)}
                onChange={(e) =>
                  onUpdatePrefs({
                    ...prefs,
                    graphicsQuality: e.target.value as GraphicsQuality,
                  })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
              >
                <option value="ultra">Ultra (Max Particles &amp; Sharpness)</option>
                <option value="high">High (Crisp Motion)</option>
                <option value="balanced">Balanced (Default)</option>
                <option value="eco">Eco (Low-Power Static / Reduced Motion)</option>
              </select>
            </div>
            <div>
              <label htmlFor="ag-pref-motion" className="block text-xs font-medium text-slate-500 mb-1">Motion Profile</label>
              <select
                id="ag-pref-motion"
                aria-label="Motion Profile"
                value={prefs.motionProfile ?? 'standard'}
                onChange={(e) =>
                  onUpdatePrefs({
                    ...prefs,
                    motionProfile: e.target.value as MotionProfilePreference,
                  })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
              >
                <option value="calm">Calm (Reduced Motion)</option>
                <option value="standard">Standard (Observatory)</option>
                <option value="cinematic">Cinematic (Expressive)</option>
              </select>
            </div>
            <div>
              <label htmlFor="ag-pref-cosmic" className="block text-xs font-medium text-slate-500 mb-1">Cosmic Background Preset</label>
              <select
                id="ag-pref-cosmic"
                aria-label="Cosmic Background Preset"
                value={prefs.cosmicPreset ?? 'auto'}
                onChange={(e) =>
                  onUpdatePrefs({
                    ...prefs,
                    cosmicPreset: e.target.value as CosmicPresetId,
                  })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
              >
                {COSMIC_PRESET_REGISTRY.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="ag-pref-role" className="block text-xs font-medium text-slate-500 mb-1">Analyst Role Preset</label>
              <select
                id="ag-pref-role"
                value={prefs.rolePreset ?? 'researcher'}
                onChange={(e) =>
                  onUpdatePrefs({
                    ...prefs,
                    rolePreset: e.target.value as UserRolePreset,
                  })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
              >
                <option value="researcher">Environmental Researcher (Provenance &amp; NASA Validation Focus)</option>
                <option value="climate">Climate Scientist (Trend Slope, Holdout Eval &amp; ERA5 Archive)</option>
                <option value="urban">Urban Planner (AQI Particulates, Heat Island &amp; Benchmarks)</option>
                <option value="operations">Operations Analyst (Threshold Alerts &amp; Incident Dossiers)</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex items-center justify-between gap-4 pt-2 border-t ag-hairline">
              <div>
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  Subtle Web Audio UI Cues (Experimental)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Muted by default. Synthesizes subtle clicks on module switches and threshold triggers.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(prefs.soundEnabled)}
                onClick={() => onUpdatePrefs({ ...prefs, soundEnabled: !prefs.soundEnabled })}
                className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  prefs.soundEnabled
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-600 dark:text-cyan-300'
                    : 'ag-hairline text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {prefs.soundEnabled ? 'Audio On' : 'Muted (Off)'}
              </button>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
