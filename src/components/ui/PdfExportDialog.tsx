import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckSquare,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import type {
  EnvironmentBundle,
  HistoricalResponse,
  TempUnit,
  WindUnit,
} from '../../types/aethergrid';
import {
  buildCsvReport,
  buildJsonReport,
  buildReportFilename,
  triggerFileDownload,
} from '../../lib/exporters';
import {
  DEFAULT_PDF_SECTIONS,
  buildExecutiveAssessmentModel,
  countActivePdfSections,
  createDefaultPdfExportOptions,
  type ExecutiveReportType,
  type PdfExportOptions,
  type PdfReportSections,
} from '../../lib/pdfAssessmentData';
import { playSpatialFromEvent } from '../../lib/sound';

const SECTION_ITEMS: { key: keyof PdfReportSections; label: string; hint: string }[] = [
  { key: 'kpis', label: 'Executive KPI Strip', hint: 'Temp, US AQI, Wind/Pressure & Risk' },
  { key: 'synthesis', label: 'Assessment Synthesis', hint: 'Narrative + operator notes block' },
  { key: 'outlookChart', label: 'Outlook Chart', hint: '7-day or historical temperature & precip' },
  { key: 'riskChart', label: '5-Dim Risk Matrix', hint: 'Heat, cold, precip, wind & AQI bars' },
  { key: 'pollutantChart', label: 'Pollutant / Hub Chart', hint: 'Particulate profile or hub comparison' },
  { key: 'findings', label: 'Key Findings Bullets', hint: 'Station condition & hazard highlights' },
  { key: 'dataTable', label: 'Structured Telemetry Table', hint: 'Tabular forecast, AQI or history rows' },
  { key: 'provenance', label: 'VERITAS Provenance', hint: 'Methodology & gridded data limits' },
];

