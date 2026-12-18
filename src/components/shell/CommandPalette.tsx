import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Compass, MapPin, RefreshCw, Search, SunMoon, X } from 'lucide-react';
import type { ExperienceMode, GeoLocation, ModuleId, ThemeMode } from '../../types/aethergrid';
import { EXPERIENCE_MODES } from '../../lib/analytics';
import { apiSearchLocations } from '../../lib/apiClient';
import { GLOBAL_MONITORING_CITIES } from '../globe/earthData';

export interface PaletteModuleItem {
  id: ModuleId;
  label: string;
  group: string;
}

interface CommandEntry {
  key: string;
  category: 'Module' | 'Location' | 'Action';
  title: string;
  subtitle: string;
  onExecute: () => void;
}

export function CommandPalette({
  open,
  onClose,
  modules,
  recentLocations = [],
  onSelectModule,
  onSelectLocation,
  onChangeExperienceMode,
  onToggleTheme,
  onToggleSound,
  soundEnabled = false,
  onRefresh,
  onStartTour,
  onOpenShortcuts,
  theme,
}: {
  open: boolean;
  onClose: () => void;
  modules: PaletteModuleItem[];
  recentLocations?: GeoLocation[];
  onSelectModule: (m: ModuleId) => void;
  onSelectLocation: (loc: GeoLocation) => void;
  onChangeExperienceMode?: (mode: ExperienceMode) => void;
  onToggleTheme: () => void;
  onToggleSound?: () => void;
  soundEnabled?: boolean;
  onRefresh: () => void;
  onStartTour: () => void;
  onOpenShortcuts?: () => void;
  theme: ThemeMode;
}) {
  const [query, setQuery] = useState('');
  const [remoteLocations, setRemoteLocations] = useState<GeoLocation[]>([]);
  const [searchingGeo, setSearchingGeo] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setRemoteLocations([]);
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteLocations([]);
      setSearchingGeo(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchingGeo(true);
      try {
        const data = await apiSearchLocations(trimmed, controller.signal);
        setRemoteLocations(data.results ?? []);
      } catch {
        if (!controller.signal.aborted) setRemoteLocations([]);
      } finally {
        if (!controller.signal.aborted) setSearchingGeo(false);
      }
    }, 180);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, open]);

  const entries = useMemo<CommandEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    const list: CommandEntry[] = [];

    const matchesIntent = (text: string) => {
      if (!q) return true;
      const lower = text.toLowerCase();
      if (lower.includes(q)) return true;
      return tokens.some((t) => t.length >= 3 && lower.includes(t));
    };

    const matchedModules = modules.filter(
      (m) =>
        matchesIntent(`${m.label} ${m.group} ${m.id.replace(/-/g, ' ')}`) ||
        ((q.includes('globe') || q.includes('3d') || q.includes('earth')) && m.id === 'planetary-explorer') ||
        (q.includes('compare') && m.id === 'city-intelligence') ||
        ((q.includes('dashboard') || q.includes('overview')) && m.id === 'command-center') ||
        ((q.includes('edrg') || q.includes('readiness') || q.includes('decision') || q.includes('irys') || q.includes('sha')) && m.id === 'decision-intelligence') ||
        ((q.includes('benchmark') || q.includes('eval') || q.includes('irys') || q.includes('hallucination') || q.includes('accuracy') || q.includes('injection')) && m.id === 'benchmark-lab') ||
        ((q.includes('history') || q.includes('time machine') || q.includes('era5')) && m.id === 'climate-history') ||
        ((q.includes('anomaly') || q.includes('correlation') || q.includes('ols')) && m.id === 'ml-lab') ||
        ((q.includes('sandbox') || q.includes('what if') || q.includes('hazard')) && m.id === 'risk-center') ||
        ((q.includes('provenance') || q.includes('nasa') || q.includes('story') || q.includes('research') || q.includes('notebook')) && m.id === 'research-workspace') ||
        ((q.includes('graph') || q.includes('lineage') || q.includes('provenance') || q.includes('unit')) && m.id === 'context-graph') ||
        ((q.includes('api') || q.includes('sdk') || q.includes('developer') || q.includes('shader') || q.includes('endpoint')) && m.id === 'developer-platform') ||
        ((q.includes('export') || q.includes('csv') || q.includes('pdf')) && m.id === 'reports') ||
        ((q.includes('settings') || q.includes('quality') || q.includes('audio')) && m.id === 'profile')
    );
    for (const m of matchedModules.slice(0, 6)) {
      list.push({
        key: `mod-${m.id}`,
        category: 'Module',
        title: m.label,
        subtitle: m.group,
        onExecute: () => {
          onSelectModule(m.id);
          onClose();
        },
      });
    }

    const fallbackCityPool = q
      ? GLOBAL_MONITORING_CITIES.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.country.toLowerCase().includes(q) ||
            tokens.some((t) => t.length >= 3 && c.name.toLowerCase().includes(t))
        )
      : [
          ...recentLocations,
          ...GLOBAL_MONITORING_CITIES.filter(
            (c) => !recentLocations.some((r) => Math.abs(r.lat - c.lat) < 0.05 && Math.abs(r.lon - c.lon) < 0.05)
          ),
        ];

    const cityPool = remoteLocations.length > 0 ? remoteLocations : fallbackCityPool;

    for (const loc of cityPool.slice(0, 6)) {
      const isRecent = !q && recentLocations.some((r) => Math.abs(r.lat - loc.lat) < 0.05 && Math.abs(r.lon - loc.lon) < 0.05);
      list.push({
        key: `loc-${loc.id}-${loc.lat}-${loc.lon}`,
        category: 'Location',
        title: loc.name,
        subtitle: `${isRecent ? 'Recent · ' : ''}${[loc.admin1, loc.country].filter(Boolean).join(', ')} · ${loc.lat.toFixed(2)}°, ${loc.lon.toFixed(2)}°`,
        onExecute: () => {
          onSelectLocation(loc);
          onClose();
        },
      });
    }

    const actions: CommandEntry[] = [
      ...(onChangeExperienceMode
        ? EXPERIENCE_MODES.map((m) => ({
            key: `mode-${m.id}`,
            category: 'Action' as const,
            title: `Switch to ${m.label}`,
            subtitle: m.description,
            onExecute: () => {
              onChangeExperienceMode(m.id);
              onClose();
            },
          }))
        : []),
      {
        key: 'act-theme',
        category: 'Action',
        title: theme === 'dark' ? 'Switch to Clinical Light Mode' : 'Switch to Deep Space Dark Mode',
        subtitle: 'Appearance & contrast preference (light / dark)',
        onExecute: () => {
          onToggleTheme();
          onClose();
        },
      },
      ...(onToggleSound
        ? [
            {
              key: 'act-sound',
              category: 'Action' as const,
              title: soundEnabled ? 'Mute UI Audio Cues' : 'Enable Subtle UI Audio Cues',
              subtitle: 'Optional Web Audio interface feedback (muted by default)',
              onExecute: () => {
                onToggleSound();
                onClose();
              },
            },
          ]
        : []),
      {
        key: 'act-refresh',
        category: 'Action',
        title: 'Refresh Live Atmospheric Telemetry',
        subtitle: 'Re-query Open-Meteo Forecast & Air Quality APIs',
        onExecute: () => {
          onRefresh();
          onClose();
        },
      },
      {
        key: 'act-tour',
        category: 'Action',
        title: 'Start Observatory Guided Tour',
        subtitle: 'Walk through globe, telemetry timeline, risk sandbox, and AI Copilot',
        onExecute: () => {
          onClose();
          onStartTour();
        },
      },
      ...(onOpenShortcuts
        ? [
            {
              key: 'act-shortcuts',
              category: 'Action' as const,
              title: 'View Keyboard Shortcuts (?)',
              subtitle: 'Command palette, experience mode hotkeys, and 3D Earth controls',
              onExecute: () => {
                onClose();
                onOpenShortcuts();
              },
            },
          ]
        : []),
    ];
    for (const a of actions) {
      if (matchesIntent(`${a.title} ${a.subtitle}`)) {
        list.push(a);
      }
    }

    return list;
  }, [query, modules, recentLocations, remoteLocations, theme, soundEnabled, onSelectModule, onSelectLocation, onChangeExperienceMode, onToggleTheme, onToggleSound, onRefresh, onStartTour, onOpenShortcuts, onClose]);

  useEffect(() => {
    setActiveIndex((idx) => Math.min(idx, Math.max(0, entries.length - 1)));
  }, [entries.length]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (entries.length === 0 ? 0 : (prev + 1) % entries.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (entries.length === 0 ? 0 : (prev - 1 + entries.length) % entries.length));
    } else if (e.key === 'Enter' && entries[activeIndex]) {
      e.preventDefault();
      entries[activeIndex].onExecute();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/65"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Global Command Palette"
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-xl rounded-2xl border ag-surface-elevated overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b ag-hairline">
              <Search className="w-4 h-4 text-cyan-500 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Jump to module, search global city, or trigger action..."
                aria-label="Command palette search"
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                aria-label="Close command palette"
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/70">
              {searchingGeo && (
                <div className="px-4 py-2 text-xs font-mono text-cyan-600 dark:text-cyan-400">
                  Querying global geocoder...
                </div>
              )}
              {entries.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No matching modules, cities, or commands found.
                </div>
              ) : (
                entries.map((item, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={item.onExecute}
                      className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                        selected
                          ? 'bg-cyan-500/12 text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.category === 'Module' ? (
                          <Compass className="w-4 h-4 text-cyan-500 shrink-0" />
                        ) : item.category === 'Location' ? (
                          <MapPin className="w-4 h-4 text-teal-500 shrink-0" />
                        ) : item.key === 'act-theme' ? (
                          <SunMoon className="w-4 h-4 text-amber-500 shrink-0" />
                        ) : (
                          <RefreshCw className="w-4 h-4 text-cyan-500 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{item.title}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-slate-400">
                        <span>{item.category}</span>
                        {selected && <ArrowRight className="w-3.5 h-3.5 text-cyan-500" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t ag-hairline flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span>Arrows navigate · Enter select · Esc close</span>
              <span>Cmd/Ctrl + K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
