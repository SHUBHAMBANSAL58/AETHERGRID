import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Database, Download, MapPin, Plus, Satellite, Trash2, XCircle } from 'lucide-react';
import type {
  DatasetValidationResponse,
  EnvironmentBundle,
  GeoLocation,
  GeoStoryRecord,
  ResearchNote,
  TempUnit,
  UserRolePreset,
} from '../../types/aethergrid';
import {
  buildProvenanceRecord,
  formatCoordsDMS,
  formatTemperature,
  polylineDistanceKm,
  sphericalPolygonAreaKm2,
} from '../../lib/analytics';
import { triggerFileDownload } from '../../lib/exporters';
import { GLOBAL_MONITORING_CITIES } from '../globe/earthData';
import { AttributionLine, EmptyState, ErrorBanner, MetricTile, Panel, SectionHeader } from '../ui/Primitives';

const NOTES_STORAGE_KEY = 'aethergrid_research_notes';
const STORIES_STORAGE_KEY = 'aethergrid_geo_stories';

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function ResearchWorkspaceModule({
  bundle,
  tempUnit,
  rolePreset = 'researcher',
}: {
  bundle: EnvironmentBundle;
  tempUnit: TempUnit;
  rolePreset?: UserRolePreset;
}) {
  const [activeTab, setActiveTab] = useState<'provenance' | 'notebook' | 'geostory'>('provenance');

  // Tab 1: NASA POWER Cross-Validation State
  const [validation, setValidation] = useState<DatasetValidationResponse | null>(null);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Tab 2: Field Research Notebook State
  const [notes, setNotes] = useState<ResearchNote[]>(() => loadStoredJson<ResearchNote[]>(NOTES_STORAGE_KEY, []));
  const [noteTitle, setNoteTitle] = useState('');
  const [noteCategory, setNoteCategory] = useState<ResearchNote['category']>('observation');
  const [noteBody, setNoteBody] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);

  // Tab 3: Interactive Geo-Story Builder State
  const [stories, setStories] = useState<GeoStoryRecord[]>(() => loadStoredJson<GeoStoryRecord[]>(STORIES_STORAGE_KEY, []));
  const [storyTitle, setStoryTitle] = useState(`Regional Corridor Briefing — ${bundle.location.name}`);
  const [storyNarrative, setStoryNarrative] = useState('');
  const [waypoints, setWaypoints] = useState<GeoStoryRecord['waypoints']>(() => [
    {
      name: bundle.location.name,
      lat: bundle.location.lat,
      lon: bundle.location.lon,
      aqi: bundle.airQuality.usAqi,
      tempC: bundle.current.temperatureC,
    },
  ]);
  const [cityToAdd, setCityToAdd] = useState(GLOBAL_MONITORING_CITIES[1].id);
  const [storyError, setStoryError] = useState<string | null>(null);

  const provenanceRecords = useMemo(() => buildProvenanceRecord(bundle), [bundle]);
  const dms = useMemo(
    () => formatCoordsDMS(bundle.location.lat, bundle.location.lon),
    [bundle.location.lat, bundle.location.lon]
  );

  const corridorDistanceKm = useMemo(() => polylineDistanceKm(waypoints), [waypoints]);
  const corridorAreaKm2 = useMemo(() => sphericalPolygonAreaKm2(waypoints), [waypoints]);

  const runNasaValidation = async () => {
    setValidating(true);
    setValidationError(null);
    try {
      const url = `/api/research/datasets?lat=${bundle.location.lat}&lon=${bundle.location.lon}&name=${encodeURIComponent(bundle.location.name)}&country=${encodeURIComponent(bundle.location.country)}`;
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setValidation(data as DatasetValidationResponse);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to query NASA POWER cross-validation service');
    } finally {
      setValidating(false);
    }
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteBody.trim()) {
      setNoteError('Both a research note title and analytical observation are required.');
      return;
    }
    setNoteError(null);
    const snapshot = `Temp ${formatTemperature(bundle.current.temperatureC, tempUnit)} · AQI ${bundle.airQuality.usAqi ?? '—'} · PM2.5 ${bundle.airQuality.pm25?.toFixed(1) ?? '—'} µg/m³ · Risk ${bundle.risk.overallScore ?? '—'}/100`;
    const newNote: ResearchNote = {
      id: `note_${Date.now()}`,
      title: noteTitle.trim().slice(0, 120),
      locationName: bundle.location.name,
      lat: bundle.location.lat,
      lon: bundle.location.lon,
      category: noteCategory,
      body: noteBody.trim().slice(0, 2000),
      metricsSnapshot: snapshot,
      createdAt: new Date().toISOString(),
    };
    const next = [newNote, ...notes].slice(0, 50);
    setNotes(next);
    setNoteTitle('');
    setNoteBody('');
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage failure
    }
  };

  const handleDeleteNote = (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleExportNotesMarkdown = () => {
    const md = [
      `# AETHERGRID Field Research Notebook`,
      `Exported: ${new Date().toISOString()}`,
      '',
      ...notes.map(
        (n) =>
          `## [${n.category.toUpperCase()}] ${n.title}\n- **Station**: ${n.locationName} (${n.lat.toFixed(3)}, ${n.lon.toFixed(3)})\n- **Snapshot**: ${n.metricsSnapshot}\n- **Recorded**: ${n.createdAt}\n\n${n.body}\n`
      ),
    ].join('\n');
    triggerFileDownload('aethergrid_research_notebook.md', 'text/markdown;charset=utf-8;', md);
  };

  const handleAddWaypointCity = () => {
    const candidate: GeoLocation | undefined =
      cityToAdd === '__current__'
        ? bundle.location
        : GLOBAL_MONITORING_CITIES.find((c) => c.id === cityToAdd);
    if (!candidate) return;
    if (waypoints.some((w) => w.name === candidate.name)) return;
    if (waypoints.length >= 8) return;
    const isCurrent = Math.abs(candidate.lat - bundle.location.lat) < 0.05 && Math.abs(candidate.lon - bundle.location.lon) < 0.05;
    setWaypoints((prev) => [
      ...prev,
      {
        name: candidate.name,
        lat: candidate.lat,
        lon: candidate.lon,
        aqi: isCurrent ? bundle.airQuality.usAqi : null,
        tempC: isCurrent ? bundle.current.temperatureC : null,
      },
    ]);
  };

  const handleSaveStory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storyTitle.trim() || !storyNarrative.trim()) {
      setStoryError('Enter a briefing title and spatial narrative before saving.');
      return;
    }
    if (waypoints.length < 2) {
      setStoryError('Add at least 2 waypoints to build a geospatial corridor story.');
      return;
    }
    setStoryError(null);
    const record: GeoStoryRecord = {
      id: `story_${Date.now()}`,
      title: storyTitle.trim().slice(0, 140),
      rolePreset,
      narrative: storyNarrative.trim().slice(0, 3000),
      waypoints,
      totalDistanceKm: corridorDistanceKm,
      enclosedAreaKm2: corridorAreaKm2,
      createdAt: new Date().toISOString(),
    };
    const next = [record, ...stories].slice(0, 25);
    setStories(next);
    setStoryNarrative('');
    try {
      localStorage.setItem(STORIES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleDownloadStory = (story: GeoStoryRecord, format: 'md' | 'json') => {
    const slug = story.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40);
    if (format === 'json') {
      triggerFileDownload(`${slug}.json`, 'application/json;charset=utf-8;', JSON.stringify(story, null, 2));
      return;
    }
    const md = [
      `# ${story.title}`,
      `- **Analyst Perspective**: ${story.rolePreset}`,
      `- **Geodesic Path Length**: ${story.totalDistanceKm.toLocaleString()} km`,
      `- **Enclosed Spherical Area**: ${story.enclosedAreaKm2 > 0 ? `${story.enclosedAreaKm2.toLocaleString()} km²` : 'N/A (fewer than 3 points)'}`,
      `- **Created**: ${story.createdAt}`,
      '',
      '## Stations',
      ...story.waypoints.map(
        (w, idx) =>
          `${idx + 1}. **${w.name}** (${w.lat.toFixed(3)}°, ${w.lon.toFixed(3)}°) — Temp: ${formatTemperature(w.tempC, tempUnit)}, AQI: ${w.aqi ?? '—'}`
      ),
      '',
      '## Narrative',
      story.narrative,
    ].join('\n');
    triggerFileDownload(`${slug}.md`, 'text/markdown;charset=utf-8;', md);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Provenance & Geo-Stories"
        title={`Research & Geo-Stories Workspace — ${bundle.location.name}`}
        subtitle="Audit sensor provenance, cross-validate Open-Meteo against NASA POWER satellite reanalysis, maintain field notes, and publish geodesic Geo-Stories"
        action={
          <div className="flex items-center gap-1 p-1 rounded-xl border ag-hairline ag-surface-1 text-xs">
            {(
              [
                { id: 'provenance', label: 'Provenance & NASA POWER' },
                { id: 'notebook', label: `Field Notebook (${notes.length})` },
                { id: 'geostory', label: `Geo-Story Builder (${stories.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'ag-surface-3 text-cyan-700 dark:text-cyan-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      />

      {activeTab === 'provenance' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile
              label="Station Coordinates (DMS)"
              value={dms.latDMS}
              detail={dms.lonDMS}
              source={`${bundle.location.lat.toFixed(4)}°, ${bundle.location.lon.toFixed(4)}°`}
              tone="cyan"
            />
            <MetricTile
              label="Telemetry Freshness"
              value={`${bundle.dataFreshnessMinutes}`}
              unit="min"
              detail={bundle.isFallback ? 'Fallback estimated feed' : 'Live Open-Meteo feed'}
              source={bundle.fetchedAt.slice(0, 19).replace('T', ' ') + ' UTC'}
              tone={bundle.isFallback ? 'amber' : 'emerald'}
            />
            <MetricTile
              label="Hourly Weather Coverage"
              value={`${provenanceRecords[0]?.completenessPct ?? 0}%`}
              detail="Non-null surface series audit"
              source={bundle.sources.weather}
            />
            <MetricTile
              label="NASA POWER Satellite Cross-Check"
              value={
                validation?.nasaPower.status === 'available' && validation.nasaPower.meanSolarIrradianceKwhM2 !== null
                  ? `${validation.nasaPower.meanSolarIrradianceKwhM2}`
                  : validation?.nasaPower.status === 'unavailable'
                    ? 'Offline'
                    : 'Ready'
              }
              unit={validation?.nasaPower.status === 'available' ? 'kWh/m²/d' : undefined}
              detail={
                validation?.nasaPower.status === 'available'
                  ? `T2M ${formatTemperature(validation.nasaPower.meanTemp2mC, tempUnit)} (${validation.nasaPower.sampleCount}d)`
                  : 'Click Run Cross-Check below'
              }
              source="NASA POWER CERES / MERRA-2"
            />
          </div>

          <Panel className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold flex items-center gap-2">
                  <Satellite className="w-4 h-4 text-cyan-500" />
                  Independent Dataset Cross-Validation (NASA POWER vs Open-Meteo ERA5)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Queries NASA Langley POWER daily solar irradiance (ALLSKY_SFC_SW_DWN) and 2-meter temperature (T2M) for the past 14 days to compare against Open-Meteo ERA5 reanalysis.
                </p>
              </div>
              <button
                type="button"
                onClick={runNasaValidation}
                disabled={validating}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                {validating ? 'Querying NASA POWER...' : 'Run NASA POWER Cross-Check'}
              </button>
            </div>

            {validationError && <ErrorBanner title="Validation Request Notice" message={validationError} />}

            {validation && (
              <div className="p-4 rounded-xl border ag-hairline ag-surface-1 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                    {validation.nasaPower.status === 'available' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <XCircle className="w-4 h-4 text-amber-500" />
                    )}
                    NASA POWER Status: {validation.nasaPower.status.toUpperCase()} ({validation.nasaPower.period})
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">{validation.nasaPower.source}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono tabular-nums pt-2 border-t ag-hairline">
                  <div>
                    <div className="text-slate-500">Solar Irradiance</div>
                    <div className="text-sm font-semibold text-cyan-600 dark:text-cyan-400">
                      {validation.nasaPower.meanSolarIrradianceKwhM2 !== null
                        ? `${validation.nasaPower.meanSolarIrradianceKwhM2} kWh/m²/day`
                        : 'Unavailable'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">NASA T2M Mean</div>
                    <div className="text-sm font-semibold">
                      {formatTemperature(validation.nasaPower.meanTemp2mC, tempUnit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Open-Meteo ERA5 Mean</div>
                    <div className="text-sm font-semibold">
                      {formatTemperature(validation.openMeteoComparison.recentMeanTempC, tempUnit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Inter-Dataset Delta</div>
                    <div className="text-sm font-semibold">
                      {validation.openMeteoComparison.tempDeltaC !== null
                        ? `${validation.openMeteoComparison.tempDeltaC >= 0 ? '+' : ''}${validation.openMeteoComparison.tempDeltaC}°C`
                        : '—'}
                    </div>
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-400">{validation.nasaPower.note}</p>
                {validation.nasaPower.error && (
                  <p className="font-mono text-amber-600 dark:text-amber-400">Upstream note: {validation.nasaPower.error}</p>
                )}
              </div>
            )}
          </Panel>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Dataset Provenance & Transformation Audit
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {provenanceRecords.map((rec) => (
                <Panel key={rec.dataset} className="space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-cyan-600 dark:text-cyan-400">{rec.completenessPct}% Complete</span>
                      <span className="text-slate-500">{rec.units}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{rec.dataset}</h4>
                    <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {rec.processingSteps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="pt-2 border-t ag-hairline space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <div>
                      <strong>Limitation:</strong> {rec.limitations}
                    </div>
                    <AttributionLine items={[rec.provider, `Obs ${rec.observationTime}`]} />
                  </div>
                </Panel>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'notebook' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Panel className="space-y-4">
            <h3 className="text-sm font-semibold">Record Field Note ({bundle.location.name})</h3>
            <form onSubmit={handleSaveNote} className="space-y-3">
              <div>
                <label htmlFor="ag-note-title" className="block text-xs font-medium text-slate-500 mb-1">Note Title</label>
                <input
                  id="ag-note-title"
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="e.g. Morning PM2.5 boundary layer inversion"
                  className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
                />
              </div>
              <div>
                <label htmlFor="ag-note-category" className="block text-xs font-medium text-slate-500 mb-1">Category</label>
                <select
                  id="ag-note-category"
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value as ResearchNote['category'])}
                  className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
                >
                  <option value="observation">Station Observation</option>
                  <option value="hypothesis">Hypothesis</option>
                  <option value="anomaly">Detected Anomaly</option>
                  <option value="policy">Urban / Policy Note</option>
                </select>
              </div>
              <div>
                <label htmlFor="ag-note-body" className="block text-xs font-medium text-slate-500 mb-1">Analysis &amp; Context</label>
                <textarea
                  id="ag-note-body"
                  rows={4}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Document observed conditions, wind shear, or pollutant drivers..."
                  className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
                />
              </div>
              {noteError && <p className="text-xs text-rose-500">{noteError}</p>}
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Research Note with Snapshot
              </button>
            </form>
          </Panel>

          <Panel className="lg:col-span-2 space-y-4">
            <SectionHeader
              title={`Saved Field Research Notes (${notes.length})`}
              subtitle="Pinned with station coordinates and live environmental metrics"
              action={
                notes.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleExportNotesMarkdown}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Markdown
                  </button>
                ) : undefined
              }
            />
            {notes.length === 0 ? (
              <EmptyState
                title="No research notes saved yet"
                description="Capture station observations or anomaly hypotheses on the left to build a scientific logbook."
              />
            ) : (
              <div className="space-y-3">
                {notes.map((n) => (
                  <div key={n.id} className="p-4 rounded-xl border ag-hairline ag-surface-1 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-mono uppercase text-cyan-600 dark:text-cyan-400">
                          {n.category} · {n.locationName} ({n.lat.toFixed(2)}°, {n.lon.toFixed(2)}°)
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{n.title}</h4>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete note ${n.title}`}
                        onClick={() => handleDeleteNote(n.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {n.body}
                    </p>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1 border-t ag-hairline">
                      {n.metricsSnapshot} · {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {activeTab === 'geostory' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Panel className="space-y-4">
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-cyan-500" />
              Assemble Geospatial Corridor
            </h3>
            <div className="flex items-center gap-2">
              <select
                aria-label="Select station to add to geo-story"
                value={cityToAdd}
                onChange={(e) => setCityToAdd(e.target.value)}
                className="flex-1 px-2.5 py-2 text-xs rounded-lg border ag-hairline ag-surface-1"
              >
                <option value="__current__">Current: {bundle.location.name}</option>
                {GLOBAL_MONITORING_CITIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.country}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddWaypointCity}
                className="px-3 py-2 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white whitespace-nowrap"
              >
                Add Stop
              </button>
            </div>

            <div className="space-y-1.5">
              {waypoints.map((w, idx) => (
                <div
                  key={`${w.name}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border ag-hairline text-xs"
                >
                  <span className="flex items-center gap-1.5 font-medium truncate">
                    <MapPin className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                    {idx + 1}. {w.name}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove waypoint ${w.name}`}
                    onClick={() => setWaypoints((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-xl border ag-hairline text-xs font-mono tabular-nums space-y-1">
              <div>Path Length: {corridorDistanceKm.toLocaleString()} km</div>
              <div>Enclosed Polygon Area: {corridorAreaKm2 > 0 ? `${corridorAreaKm2.toLocaleString()} km²` : 'Add 3+ stops'}</div>
              <div>Role Lens: {rolePreset}</div>
            </div>

            <form onSubmit={handleSaveStory} className="space-y-3 pt-2 border-t ag-hairline">
              <div>
                <label htmlFor="ag-story-title" className="block text-xs font-medium text-slate-500 mb-1">Geo-Story Title</label>
                <input
                  id="ag-story-title"
                  type="text"
                  value={storyTitle}
                  onChange={(e) => setStoryTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
                />
              </div>
              <div>
                <label htmlFor="ag-story-narrative" className="block text-xs font-medium text-slate-500 mb-1">Corridor Narrative</label>
                <textarea
                  id="ag-story-narrative"
                  rows={4}
                  value={storyNarrative}
                  onChange={(e) => setStoryNarrative(e.target.value)}
                  placeholder="Describe cross-regional pollutant transport, coastal vs continental thermal gradients, or urban resilience findings..."
                  className="w-full px-3 py-2 text-sm rounded-lg border ag-hairline ag-surface-1"
                />
              </div>
              {storyError && <p className="text-xs text-rose-500">{storyError}</p>}
              <button
                type="submit"
                className="w-full px-4 py-2 text-xs font-semibold rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white"
              >
                Publish Geo-Story Briefing
              </button>
            </form>
          </Panel>

          <Panel className="lg:col-span-2 space-y-4">
            <SectionHeader
              title={`Published Geo-Stories (${stories.length})`}
              subtitle="Exportable multi-station environmental narratives with Haversine path and spherical area geometry"
            />
            {stories.length === 0 ? (
              <EmptyState
                title="No Geo-Stories published yet"
                description="Add 2 or more station waypoints and write a spatial briefing on the left."
              />
            ) : (
              <div className="space-y-4">
                {stories.map((st) => (
                  <div key={st.id} className="p-4 rounded-xl border ag-hairline ag-surface-1 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-mono uppercase text-cyan-600 dark:text-cyan-400">
                          {st.rolePreset} · {st.waypoints.length} stops · {st.totalDistanceKm.toLocaleString()} km
                          {st.enclosedAreaKm2 > 0 ? ` · ${st.enclosedAreaKm2.toLocaleString()} km²` : ''}
                        </div>
                        <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">{st.title}</h4>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadStory(st, 'md')}
                          className="px-2.5 py-1 text-xs rounded-lg border ag-hairline hover:border-cyan-500/50"
                        >
                          Export MD
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadStory(st, 'json')}
                          className="px-2.5 py-1 text-xs rounded-lg border ag-hairline hover:border-cyan-500/50"
                        >
                          Export JSON
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {st.narrative}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {st.waypoints.map((w, i) => (
                        <span
                          key={`${w.name}-${i}`}
                          className="text-[11px] font-mono px-2 py-0.5 rounded border ag-hairline text-slate-600 dark:text-slate-300"
                        >
                          {i + 1}. {w.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
