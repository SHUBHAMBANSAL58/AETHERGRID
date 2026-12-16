import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  BookmarkCheck,
  BookmarkPlus,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Copy,
  Cpu,
  Download,
  History,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Workflow,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AgentRoutingProfile,
  CopilotModelOption,
  CopilotThreadSummary,
  EnvironmentBundle,
  GeoLocation,
  GroundingCitation,
  ModuleId,
  ResearchNote,
  TempUnit,
  UserRolePreset,
  VeritasVerification,
} from '../../types/aethergrid';
import {
  AETHERGRID_AGENT_DIRECTORY,
  RESEARCH_WORKFLOWS,
  type ResearchWorkflowDefinition,
} from '../../lib/agentRegistry';
import { buildProvenanceRecord, formatTemperature } from '../../lib/analytics';
import { getEnterTransition } from '../../lib/motion';
import { triggerFileDownload } from '../../lib/exporters';
import {
  appendCopilotMessageInCloud,
  createCopilotThreadInCloud,
  fetchCopilotMessages,
  fetchCopilotThreads,
} from '../../lib/firebase';
import { AttributionLine, ErrorBanner, Panel, SectionHeader } from '../ui/Primitives';

interface AgentStep {
  step: string;
  detail: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  toolsUsed?: string[];
  agentSteps?: AgentStep[];
  agentsInvoked?: AgentRoutingProfile[];
  veritasAudit?: VeritasVerification;
  groundingCitations?: GroundingCitation[];
  latencyMs?: number;
  model?: string;
  timestamp: string;
}

interface LocalThreadEntry {
  id: string;
  title: string;
  locationName: string;
  messages: ChatMessage[];
}

const LOCAL_THREADS_KEY = 'aethergrid_copilot_threads';

const COPILOT_MODELS: CopilotModelOption[] = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Default)', tier: 'standard' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fast)', tier: 'standard' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Paid Key)', tier: 'paid' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Paid Key)', tier: 'paid' },
];

const SYSTEM_PRESETS = [
  { id: 'balanced', label: 'Observatory Scientist', prompt: 'Deliver concise, telemetry-grounded environmental analysis with clear uncertainty notes.' },
  { id: 'resilience', label: 'Urban Resilience Planner', prompt: 'Emphasize urban heat-island mitigation, air quality health exposure, and infrastructure impact.' },
  { id: 'briefing', label: 'Executive 3-Bullet Brief', prompt: 'Respond with crisp executive bullet points highlighting key metrics, risks, and next actions.' },
];