export function PdfExportDialog({
  open,
  onClose,
  bundle,
  history = null,
  comparisonBundles = [],
  initialReportType = 'full_bundle',
  defaultTempUnit = 'C',
  defaultWindUnit = 'kmh',
  soundEnabled = false,
  onExported,
}: {
  open: boolean;
  onClose: () => void;
  bundle: EnvironmentBundle;
  history?: HistoricalResponse | null;
  comparisonBundles?: EnvironmentBundle[];
  initialReportType?: ExecutiveReportType;
  defaultTempUnit?: TempUnit;
  defaultWindUnit?: WindUnit;
  soundEnabled?: boolean;
  onExported?: (reportType: ExecutiveReportType, format: 'pdf' | 'csv' | 'json') => void;
}) {
  const [options, setOptions] = useState<PdfExportOptions>(() =>
    createDefaultPdfExportOptions(initialReportType, defaultTempUnit, defaultWindUnit)
  );
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setOptions((prev) => ({
      ...prev,
      reportType: initialReportType,
      tempUnit: defaultTempUnit,
      windUnit: defaultWindUnit,
    }));
    setStatusMessage(null);
  }, [open, initialReportType, defaultTempUnit, defaultWindUnit]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const previewModel = useMemo(
    () =>
      buildExecutiveAssessmentModel(options.reportType, bundle, history, comparisonBundles, {
        tempUnit: options.tempUnit,
        windUnit: options.windUnit,
        operatorNotes: options.operatorNotes,
        customTitle: options.customTitle,
      }),
    [options, bundle, history, comparisonBundles]
  );

  const activeSectionCount = countActivePdfSections(options.includeSections);

  const toggleSection = (key: keyof PdfReportSections) => {
    setOptions((prev) => ({
      ...prev,
      includeSections: {
        ...prev.includeSections,
        [key]: !prev.includeSections[key],
      },
    }));
  };

  const applySectionPreset = (mode: 'full' | 'brief') => {
    setOptions((prev) => ({
      ...prev,
      includeSections:
        mode === 'full'
          ? { ...DEFAULT_PDF_SECTIONS }
          : {
              kpis: true,
              synthesis: true,
              outlookChart: false,
              riskChart: true,
              pollutantChart: false,
              findings: true,
              dataTable: true,
              provenance: true,
            },
    }));
  };

  const handleDownloadPdf = async (e: React.MouseEvent<HTMLButtonElement>) => {
    playSpatialFromEvent('confirm', soundEnabled, e);
    setExporting(true);
    try {
      const { exportExecutiveAssessmentPdfDetailed } = await import('../../lib/pdfExporter');
      const result = exportExecutiveAssessmentPdfDetailed(
        options,
        bundle,
        history,
        comparisonBundles
      );
      setStatusMessage(
        `Downloaded ${result.filename} (${result.pageCount} pages, ${result.sizeKb} KB)`
      );
      onExported?.(options.reportType, 'pdf');
    } catch (err) {
      setStatusMessage(
        `PDF export error: ${err instanceof Error ? err.message : 'Unable to render document'}`
      );
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadAlt = (
    format: 'csv' | 'json',
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    playSpatialFromEvent('confirm', soundEnabled, e);
    const filename = buildReportFilename(bundle.location.name, options.reportType, format, history);
    if (format === 'csv') {
      triggerFileDownload(
        filename,
        'text/csv;charset=utf-8;',
        buildCsvReport(options.reportType, bundle, history, comparisonBundles)
      );
    } else {
      triggerFileDownload(
        filename,
        'application/json;charset=utf-8;',
        buildJsonReport(options.reportType, bundle, history, comparisonBundles)
      );
    }
    setStatusMessage(`Exported ${filename}`);
    onExported?.(options.reportType, format);
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/78"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ag-pdf-studio-title"
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border ag-hairline ag-surface-elevated shadow-2xl text-slate-900 dark:text-slate-100 overflow-hidden"
      >
        {/* Fixed Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 border-b ag-hairline px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              AETHERGRID PDF Report Studio
            </div>
            <h2 id="ag-pdf-studio-title" className="text-base sm:text-lg font-semibold mt-0.5 truncate">
              Customize Environmental Telemetry PDF Dossier
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {previewModel.locationLabel} · {previewModel.coordsLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PDF export dialog"
            className="p-1.5 rounded-lg border ag-hairline text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Middle Configuration Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Report Scope
              </span>
              <select
                aria-label="PDF report scope"
                value={options.reportType}
                onChange={(e) =>
                  setOptions((prev) => ({
                    ...prev,
                    reportType: e.target.value as ExecutiveReportType,
                  }))
                }
                className="w-full px-3 py-2 text-xs rounded-lg border ag-hairline ag-surface-1"
              >
                <option value="full_bundle">Complete Telemetry Bundle & Risk Dossier</option>
                <option value="weather">Surface Meteorology & 7-Day Outlook</option>
                <option value="air_quality">Air Quality & Particulate Exposure</option>
                <option value="risk">Multi-Hazard Environmental Risk Matrix</option>
                <option value="comparison">Multi-Station Hub Benchmark</option>
                <option value="historical">Historical Climate Archive</option>
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                Page Orientation (A4)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['portrait', 'landscape'] as const).map((orient) => {
                  const active = options.orientation === orient;
                  return (
                    <button
                      key={orient}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOptions((prev) => ({ ...prev, orientation: orient }))}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border capitalize transition-colors ${
                        active
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                          : 'ag-hairline ag-surface-1 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {orient}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                Temperature Scale
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['C', 'F'] as const).map((u) => {
                  const active = options.tempUnit === u;
                  return (
                    <button
                      key={u}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOptions((prev) => ({ ...prev, tempUnit: u }))}
                      className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors ${
                        active
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                          : 'ag-hairline ag-surface-1 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      °{u} ({u === 'C' ? 'Celsius' : 'Fahrenheit'})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                Wind Speed Units
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'kmh', label: 'km/h' },
                    { id: 'ms', label: 'm/s' },
                    { id: 'mph', label: 'mph' },
                  ] as const
                ).map((w) => {
                  const active = options.windUnit === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOptions((prev) => ({ ...prev, windUnit: w.id }))}
                      className={`px-2 py-1.5 text-xs font-mono rounded-lg border transition-colors ${
                        active
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                          : 'ag-hairline ag-surface-1 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Included Dossier Sections ({activeSectionCount}/{SECTION_ITEMS.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => applySectionPreset('full')}
                  className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  Full Dossier
                </button>
                <span className="text-slate-400">·</span>
                <button
                  type="button"
                  onClick={() => applySectionPreset('brief')}
                  className="text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:underline"
                >
                  Compact Brief
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SECTION_ITEMS.map((item) => {
                const checked = options.includeSections[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleSection(item.key)}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                      checked
                        ? 'border-cyan-500/50 bg-cyan-500/10'
                        : 'ag-hairline ag-surface-1 opacity-70 hover:opacity-100'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">{item.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.hint}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Custom Report Heading (Optional)
              </span>
              <input
                type="text"
                value={options.customTitle ?? ''}
                onChange={(e) => setOptions((prev) => ({ ...prev, customTitle: e.target.value }))}
                placeholder={previewModel.title}
                maxLength={100}
                className="w-full px-3 py-1.5 text-xs rounded-lg border ag-hairline ag-surface-1"
              />
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="ag-pdf-operator-notes"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Operator / Briefing Notes (Optional)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setOptions((prev) => ({
                      ...prev,
                      operatorNotes: `Station ${bundle.location.name} field briefing: ${previewModel.kpis[0].value}, ${previewModel.kpis[1].value} (${previewModel.kpis[1].sublabel}), ${previewModel.kpis[2].value} wind, composite risk ${previewModel.kpis[3].value}.`,
                    }))
                  }
                  className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  Insert Telemetry Snapshot
                </button>
              </div>
              <textarea
                id="ag-pdf-operator-notes"
                rows={2}
                maxLength={1200}
                value={options.operatorNotes ?? ''}
                onChange={(e) => setOptions((prev) => ({ ...prev, operatorNotes: e.target.value }))}
                placeholder="Add operational context, threshold observations, or deployment notes to include in the PDF synthesis block..."
                className="w-full px-3 py-2 text-xs rounded-lg border ag-hairline ag-surface-1 resize-y"
              />
            </div>
          </div>

          <div className="rounded-xl border ag-hairline ag-surface-1 p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {previewModel.kpis.map((k) => (
              <div key={k.label} className="min-w-0">
                <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 truncate">
                  {k.label}
                </div>
                <div className="text-sm font-semibold font-mono tabular-nums truncate mt-0.5">
                  {k.value}
                </div>
              </div>
            ))}
          </div>

          {statusMessage && (
            <div
              role="status"
              className="text-xs font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2"
            >
              {statusMessage}
            </div>
          )}
        </div>

        {/* Fixed Action Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 border-t ag-hairline ag-surface-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => handleDownloadAlt('csv', e)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-500" />
              CSV
            </button>
            <button
              type="button"
              onClick={(e) => handleDownloadAlt('json', e)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 transition-colors"
            >
              <FileJson className="w-3.5 h-3.5 text-cyan-500" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              disabled={exporting || activeSectionCount === 0}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <FileText className="w-3.5 h-3.5" />
              {exporting ? 'Generating PDF...' : 'Download PDF Dossier'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
