import React, { useEffect, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { BookOpen, CheckCircle2, FileText, Loader2, Save, Scale, Sparkles, Upload } from 'lucide-react';
import type { EnvironmentBundle, GeoLocation, StudioRecordItem } from '../../types/aethergrid';
import { fetchStudioRecords, saveStudioRecordInCloud } from '../../lib/firebase';
import { ErrorBanner, Panel, SectionHeader } from '../ui/Primitives';

interface DecisionAnswerItem {
  name: string;
  type: 'noul' | 'choice' | 'score';
  noul?: number;
  choice?: string;
  score?: number;
  confidence: number;
  probabilities?: Record<string, number>;
  legend?: Record<string, string>;
}

export function IntelligenceSuiteModule({
  location,
  bundle,
  user,
}: {
  location: GeoLocation;
  bundle: EnvironmentBundle | null;
  user: FirebaseUser | null;
}) {
  const [activeTab, setActiveTab] = useState<'decisions' | 'docs' | 'research'>('decisions');
  const [savedRecords, setSavedRecords] = useState<StudioRecordItem[]>([]);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Calibrated Decisions State
  const defaultContext = bundle
    ? `Station: ${location.name}, ${location.country}. Observed Temp: ${bundle.current.temperatureC ?? 'N/A'}°C, Apparent: ${bundle.current.apparentTemperatureC ?? 'N/A'}°C, US AQI: ${bundle.airQuality.usAqi ?? 'N/A'} (${bundle.airQuality.aqiCategory}), PM2.5: ${bundle.airQuality.pm25 ?? 'N/A'} ug/m3, Wind: ${bundle.current.windSpeedKmh ?? 'N/A'} km/h, Composite Risk: ${bundle.risk.overallScore ?? 'N/A'}/100.`
    : `Station: ${location.name}, ${location.country}. Moderate urban heat and particulate load under sunny afternoon breeze.`;
  const [decisionContext, setDecisionContext] = useState(defaultContext);
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionAnswers, setDecisionAnswers] = useState<DecisionAnswerItem[]>([]);

  // Docs & Files Analyzer State
  const [docFile, setDocFile] = useState<{ name: string; mimeType: string; dataUrl: string; size: number } | null>(null);
  const [docPrompt, setDocPrompt] = useState(
    'Extract key environmental findings, pollutant or temperature thresholds, and actionable risk recommendations from this document.'
  );
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docAnalysis, setDocAnalysis] = useState<string | null>(null);

  // Deep Research Agent State
  const [researchTopic, setResearchTopic] = useState(
    `Analyze urban heat island dynamics, fine particulate (PM2.5) dispersion factors, and climate resilience interventions applicable to ${location.name}, ${location.country}.`
  );
  const [researchId, setResearchId] = useState<string | null>(null);
  const [researchStatus, setResearchStatus] = useState<string | null>(null);
  const [researchReport, setResearchReport] = useState<string | null>(null);
  const [researchThoughts, setResearchThoughts] = useState<string[]>([]);
  const [researchImages, setResearchImages] = useState<string[]>([]);
  const [researchError, setResearchError] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (bundle && bundle.location.name === location.name) {
      setDecisionContext(
        `Station: ${location.name}, ${location.country}. Observed Temp: ${bundle.current.temperatureC ?? 'N/A'}°C, Apparent: ${bundle.current.apparentTemperatureC ?? 'N/A'}°C, US AQI: ${bundle.airQuality.usAqi ?? 'N/A'} (${bundle.airQuality.aqiCategory}), PM2.5: ${bundle.airQuality.pm25 ?? 'N/A'} ug/m3, Wind: ${bundle.current.windSpeedKmh ?? 'N/A'} km/h, Composite Risk: ${bundle.risk.overallScore ?? 'N/A'}/100.`
      );
    }
  }, [bundle, location.name, location.country]);

  useEffect(() => {
    if (!user) return;
    fetchStudioRecords(user.uid)
      .then((items) => setSavedRecords(items.filter((i) => ['decision', 'doc_analysis', 'research'].includes(i.category))))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
      }
    };
  }, []);

  const persistStudioItem = async (
    category: 'decision' | 'doc_analysis' | 'research',
    title: string,
    summary: string,
    payload: unknown
  ) => {
    setSaveNotice(null);
    const payloadJson = JSON.stringify(payload).slice(0, 12000);
    if (user) {
      try {
        const id = await saveStudioRecordInCloud(user.uid, {
          category,
          title,
          locationName: location.name,
          summary: summary.slice(0, 480),
          payloadJson,
        });
        setSavedRecords((prev) => [{ id, category, title, locationName: location.name, summary, payloadJson }, ...prev]);
        setSaveNotice('Saved record to Cloud Firestore.');
        return;
      } catch (err) {
        setSaveNotice(err instanceof Error ? err.message : 'Cloud save failed');
      }
    }
    const localItem: StudioRecordItem = {
      id: `local_${Date.now()}`,
      category,
      title,
      locationName: location.name,
      summary: summary.slice(0, 480),
      payloadJson,
    };
    setSavedRecords((prev) => [localItem, ...prev]);
    setSaveNotice('Saved record locally (sign in for Cloud Firestore sync).');
  };

  const handleRunDecisions = async () => {
    setDecisionLoading(true);
    setDecisionError(null);
    try {
      const res = await fetch('/api/ai/decisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: decisionContext,
          questions: [
            {
              name: 'outdoor_exertion_advisory',
              type: 'noul',
              prompt: 'Should outdoor endurance operations be restricted based on current AQI and thermal stress?',
            },
            {
              name: 'operational_tier',
              type: 'choice',
              prompt: 'Select the calibrated operational response posture for this station.',
              choices: ['Normal Operations', 'Elevated Caution', 'Mitigation Protocol'],
            },
            {
              name: 'hazard_severity_index',
              type: 'score',
              prompt: 'Score overall environmental disruption severity from 0 (benign) to 4 (severe).',
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const answersMap = (data.answers ?? {}) as Record<string, Omit<DecisionAnswerItem, 'name'>>;
      const list: DecisionAnswerItem[] = Object.entries(answersMap).map(([name, val]) => ({
        name,
        ...val,
      }));
      setDecisionAnswers(list);
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Decision evaluation failed');
    } finally {
      setDecisionLoading(false);
    }
  };

  const handleDocUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        const fallbackMimeMap: Record<string, string> = {
          pdf: 'application/pdf',
          docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          csv: 'text/csv',
          txt: 'text/plain',
          md: 'text/markdown',
        };
        setDocFile({
          name: file.name,
          mimeType: file.type || fallbackMimeMap[ext] || 'application/octet-stream',
          dataUrl: reader.result,
          size: file.size,
        });
        setDocError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeDoc = async () => {
    if (!docFile) return;
    setDocLoading(true);
    setDocError(null);
    try {
      const res = await fetch('/api/ai/docs/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: docFile.name,
          mimeType: docFile.mimeType,
          fileDataUrl: docFile.dataUrl,
          prompt: docPrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setDocAnalysis(data.analysis || '');
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Document analysis failed');
    } finally {
      setDocLoading(false);
    }
  };

  const pollResearch = async (id: string) => {
    try {
      const res = await fetch(`/api/ai/research/${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setResearchStatus(data.status);
      if (data.report) setResearchReport(data.report);
      if (Array.isArray(data.thoughts)) setResearchThoughts(data.thoughts);
      if (Array.isArray(data.images)) setResearchImages(data.images);

      if (data.status === 'in_progress' || data.status === 'requires_action') {
        pollTimerRef.current = window.setTimeout(() => pollResearch(id), 8000);
      }
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Research polling failed');
      setResearchStatus('failed');
    }
  };

  const handleStartResearch = async () => {
    if (!researchTopic.trim()) return;
    if (pollTimerRef.current !== null) window.clearTimeout(pollTimerRef.current);
    setResearchError(null);
    setResearchReport(null);
    setResearchThoughts([]);
    setResearchImages([]);
    setResearchStatus('starting');
    try {
      const res = await fetch('/api/ai/research/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: researchTopic }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setResearchId(data.interactionId);
      setResearchStatus(data.status || 'in_progress');
      pollTimerRef.current = window.setTimeout(() => pollResearch(data.interactionId), 6000);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Unable to start Deep Research');
      setResearchStatus('failed');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Decision Intelligence & Deep Research"
        title={`Docs, Deep Research & Decision Triage — ${location.name}`}
        subtitle="Calibrated risk scoring (gemini-decision-1), multimodal office/PDF analysis, and autonomous multi-step Deep Research"
        action={
          <div className="inline-flex rounded-xl border ag-hairline p-1 text-xs">
            {[
              { id: 'decisions', label: 'Calibrated Decisions', icon: Scale },
              { id: 'docs', label: 'Analyze Docs & Files', icon: FileText },
              { id: 'research', label: 'Deep Research Agent', icon: BookOpen },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as 'decisions' | 'docs' | 'research')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                    activeTab === tab.id ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        }
      />

      {saveNotice && <div className="text-xs font-mono text-emerald-500">{saveNotice}</div>}

      {activeTab === 'decisions' && (
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Scale className="w-4 h-4 text-cyan-500" />
              Calibrated Environmental Triage (gemini-decision-1)
            </h3>
            {decisionAnswers.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  persistStudioItem(
                    'decision',
                    `${location.name} Calibrated Triage`,
                    decisionContext,
                    decisionAnswers
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border ag-hairline hover:border-cyan-500/50"
              >
                <Save className="w-3.5 h-3.5 text-cyan-500" />
                Save Triage
              </button>
            )}
          </div>
          <textarea
            rows={3}
            value={decisionContext}
            onChange={(e) => setDecisionContext(e.target.value)}
            aria-label="Environmental telemetry evidence for calibrated decision scoring"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border ag-hairline ag-surface-1"
          />
          <button
            type="button"
            onClick={handleRunDecisions}
            disabled={decisionLoading || !decisionContext.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white"
          >
            <Sparkles className="w-4 h-4" />
            {decisionLoading ? 'Evaluating Calibrated Rubrics...' : 'Run Calibrated Decision Matrix'}
          </button>

          {decisionError && <ErrorBanner title="Calibrated Decisions Notice" message={decisionError} />}

          {decisionAnswers.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              {decisionAnswers.map((ans, idx) => (
                <div key={`${ans.name}_${idx}`} className="p-4 rounded-xl border ag-hairline ag-surface-1 space-y-2 text-xs">
                  <div className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400">{ans.name}</div>
                  {ans.type === 'noul' && typeof ans.noul === 'number' && (
                    <div>
                      <div className="text-base font-semibold">{ans.noul >= 0.5 ? 'YES (Restricted)' : 'NO (Nominal)'}</div>
                      <div className="font-mono text-slate-500">
                        P(true): {(ans.noul * 100).toFixed(1)}% · Confidence: {(ans.confidence * 100).toFixed(1)}%
                      </div>
                    </div>
                  )}
                  {ans.type === 'choice' && ans.choice && (
                    <div className="space-y-1">
                      <div className="text-base font-semibold">{ans.choice}</div>
                      <div className="font-mono text-slate-500">Confidence: {(ans.confidence * 100).toFixed(1)}%</div>
                      {ans.probabilities && (
                        <div className="space-y-0.5 pt-1 text-[11px] font-mono text-slate-500">
                          {Object.entries(ans.probabilities).map(([opt, p]) => (
                            <div key={opt} className="flex justify-between">
                              <span>{opt}</span>
                              <span>{(p * 100).toFixed(1)}%</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {ans.type === 'score' && typeof ans.score === 'number' && (
                    <div className="space-y-1">
                      <div className="text-base font-semibold">Severity Level {ans.score} / 4</div>
                      <div className="font-mono text-slate-500">Confidence: {(ans.confidence * 100).toFixed(1)}%</div>
                      {ans.legend?.[String(ans.score)] && (
                        <p className="text-slate-600 dark:text-slate-300">{ans.legend[String(ans.score)]}</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {activeTab === 'docs' && (
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-500" />
              Analyze PDF, DOCX, XLSX, PPTX & Telemetry Logs
            </h3>
            {docAnalysis && docFile && (
              <button
                type="button"
                onClick={() => persistStudioItem('doc_analysis', docFile.name, docAnalysis, { fileName: docFile.name, docAnalysis })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border ag-hairline hover:border-cyan-500/50"
              >
                <Save className="w-3.5 h-3.5 text-cyan-500" />
                Save Summary
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/60 cursor-pointer">
              <Upload className="w-4 h-4 text-cyan-500" />
              <span>{docFile ? `${docFile.name} (${Math.round(docFile.size / 1024)} KB)` : 'Select .pdf, .docx, .xlsx, .pptx, .csv'}</span>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,.csv,.txt,.md"
                onChange={handleDocUpload}
                className="hidden"
              />
            </label>
          </div>
          <textarea
            rows={2}
            value={docPrompt}
            onChange={(e) => setDocPrompt(e.target.value)}
            aria-label="Document analysis question"
            className="w-full px-3.5 py-2 text-sm rounded-xl border ag-hairline ag-surface-1"
          />
          <button
            type="button"
            onClick={handleAnalyzeDoc}
            disabled={docLoading || !docFile}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white"
          >
            {docLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            {docLoading ? 'Analyzing Document...' : 'Analyze Document with Gemini'}
          </button>
          {docError && <ErrorBanner title="Document Analysis Notice" message={docError} />}
          {docAnalysis && (
            <div className="p-4 rounded-xl border ag-hairline ag-surface-1 text-sm whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
              {docAnalysis}
            </div>
          )}
        </Panel>
      )}

      {activeTab === 'research' && (
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-cyan-500" />
              Autonomous Deep Research Agent (deep-research-preview-04-2026)
            </h3>
            {researchReport && (
              <button
                type="button"
                onClick={() =>
                  persistStudioItem('research', researchTopic.slice(0, 80), researchReport, {
                    interactionId: researchId,
                    report: researchReport,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border ag-hairline hover:border-cyan-500/50"
              >
                <Save className="w-3.5 h-3.5 text-cyan-500" />
                Save Report
              </button>
            )}
          </div>
          <textarea
            rows={3}
            value={researchTopic}
            onChange={(e) => setResearchTopic(e.target.value)}
            aria-label="Deep research prompt"
            className="w-full px-3.5 py-2 text-sm rounded-xl border ag-hairline ag-surface-1"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleStartResearch}
              disabled={researchStatus === 'starting' || researchStatus === 'in_progress'}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white"
            >
              {researchStatus === 'starting' || researchStatus === 'in_progress' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <BookOpen className="w-4 h-4" />
              )}
              {researchStatus === 'in_progress' ? 'Researching in Background...' : 'Start Deep Research'}
            </button>
            {researchStatus && (
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Status: {researchStatus} {researchId ? `· ID ${researchId.slice(0, 12)}...` : ''}
              </span>
            )}
          </div>
          {researchError && <ErrorBanner title="Deep Research Notice" message={researchError} />}
          {researchThoughts.length > 0 && (
            <div className="space-y-1 text-xs font-mono text-slate-600 dark:text-slate-300 rounded-xl border ag-hairline ag-surface-1 px-3.5 py-2.5">
              {researchThoughts.slice(-5).map((t, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-500 shrink-0 mt-0.5" />
                  <span>{t}</span>
                </div>
              ))}
            </div>
          )}
          {researchImages.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {researchImages.map((src, idx) => (
                <img key={idx} src={src} alt={`Deep research chart ${idx + 1}`} className="rounded-xl border ag-hairline w-full" />
              ))}
            </div>
          )}
          {researchReport && (
            <div className="p-4 rounded-xl border ag-hairline ag-surface-1 text-sm whitespace-pre-wrap leading-relaxed max-h-[480px] overflow-y-auto">
              {researchReport}
            </div>
          )}
        </Panel>
      )}

      {savedRecords.length > 0 && (
        <Panel className="space-y-2.5">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Saved Intelligence Records ({savedRecords.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {savedRecords.slice(0, 6).map((r) => (
              <div key={r.id} className="p-3 rounded-xl border ag-hairline text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{r.title}</span>
                  <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">{r.category}</span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 line-clamp-2">{r.summary}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
