import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  EnvironmentBundle,
  HistoricalResponse,
  ModuleId,
  TempUnit,
  WindUnit,
} from '../../types/aethergrid';
import {
  buildCsvReport,
  buildJsonReport,
  buildReportFilename,
  resolveExportScopeForModule,
  triggerFileDownload,
  type CsvReportType,
} from '../../lib/exporters';
import { playSpatialFromEvent } from '../../lib/sound';
import { PdfExportDialog } from './PdfExportDialog';

export function BundleExportControl({
  activeModule,
  bundle,
  history = null,
  comparisonBundles = [],
  tempUnit = 'C',
  windUnit = 'kmh',
  soundEnabled = false,
  onExportRecord,
}: {
  activeModule: ModuleId;
  bundle: EnvironmentBundle | null;
  history?: HistoricalResponse | null;
  comparisonBundles?: EnvironmentBundle[];
  tempUnit?: TempUnit;
  windUnit?: WindUnit;
  soundEnabled?: boolean;
  onExportRecord?: (reportType: CsvReportType, format: 'csv' | 'json' | 'pdf') => void;
}) {
  const [open, setOpen] = useState(false);
  const [pdfStudioOpen, setPdfStudioOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  const hasHistory = Boolean(history && history.days.length > 0);
  const scope = resolveExportScopeForModule(activeModule, hasHistory, comparisonBundles.length);
  const showScopedOption = scope.reportType !== 'full_bundle';

  const runDownload = (
    reportType: CsvReportType,
    format: 'csv' | 'json',
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (!bundle) return;
    playSpatialFromEvent('confirm', soundEnabled, e);
    const filename = buildReportFilename(bundle.location.name, reportType, format, history);
    if (format === 'csv') {
      const csv = buildCsvReport(reportType, bundle, history, comparisonBundles);
      triggerFileDownload(filename, 'text/csv;charset=utf-8;', csv);
    } else {
      const json = buildJsonReport(reportType, bundle, history, comparisonBundles);
      triggerFileDownload(filename, 'application/json;charset=utf-8;', json);
    }
    setNotice(`Exported ${filename}`);
    onExportRecord?.(reportType, format);
  };

  const runQuickPdf = async (
    reportType: CsvReportType,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (!bundle) return;
    playSpatialFromEvent('confirm', soundEnabled, e);
    try {
      const { exportExecutiveAssessmentPdfDetailed } = await import('../../lib/pdfExporter');
      const res = exportExecutiveAssessmentPdfDetailed(
        reportType,
        bundle,
        history,
        comparisonBundles,
        { tempUnit, windUnit }
      );
      setNotice(`Exported ${res.filename} (${res.pageCount}p, ${res.sizeKb} KB)`);
      onExportRecord?.(reportType, 'pdf');
    } catch (err) {
      setNotice(
        `PDF failed: ${err instanceof Error ? err.message : 'Unexpected canvas error'}`
      );
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={!bundle}
        onClick={(e) => {
          playSpatialFromEvent('click', soundEnabled, e);
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label="Export telemetry reports"
        title={
          bundle
            ? `Export ${bundle.location.name} environmental bundle (PDF / CSV / JSON)`
            : 'Loading station telemetry bundle...'
        }
        className="inline-flex items-center gap-1.5 p-1.5 sm:p-2 xl:px-2.5 xl:py-1.5 rounded-lg border ag-hairline text-xs font-mono text-slate-600 dark:text-slate-300 hover:border-cyan-500/45 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 disabled:opacity-45 transition-colors whitespace-nowrap"
      >
        <Download className="w-4 h-4 xl:w-3.5 xl:h-3.5 text-cyan-500" />
        <span className="hidden xl:inline">Export</span>
      </button>

      {open && bundle && (
        <div
          role="dialog"
          aria-label="Export environmental bundle"
          className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-[356px] rounded-2xl border ag-hairline ag-surface-elevated shadow-2xl p-3.5 space-y-3 z-50"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b ag-hairline">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Export Current View &amp; Reports
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {bundle.location.name} · {bundle.location.lat.toFixed(2)}°, {bundle.location.lon.toFixed(2)}°
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/8 p-2.5 space-y-2">
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Executive PDF Dossier
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                Multi-page report with charts, risk matrix, and telemetry tables.
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={(e) => runQuickPdf(scope.reportType, e)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Quick PDF
              </button>
              <button
                type="button"
                onClick={(e) => {
                  playSpatialFromEvent('click', soundEnabled, e);
                  setOpen(false);
                  setPdfStudioOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-cyan-500/50 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/15 transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                PDF Studio...
              </button>
            </div>
          </div>

          {showScopedOption && (
            <div className="rounded-xl border ag-hairline ag-surface-1 p-2.5 space-y-2">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Active View: {scope.label}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                  {scope.description}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={(e) => runDownload(scope.reportType, 'csv', e)}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-500" />
                  View CSV
                </button>
                <button
                  type="button"
                  onClick={(e) => runDownload(scope.reportType, 'json', e)}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  <FileJson className="w-3.5 h-3.5 text-cyan-500" />
                  View JSON
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border ag-hairline ag-surface-1 p-2.5 space-y-2">
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Complete Environmental Bundle
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                Current observation, 5-dimension risk, 48h hourly, daily outlook
                {hasHistory ? ` + ${history!.days.length}d history` : ''}.
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={(e) => runQuickPdf('full_bundle', e)}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                Bundle PDF
              </button>
              <button
                type="button"
                onClick={(e) => runDownload('full_bundle', 'csv', e)}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                Bundle CSV
              </button>
              <button
                type="button"
                onClick={(e) => runDownload('full_bundle', 'json', e)}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                <FileJson className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                Bundle JSON
              </button>
            </div>
          </div>

          {notice && (
            <div role="status" className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
              {notice}
            </div>
          )}
        </div>
      )}

      {bundle && (
        <PdfExportDialog
          open={pdfStudioOpen}
          onClose={() => setPdfStudioOpen(false)}
          bundle={bundle}
          history={history}
          comparisonBundles={comparisonBundles}
          initialReportType={scope.reportType}
          defaultTempUnit={tempUnit}
          defaultWindUnit={windUnit}
          soundEnabled={soundEnabled}
          onExported={(rt, fmt) => {
            onExportRecord?.(rt, fmt);
          }}
        />
      )}
    </div>
  );
}
