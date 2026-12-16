import React, { useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import type { User as FirebaseUser } from 'firebase/auth';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, Film, Layers, Loader2, Save, Search, Sparkles, Upload } from 'lucide-react';
import type { EnvironmentBundle, GeoLocation } from '../../types/aethergrid';
import {
  OFFLINE_SCHEMATIC_SVG,
  parseSvgLayersFromString,
  stripDangerousSvgMarkup,
  updateSvgTextByIndex,
} from '../../lib/studioUtils';
import { saveStudioRecordInCloud } from '../../lib/firebase';
import { triggerFileDownload } from '../../lib/exporters';
import { ErrorBanner, Panel, SectionHeader } from '../ui/Primitives';

interface CorpusEntry {
  id: string;
  title: string;
  text: string;
  imageDataUrl?: string;
  audioDataUrl?: string;
}

function applySvgEdits(
  baseSvg: string,
  hiddenLayerIds: Record<string, boolean>,
  layerOrder: string[],
  paletteHex: string
): string {
  const safeBase = stripDangerousSvgMarkup(DOMPurify.sanitize(baseSvg, { USE_PROFILES: { svg: true } }));
  if (typeof DOMParser === 'undefined') return safeBase;

  const doc = new DOMParser().parseFromString(safeBase, 'image/svg+xml');
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.tagName.toLowerCase() !== 'svg') return safeBase;

  const children = Array.from(svgEl.children);
  const gMap = new Map<string, Element>();
  let idx = 0;
  for (const child of children) {
    if (child.tagName.toLowerCase() === 'g') {
      const id = child.getAttribute('id') || `layer_${idx}`;
      child.setAttribute('id', id);
      gMap.set(id, child);
      idx++;
    }
  }

  // Reorder <g> layers in DOM
  for (const id of layerOrder) {
    const el = gMap.get(id);
    if (el) {
      el.setAttribute('display', hiddenLayerIds[id] ? 'none' : 'inline');
      svgEl.appendChild(el);
    }
  }

  if (paletteHex) {
    svgEl.querySelectorAll('[data-accent="true"]').forEach((node) => {
      node.setAttribute('stroke', paletteHex);
    });
  }

  const serialized = new XMLSerializer().serializeToString(svgEl);
  return DOMPurify.sanitize(serialized, { USE_PROFILES: { svg: true } });
}

