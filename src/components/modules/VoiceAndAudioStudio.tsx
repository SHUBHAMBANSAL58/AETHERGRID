import React, { useEffect, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { AudioLines, Languages, Loader2, Mic, MicOff, Music, Radio, Save, Send, Upload } from 'lucide-react';
import type { GeoLocation } from '../../types/aethergrid';
import { saveStudioRecordInCloud } from '../../lib/firebase';
import { apiCallAiEndpoint, apiGetHealth, isStaticFallbackActive, STATIC_AI_UNAVAILABLE_MESSAGE } from '../../lib/apiClient';
import { ErrorBanner, Panel, SectionHeader } from '../ui/Primitives';

type LiveMode = 'voice' | 'translate' | 'transcribe';

function floatToPcm16Base64(floatData: Float32Array, inputRate: number, targetRate = 16000): string {
  const ratio = inputRate / targetRate;
  const outLength = Math.max(1, Math.floor(floatData.length / ratio));
  const buffer = new ArrayBuffer(outLength * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < outLength; i++) {
    const srcIdx = Math.min(floatData.length - 1, Math.floor(i * ratio));
    const clamped = Math.max(-1, Math.min(1, floatData[srcIdx]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToPcm16Float32(base64: string): Float32Array {
  const bin = atob(base64);
  const len = Math.floor(bin.length / 2);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const lo = bin.charCodeAt(i * 2);
    const hi = bin.charCodeAt(i * 2 + 1);
    const val = (hi << 8) | lo;
    const signed = val >= 0x8000 ? val - 0x10000 : val;
    out[i] = signed / 32768;
  }
  return out;
}

export function VoiceAndAudioStudio({
  location,
  user,
}: {
  location: GeoLocation;
  user: FirebaseUser | null;
}) {
  const [tab, setTab] = useState<'live' | 'file-transcribe' | 'music'>('live');

  // Live WebSocket Session State
  const [liveMode, setLiveMode] = useState<LiveMode>('voice');
  const [sourceLang, setSourceLang] = useState('English');
  const [targetLang, setTargetLang] = useState('Spanish');
  const [voiceName, setVoiceName] = useState('mirror');
  const [useThinking, setUseThinking] = useState(false);
  const [liveStatus, setLiveStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveLog, setLiveLog] = useState<{ role: 'user' | 'model' | 'tool'; text: string }[]>([]);
  const [interimText, setInterimText] = useState('');
  const [textTurn, setTextTurn] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  // File / Clip Transcription State
  const [clipRecording, setClipRecording] = useState(false);
  const [audioClipUrl, setAudioClipUrl] = useState<string | null>(null);
  const [audioMime, setAudioMime] = useState('audio/webm');
  const [fileTranscript, setFileTranscript] = useState<string | null>(null);
  const [fileTranscribeLoading, setFileTranscribeLoading] = useState(false);
  const [fileTranscribeError, setFileTranscribeError] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);

  // Lyria Music Generation State
  const [musicPrompt, setMusicPrompt] = useState(
    `Ambient atmospheric soundscape inspired by ${location.name} coastal wind telemetry, gentle warm analog pads and crisp acoustic pulse, instrumental.`
  );
  const [musicModel, setMusicModel] = useState<'lyria-3-clip-preview' | 'lyria-3-pro-preview'>('lyria-3-clip-preview');
  const [musicRefImage, setMusicRefImage] = useState<string | null>(null);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [musicResult, setMusicResult] = useState<{ audioDataUrl: string; lyrics: string | null } | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const stopLiveSession = () => {
    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'audio_end' }));
      }
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    captureCtxRef.current?.close().catch(() => {});
    captureCtxRef.current = null;

    activeSourcesRef.current.forEach((s) => {
      try {
        s.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current = [];
    playbackCtxRef.current?.close().catch(() => {});
    playbackCtxRef.current = null;
    nextStartTimeRef.current = 0;

    setLiveStatus('disconnected');
  };

  useEffect(() => {
    return () => {
      stopLiveSession();
      if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
        mediaRecRef.current.stop();
      }
    };
  }, []);

  const schedulePcm24k = (base64Pcm: string) => {
    if (!playbackCtxRef.current) {
      playbackCtxRef.current = new AudioContext({ sampleRate: 24000 });
    }
    const ctx = playbackCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const samples = base64ToPcm16Float32(base64Pcm);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  };

  const startLiveSession = async () => {
    stopLiveSession();
    setLiveError(null);
    setLiveStatus('connecting');

    try {
      if (isStaticFallbackActive()) {
        setLiveError(STATIC_AI_UNAVAILABLE_MESSAGE);
        setLiveStatus('disconnected');
        return;
      }
      const health = await apiGetHealth().catch(() => null);
      if (!health || health.runtimeMode === 'static-client') {
        setLiveError(STATIC_AI_UNAVAILABLE_MESSAGE);
        setLiveStatus('disconnected');
        return;
      }

      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = micStream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        mode: liveMode,
        sourceLang,
        targetLang,
        voiceName,
        thinking: useThinking ? '1' : '0',
      });
      const ws = new WebSocket(`${proto}//${window.location.host}/api/live-ws?${qs.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as {
            type: string;
            data?: string;
            text?: string;
            tool?: string;
            error?: string;
          };
          if (msg.type === 'ready') {
            setLiveStatus('connected');
            setInterimText('');
            setLiveLog((prev) => [...prev, { role: 'tool', text: `Live channel active (${liveMode})` }]);
          } else if (msg.type === 'audio' && msg.data) {
            schedulePcm24k(msg.data);
          } else if (msg.type === 'interrupted') {
            activeSourcesRef.current.forEach((s) => {
              try {
                s.stop();
              } catch {
                // ignore
              }
            });
            activeSourcesRef.current = [];
            nextStartTimeRef.current = 0;
          } else if (msg.type === 'interim_transcription' && msg.text) {
            setInterimText(msg.text);
          } else if (msg.type === 'input_transcription' && msg.text) {
            setInterimText('');
            setLiveLog((prev) => [...prev, { role: 'user', text: msg.text as string }]);
          } else if (msg.type === 'output_transcription' && msg.text) {
            setLiveLog((prev) => [...prev, { role: 'model', text: msg.text as string }]);
          } else if (msg.type === 'text' && msg.text) {
            setLiveLog((prev) => [...prev, { role: 'model', text: msg.text as string }]);
          } else if (msg.type === 'tool_event' && msg.tool) {
            setLiveLog((prev) => [...prev, { role: 'tool', text: `Executed ${msg.tool}` }]);
          } else if (msg.type === 'error' && msg.error) {
            setLiveError(msg.error);
            stopLiveSession();
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        setLiveError('Live WebSocket connection encountered an error.');
        stopLiveSession();
      };
      ws.onclose = () => {
        setLiveStatus('disconnected');
      };

      const capCtx = new AudioContext({ sampleRate: 16000 });
      captureCtxRef.current = capCtx;
      const source = capCtx.createMediaStreamSource(micStream);
      const processor = capCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        const input = e.inputBuffer.getChannelData(0);
        const pcmBase64 = floatToPcm16Base64(input, capCtx.sampleRate, 16000);
        ws.send(JSON.stringify({ type: 'audio', mimeType: 'audio/pcm;rate=16000', data: pcmBase64 }));
      };

      source.connect(processor);
      processor.connect(capCtx.destination);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Microphone access or Live session setup failed.');
      stopLiveSession();
    }
  };

  const handleSendTextTurn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textTurn.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'text', text: textTurn.trim(), endOfTurn: true }));
    setLiveLog((prev) => [...prev, { role: 'user', text: textTurn.trim() }]);
    setTextTurn('');
  };

  const handleToggleClipRecord = async () => {
    if (clipRecording && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setClipRecording(false);
      return;
    }
    setFileTranscribeError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        setAudioMime(blob.type || 'audio/webm');
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') setAudioClipUrl(reader.result);
        };
        reader.readAsDataURL(blob);
      };
      mediaRecRef.current = rec;
      rec.start();
      setClipRecording(true);
    } catch (err) {
      setFileTranscribeError(err instanceof Error ? err.message : 'Microphone permission denied.');
    }
  };

  const handleUploadAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAudioClipUrl(reader.result);
        setAudioMime(file.type || 'audio/mpeg');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTranscribeClip = async () => {
    if (!audioClipUrl) return;
    setFileTranscribeLoading(true);
    setFileTranscribeError(null);
    try {
      const data = await apiCallAiEndpoint<{ transcript?: string }>('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioDataUrl: audioClipUrl, mimeType: audioMime }),
      });
      setFileTranscript(data.transcript || '');
    } catch (err) {
      setFileTranscribeError(err instanceof Error ? err.message : 'Transcription failed');
    } finally {
      setFileTranscribeLoading(false);
    }
  };

  const handleGenerateMusic = async () => {
    if (!musicPrompt.trim()) return;
    setMusicLoading(true);
    setMusicError(null);
    try {
      const data = await apiCallAiEndpoint<{ audioDataUrl: string; lyrics?: string | null }>('/api/ai/music/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: musicPrompt,
          model: musicModel,
          referenceImage: musicRefImage,
        }),
      });
      setMusicResult({ audioDataUrl: data.audioDataUrl, lyrics: data.lyrics ?? null });
    } catch (err) {
      setMusicError(err instanceof Error ? err.message : 'Music generation failed');
    } finally {
      setMusicLoading(false);
    }
  };

  const saveTranscriptRecord = async (title: string, text: string) => {
    setSaveNotice(null);
    if (!user) {
      setSaveNotice('Sign in to save transcripts to Cloud Firestore.');
      return;
    }
    try {
      await saveStudioRecordInCloud(user.uid, {
        category: 'transcript',
        title,
        locationName: location.name,
        summary: text.slice(0, 480),
        payloadJson: JSON.stringify({ text }),
      });
      setSaveNotice('Saved transcript to Cloud Firestore.');
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'Save failed');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Realtime Voice & Audio Lab"
        title={`Voice, Live Translation & Audio Lab — ${location.name}`}
        subtitle="Low-latency Gemini Live Voice & Speech Translation (16kHz/24kHz PCM), Live & Clip Audio Transcription, and Lyria 3 Soundscapes"
        action={
          <div className="inline-flex rounded-xl border ag-hairline p-1 text-xs">
            {[
              { id: 'live', label: 'Live Voice / Translate', icon: Radio },
              { id: 'file-transcribe', label: 'Audio Transcription', icon: AudioLines },
              { id: 'music', label: 'Lyria Music Studio', icon: Music },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as 'live' | 'file-transcribe' | 'music')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                    tab === item.id ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        }
      />

      {saveNotice && <div className="text-xs font-mono text-emerald-500">{saveNotice}</div>}

      {tab === 'live' && (
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold">Live Channel:</span>
              {(
                [
                  { id: 'voice', label: 'Voice Assistant (gemini-4-live)' },
                  { id: 'translate', label: 'Live Translator (gemini-4-live-translate)' },
                  { id: 'transcribe', label: 'Live Transcriber (gemini-3.5-transcribe-live)' },
                ] as { id: LiveMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={liveStatus !== 'disconnected'}
                  onClick={() => setLiveMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg border transition-colors ${
                    liveMode === m.id
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                      : 'ag-hairline text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {liveStatus === 'disconnected' ? (
              <button
                type="button"
                onClick={startLiveSession}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white"
              >
                <Mic className="w-4 h-4" />
                Start Live Microphone Session
              </button>
            ) : (
              <button
                type="button"
                onClick={stopLiveSession}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-rose-600 hover:bg-rose-700 text-white"
              >
                <MicOff className="w-4 h-4" />
                Stop Live Session ({liveStatus})
              </button>
            )}
          </div>

          {(liveMode === 'translate' || liveMode === 'transcribe') && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <Languages className="w-4 h-4 text-cyan-500" />
              <label className="flex items-center gap-1.5">
                <span>{liveMode === 'transcribe' ? 'Spoken Language Hint:' : 'From:'}</span>
                <select
                  value={sourceLang}
                  onChange={(e) => setSourceLang(e.target.value)}
                  disabled={liveStatus !== 'disconnected'}
                  className="px-2 py-1 rounded border ag-hairline ag-surface-1"
                >
                  {['English', 'Spanish', 'French', 'German', 'Japanese', 'Hindi', 'Portuguese'].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </label>
              {liveMode === 'translate' && (
                <>
                  <label className="flex items-center gap-1.5">
                    <span>To:</span>
                    <select
                      value={targetLang}
                      onChange={(e) => setTargetLang(e.target.value)}
                      disabled={liveStatus !== 'disconnected'}
                      className="px-2 py-1 rounded border ag-hairline ag-surface-1"
                    >
                      {['Spanish', 'English', 'French', 'German', 'Japanese', 'Hindi', 'Portuguese'].map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>Voice:</span>
                    <select
                      value={voiceName}
                      onChange={(e) => setVoiceName(e.target.value)}
                      disabled={liveStatus !== 'disconnected'}
                      className="px-2 py-1 rounded border ag-hairline ag-surface-1"
                    >
                      <option value="mirror">Mirror Speaker</option>
                      <option value="Kore">Kore</option>
                      <option value="Zephyr">Zephyr</option>
                      <option value="Puck">Puck</option>
                      <option value="Charon">Charon</option>
                      <option value="Fenrir">Fenrir</option>
                    </select>
                  </label>
                </>
              )}
            </div>
          )}

          {liveMode === 'voice' && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={useThinking}
                  disabled={liveStatus !== 'disconnected'}
                  onChange={(e) => setUseThinking(e.target.checked)}
                />
                Enable Thinking Reasoning (LOW) &amp; Live Station Telemetry Lookup
              </label>
              <label className="inline-flex items-center gap-1.5">
                <span>Voice:</span>
                <select
                  value={voiceName === 'mirror' ? 'Zephyr' : voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  disabled={liveStatus !== 'disconnected'}
                  className="px-2 py-1 rounded border ag-hairline ag-surface-1"
                >
                  <option value="Zephyr">Zephyr</option>
                  <option value="Puck">Puck</option>
                  <option value="Kore">Kore</option>
                  <option value="Charon">Charon</option>
                  <option value="Fenrir">Fenrir</option>
                </select>
              </label>
            </div>
          )}

          {liveError && <ErrorBanner title="Live Audio Notice" message={liveError} />}

          <div className="min-h-[240px] max-h-[360px] overflow-y-auto p-3.5 rounded-xl border ag-hairline ag-surface-1 space-y-2 text-xs">
            {liveLog.length === 0 && !interimText ? (
              <div className="text-slate-500 dark:text-slate-400">
                Connect your microphone to stream 16kHz PCM audio in real time{liveMode === 'voice' ? ', or send a text turn while connected' : ''}.
              </div>
            ) : (
              <>
                {liveLog.map((entry, idx) => (
                  <div
                    key={idx}
                    className={`p-2 rounded-lg ${
                      entry.role === 'user'
                        ? 'bg-cyan-500/12 border border-cyan-500/30 ml-auto max-w-xl'
                        : entry.role === 'tool'
                        ? 'font-mono text-[11px] text-teal-600 dark:text-teal-400'
                        : 'bg-white/70 dark:bg-slate-800/70 border ag-hairline max-w-xl'
                    }`}
                  >
                    <span className="font-semibold uppercase text-[10px] mr-2 opacity-70">{entry.role}:</span>
                    <span>{entry.text}</span>
                  </div>
                ))}
                {interimText && (
                  <div className="p-2 rounded-lg border border-dashed border-cyan-500/40 text-slate-500 dark:text-slate-300 italic max-w-xl">
                    {interimText}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {liveMode === 'voice' ? (
              <form onSubmit={handleSendTextTurn} className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={textTurn}
                  onChange={(e) => setTextTurn(e.target.value)}
                  disabled={liveStatus !== 'connected'}
                  placeholder="Optional: send a text prompt to active Live session..."
                  className="flex-1 px-3 py-2 text-xs rounded-xl border ag-hairline ag-surface-1 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={liveStatus !== 'connected' || !textTurn.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-cyan-600 disabled:opacity-50 text-white"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Audio stream active mode (16kHz PCM microphone input).
              </div>
            )}
            {liveLog.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  saveTranscriptRecord(
                    `Live ${liveMode} Session (${location.name})`,
                    liveLog.map((l) => `${l.role}: ${l.text}`).join('\n')
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-xl border ag-hairline hover:border-cyan-500/50"
              >
                <Save className="w-3.5 h-3.5 text-cyan-500" />
                Save Log
              </button>
            )}
          </div>
        </Panel>
      )}

      {tab === 'file-transcribe' && (
        <Panel className="space-y-4">
          <h3 className="text-sm font-semibold">Recorded Clip & Audio File Transcription (gemini-3.5-transcribe)</h3>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleToggleClipRecord}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl text-white ${
                clipRecording ? 'bg-rose-600 hover:bg-rose-700' : 'bg-cyan-600 hover:bg-cyan-700'
              }`}
            >
              {clipRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {clipRecording ? 'Stop Recording Clip' : 'Record Field Note'}
            </button>
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl border ag-hairline hover:border-cyan-500/60 cursor-pointer">
              <Upload className="w-4 h-4 text-cyan-500" />
              <span>Upload Audio (.mp3, .wav, .webm)</span>
              <input type="file" accept="audio/*" onChange={handleUploadAudioFile} className="hidden" />
            </label>
          </div>

          {audioClipUrl && (
            <div className="space-y-3">
              <audio controls src={audioClipUrl} className="w-full" />
              <button
                type="button"
                onClick={handleTranscribeClip}
                disabled={fileTranscribeLoading}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white"
              >
                {fileTranscribeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <AudioLines className="w-4 h-4" />}
                {fileTranscribeLoading ? 'Transcribing...' : 'Transcribe with gemini-3.5-transcribe'}
              </button>
            </div>
          )}

          {fileTranscribeError && <ErrorBanner title="Transcription Notice" message={fileTranscribeError} />}

          {fileTranscript && (
            <div className="space-y-2">
              <div className="p-4 rounded-xl border ag-hairline ag-surface-1 text-sm whitespace-pre-wrap">
                {fileTranscript}
              </div>
              <button
                type="button"
                onClick={() => saveTranscriptRecord(`Audio Briefing (${location.name})`, fileTranscript)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border ag-hairline hover:border-cyan-500/50"
              >
                <Save className="w-3.5 h-3.5 text-cyan-500" />
                Save Transcript
              </button>
            </div>
          )}
        </Panel>
      )}

      {tab === 'music' && (
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Music className="w-4 h-4 text-cyan-500" />
              Environmental Soundscape & Music Studio (Lyria 3)
            </h3>
            <select
              value={musicModel}
              onChange={(e) => setMusicModel(e.target.value as 'lyria-3-clip-preview' | 'lyria-3-pro-preview')}
              className="px-2.5 py-1.5 text-xs rounded-lg border ag-hairline ag-surface-1"
            >
              <option value="lyria-3-clip-preview">lyria-3-clip-preview (30s Clip)</option>
              <option value="lyria-3-pro-preview">lyria-3-pro-preview (Full Track)</option>
            </select>
          </div>
          <textarea
            rows={3}
            value={musicPrompt}
            onChange={(e) => setMusicPrompt(e.target.value)}
            aria-label="Lyria music generation prompt"
            className="w-full px-3.5 py-2 text-sm rounded-xl border ag-hairline ag-surface-1"
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs rounded-xl border ag-hairline cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-cyan-500" />
              <span>{musicRefImage ? 'Reference Image Attached' : 'Optional Reference Image'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') setMusicRefImage(reader.result);
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            <button
              type="button"
              onClick={handleGenerateMusic}
              disabled={musicLoading || !musicPrompt.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white"
            >
              {musicLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Music className="w-4 h-4" />}
              {musicLoading ? 'Composing Audio...' : 'Generate Soundtrack'}
            </button>
          </div>

          {musicError && <ErrorBanner title="Lyria Music Notice" message={musicError} />}

          {musicResult && (
            <div className="space-y-3 p-4 rounded-xl border ag-hairline ag-surface-1">
              <audio controls src={musicResult.audioDataUrl} className="w-full" />
              {musicResult.lyrics && (
                <div className="text-xs whitespace-pre-wrap text-slate-600 dark:text-slate-300">{musicResult.lyrics}</div>
              )}
              <a
                href={musicResult.audioDataUrl}
                download={`aethergrid_soundscape_${location.name.toLowerCase().replace(/\s+/g, '_')}.mp3`}
                className="inline-block text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                Download Audio Track (.mp3)
              </a>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