const SUGGESTED_PROMPTS = [
  'Summarize current weather and air quality conditions here.',
  'What factors contributed to this environmental risk score?',
  'Compare New Delhi and Mumbai current weather and AQI.',
  'Summarize 30-day historical temperature and rain trends for Tokyo.',
];

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: { [idx: number]: { [alt: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function CopilotModule({
  location,
  bundle,
  tempUnit = 'C',
  rolePreset = 'researcher',
  user = null,
  draftQuery = null,
  onClearDraftQuery,
  onNavigate,
}: {
  location: GeoLocation;
  bundle?: EnvironmentBundle | null;
  tempUnit?: TempUnit;
  rolePreset?: UserRolePreset;
  user?: FirebaseUser | null;
  draftQuery?: { id: number; prompt: string } | null;
  onClearDraftQuery?: () => void;
  onNavigate?: (m: ModuleId) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `AETHERGRID NEXUS Copilot is ready for ${location.name}, ${location.country} (${rolePreset} lens), coordinating 19 specialist agents (NEXUS, ORBIT, ATMOS, AERIS, ATLAS, CHRONOS, PREDICT, SENTINEL, INSIGHT, HELIOS, TERRA, VECTOR, SYNAPSE, SPECTRA, ARCHIVIST, NAVIGATOR, OBSERVER, SYNTHESIS, VERITAS) over verified station tools.`,
      sources: ['Open-Meteo Forecast API', 'Open-Meteo Air Quality API'],
      timestamp: new Date().toISOString(),
    },
  ]);
  const [savedFindingIds, setSavedFindingIds] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [attachedReport, setAttachedReport] = useState<{ name: string; excerpt: string } | null>(null);
  const [cloudThreadId, setCloudThreadId] = useState<string | null>(null);
  const [savedThreads, setSavedThreads] = useState<CopilotThreadSummary[]>([]);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'chat' | 'agents' | 'workflows'>('chat');
  const [selectedModel, setSelectedModel] = useState<CopilotModelOption['id']>('gemini-4-hydrogen');
  const [groundingMode, setGroundingMode] = useState<'station-tools' | 'google-search' | 'google-maps'>('station-tools');
  const [selectedPresetId, setSelectedPresetId] = useState('balanced');
  const [customSystemRole, setCustomSystemRole] = useState(SYSTEM_PRESETS[0].prompt);
  const [workflowState, setWorkflowState] = useState<{
    id: ResearchWorkflowDefinition['id'] | null;
    status: 'idle' | 'running' | 'completed' | 'cancelled' | 'error';
    completedSteps: number;
    output: string | null;
    sources: string[];
    error: string | null;
  }>({
    id: null,
    status: 'idle',
    completedSteps: 0,
    output: null,
    sources: [],
    error: null,
  });
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [expandedEvidence, setExpandedEvidence] = useState<Record<string, boolean>>({});
  const chatAbortRef = useRef<AbortController | null>(null);
  const workflowAbortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasTts = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      chatAbortRef.current?.abort();
      workflowAbortRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!draftQuery?.prompt) return;
    setActiveView('chat');
    setInput(draftQuery.prompt);
    onClearDraftQuery?.();
  }, [draftQuery, onClearDraftQuery]);

  useEffect(() => {
    if (user) {
      fetchCopilotThreads(user.uid)
        .then(setSavedThreads)
        .catch(() => {});
    } else {
      try {
        const raw = localStorage.getItem(LOCAL_THREADS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as LocalThreadEntry[];
          setSavedThreads(parsed.map((t) => ({ id: t.id, title: t.title, locationName: t.locationName })));
        }
      } catch {
        // ignore storage failures
      }
    }
  }, [user]);

  const handleLoadThread = async (threadId: string) => {
    setSessionNotice(null);
    if (user) {
      try {
        const loaded = await fetchCopilotMessages(user.uid, threadId);
        if (loaded.length > 0) {
          setMessages(
            loaded.map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              sources: m.sources,
              timestamp: new Date().toISOString(),
            }))
          );
          setCloudThreadId(threadId);
          setSessionNotice('Loaded saved cloud briefing thread.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load saved briefing');
      }
    } else {
      try {
        const raw = localStorage.getItem(LOCAL_THREADS_KEY);
        const parsed = raw ? (JSON.parse(raw) as LocalThreadEntry[]) : [];
        const match = parsed.find((t) => t.id === threadId);
        if (match) {
          setMessages(match.messages);
          setSessionNotice(`Loaded local session: ${match.title}`);
        }
      } catch {
        // ignore
      }
    }
  };

  const handleSaveCurrentSession = async () => {
    const firstUserMsg = messages.find((m) => m.role === 'user');
    const title = firstUserMsg
      ? `${location.name}: ${firstUserMsg.content.slice(0, 60)}`
      : `${location.name} Briefing`;

    if (user) {
      try {
        const threadId = cloudThreadId ?? (await createCopilotThreadInCloud(user.uid, title, location.name));
        setCloudThreadId(threadId);
        for (const m of messages.filter((msg) => msg.id !== 'welcome')) {
          await appendCopilotMessageInCloud(user.uid, threadId, {
            role: m.role,
            content: m.content,
            sources: m.sources,
          });
        }
        const refreshed = await fetchCopilotThreads(user.uid);
        setSavedThreads(refreshed);
        setSessionNotice('Saved briefing thread to Cloud Firestore.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save thread to Firestore');
      }
      return;
    }

    try {
      const raw = localStorage.getItem(LOCAL_THREADS_KEY);
      const parsed = raw ? (JSON.parse(raw) as LocalThreadEntry[]) : [];
      const entry: LocalThreadEntry = {
        id: `local_${Date.now()}`,
        title,
        locationName: location.name,
        messages,
      };
      const next = [entry, ...parsed].slice(0, 10);
      localStorage.setItem(LOCAL_THREADS_KEY, JSON.stringify(next));
      setSavedThreads(next.map((t) => ({ id: t.id, title: t.title, locationName: t.locationName })));
      setSessionNotice('Saved briefing thread to local browser session.');
    } catch {
      setError('Unable to store local session history.');
    }
  };

  const toggleSpeakMessage = (msg: ChatMessage) => {
    if (!hasTts) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.content);
    utter.rate = 1.02;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const SpeechCtor =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ||
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as
          | (new () => BrowserSpeechRecognition)
          | undefined
      : undefined;

  const toggleVoiceDictation = () => {
    if (!SpeechCtor) return;
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
      return;
    }
    const rec = new SpeechCtor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setRecording(false);
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    setRecording(true);
    rec.start();
  };

  const handleExportBriefing = () => {
    const md = [
      `# AETHERGRID Environmental Copilot Briefing — ${location.name}, ${location.country}`,
      `Coordinates: ${location.lat.toFixed(3)}, ${location.lon.toFixed(3)} · Role Preset: ${rolePreset}`,
      `Exported: ${new Date().toISOString()}`,
      '',
      ...messages.map((m) => {
        const speaker = m.role === 'user' ? 'Operator' : 'AETHERGRID NEXUS Copilot';
        const src = m.sources?.length ? `\nSources: ${m.sources.join(', ')}` : '';
        return `## ${speaker} (${new Date(m.timestamp).toLocaleString()})\n${m.content}${src}\n`;
      }),
    ].join('\n');
    triggerFileDownload(
      `aethergrid_copilot_${location.name.toLowerCase().replace(/\s+/g, '_')}.md`,
      'text/markdown;charset=utf-8;',
      md
    );
  };

  const handleSaveFindingToNotebook = (msg: ChatMessage) => {
    try {
      const key = 'aethergrid_research_notes';
      const raw = localStorage.getItem(key);
      const existing: ResearchNote[] = raw ? (JSON.parse(raw) as ResearchNote[]) : [];
      const snapshot =
        bundle && bundle.location.name === location.name
          ? `Temp ${formatTemperature(bundle.current.temperatureC, tempUnit)} · AQI ${bundle.airQuality.usAqi ?? '—'} · PM2.5 ${bundle.airQuality.pm25?.toFixed(1) ?? '—'} µg/m³ · Risk ${bundle.risk.overallScore ?? '—'}/100`
          : `Station ${location.name} (${location.lat.toFixed(2)}, ${location.lon.toFixed(2)})`;
      const agentList = msg.agentsInvoked?.map((a) => a.id).join(', ') || 'NEXUS';
      const note: ResearchNote = {
        id: `note_${Date.now()}`,
        title: `Copilot Finding (${agentList}) — ${location.name}`.slice(0, 120),
        locationName: location.name,
        lat: location.lat,
        lon: location.lon,
        category: 'observation',
        body: msg.content.slice(0, 2000),
        metricsSnapshot: snapshot,
        createdAt: new Date().toISOString(),
      };
      const next = [note, ...existing].slice(0, 50);
      localStorage.setItem(key, JSON.stringify(next));
      setSavedFindingIds((prev) => (prev.includes(msg.id) ? prev : [...prev, msg.id]));
      setSessionNotice(`Saved Copilot finding to Field Research Notebook for ${location.name}.`);
    } catch {
      setError('Unable to save finding to Research Notebook.');
    }
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 512_000) {
      setError('Attached report must be smaller than 500 KB.');
      return;
    }
    try {
      const text = await file.text();
      const excerpt = text.replace(/\r\n/g, '\n').trim().slice(0, 1100);
      if (!excerpt) {
        setError('Attached file contained no readable text.');
        return;
      }
      setAttachedReport({ name: file.name.slice(0, 60), excerpt });
      setError(null);
    } catch {
      setError('Unable to read attached file.');
    }
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      const citationLine = msg.sources?.length ? `\n\nSources: ${msg.sources.join(', ')}` : '';
      await navigator.clipboard.writeText(`${msg.content}${citationLine}`);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => {
        setCopiedMsgId((curr) => (curr === msg.id ? null : curr));
      }, 1800);
    } catch {
      setError('Clipboard write is unavailable in this browser context.');
    }
  };

  const handleCancelChat = () => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    setLoading(false);
    setSessionNotice('Cancelled in-flight Copilot query cleanly.');
  };

  const sendQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || loading) return;

    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;

    const fullPrompt = attachedReport
      ? `${q}\n\n[User-attached environmental snippet (${attachedReport.name})]:\n${attachedReport.excerpt}`.slice(0, 1950)
      : q;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: attachedReport ? `${q} (Attached: ${attachedReport.name})` : q,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setAttachedReport(null);
    setLoading(true);
    setError(null);
    setSessionNotice(null);

    try {
      const res = await fetch('/api/copilot/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          question: fullPrompt,
          location,
          model: selectedModel,
          groundingMode,
          systemRole: customSystemRole,
          activeContext: `Station ${location.name} (${location.lat.toFixed(2)}, ${location.lon.toFixed(2)}) · Role Preset: ${rolePreset}`,
          history: nextHistory
            .filter((m) => m.id !== 'welcome')
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          sources: data.sources ?? [],
          toolsUsed: data.toolsUsed ?? [],
          agentSteps: data.agentSteps ?? [],
          agentsInvoked: data.agentsInvoked ?? [],
          veritasAudit: data.veritasAudit,
          groundingCitations: data.groundingCitations ?? [],
          latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
          model: data.model,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Copilot service unavailable');
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      setLoading(false);
    }
  };

  const handleCancelWorkflow = () => {
    workflowAbortRef.current?.abort();
    setWorkflowState((prev) => ({
      ...prev,
      status: 'cancelled',
    }));
  };

  const handleRunWorkflow = async (wf: ResearchWorkflowDefinition) => {
    workflowAbortRef.current?.abort();
    const controller = new AbortController();
    workflowAbortRef.current = controller;

    setWorkflowState({
      id: wf.id,
      status: 'running',
      completedSteps: 0,
      output: null,
      sources: [],
      error: null,
    });

    try {
      const collectedSources = new Set<string>();
      const findings: string[] = [
        `# ${wf.title} — ${location.name}, ${location.country}`,
        `Lead Agents: ${wf.leadAgents.join(' → ')}`,
        `Executed: ${new Date().toISOString()}`,
        '',
      ];

      if (wf.id === 'location-briefing') {
        const bundleRes = await fetch(
          `/api/environment/bundle?lat=${location.lat}&lon=${location.lon}&name=${encodeURIComponent(location.name)}&country=${encodeURIComponent(location.country)}`,
          { signal: controller.signal }
        );
        const b = (await bundleRes.json()) as EnvironmentBundle;
        if (!bundleRes.ok) throw new Error((b as unknown as { error?: string }).error || 'Bundle fetch failed');
        collectedSources.add(b.sources.weather);
        collectedSources.add(b.sources.airQuality);
        setWorkflowState((prev) => ({ ...prev, completedSteps: 1 }));

        const prov = buildProvenanceRecord(b);
        findings.push(
          `## Step 1: Verified Surface & Air Quality Telemetry`,
          `- Temperature: ${formatTemperature(b.current.temperatureC, tempUnit)} (${b.current.weatherLabel})`,
          `- Air Quality: ${b.airQuality.usAqi ?? 'Unavailable'} US AQI (${b.airQuality.aqiCategory}) · PM2.5 ${b.airQuality.pm25?.toFixed(1) ?? '—'} µg/m³`,
          `- Composite Risk: ${b.risk.overallScore ?? 'Unavailable'}/100 (${b.risk.overallLevel})`,
          `- Freshness: ${b.dataFreshnessMinutes} min · Hourly Weather Coverage: ${prov[0]?.completenessPct ?? 0}%`,
          ''
        );
        setWorkflowState((prev) => ({ ...prev, completedSteps: 2 }));

        const copRes = await fetch('/api/copilot/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            question: `Provide a concise 3-bullet operational situation briefing for ${location.name} citing observed temperature, US AQI, and explainable risk level.`,
            location,
            model: selectedModel,
            groundingMode: 'station-tools',
            systemRole: customSystemRole,
            activeContext: `Automated Workflow: ${wf.title}`,
            history: [],
          }),
        });
        const copData = await copRes.json();
        if (!copRes.ok) throw new Error(copData.error || 'Copilot briefing failed');
        (copData.sources ?? []).forEach((s: string) => collectedSources.add(s));
        findings.push(`## Step 3: NEXUS + VERITAS Synthesis (${copData.veritasAudit?.status?.toUpperCase() ?? 'AUDITED'})`, copData.answer);
      } else if (wf.id === 'city-benchmark') {
        const res = await fetch('/api/compare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            cities: [
              location,
              { id: 'del', name: 'New Delhi', country: 'India', lat: 28.6139, lon: 77.209 },
              { id: 'tyo', name: 'Tokyo', country: 'Japan', lat: 35.6762, lon: 139.6503 },
              { id: 'lon', name: 'London', country: 'United Kingdom', lat: 51.5072, lon: -0.1276 },
              { id: 'rek', name: 'Reykjavik', country: 'Iceland', lat: 64.1466, lon: -21.9426 },
            ].slice(0, 5),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Multi-city compare failed');
        const rows = (data.bundles ?? []) as EnvironmentBundle[];
        setWorkflowState((prev) => ({ ...prev, completedSteps: 1 }));
        rows.forEach((r) => {
          collectedSources.add(r.sources.weather);
          collectedSources.add(r.sources.airQuality);
        });
        const sorted = [...rows].sort((a, b) => (b.airQuality.usAqi ?? -1) - (a.airQuality.usAqi ?? -1));
        findings.push(
          `## Step 1–2: Synchronized Station Comparison (${sorted.length} stations)`,
          ...sorted.map(
            (r, i) =>
              `${i + 1}. **${r.location.name}, ${r.location.country}** — Temp ${formatTemperature(r.current.temperatureC, tempUnit)}, US AQI ${r.airQuality.usAqi ?? '—'} (${r.airQuality.aqiCategory}), Risk ${r.risk.overallScore ?? '—'}/100`
          ),
          '',
          `Note: Missing upstream values stay omitted or labeled "—"; never zero-coerced.`
        );
        setWorkflowState((prev) => ({ ...prev, completedSteps: 2 }));
      } else if (wf.id === 'data-quality-audit') {
        const bRes = await fetch(
          `/api/environment/bundle?lat=${location.lat}&lon=${location.lon}&name=${encodeURIComponent(location.name)}&country=${encodeURIComponent(location.country)}`,
          { signal: controller.signal }
        );
        const b = (await bRes.json()) as EnvironmentBundle;
        if (!bRes.ok) throw new Error('Bundle fetch failed');
        const prov = buildProvenanceRecord(b);
        collectedSources.add(b.sources.weather);
        collectedSources.add(b.sources.airQuality);
        setWorkflowState((prev) => ({ ...prev, completedSteps: 1 }));

        const nasaRes = await fetch(
          `/api/research/datasets?lat=${location.lat}&lon=${location.lon}&name=${encodeURIComponent(location.name)}&country=${encodeURIComponent(location.country)}`,
          { signal: controller.signal }
        );
        const nasa = await nasaRes.json();
        setWorkflowState((prev) => ({ ...prev, completedSteps: 2 }));
        if (nasa?.nasaPower?.source) collectedSources.add(nasa.nasaPower.source);

        findings.push(
          `## Step 1: Provenance & Hourly Completeness`,
          ...prov.map((p) => `- **${p.dataset}**: ${p.completenessPct}% complete (${p.provider})`),
          '',
          `## Step 2: Independent Satellite Cross-Validation (NASA POWER)`,
          `- Status: ${nasa?.nasaPower?.status?.toUpperCase() ?? 'UNAVAILABLE'}`,
          `- NASA T2M Mean: ${nasa?.nasaPower?.meanTemp2mC !== null && nasa?.nasaPower?.meanTemp2mC !== undefined ? `${nasa.nasaPower.meanTemp2mC}°C` : 'Unavailable'}`,
          `- Open-Meteo ERA5 Mean: ${nasa?.openMeteoComparison?.recentMeanTempC !== null && nasa?.openMeteoComparison?.recentMeanTempC !== undefined ? `${nasa.openMeteoComparison.recentMeanTempC}°C` : 'Unavailable'}`,
          `- Inter-Dataset Delta: ${nasa?.openMeteoComparison?.tempDeltaC !== null && nasa?.openMeteoComparison?.tempDeltaC !== undefined ? `${nasa.openMeteoComparison.tempDeltaC}°C` : '—'}`
        );
      } else if (wf.id === 'historical-anomaly') {
        const mlRes = await fetch('/api/ml/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ location, windowDays: 30 }),
        });
        const ml = await mlRes.json();
        if (!mlRes.ok) throw new Error(ml.error || 'ML pipeline failed');
        collectedSources.add('Open-Meteo ERA5 Historical Archive');
        setWorkflowState((prev) => ({ ...prev, completedSteps: 2 }));
        const anomalies = (ml.anomalies ?? []).filter((a: { isAnomaly: boolean }) => a.isAnomaly);
        findings.push(
          `## Step 1–2: 30-Day Statistical ML Evaluation`,
          `- Rolling Z-Score Anomalies (|z| >= 1.8): ${anomalies.length} day(s) flagged`,
          `- OLS Linear Trend: ${ml.trend ? `${ml.trend.slopePer30Days >= 0 ? '+' : ''}${ml.trend.slopePer30Days}°C / 30d (R²=${ml.trend.rSquared})` : 'Unavailable'}`,
          `- 7-Day Holdout Accuracy: ${ml.forecastEval ? `MAE ${ml.forecastEval.mae}°C · RMSE ${ml.forecastEval.rmse}°C` : 'Unavailable'}`,
          '',
          `Caveat: 30-day OLS slopes reflect short-term synoptic variability, not long-term climate normals.`
        );
      } else if (wf.id === 'comprehensive-research-report') {
        const bundleRes = await fetch(
          `/api/environment/bundle?lat=${location.lat}&lon=${location.lon}&name=${encodeURIComponent(location.name)}&country=${encodeURIComponent(location.country)}`,
          { signal: controller.signal }
        );
        const b = (await bundleRes.json()) as EnvironmentBundle;
        if (!bundleRes.ok) throw new Error((b as unknown as { error?: string }).error || 'Bundle fetch failed');
        collectedSources.add(b.sources.weather);
        collectedSources.add(b.sources.airQuality);
        const prov = buildProvenanceRecord(b);
        setWorkflowState((prev) => ({ ...prev, completedSteps: 1 }));

        const [mlRes, nasaRes] = await Promise.all([
          fetch('/api/ml/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({ location, windowDays: 30 }),
          }),
          fetch(
            `/api/research/datasets?lat=${location.lat}&lon=${location.lon}&name=${encodeURIComponent(location.name)}&country=${encodeURIComponent(location.country)}`,
            { signal: controller.signal }
          ),
        ]);
        const ml = await mlRes.json();
        if (!mlRes.ok) throw new Error(ml.error || '30-day ML pipeline failed');
        collectedSources.add('Open-Meteo ERA5 Historical Archive');
        setWorkflowState((prev) => ({ ...prev, completedSteps: 2 }));

        const nasa = await nasaRes.json();
        if (nasa?.nasaPower?.source) collectedSources.add(nasa.nasaPower.source);
        setWorkflowState((prev) => ({ ...prev, completedSteps: 3 }));

        const anomalies = (ml.anomalies ?? []).filter((a: { isAnomaly: boolean }) => a.isAnomaly);
        findings.push(
          `## Step 1: Verified Surface & Particulate Baseline`,
          `- Temp: ${formatTemperature(b.current.temperatureC, tempUnit)} (${b.current.weatherLabel}) · US AQI ${b.airQuality.usAqi ?? '—'} (${b.airQuality.aqiCategory}) · Composite Risk ${b.risk.overallScore ?? '—'}/100 (${b.risk.overallLevel})`,
          `- Hourly Weather Completeness: ${prov[0]?.completenessPct ?? 0}% (${b.dataFreshnessMinutes} min old)`,
          '',
          `## Step 2: 30-Day ERA5 Statistical ML Diagnostics`,
          `- Flagged Anomalies (|z| >= 1.8): ${anomalies.length} day(s) · OLS Trend: ${ml.trend ? `${ml.trend.slopePer30Days >= 0 ? '+' : ''}${ml.trend.slopePer30Days}°C / 30d (R²=${ml.trend.rSquared})` : 'Unavailable'}`,
          `- Holdout Error: ${ml.forecastEval ? `MAE ${ml.forecastEval.mae}°C · RMSE ${ml.forecastEval.rmse}°C` : 'Unavailable'}`,
          '',
          `## Step 3: NASA POWER Satellite Cross-Validation`,
          `- Status: ${nasa?.nasaPower?.status?.toUpperCase() ?? 'UNAVAILABLE'} · NASA T2M: ${nasa?.nasaPower?.meanTemp2mC ?? '—'}°C · ERA5 Mean: ${nasa?.openMeteoComparison?.recentMeanTempC ?? '—'}°C (Δ ${nasa?.openMeteoComparison?.tempDeltaC ?? '—'}°C)`,
          ''
        );

        const copRes = await fetch('/api/copilot/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            question: `Produce a 4-bullet executive scientific research synthesis for ${location.name} integrating current weather & AQI, the 30-day OLS trend (${ml.trend?.slopePer30Days ?? 'N/A'}°C/30d) and ${anomalies.length} z-score anomalies, plus NASA POWER satellite parity (delta ${nasa?.openMeteoComparison?.tempDeltaC ?? 'N/A'}°C).`,
            location,
            model: selectedModel,
            groundingMode: 'station-tools',
            systemRole: customSystemRole,
            activeContext: `Automated Workflow: ${wf.title}`,
            history: [],
          }),
        });
        const copData = await copRes.json();
        if (!copRes.ok) throw new Error(copData.error || 'Executive synthesis failed');
        (copData.sources ?? []).forEach((s: string) => collectedSources.add(s));
        findings.push(
          `## Step 4: NEXUS + VERITAS Executive Dossier (${copData.veritasAudit?.status?.toUpperCase() ?? 'AUDITED'})`,
          copData.answer
        );
      }

      if (controller.signal.aborted) return;

      setWorkflowState({
        id: wf.id,
        status: 'completed',
        completedSteps: wf.steps.length,
        output: findings.join('\n'),
        sources: Array.from(collectedSources),
        error: null,
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setWorkflowState((prev) => ({ ...prev, status: 'cancelled' }));
        return;
      }
      setWorkflowState((prev) => ({
        ...prev,
        status: 'error',
        error: err instanceof Error ? err.message : 'Workflow execution failed',
      }));
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Multi-Agent AI Observatory"
        title={`AI Environmental Copilot — ${location.name}`}
        subtitle="19 specialist planetary agents coordinated by NEXUS with deterministic VERITAS evidence auditing"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border ag-hairline p-0.5 text-xs ag-surface-1">
              {(
                [
                  { id: 'chat', label: 'Copilot Chat', icon: Bot },
                  { id: 'agents', label: 'Agent Observatory', icon: Cpu },
                  { id: 'workflows', label: 'Automated Workflows', icon: Workflow },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveView(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                      activeView === tab.id
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleSaveCurrentSession}
              disabled={messages.length <= 1}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5 text-cyan-500" />
              {user ? 'Save to Cloud' : 'Save Session'}
            </button>
            <button
              type="button"
              onClick={handleExportBriefing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export
            </button>
          </div>
        }
      />

      {sessionNotice && (
        <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">{sessionNotice}</div>
      )}

      {bundle && bundle.location.name === location.name && (
        <Panel className="!py-2.5 !px-4 flex flex-wrap items-center justify-between gap-4 text-xs font-mono tabular-nums">
          <span className="text-cyan-600 dark:text-cyan-400 font-semibold">Live Grounding Context</span>
          <div className="flex flex-wrap items-center gap-4 text-slate-700 dark:text-slate-300">
            <span>Temp {formatTemperature(bundle.current.temperatureC, tempUnit)}</span>
            <span>US AQI {bundle.airQuality.usAqi ?? '—'}</span>
            <span>PM2.5 {bundle.airQuality.pm25 !== null ? `${bundle.airQuality.pm25.toFixed(1)} µg/m³` : '—'}</span>
            <span>Risk {bundle.risk.overallScore ?? '—'}/100</span>
          </div>
        </Panel>
      )}

      {activeView === 'agents' && (
        <div className="space-y-4">
          <Panel className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-3">
            <div>
              Inspect every specialist agent registered in NEXUS, its exact authorized tools, and strict telemetry boundaries.
            </div>
            <span className="font-mono text-cyan-600 dark:text-cyan-400">
              {AETHERGRID_AGENT_DIRECTORY.length} Specialist Agents Active
            </span>
          </Panel>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {AETHERGRID_AGENT_DIRECTORY.map((agent) => (
              <Panel key={agent.id} className="space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                      {agent.codename}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {agent.role}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {agent.specialty}
                  </p>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Authorized Tools: <span className="text-slate-700 dark:text-slate-200">{agent.authorizedTools.join(', ')}</span>
                  </div>
                </div>
                <div className="pt-2.5 border-t ag-hairline flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">{agent.dataBoundary}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('chat');
                      setInput(`@${agent.id} Analyze ${location.name}: `);
                    }}
                    className="shrink-0 px-2.5 py-1 rounded-lg border ag-hairline hover:border-cyan-500/50 text-cyan-600 dark:text-cyan-400 font-medium"
                  >
                    Ask {agent.id}
                  </button>
                </div>
              </Panel>
            ))}
          </div>
        </div>
      )}

      {activeView === 'workflows' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {RESEARCH_WORKFLOWS.map((wf) => {
              const isThis = workflowState.id === wf.id;
              const isRunning = isThis && workflowState.status === 'running';
              return (
                <Panel key={wf.id} className="space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{wf.title}</h3>
                      <span className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400">
                        {wf.leadAgents.join(' · ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{wf.description}</p>
                    <ol className="space-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
                      {wf.steps.map((step, idx) => {
                        const stepDone = isThis && workflowState.completedSteps > idx;
                        const stepActive = isRunning && workflowState.completedSteps === idx;
                        return (
                          <li key={step} className="flex items-center gap-1.5">
                            {stepDone ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            ) : stepActive ? (
                              <Loader2 className="w-3.5 h-3.5 text-cyan-500 animate-spin shrink-0" />
                            ) : (
                              <span className="w-3.5 h-3.5 text-center text-[10px] shrink-0">{idx + 1}.</span>
                            )}
                            <span className={stepDone ? 'text-slate-800 dark:text-slate-200' : ''}>{step}</span>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                  <div className="pt-2 border-t ag-hairline flex items-center justify-between gap-2">
                    {isRunning ? (
                      <button
                        type="button"
                        onClick={handleCancelWorkflow}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Square className="w-3 h-3" />
                        Cancel Run
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRunWorkflow(wf)}
                        disabled={workflowState.status === 'running'}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white"
                      >
                        <Play className="w-3 h-3" />
                        Run for {location.name}
                      </button>
                    )}
                    {isThis && workflowState.status !== 'idle' && (
                      <span className="text-[11px] font-mono uppercase text-slate-500 dark:text-slate-400">
                        {workflowState.status}
                      </span>
                    )}
                  </div>
                </Panel>
              );
            })}
          </div>

          {workflowState.error && <ErrorBanner title="Workflow Notice" message={workflowState.error} />}
          {workflowState.status === 'cancelled' && (
            <Panel className="!py-3 flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 font-mono">
              <XCircle className="w-4 h-4 shrink-0" />
              Workflow run cancelled cleanly via AbortController.
            </Panel>
          )}
          {workflowState.output && (
            <Panel className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b ag-hairline pb-2.5">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Verified Workflow Output
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `aethergrid_workflow_${location.name.toLowerCase().replace(/\s+/g, '_')}.md`,
                        'text/markdown;charset=utf-8;',
                        workflowState.output || ''
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border ag-hairline hover:border-cyan-500/50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download MD
                  </button>
                </div>
              </div>
              <div className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200 max-h-96 overflow-y-auto">
                {workflowState.output}
              </div>
              <AttributionLine items={workflowState.sources} />
            </Panel>
          )}
        </div>
      )}

      {activeView === 'chat' && (
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="space-y-4 lg:col-span-1">
          <Panel className="space-y-3 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200">Model & Grounding Mode</div>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Gemini Model</span>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value as CopilotModelOption['id'])}
                className="w-full px-2.5 py-1.5 rounded-lg border ag-hairline ag-surface-1 text-xs"
              >
                {COPILOT_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Grounding Channel</span>
              <select
                value={groundingMode}
                onChange={(e) =>
                  setGroundingMode(e.target.value as 'station-tools' | 'google-search' | 'google-maps')
                }
                className="w-full px-2.5 py-1.5 rounded-lg border ag-hairline ag-surface-1 text-xs"
              >
                <option value="station-tools">Station Tools (Open-Meteo)</option>
                <option value="google-search">Google Search</option>
                <option value="google-maps">Google Maps</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Analyst Persona</span>
              <select
                value={selectedPresetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedPresetId(id);
                  const found = SYSTEM_PRESETS.find((p) => p.id === id);
                  if (found) setCustomSystemRole(found.prompt);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border ag-hairline ag-surface-1 text-xs"
              >
                {SYSTEM_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <textarea
              rows={3}
              value={customSystemRole}
              onChange={(e) => setCustomSystemRole(e.target.value)}
              aria-label="Custom system prompt instructions"
              className="w-full px-2.5 py-2 rounded-lg border ag-hairline ag-surface-1 text-[11px] leading-relaxed resize-y"
            />
          </Panel>

          <Panel className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
              Suggested Briefings
            </h3>
            <div className="space-y-2">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuestion(prompt)}
                  className="w-full text-left p-2.5 rounded-xl border ag-hairline hover:border-cyan-500/60 text-xs text-slate-700 dark:text-slate-300 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </Panel>

          <Panel className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-violet-500" />
              VERITAS Grounding Policy
            </div>
            <p className="leading-relaxed">
              Every response is routed by NEXUS to specialized planetary agents and audited by deterministic VERITAS checks for source citations and telemetry alignment.
            </p>
          </Panel>

          <Panel className="space-y-2 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-cyan-500" />
              Saved Sessions ({savedThreads.length})
            </div>
            {savedThreads.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                No saved threads yet. Run a briefing and use Save Session above to store it.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {savedThreads.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleLoadThread(t.id)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg border ag-hairline hover:border-cyan-500/50 truncate text-slate-600 dark:text-slate-300"
                  >
                    {t.title}
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <Panel
          className={`lg:col-span-3 flex flex-col min-h-[540px] transition-colors ${
            loading ? 'border-violet-500/45' : ''
          }`}
        >
          <div className="flex-1 space-y-4 overflow-y-auto pr-1 max-h-[460px]">
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                {...getEnterTransition('fast')}
                className={`p-4 rounded-2xl border ${
                  msg.role === 'user'
                    ? 'border-cyan-500/35 bg-cyan-500/8 ml-auto max-w-2xl'
                    : 'ag-hairline ag-surface-1 max-w-3xl'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                    {msg.role === 'assistant' && <Bot className="w-3.5 h-3.5 text-cyan-500" />}
                    {msg.role === 'user' ? 'Operator' : 'AETHERGRID NEXUS'}
                  </span>
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    {msg.latencyMs !== undefined && (
                      <span className="text-[10px] text-slate-400">{(msg.latencyMs / 1000).toFixed(1)}s</span>
                    )}
                    {msg.role === 'assistant' && hasTts && (
                      <button
                        type="button"
                        onClick={() => toggleSpeakMessage(msg)}
                        aria-label={speakingId === msg.id ? 'Stop reading briefing' : 'Read briefing aloud'}
                        title={speakingId === msg.id ? 'Stop Read Aloud' : 'Read Briefing Aloud'}
                        className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800/70 text-slate-500 hover:text-cyan-500 transition-colors"
                      >
                        {speakingId === msg.id ? <VolumeX className="w-3.5 h-3.5 text-amber-500" /> : <Volume2 className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    {msg.role === 'assistant' && msg.id !== 'welcome' && (
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msg)}
                        aria-label="Copy briefing text"
                        title="Copy briefing text"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border ag-hairline text-[10px] font-sans font-medium text-slate-600 dark:text-slate-300 hover:border-cyan-500/50 transition-colors"
                      >
                        {copiedMsgId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy
                          </>
                        )}
                      </button>
                    )}
                    {msg.role === 'assistant' && msg.id !== 'welcome' && (
                      <button
                        type="button"
                        onClick={() => handleSaveFindingToNotebook(msg)}
                        aria-label="Save finding to Research Notebook"
                        title="Save finding to Research Notebook"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-sans font-medium transition-colors ${
                          savedFindingIds.includes(msg.id)
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                            : 'ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/50'
                        }`}
                      >
                        {savedFindingIds.includes(msg.id) ? (
                          <>
                            <BookmarkCheck className="w-3 h-3" />
                            Saved to Notebook
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3 h-3" />
                            Save Finding
                          </>
                        )}
                      </button>
                    )}
                    <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                  </div>
                </div>

                {msg.agentsInvoked && msg.agentsInvoked.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    {msg.agentsInvoked.map((ag) => (
                      <span
                        key={ag.id}
                        title={`${ag.specialty} — ${ag.reason}`}
                        className="text-[10px] font-mono px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"
                      >
                        {ag.codename}
                      </span>
                    ))}
                    {msg.veritasAudit && (
                      <span
                        title={msg.veritasAudit.notes.join(' | ')}
                        className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border ${
                          msg.veritasAudit.status === 'verified'
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        VERITAS {msg.veritasAudit.status.toUpperCase()} ({msg.veritasAudit.numericMatches}/{msg.veritasAudit.totalCandidateNumbers} nums)
                      </span>
                    )}
                  </div>
                )}

                <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {msg.content}
                </div>
                {((msg.agentSteps && msg.agentSteps.length > 0) || (msg.veritasAudit && msg.veritasAudit.notes.length > 0)) && (
                  <div className="mt-3 rounded-xl border ag-hairline ag-surface-2 px-3 py-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedEvidence((prev) => ({
                          ...prev,
                          [msg.id]: !(prev[msg.id] ?? true),
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-600 dark:text-cyan-400 hover:underline"
                    >
                      {(expandedEvidence[msg.id] ?? true) ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                      Observed Evidence &amp; Tool Trace ({msg.agentSteps?.length ?? 0} steps)
                    </button>
                    {(expandedEvidence[msg.id] ?? true) && (
                      <div className="mt-1.5 space-y-1 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                        {msg.agentSteps?.map((s) => (
                          <div key={s.step}>
                            <span className="text-teal-600 dark:text-teal-400">{s.step}:</span> {s.detail}
                          </div>
                        ))}
                        {msg.veritasAudit && msg.veritasAudit.notes.length > 0 && (
                          <div className="pt-1 border-t ag-hairline text-slate-500 dark:text-slate-400">
                            VERITAS Audit: {msg.veritasAudit.notes.join(' ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {msg.groundingCitations && msg.groundingCitations.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t ag-hairline space-y-1.5">
                    <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                      Grounded Web & Maps Citations ({msg.groundingCitations.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {msg.groundingCitations
                        .filter((c) => /^https?:\/\//i.test(c.uri))
                        .map((c, idx) => (
                        <a
                          key={`${c.uri}_${idx}`}
                          href={c.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] px-2 py-0.5 rounded border border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:underline"
                        >
                          {c.type === 'maps' ? 'Maps: ' : 'Web: '}
                          {c.title}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                {((msg.sources && msg.sources.length > 0) || (msg.toolsUsed && msg.toolsUsed.length > 0)) && (
                  <div className="mt-2.5 pt-2 border-t ag-hairline space-y-1">
                    {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                      <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                        Verified Tool Calls: {msg.toolsUsed.join(' · ')}
                      </div>
                    )}
                    <AttributionLine items={[...(msg.sources ?? []), msg.model]} />
                  </div>
                )}
              </motion.div>
            ))}
            {loading && (
              <div className="text-xs font-mono text-violet-600 dark:text-violet-400 py-2">
                Routing specialist agents · Retrieving Open-Meteo telemetry · Running VERITAS grounding check...
              </div>
            )}
            {onNavigate && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">Cross-check in:</span>
                <button
                  type="button"
                  onClick={() => onNavigate('risk-center')}
                  className="font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  Risk &amp; Scenario Lab
                </button>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('research-workspace')}
                  className="font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  Provenance &amp; NASA Cross-Check
                </button>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('planetary-explorer')}
                  className="font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  3D Earth
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="mt-3">
              <ErrorBanner title="Copilot Service Notice" message={error} />
            </div>
          )}

          {attachedReport && (
            <div className="mt-3 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border ag-hairline ag-surface-1 text-xs font-mono">
              <span className="truncate text-cyan-700 dark:text-cyan-300">
                Attached snippet: {attachedReport.name} ({attachedReport.excerpt.length} chars)
              </span>
              <button
                type="button"
                aria-label="Remove attached report"
                onClick={() => setAttachedReport(null)}
                className="p-0.5 text-slate-400 hover:text-rose-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            className="mt-4 pt-4 border-t ag-hairline flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,.json,.md"
              className="hidden"
              onChange={handleFileAttach}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach CSV, JSON, or text report snippet"
              title="Attach .csv, .txt, or .json report snippet"
              className="p-2 rounded-xl border ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/50 transition-colors"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <input
              type="text"
              aria-label="Ask AI Environmental Copilot"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask about weather, AQI, risk, or compare cities with ${location.name}...`}
              className="flex-1 px-3.5 py-2 text-sm rounded-xl border ag-hairline ag-surface-1 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
            />
            {SpeechCtor && (
              <button
                type="button"
                onClick={toggleVoiceDictation}
                aria-label={recording ? 'Stop voice dictation' : 'Start voice dictation'}
                title={recording ? 'Stop voice recording' : 'Voice dictation'}
                className={`p-2 rounded-xl border transition-colors ${
                  recording
                    ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                    : 'ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/50'
                }`}
              >
                {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}
            {loading ? (
              <button
                type="button"
                onClick={handleCancelChat}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl border border-rose-500/45 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="w-3.5 h-3.5" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            )}
          </form>
        </Panel>
      </div>
      )}
    </div>
  );
}