export function CreativeMediaStudio({
  location,
  bundle,
  user,
}: {
  location: GeoLocation;
  bundle: EnvironmentBundle | null;
  user: FirebaseUser | null;
}) {
  const [tab, setTab] = useState<'svg' | 'video' | 'search'>('svg');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Editable-Layer SVG Studio
  const [svgPrompt, setSvgPrompt] = useState(
    `Clean scientific atmospheric telemetry diagram for ${location.name} showing troposphere layers, aerosol dispersion vectors, and station radar beacon, crisp flat vector aesthetic.`
  );
  const [svgMode, setSvgMode] = useState<'svg_layering' | 'generate' | 'transparent'>('svg_layering');
  const [svgAspect, setSvgAspect] = useState<'16:9' | '1:1' | '4:3'>('16:9');
  const [svgRefImage, setSvgRefImage] = useState<string | null>(null);
  const [svgMarkup, setSvgMarkup] = useState(OFFLINE_SCHEMATIC_SVG);
  const [previewPng, setPreviewPng] = useState<string | null>(null);
  const [hiddenLayers, setHiddenLayers] = useState<Record<string, boolean>>({});
  const [layerOrder, setLayerOrder] = useState<string[]>(() =>
    parseSvgLayersFromString(OFFLINE_SCHEMATIC_SVG).layers.map((l) => l.id)
  );
  const [paletteAccent, setPaletteAccent] = useState('');
  const [svgLoading, setSvgLoading] = useState(false);
  const [svgError, setSvgError] = useState<string | null>(null);

  // Omni Video Generation
  const [videoPrompt, setVideoPrompt] = useState(
    `Slow cinematic orbital drone glide above ${location.name} weather observatory dome under golden-hour scattered cumulus clouds, crisp atmospheric light.`
  );
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoDuration, setVideoDuration] = useState<number>(6);
  const [videoResolution, setVideoResolution] = useState<'720p' | '1080p'>('720p');
  const [videoSourceImage, setVideoSourceImage] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoResultUrl, setVideoResultUrl] = useState<string | null>(null);

  // Multimodal Embeddings Search & Match
  const [queryText, setQueryText] = useState('Coastal marine boundary layer humidity and clean dispersion');
  const [queryImage, setQueryImage] = useState<string | null>(null);
  const [queryAudio, setQueryAudio] = useState<string | null>(null);
  const [corpus, setCorpus] = useState<CorpusEntry[]>([
    {
      id: 'c_1',
      title: `${location.name} Live Station Snapshot`,
      text: bundle
        ? `${location.name} current temp ${bundle.current.temperatureC ?? 'N/A'}C, US AQI ${bundle.airQuality.usAqi ?? 'N/A'}, ${bundle.current.weatherLabel}`
        : `${location.name} metropolitan atmospheric sensor array`,
    },
    {
      id: 'c_2',
      title: 'Coastal Dispersion Corridor',
      text: 'Steady onshore marine breeze lowering PM2.5 particulate residence time and keeping humidity moderate.',
    },
    {
      id: 'c_3',
      title: 'Urban Heat Island & Inversion Alert',
      text: 'Calm nocturnal surface winds trapping nitrogen dioxide and fine particulates near asphalt basins.',
    },
    {
      id: 'c_4',
      title: 'High-Altitude Stratospheric Lidar Profile',
      text: 'Clear dry alpine column with minimal aerosol optical depth and strong solar irradiance.',
    },
  ]);
  const [newCorpusTitle, setNewCorpusTitle] = useState('');
  const [newCorpusText, setNewCorpusText] = useState('');
  const [embedResults, setEmbedResults] = useState<{ id: string; title: string; text: string; score: number }[]>([]);
  const [embedLoading, setEmbedLoading] = useState(false);
  const [embedError, setEmbedError] = useState<string | null>(null);

  const parsedSvg = useMemo(() => parseSvgLayersFromString(svgMarkup), [svgMarkup]);
  const renderedSvg = useMemo(
    () => applySvgEdits(svgMarkup, hiddenLayers, layerOrder, paletteAccent),
    [svgMarkup, hiddenLayers, layerOrder, paletteAccent]
  );

  const handleGenerateSvg = async () => {
    if (!svgPrompt.trim()) return;
    setSvgLoading(true);
    setSvgError(null);
    try {
      const res = await fetch('/api/ai/svg-layers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: svgPrompt,
          mode: svgMode,
          aspectRatio: svgAspect,
          referenceImage: svgRefImage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.svgMarkup) {
        const clean = stripDangerousSvgMarkup(DOMPurify.sanitize(data.svgMarkup, { USE_PROFILES: { svg: true } }));
        setSvgMarkup(clean);
        setHiddenLayers({});
        setLayerOrder(parseSvgLayersFromString(clean).layers.map((l) => l.id));
        setPreviewPng(data.previewDataUrl ?? null);
      } else if (data.previewDataUrl) {
        setPreviewPng(data.previewDataUrl);
      }
    } catch (err) {
      setSvgError(err instanceof Error ? err.message : 'SVG generation failed');
    } finally {
      setSvgLoading(false);
    }
  };

  const handleMoveLayer = (id: string, dir: -1 | 1) => {
    setLayerOrder((prev) => {
      const idx = prev.indexOf(id);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleGenerateVideo = async () => {
    if (!videoPrompt.trim()) return;
    setVideoLoading(true);
    setVideoError(null);
    try {
      const res = await fetch('/api/ai/video/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: videoPrompt,
          aspectRatio: videoAspect,
          duration: videoDuration,
          resolution: videoResolution,
          sourceImage: videoSourceImage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setVideoResultUrl(data.videoDataUrl);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Video generation failed');
    } finally {
      setVideoLoading(false);
    }
  };

  const handleRunEmbeddingMatch = async () => {
    if (!queryText.trim() && !queryImage && !queryAudio) return;
    setEmbedLoading(true);
    setEmbedError(null);
    try {
      const res = await fetch('/api/ai/embeddings/rank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queryText,
          queryImageDataUrl: queryImage,
          queryAudioDataUrl: queryAudio,
          corpus,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setEmbedResults(Array.isArray(data.results) ? data.results : []);
    } catch (err) {
      setEmbedError(err instanceof Error ? err.message : 'Embedding search failed');
    } finally {
      setEmbedLoading(false);
    }
  };

  const handleSaveSvgCloud = async () => {
    setSaveNotice(null);
    if (!user) {
      setSaveNotice('Sign in to save SVG schematic to Cloud Firestore.');
      return;
    }
    try {
      await saveStudioRecordInCloud(user.uid, {
        category: 'svg_layer',
        title: `SVG Diagram — ${location.name}`,
        locationName: location.name,
        summary: `${parsedSvg.layers.length} layers · ${parsedSvg.texts.length} text labels`,
        payloadJson: JSON.stringify({ svgMarkup: renderedSvg }),
      });
      setSaveNotice('Saved editable SVG schematic to Cloud Firestore.');
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'Cloud save failed');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Generative Vector & Omni Media"
        title={`Editable SVG Layers, Omni Video & Multimodal Search — ${location.name}`}
        subtitle="DOMPurify-sanitized layered vector editing (gemini-nano-banana-3), Omni text/image-to-video, and Gemini Embedding 2 cosine retrieval"
        action={
          <div className="inline-flex rounded-xl border ag-hairline p-1 text-xs">
            {[
              { id: 'svg', label: 'Editable SVG Layers', icon: Layers },
              { id: 'video', label: 'Video & Animate Image', icon: Film },
              { id: 'search', label: 'Multimodal Match', icon: Search },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as 'svg' | 'video' | 'search')}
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

      {tab === 'svg' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Panel className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Interactive Vector Stage</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSvgMarkup(OFFLINE_SCHEMATIC_SVG);
                    setHiddenLayers({});
                    setLayerOrder(parseSvgLayersFromString(OFFLINE_SCHEMATIC_SVG).layers.map((l) => l.id));
                  }}
                  className="px-2.5 py-1 text-xs rounded-lg border ag-hairline hover:border-cyan-500/50"
                >
                  Load Offline Schematic
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      `aethergrid_${location.name.toLowerCase().replace(/\s+/g, '_')}.svg`,
                      'image/svg+xml;charset=utf-8;',
                      renderedSvg
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg bg-cyan-600 text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .svg
                </button>
                <button
                  type="button"
                  onClick={handleSaveSvgCloud}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border ag-hairline"
                >
                  <Save className="w-3.5 h-3.5 text-cyan-500" />
                  Save
                </button>
              </div>
            </div>

            <div
              className="w-full min-h-[300px] rounded-xl border ag-hairline bg-slate-950 p-3 flex items-center justify-center overflow-hidden [&_svg]:w-full [&_svg]:max-h-[360px]"
              dangerouslySetInnerHTML={{ __html: renderedSvg }}
            />

            {previewPng && (
              <div className="space-y-1">
                <div className="text-xs font-mono text-slate-500">Generated Raster Preview:</div>
                <img src={previewPng} alt="Raster preview" className="rounded-xl border ag-hairline max-h-48" />
              </div>
            )}

            <div className="space-y-2 pt-2 border-t ag-hairline">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={svgMode}
                  aria-label="SVG generation mode"
                  onChange={(e) => setSvgMode(e.target.value as 'svg_layering' | 'generate' | 'transparent')}
                  className="px-2.5 py-1.5 rounded-lg border ag-hairline ag-surface-1"
                >
                  <option value="svg_layering">SVG Layering (gemini-nano-banana-3)</option>
                  <option value="generate">Standard Illustration</option>
                  <option value="transparent">Transparent Background Asset</option>
                </select>
                <select
                  value={svgAspect}
                  aria-label="SVG aspect ratio"
                  onChange={(e) => setSvgAspect(e.target.value as '16:9' | '1:1' | '4:3')}
                  className="px-2.5 py-1.5 rounded-lg border ag-hairline ag-surface-1"
                >
                  <option value="16:9">16:9</option>
                  <option value="1:1">1:1</option>
                  <option value="4:3">4:3</option>
                </select>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ag-hairline cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{svgRefImage ? 'Reference Loaded' : 'Optional Reference Image'}</span>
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
                        if (typeof reader.result === 'string') setSvgRefImage(reader.result);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {svgRefImage && (
                  <button
                    type="button"
                    onClick={() => setSvgRefImage(null)}
                    className="text-slate-500 hover:text-rose-500 underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={svgPrompt}
                onChange={(e) => setSvgPrompt(e.target.value)}
                aria-label="SVG diagram prompt"
                className="w-full px-3 py-2 text-sm rounded-xl border ag-hairline ag-surface-1"
              />
              <button
                type="button"
                onClick={handleGenerateSvg}
                disabled={svgLoading}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white"
              >
                {svgLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {svgLoading ? 'Generating Layered SVG...' : 'Generate New SVG with Nano Banana 3'}
              </button>
              {svgError && <ErrorBanner title="SVG Studio Notice" message={svgError} />}
            </div>
          </Panel>

          <Panel className="lg:col-span-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold">Layer Stack & Text Inspector</h3>
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {layerOrder.map((id, idx) => {
                const layer = parsedSvg.layers.find((l) => l.id === id);
                if (!layer) return null;
                const hidden = Boolean(hiddenLayers[id]);
                return (
                  <div key={id} className="flex items-center justify-between gap-2 p-2 rounded-lg border ag-hairline">
                    <div className="truncate font-mono">{layer.label}</div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveLayer(id, -1)}
                        disabled={idx === 0}
                        aria-label={`Move layer ${layer.label} up`}
                        className="p-1 rounded hover:bg-slate-200/50 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveLayer(id, 1)}
                        disabled={idx === layerOrder.length - 1}
                        aria-label={`Move layer ${layer.label} down`}
                        className="p-1 rounded hover:bg-slate-200/50 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHiddenLayers((prev) => ({ ...prev, [id]: !prev[id] }))}
                        aria-label={hidden ? `Show ${layer.label}` : `Hide ${layer.label}`}
                        className="p-1 rounded hover:bg-slate-200/50 dark:hover:bg-slate-800"
                      >
                        {hidden ? <EyeOff className="w-3.5 h-3.5 text-slate-400" /> : <Eye className="w-3.5 h-3.5 text-cyan-500" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {parsedSvg.texts.length > 0 && (
              <div className="space-y-2 pt-2 border-t ag-hairline">
                <div className="font-semibold">Live Editable Text Labels</div>
                {parsedSvg.texts.map((node) => (
                  <input
                    key={node.index}
                    type="text"
                    value={node.text}
                    aria-label={`Edit SVG text label ${node.index + 1}`}
                    onChange={(e) => setSvgMarkup((prev) => updateSvgTextByIndex(prev, node.index, e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border ag-hairline ag-surface-1 text-xs"
                  />
                ))}
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t ag-hairline">
              <div className="font-semibold">Vector Palette Accent</div>
              <div className="flex flex-wrap items-center gap-2">
                {['#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Apply accent ${hex}`}
                    onClick={() => setPaletteAccent(hex)}
                    className="w-6 h-6 rounded-md border ag-hairline"
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom SVG palette accent"
                  value={paletteAccent || '#22d3ee'}
                  onChange={(e) => setPaletteAccent(e.target.value)}
                  className="w-7 h-6 rounded border ag-hairline bg-transparent cursor-pointer"
                />
              </div>
            </div>
          </Panel>
        </div>
      )}

      {tab === 'video' && (
        <Panel className="space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Film className="w-4 h-4 text-cyan-500" />
            Text-to-Video & Animate Images (gemini-omni-1.2-flash)
          </h3>
          <textarea
            rows={3}
            value={videoPrompt}
            onChange={(e) => setVideoPrompt(e.target.value)}
            aria-label="Video generation prompt"
            className="w-full px-3.5 py-2 text-sm rounded-xl border ag-hairline ag-surface-1"
          />
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <select
              value={videoAspect}
              aria-label="Video aspect ratio"
              onChange={(e) => setVideoAspect(e.target.value as '16:9' | '9:16')}
              className="px-2.5 py-2 rounded-xl border ag-hairline ag-surface-1"
            >
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Vertical</option>
            </select>
            <select
              value={videoDuration}
              aria-label="Video clip duration"
              onChange={(e) => setVideoDuration(Number(e.target.value))}
              className="px-2.5 py-2 rounded-xl border ag-hairline ag-surface-1"
            >
              <option value={4}>4s Clip</option>
              <option value={6}>6s Clip</option>
              <option value={8}>8s Clip</option>
              <option value={10}>10s Clip</option>
            </select>
            <select
              value={videoResolution}
              aria-label="Video resolution"
              onChange={(e) => setVideoResolution(e.target.value as '720p' | '1080p')}
              className="px-2.5 py-2 rounded-xl border ag-hairline ag-surface-1"
            >
              <option value="720p">720p HD</option>
              <option value="1080p">1080p FHD</option>
            </select>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border ag-hairline cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-cyan-500" />
              <span>{videoSourceImage ? 'Starting Frame Image Loaded' : 'Optional Starting Image (Animate Photo)'}</span>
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
                    if (typeof reader.result === 'string') setVideoSourceImage(reader.result);
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            <button
              type="button"
              onClick={handleGenerateVideo}
              disabled={videoLoading || !videoPrompt.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white"
            >
              {videoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
              {videoLoading ? 'Rendering Video (may take ~1-2 min)...' : videoSourceImage ? 'Animate Image to Video' : 'Generate Video'}
            </button>
          </div>

          {videoError && <ErrorBanner title="Video Generation Notice" message={videoError} />}

          {videoResultUrl && (
            <div className="space-y-2">
              <video controls src={videoResultUrl} className="w-full max-w-2xl rounded-xl border ag-hairline" />
              <a
                href={videoResultUrl}
                download={`aethergrid_omni_${location.name.toLowerCase().replace(/\s+/g, '_')}.mp4`}
                className="inline-block text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                Download MP4 Clip
              </a>
            </div>
          )}
        </Panel>
      )}

      {tab === 'search' && (
        <Panel className="space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Search className="w-4 h-4 text-cyan-500" />
            Multimodal Semantic Search & Match (gemini-embedding-2)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Query text for semantic matching..."
                className="w-full px-3 py-2 text-sm rounded-xl border ag-hairline ag-surface-1"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ag-hairline cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{queryImage ? 'Query Image Loaded' : 'Optional Query Image'}</span>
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
                        if (typeof reader.result === 'string') setQueryImage(reader.result);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ag-hairline cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{queryAudio ? 'Query Audio Loaded' : 'Optional Query Audio'}</span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') setQueryAudio(reader.result);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={handleRunEmbeddingMatch}
                  disabled={embedLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white font-medium"
                >
                  {embedLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  Rank Corpus Similarity
                </button>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold">Add Field Record to Corpus</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCorpusTitle}
                  onChange={(e) => setNewCorpusTitle(e.target.value)}
                  placeholder="Record title"
                  className="w-40 px-2.5 py-1.5 rounded-lg border ag-hairline ag-surface-1"
                />
                <input
                  type="text"
                  value={newCorpusText}
                  onChange={(e) => setNewCorpusText(e.target.value)}
                  placeholder="Environmental summary text..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border ag-hairline ag-surface-1"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCorpusTitle.trim() || !newCorpusText.trim()) return;
                    setCorpus((prev) => [
                      { id: `c_${Date.now()}`, title: newCorpusTitle.trim(), text: newCorpusText.trim() },
                      ...prev,
                    ]);
                    setNewCorpusTitle('');
                    setNewCorpusText('');
                  }}
                  className="px-3 py-1.5 rounded-lg border ag-hairline hover:border-cyan-500/50"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {embedError && <ErrorBanner title="Embedding Search Notice" message={embedError} />}

          <div className="space-y-2 pt-2">
            {(embedResults.length > 0 ? embedResults : corpus.map((c) => ({ ...c, score: NaN }))).map((item) => (
              <div key={item.id} className="p-3 rounded-xl border ag-hairline flex items-center justify-between gap-4 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">{item.title}</div>
                  <div className="text-slate-600 dark:text-slate-400 truncate">{item.text}</div>
                </div>
                {Number.isFinite(item.score) && (
                  <div className="shrink-0 font-mono text-cyan-600 dark:text-cyan-400">
                    {(item.score * 100).toFixed(1)}% match
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
