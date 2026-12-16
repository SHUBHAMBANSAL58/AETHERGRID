import { jsPDF } from 'jspdf';
import type { EnvironmentBundle, HistoricalResponse } from '../types/aethergrid';
import { convertTemperature } from './analytics';
import {
  DEFAULT_PDF_SECTIONS,
  buildExecutiveAssessmentModel,
  type ExecutiveAssessmentModel,
  type ExecutiveReportType,
  type PdfExportOptions,
} from './pdfAssessmentData';

export interface PdfExportResult {
  filename: string;
  pageCount: number;
  sizeKb: number;
}

function renderOutlookChartDataUrl(model: ExecutiveAssessmentModel): string {
  const width = 920;
  const height = 400;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const tUnit = model.tempUnit;

  // Clean paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Header
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(
    model.reportType === 'historical'
      ? 'Historical Temperature Range & Precipitation Chart'
      : '7-Day Temperature Envelope & Precipitation Chart',
    26,
    36
  );

  // Legend
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#0891b2';
  ctx.fillRect(28, 52, 16, 4);
  ctx.fillStyle = '#334155';
  ctx.fillText(`Max Temp (${tUnit})`, 50, 58);

  ctx.fillStyle = '#0d9488';
  ctx.fillRect(160, 52, 16, 4);
  ctx.fillStyle = '#334155';
  ctx.fillText(`Min Temp (${tUnit})`, 182, 58);

  ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
  ctx.fillRect(292, 46, 14, 14);
  ctx.fillStyle = '#334155';
  ctx.fillText('Precipitation (mm)', 312, 58);

  const pts = model.outlookSeries.map((p) => ({
    label: p.label,
    tempMax: p.tempMaxC !== null ? convertTemperature(p.tempMaxC, tUnit) : null,
    tempMin: p.tempMinC !== null ? convertTemperature(p.tempMinC, tUnit) : null,
    precipMm: p.precipMm,
  }));
  const temps = pts
    .flatMap((p) => [p.tempMax, p.tempMin])
    .filter((v): v is number => v !== null && !Number.isNaN(v));
  const precips = pts
    .map((p) => p.precipMm)
    .filter((v): v is number => v !== null && !Number.isNaN(v));

  if (pts.length === 0 || temps.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '16px sans-serif';
    ctx.fillText('No temperature series observations available.', 28, 190);
    return canvas.toDataURL('image/png');
  }

  let lo = Math.min(...temps);
  let hi = Math.max(...temps);
  if (Math.abs(hi - lo) < 2) {
    lo -= 2;
    hi += 2;
  } else {
    const pad = (hi - lo) * 0.16;
    lo -= pad;
    hi += pad;
  }
  const maxPrecip = Math.max(5, ...precips, 1);

  const padL = 64;
  const padR = 54;
  const padT = 82;
  const padB = 48;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const xFor = (i: number) =>
    pts.length === 1 ? padL + innerW / 2 : padL + (i / (pts.length - 1)) * innerW;
  const yForTemp = (v: number) => padT + innerH - ((v - lo) / (hi - lo)) * innerH;

  // Grid lines & axes
  ctx.font = '13px monospace';
  for (let t = 0; t <= 4; t++) {
    const frac = t / 4;
    const y = padT + innerH * frac;
    const tempVal = lo + (hi - lo) * (1 - frac);
    const precVal = maxPrecip * (1 - frac);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(width - padR, y);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.textAlign = 'right';
    ctx.fillText(`${tempVal.toFixed(0)}${tUnit}`, padL - 10, y + 4);
    ctx.textAlign = 'left';
    ctx.fillText(`${precVal.toFixed(0)}mm`, width - padR + 8, y + 4);
  }

  // Precipitation bars
  const barW = Math.max(12, Math.min(34, innerW / Math.max(pts.length * 2.1, 4)));
  pts.forEach((p, idx) => {
    if (p.precipMm === null) return;
    const x = xFor(idx) - barW / 2;
    const h = Math.max(2, (p.precipMm / maxPrecip) * innerH);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.28)';
    ctx.fillRect(x, padT + innerH - h, barW, h);
  });

  // Min temp dashed curve
  ctx.strokeStyle = '#0d9488';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  let started = false;
  pts.forEach((p, idx) => {
    if (p.tempMin === null) {
      started = false;
      return;
    }
    const x = xFor(idx);
    const y = yForTemp(p.tempMin);
    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();
  ctx.setLineDash([]);

  // Max temp solid curve + points
  ctx.strokeStyle = '#0891b2';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  started = false;
  pts.forEach((p, idx) => {
    if (p.tempMax === null) {
      started = false;
      return;
    }
    const x = xFor(idx);
    const y = yForTemp(p.tempMax);
    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.stroke();

  pts.forEach((p, idx) => {
    const x = xFor(idx);
    if (p.tempMax !== null) {
      const y = yForTemp(p.tempMax);
      ctx.fillStyle = '#0891b2';
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${p.tempMax.toFixed(0)}`, x, y - 9);
    }
    if (p.tempMin !== null) {
      const y = yForTemp(p.tempMin);
      ctx.fillStyle = '#0d9488';
      ctx.beginPath();
      ctx.arc(x, y, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    const step = Math.max(1, Math.floor(pts.length / 7));
    if (idx % step === 0 || idx === pts.length - 1) {
      ctx.fillStyle = '#475569';
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.label, x, height - 16);
    }
  });

  return canvas.toDataURL('image/png');
}

function renderRiskChartDataUrl(model: ExecutiveAssessmentModel): string {
  const width = 920;
  const height = 340;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Explainable 5-Dimension Hazard Risk Index (0–100 Scale)', 26, 36);

  const dims = model.riskBars;
  if (dims.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '15px sans-serif';
    ctx.fillText('No risk dimension breakdowns available.', 26, 120);
    return canvas.toDataURL('image/png');
  }

  const labelW = 240;
  const rightPad = 120;
  const barAreaW = width - labelW - rightPad - 30;
  const startY = 74;
  const rowH = Math.min(48, (height - startY - 24) / dims.length);

  dims.forEach((d, idx) => {
    const y = startY + idx * rowH;
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(d.label, 26, y + 20);

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(labelW, y + 6, barAreaW, 20);

    const scoreVal = d.score ?? 0;
    const fillW = d.score !== null ? Math.max(4, (scoreVal / 100) * barAreaW) : 0;
    ctx.fillStyle = d.color;
    ctx.fillRect(labelW, y + 6, fillW, 20);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      d.score !== null ? `${d.score}/100 · ${d.level}` : 'Unavailable',
      labelW + barAreaW + 14,
      y + 21
    );
  });

  return canvas.toDataURL('image/png');
}

function renderPollutantOrComparisonChartDataUrl(model: ExecutiveAssessmentModel): string {
  const width = 920;
  const height = 340;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  const isComparison = model.reportType === 'comparison' && model.comparisonRows.length > 1;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(
    isComparison
      ? 'Multi-Station US EPA AQI & Composite Risk Comparison'
      : 'Atmospheric Particulate & Trace Pollutant Profile',
    26,
    36
  );

  const padL = 70;
  const padR = 40;
  const padT = 76;
  const padB = 56;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  if (isComparison) {
    const rows = model.comparisonRows;
    const maxVal = Math.max(100, ...rows.flatMap((r) => [r.usAqi ?? 0, r.riskScore ?? 0]));

    for (let t = 0; t <= 4; t++) {
      const y = padT + (innerH * t) / 4;
      const val = maxVal * (1 - t / 4);
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.font = '12px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(val.toFixed(0), padL - 10, y + 4);
    }

    const groupW = innerW / rows.length;
    const barW = Math.min(34, groupW * 0.28);
    rows.forEach((r, idx) => {
      const cx = padL + groupW * (idx + 0.5);
      if (r.usAqi !== null) {
        const h = (r.usAqi / maxVal) * innerH;
        ctx.fillStyle = '#0891b2';
        ctx.fillRect(cx - barW - 3, padT + innerH - h, barW, h);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(r.usAqi), cx - barW / 2 - 3, padT + innerH - h - 6);
      }
      if (r.riskScore !== null) {
        const h = (r.riskScore / maxVal) * innerH;
        ctx.fillStyle = '#d97706';
        ctx.fillRect(cx + 3, padT + innerH - h, barW, h);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(r.riskScore), cx + barW / 2 + 3, padT + innerH - h - 6);
      }
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(r.name.slice(0, 14), cx, height - 20);
    });

    ctx.fillStyle = '#0891b2';
    ctx.fillRect(width - 280, 22, 12, 12);
    ctx.fillStyle = '#334155';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('US AQI', width - 262, 33);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(width - 170, 22, 12, 12);
    ctx.fillStyle = '#334155';
    ctx.fillText('Risk (/100)', width - 152, 33);

    return canvas.toDataURL('image/png');
  }

  const bars = model.pollutantBars;
  const maxVal = Math.max(100, ...bars.map((b) => (b.value !== null ? b.value : 0)));

  for (let t = 0; t <= 4; t++) {
    const y = padT + (innerH * t) / 4;
    const val = maxVal * (1 - t / 4);
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(width - padR, y);
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.font = '12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(val.toFixed(0), padL - 10, y + 4);
  }

  const colW = innerW / bars.length;
  const bw = Math.min(62, colW * 0.48);
  bars.forEach((b, idx) => {
    const cx = padL + colW * (idx + 0.5);
    if (b.value !== null) {
      const h = Math.max(3, (b.value / maxVal) * innerH);
      ctx.fillStyle = b.color;
      ctx.fillRect(cx - bw / 2, padT + innerH - h, bw, h);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${b.value.toFixed(1)}`, cx, padT + innerH - h - 8);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('N/A', cx, padT + innerH - 10);
    }
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${b.label} (${b.unit})`, cx, height - 20);
  });

  return canvas.toDataURL('image/png');
}

export function exportExecutiveAssessmentPdfDetailed(
  reportTypeOrOptions: ExecutiveReportType | PdfExportOptions,
  bundle: EnvironmentBundle,
  history?: HistoricalResponse | null,
  comparisonBundles?: EnvironmentBundle[],
  extraOptions?: Partial<PdfExportOptions>
): PdfExportResult {
  const resolvedOptions: PdfExportOptions =
    typeof reportTypeOrOptions === 'string'
      ? {
          reportType: reportTypeOrOptions,
          orientation: extraOptions?.orientation ?? 'portrait',
          tempUnit: extraOptions?.tempUnit ?? 'C',
          windUnit: extraOptions?.windUnit ?? 'kmh',
          includeSections: { ...DEFAULT_PDF_SECTIONS, ...(extraOptions?.includeSections ?? {}) },
          operatorNotes: extraOptions?.operatorNotes ?? '',
          customTitle: extraOptions?.customTitle ?? '',
        }
      : {
          ...reportTypeOrOptions,
          includeSections: { ...DEFAULT_PDF_SECTIONS, ...reportTypeOrOptions.includeSections },
        };

  const model = buildExecutiveAssessmentModel(
    resolvedOptions.reportType,
    bundle,
    history,
    comparisonBundles,
    {
      tempUnit: resolvedOptions.tempUnit,
      windUnit: resolvedOptions.windUnit,
      operatorNotes: resolvedOptions.operatorNotes,
      customTitle: resolvedOptions.customTitle,
    }
  );

  const isLandscape = resolvedOptions.orientation === 'landscape';
  const doc = new jsPDF({
    orientation: resolvedOptions.orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const bottomLimit = pageH - 17;

  const drawMasthead = (compact: boolean) => {
    doc.setFillColor(8, 22, 42);
    doc.rect(0, 0, pageW, compact ? 20 : 34, 'F');
    doc.setFillColor(8, 145, 178);
    doc.rect(0, compact ? 19 : 33, pageW, 1.2, 'F');

    doc.setTextColor(34, 211, 238);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('AETHERGRID · PLANETARY INTELLIGENCE DOSSIER', margin, compact ? 8 : 10);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(compact ? 11.5 : 15);
    doc.text(model.title.slice(0, isLandscape ? 92 : 68), margin, compact ? 15 : 19);

    if (!compact) {
      doc.setTextColor(203, 213, 225);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.text(
        `${model.locationLabel}  |  Coords: ${model.coordsLabel}  |  Units: °${model.tempUnit} / ${model.windUnit}  |  UTC: ${model.generatedIso}`,
        margin,
        27
      );
    }
  };

  drawMasthead(false);
  let cursorY = 40;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > bottomLimit) {
      doc.addPage();
      drawMasthead(true);
      cursorY = 26;
    }
  };

  const sec = resolvedOptions.includeSections;

  // 1. KPI Summary Strip
  if (sec.kpis) {
    ensureSpace(24);
    const cardGap = 3.5;
    const cardW = (contentW - cardGap * 3) / 4;
    model.kpis.forEach((kpi, idx) => {
      const x = margin + idx * (cardW + cardGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(x, cursorY, cardW, 20, 2, 2, 'FD');

      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(kpi.label.toUpperCase(), x + 3, cursorY + 5.5);

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(kpi.value, x + 3, cursorY + 12.2);

      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(kpi.sublabel.slice(0, isLandscape ? 32 : 24), x + 3, cursorY + 17.5);
    });
    cursorY += 25;
  }

  // 2. Synthesis + Optional Operator/AI Notes
  if (sec.synthesis) {
    const narrativeLines = doc.splitTextToSize(model.narrative, contentW - 8) as string[];
    const boxH = Math.max(20, 10 + narrativeLines.length * 4.4);
    ensureSpace(boxH + 4);
    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(186, 230, 253);
    doc.roundedRect(margin, cursorY, contentW, boxH, 2, 2, 'FD');

    doc.setTextColor(8, 145, 178);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('EXECUTIVE ASSESSMENT SYNTHESIS', margin + 4, cursorY + 6);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(narrativeLines, margin + 4, cursorY + 11.5);
    cursorY += boxH + 5;

    if (model.operatorNotes) {
      const noteLines = doc.splitTextToSize(model.operatorNotes, contentW - 8) as string[];
      const noteBoxH = Math.max(18, 10 + noteLines.length * 4.3);
      ensureSpace(noteBoxH + 4);
      doc.setFillColor(255, 251, 235);
      doc.setDrawColor(253, 230, 138);
      doc.roundedRect(margin, cursorY, contentW, noteBoxH, 2, 2, 'FD');

      doc.setTextColor(180, 83, 9);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.text('OPERATOR BRIEFING & ANALYTICAL ANNOTATIONS', margin + 4, cursorY + 5.8);

      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.text(noteLines, margin + 4, cursorY + 11);
      cursorY += noteBoxH + 5;
    }
  }

  // 3. Outlook Chart
  if (sec.outlookChart) {
    const outlookImg = renderOutlookChartDataUrl(model);
    if (outlookImg) {
      const chartH = isLandscape ? 72 : 76;
      ensureSpace(chartH + 4);
      doc.addImage(outlookImg, 'PNG', margin, cursorY, contentW, chartH);
      cursorY += chartH + 5;
    }
  }

  // 4. Risk Matrix Chart
  if (sec.riskChart) {
    const riskImg = renderRiskChartDataUrl(model);
    if (riskImg) {
      const chartH = isLandscape ? 64 : 65;
      ensureSpace(chartH + 4);
      doc.addImage(riskImg, 'PNG', margin, cursorY, contentW, chartH);
      cursorY += chartH + 5;
    }
  }

  // 5. Pollutant or Comparison Chart
  if (sec.pollutantChart) {
    const thirdChartImg = renderPollutantOrComparisonChartDataUrl(model);
    if (thirdChartImg) {
      const chartH = isLandscape ? 64 : 65;
      ensureSpace(chartH + 5);
      doc.addImage(thirdChartImg, 'PNG', margin, cursorY, contentW, chartH);
      cursorY += chartH + 6;
    }
  }

  // 6. Key Telemetry Findings
  if (sec.findings && model.findings.length > 0) {
    ensureSpace(26);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('Key Telemetry Findings & Operational Indicators', margin, cursorY);
    cursorY += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    for (const finding of model.findings.slice(0, 6)) {
      const wrapped = doc.splitTextToSize(`• ${finding}`, contentW - 4) as string[];
      ensureSpace(wrapped.length * 4.4 + 3);
      doc.setTextColor(51, 65, 85);
      doc.text(wrapped, margin + 2, cursorY);
      cursorY += wrapped.length * 4.4 + 1.5;
    }
    cursorY += 4;
  }

  // 7. Formatted Structured Telemetry Table
  if (sec.dataTable) {
    const colCount = Math.max(1, model.table.headers.length);
    const colW = contentW / colCount;
    const maxRows = model.table.rows.slice(0, isLandscape ? 12 : 10);

    ensureSpace(22 + Math.min(4, maxRows.length) * 7);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(model.table.title, margin, cursorY);
    cursorY += 4.5;

    const drawTableHeader = () => {
      doc.setFillColor(15, 23, 42);
      doc.rect(margin, cursorY, contentW, 7.5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      model.table.headers.forEach((hdr, i) => {
        doc.text(hdr.slice(0, isLandscape ? 28 : 20), margin + i * colW + 2.5, cursorY + 5);
      });
      cursorY += 7.5;
    };

    drawTableHeader();

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    maxRows.forEach((row, rIdx) => {
      if (cursorY + 7 > bottomLimit) {
        doc.addPage();
        drawMasthead(true);
        cursorY = 26;
        drawTableHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
      }
      if (rIdx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, cursorY, contentW, 7, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, cursorY + 7, margin + contentW, cursorY + 7);
      doc.setTextColor(30, 41, 59);
      row.forEach((cell, cIdx) => {
        doc.text(String(cell).slice(0, isLandscape ? 30 : 22), margin + cIdx * colW + 2.5, cursorY + 4.8);
      });
      cursorY += 7;
    });

    cursorY += 7;
  }

  // 8. VERITAS Provenance & Limitations
  if (sec.provenance) {
    const methLines = doc.splitTextToSize(`Methodology: ${model.methodologyNote}`, contentW - 8) as string[];
    const discLines = doc.splitTextToSize(`Limitations: ${model.disclaimerNote}`, contentW - 8) as string[];
    const footerBoxH = 10 + (methLines.length + discLines.length) * 4.2;
    ensureSpace(footerBoxH + 2);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, cursorY, contentW, footerBoxH, 2, 2, 'FD');

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('VERITAS PROVENANCE & LIMITATIONS', margin + 4, cursorY + 5.5);

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(methLines, margin + 4, cursorY + 10.5);
    doc.text(discLines, margin + 4, cursorY + 10.5 + methLines.length * 4.2 + 1.5);
  }

  // Stamp consistent footers across all generated pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageH - 12, pageW - margin, pageH - 12);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Sources: ${model.sourcesLine}`, margin, pageH - 7);
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 7, { align: 'right' });
  }

  const safeSlug = `${bundle.location.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${resolvedOptions.reportType}`;
  const filename = `aethergrid_executive_assessment_${safeSlug}.pdf`;
  const arrayBuffer = doc.output('arraybuffer');
  const sizeKb = Math.max(1, Math.round(arrayBuffer.byteLength / 1024));
  doc.save(filename);
  return { filename, pageCount: totalPages, sizeKb };
}

export function exportExecutiveAssessmentPdf(
  reportTypeOrOptions: ExecutiveReportType | PdfExportOptions,
  bundle: EnvironmentBundle,
  history?: HistoricalResponse | null,
  comparisonBundles?: EnvironmentBundle[],
  extraOptions?: Partial<PdfExportOptions>
): string {
  return exportExecutiveAssessmentPdfDetailed(
    reportTypeOrOptions,
    bundle,
    history,
    comparisonBundles,
    extraOptions
  ).filename;
}
