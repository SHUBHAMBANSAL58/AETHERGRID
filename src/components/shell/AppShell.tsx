import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AudioLines,
  Bell,
  BookOpen,
  Bookmark,
  Bot,
  Box,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  Code2,
  Command,
  Compass,
  Database,
  FileSearch,
  FileSpreadsheet,
  FlaskConical,
  Gamepad2,
  GitCompare,
  Globe,
  History,
  Keyboard,
  Layers,
  LayoutDashboard,
  MapPinned,
  Menu,
  Moon,
  Network,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  User,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import type {
  AlertNotificationItem,
  CosmicPresetId,
  EnvironmentBundle,
  ExperienceMode,
  GeoLocation,
  GraphicsQuality,
  HistoricalResponse,
  ModuleId,
  MotionProfilePreference,
  TempUnit,
  ThemeMode,
  WindUnit,
} from '../../types/aethergrid';
import {
  EXPERIENCE_MODES,
  normalizeGraphicsQuality,
  resolveExperienceModeConfig,
} from '../../lib/analytics';
import type { CsvReportType } from '../../lib/exporters';
import { playSpatialFromEvent, playUiTone } from '../../lib/sound';
import { getEnterTransition, getNavPillTransition } from '../../lib/motion';
import { COSMIC_PRESET_REGISTRY } from '../backgrounds/cosmicEngine';
import { AtmosphericBackdrop } from '../backgrounds/AtmosphericBackdrop';
import { BundleExportControl } from '../ui/BundleExportControl';
import { CommandPalette } from './CommandPalette';
import { LocationSearch } from './LocationSearch';

interface NavGroup {
  label: string;
  items: { id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Observatory',
    items: [
      { id: 'command-center', label: 'Command Center', icon: LayoutDashboard },
      { id: 'planetary-explorer', label: 'Planetary Explorer', icon: Globe },
      { id: 'maps-grounding', label: 'Maps & Grounding', icon: MapPinned },
      { id: 'weather', label: 'Live Weather', icon: CloudSun },
      { id: 'air-quality', label: 'Air Quality', icon: Wind },
      { id: 'forecast', label: 'Forecast Intelligence', icon: TrendingUp },
    ],
  },
  {
    label: 'Analysis & Decision',
    items: [
      { id: 'decision-intelligence', label: 'Decision Intelligence', icon: ShieldCheck },
      { id: 'benchmark-lab', label: 'Irys & Eval Lab', icon: Scale },
      { id: 'risk-center', label: 'Environmental Risk', icon: ShieldAlert },
      { id: 'climate-history', label: 'Climate & History', icon: History },
      { id: 'city-intelligence', label: 'City Intelligence', icon: GitCompare },
      { id: 'copilot', label: 'AI Copilot', icon: Bot },
      { id: 'intelligence-suite', label: 'Docs, Research & Triage', icon: FileSearch },
      { id: 'ml-lab', label: 'AI/ML Intelligence Lab', icon: FlaskConical },
      { id: 'research-workspace', label: 'Research & Geo-Stories', icon: BookOpen },
      { id: 'context-graph', label: 'Context Graph', icon: Network },
    ],
  },
  {
    label: 'AI & Spatial Studios',
    items: [
      { id: 'voice-audio-lab', label: 'Voice, Translate & Audio', icon: AudioLines },
      { id: 'creative-media-lab', label: 'SVG, Video & Match', icon: Layers },
      { id: 'spatial-game-lab', label: '3D Station & Worlds', icon: Box },
      { id: 'sentinel-game', label: 'Orbital Aether Sentinel', icon: Gamepad2 },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'alerts', label: 'Alerts & Rules', icon: Bell },
      { id: 'reports', label: 'Reports & Exports', icon: FileSpreadsheet },
      { id: 'saved-locations', label: 'Saved Locations', icon: Bookmark },
    ],
  },
  {
    label: 'Platform',
    items: [
      { id: 'data-sources', label: 'Data Sources', icon: Database },
      { id: 'developer-platform', label: 'Developer Platform', icon: Code2 },
      { id: 'profile', label: 'Profile & Settings', icon: User },
      { id: 'admin-monitor', label: 'System Monitor', icon: Activity },
    ],
  },
];

const GRAPHICS_TIERS: { id: 'eco' | 'balanced' | 'high' | 'ultra'; label: string; desc: string }[] = [
  { id: 'ultra', label: 'Ultra', desc: 'Full 6-engine cosmic field & diffraction' },
  { id: 'high', label: 'High', desc: 'Rich starfield, aurora & constellation links' },
  { id: 'balanced', label: 'Balanced', desc: 'Adaptive observatory graphics' },
  { id: 'eco', label: 'Eco', desc: 'Static crisp backdrop & reduced motion' },
];

function formatUtcClock(date: Date): string {
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm} UTC`;
}

export function AppShell({
  activeModule,
  onSelectModule,
  currentLocation,
  recentLocations = [],
  onSelectLocation,
  theme,
  graphicsQuality = 'balanced',
  onChangeGraphicsQuality,
  experienceMode = 'command',
  onChangeExperienceMode,
  motionProfile = 'standard',
  cosmicPreset = 'auto',
  onChangeCosmicPreset,
  dataFreshnessMinutes,
  liveTelemetry,
  bundle = null,
  history = null,
  comparisonBundles = [],
  tempUnit = 'C',
  windUnit = 'kmh',
  onExportRecord,
  soundEnabled = false,
  onToggleSound,
  ambientAudioEnabled = false,
  onToggleAmbientAudio,
  onToggleTheme,
  onRefresh,
  refreshing,
  unreadAlertsCount,
  notifications = [],
  onMarkAllNotificationsRead,
  user,
  onSignIn,
  onSignOut,
  children,
}: {
  activeModule: ModuleId;
  onSelectModule: (m: ModuleId) => void;
  currentLocation: GeoLocation;
  recentLocations?: GeoLocation[];
  onSelectLocation: (loc: GeoLocation) => void;
  theme: ThemeMode;
  graphicsQuality?: GraphicsQuality;
  onChangeGraphicsQuality?: (q: GraphicsQuality) => void;
  experienceMode?: ExperienceMode;
  onChangeExperienceMode?: (mode: ExperienceMode) => void;
  motionProfile?: MotionProfilePreference;
  cosmicPreset?: CosmicPresetId;
  onChangeCosmicPreset?: (preset: CosmicPresetId) => void;
  dataFreshnessMinutes?: number;
  liveTelemetry?: { windSpeedKmh?: number | null; cloudCoverPct?: number | null; usAqi?: number | null };
  bundle?: EnvironmentBundle | null;
  history?: HistoricalResponse | null;
  comparisonBundles?: EnvironmentBundle[];
  tempUnit?: TempUnit;
  windUnit?: WindUnit;
  onExportRecord?: (reportType: CsvReportType, format: 'csv' | 'json' | 'pdf') => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  ambientAudioEnabled?: boolean;
  onToggleAmbientAudio?: () => void;
  onToggleTheme: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  unreadAlertsCount: number;
  notifications?: AlertNotificationItem[];
  onMarkAllNotificationsRead?: () => void;
  user: FirebaseUser | null;
  onSignIn: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [utilitiesOpen, setUtilitiesOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [utcClock, setUtcClock] = useState(() => formatUtcClock(new Date()));

  const notifRef = useRef<HTMLDivElement>(null);
  const graphicsRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<HTMLDivElement>(null);
  const utilitiesRef = useRef<HTMLDivElement>(null);
  const normalizedQuality = normalizeGraphicsQuality(graphicsQuality);
  const activeModeMeta = resolveExperienceModeConfig(experienceMode);

  const flatModules = useMemo(
    () =>
      NAV_GROUPS.flatMap((g) =>
        g.items.map((i) => ({ id: i.id, label: i.label, group: g.label }))
      ),
    []
  );

  const activeItem = flatModules.find((i) => i.id === activeModule);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setUtcClock(formatUtcClock(new Date()));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const modeHotkeyMap: Record<string, ExperienceMode> = {
      '1': 'command',
      '2': 'exploration',
      '3': 'analyst',
      '4': 'research',
      '5': 'presentation',
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && modeHotkeyMap[e.key] && onChangeExperienceMode) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
        e.preventDefault();
        playUiTone('switch', soundEnabled);
        onChangeExperienceMode(modeHotkeyMap[e.key]);
      } else if (e.key === 'Escape') {
        setNotifOpen(false);
        setGraphicsOpen(false);
        setModeOpen(false);
        setUtilitiesOpen(false);
        setShortcutsOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (graphicsRef.current && !graphicsRef.current.contains(target)) {
        setGraphicsOpen(false);
      }
      if (modeRef.current && !modeRef.current.contains(target)) {
        setModeOpen(false);
      }
      if (utilitiesRef.current && !utilitiesRef.current.contains(target)) {
        setUtilitiesOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [onChangeExperienceMode, soundEnabled]);

  const toggleGroup = (label: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const renderNav = (collapsed: boolean, onAfterClick?: () => void) => (
    <nav aria-label="Primary modules" className="flex-1 overflow-y-auto px-2.5 py-4 space-y-4">
      {NAV_GROUPS.map((group) => {
        const hasActiveItem = group.items.some((i) => i.id === activeModule);
        const isGroupCollapsed = Boolean(collapsedGroups[group.label]) && !hasActiveItem;

        return (
          <div key={group.label}>
            {!collapsed && (
              <button
                type="button"
                onClick={() => toggleGroup(group.label)}
                aria-expanded={!isGroupCollapsed}
                className="w-full px-3 mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                <span>{group.label}</span>
                {isGroupCollapsed ? (
                  <ChevronRight className="w-3 h-3 opacity-60" />
                ) : (
                  <ChevronDown className="w-3 h-3 opacity-60" />
                )}
              </button>
            )}
            {(!isGroupCollapsed || collapsed) && (
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={collapsed ? item.label : undefined}
                      onClick={(e) => {
                        playSpatialFromEvent('switch', soundEnabled, e);
                        onSelectModule(item.id);
                        onAfterClick?.();
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative w-full flex items-center ${
                        collapsed ? 'justify-center px-2' : 'justify-between px-3'
                      } gap-2.5 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'text-cyan-700 dark:text-cyan-300'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="ag-active-nav-pill"
                          transition={getNavPillTransition(graphicsQuality, motionProfile)}
                          className="absolute inset-0 rounded-xl bg-cyan-500/12 border border-cyan-500/30 pointer-events-none"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && item.id === 'alerts' && unreadAlertsCount > 0 && (
                        <span className="relative z-10 text-[11px] font-mono tabular-nums text-amber-600 dark:text-amber-400 shrink-0">
                          {unreadAlertsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="relative min-h-screen flex text-slate-900 dark:text-slate-100">
      <a
        href="#ag-main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded-lg focus:bg-cyan-600 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to workspace
      </a>
      <AtmosphericBackdrop
        activeModule={activeModule}
        theme={theme}
        graphicsQuality={graphicsQuality}
        experienceMode={experienceMode}
        motionProfile={motionProfile}
        cosmicPreset={cosmicPreset}
        currentLocation={currentLocation}
        liveTelemetry={liveTelemetry}
      />

      {/* Desktop Collapsible Observatory Sidebar (streamlined away in Focus / Presentation mode) */}
      {!activeModeMeta.hideSidebar && (
        <aside
          className={`relative z-20 hidden lg:flex lg:flex-col ${
            sidebarCollapsed ? 'lg:w-[74px]' : 'lg:w-64'
          } lg:shrink-0 border-r ag-hairline ag-surface-elevated sticky top-0 h-screen transition-[width] duration-200 no-print`}
        >
        <div className="h-14 px-4 flex items-center justify-between gap-2 border-b ag-hairline shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-5 h-5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="font-display font-bold text-base tracking-tight whitespace-nowrap leading-none">
                  AETHERGRID
                </div>
                <div className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400/90 mt-0.5 whitespace-nowrap">
                  Planetary Observatory
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {renderNav(sidebarCollapsed)}

        {!sidebarCollapsed && (
          <div className="p-4 border-t ag-hairline text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                {currentLocation.name}, {currentLocation.country}
              </span>
            </div>
            <div className="flex items-center justify-between font-mono tabular-nums text-[11px]">
              <span>
                {currentLocation.lat.toFixed(2)}°, {currentLocation.lon.toFixed(2)}°
              </span>
              <span className="text-cyan-600 dark:text-cyan-400">{utcClock}</span>
            </div>
          </div>
        )}
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] ag-surface-elevated border-r ag-hairline flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b ag-hairline">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                <span className="font-display font-bold text-base">AETHERGRID</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNav(false, () => setMobileNavOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Bar (<= 56px, strictly under 15% mobile height) */}
        <header className="sticky top-0 z-30 h-14 px-3 sm:px-4 xl:px-6 border-b ag-hairline ag-surface-elevated flex items-center justify-between gap-2 sm:gap-3 xl:gap-5 no-print">
          {/* Zone 1: Menu toggle + Active Module / Location Breadcrumb */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-100 whitespace-nowrap truncate max-w-[136px] sm:max-w-[170px] xl:max-w-none">
                {activeItem?.label ?? 'Command Center'}
              </span>
              <span className="hidden xl:inline text-slate-400 dark:text-slate-600" aria-hidden="true">/</span>
              <span className="hidden xl:inline text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap truncate max-w-[140px]">
                {currentLocation.name}
              </span>
              {typeof dataFreshnessMinutes === 'number' && (
                <span className="hidden 2xl:inline text-[11px] font-mono tabular-nums text-cyan-600 dark:text-cyan-400 whitespace-nowrap">
                  · Sync {dataFreshnessMinutes}m
                </span>
              )}
            </div>
          </div>

          {/* Zone 2: Location Search + Command Palette Trigger */}
          <div className="hidden lg:flex flex-1 min-w-[140px] xl:min-w-[200px] items-center justify-center gap-2 max-w-xs xl:max-w-sm">
            <LocationSearch
              currentLocation={currentLocation}
              recentLocations={recentLocations}
              onSelectLocation={onSelectLocation}
            />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              title="Command Palette (Ctrl/Cmd + K)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-lg border ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/50 transition-colors whitespace-nowrap shrink-0"
            >
              <Command className="w-3.5 h-3.5 text-cyan-500" />
              <span>K</span>
            </button>
          </div>

          {/* Zone 3: Observatory Controls + Notification Center + Primary CTA */}
          <div className="flex items-center gap-1 sm:gap-1.5 xl:gap-2 shrink-0">
            {/* Experience Mode Switcher Popover */}
            {onChangeExperienceMode && (
              <div ref={modeRef} className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => {
                    setModeOpen((v) => !v);
                    setGraphicsOpen(false);
                    setNotifOpen(false);
                  }}
                  aria-expanded={modeOpen}
                  aria-label={`Experience mode: ${activeModeMeta.label}`}
                  title="Switch Observatory Experience Mode"
                  className={`inline-flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border text-xs font-mono transition-colors whitespace-nowrap ${
                    experienceMode !== 'command'
                      ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                      : 'ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/45'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-cyan-500" />
                  <span className="hidden xl:inline">{activeModeMeta.shortLabel}</span>
                </button>

                {modeOpen && (
                  <div
                    role="dialog"
                    aria-label="Select experience mode"
                    className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-72 rounded-2xl border ag-hairline ag-surface-elevated shadow-2xl p-3 space-y-1.5 z-50"
                  >
                    <div className="px-2 py-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span>Experience Modes</span>
                      <span className="text-cyan-600 dark:text-cyan-400">6 Workspace Lenses</span>
                    </div>
                    {EXPERIENCE_MODES.map((m) => {
                      const active = experienceMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            playUiTone('switch', soundEnabled);
                            onChangeExperienceMode(m.id);
                            setModeOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-xl border transition-colors ${
                            active
                              ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                              : 'border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="text-xs font-semibold flex items-center justify-between">
                            <span>{m.label}</span>
                            {active && <span className="text-[10px] font-mono">Active</span>}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {m.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Graphics Quality Profile Popover */}
            {onChangeGraphicsQuality && (
              <div ref={graphicsRef} className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => {
                    setGraphicsOpen((v) => !v);
                    setNotifOpen(false);
                    setModeOpen(false);
                  }}
                  aria-expanded={graphicsOpen}
                  aria-label={`Graphics quality: ${normalizedQuality}`}
                  title="Observatory Graphics Tier"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ag-hairline text-xs font-mono text-slate-600 dark:text-slate-300 hover:border-cyan-500/45 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                  <span className="capitalize hidden xl:inline">{normalizedQuality}</span>
                </button>

                {graphicsOpen && (
                  <div
                    role="dialog"
                    aria-label="Select graphics profile and cosmic preset"
                    className="absolute right-0 mt-2 w-72 rounded-2xl border ag-hairline ag-surface-elevated shadow-2xl p-3 space-y-2 z-50"
                  >
                    <div className="px-2 py-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Cosmic Visual Profile
                    </div>
                    <div className="space-y-1">
                      {GRAPHICS_TIERS.map((tier) => {
                        const active = normalizedQuality === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => {
                              onChangeGraphicsQuality(tier.id);
                              if (!onChangeCosmicPreset) setGraphicsOpen(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-xl border transition-colors ${
                              active
                                ? 'border-cyan-500/50 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                                : 'border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="text-xs font-semibold flex items-center justify-between">
                              <span>{tier.label}</span>
                              {active && <span className="text-[10px] font-mono">Active</span>}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {tier.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {onChangeCosmicPreset && (
                      <div className="pt-2 border-t ag-hairline space-y-1.5">
                        <div className="px-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          Background Atmospheric Preset
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {COSMIC_PRESET_REGISTRY.map((p) => {
                            const active = cosmicPreset === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                title={p.description}
                                onClick={() => {
                                  playUiTone('switch', soundEnabled);
                                  onChangeCosmicPreset(p.id);
                                }}
                                className={`px-2 py-1 text-[11px] font-mono rounded-lg border text-left transition-colors truncate ${
                                  active
                                    ? 'border-cyan-500/60 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 font-semibold'
                                    : 'ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/40'
                                }`}
                              >
                                {p.shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Observatory Notification Center Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setGraphicsOpen(false);
                  setModeOpen(false);
                }}
                aria-expanded={notifOpen}
                aria-label={`Notifications (${unreadAlertsCount} unread)`}
                title="Observatory Notification Center"
                className="relative p-1.5 sm:p-2 rounded-lg border ag-hairline text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadAlertsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Observatory notifications"
                  className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 rounded-2xl border ag-hairline ag-surface-elevated shadow-2xl p-3.5 space-y-3 z-50"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b ag-hairline">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Threshold Notifications
                    </span>
                    <div className="flex items-center gap-2">
                      {unreadAlertsCount > 0 && onMarkAllNotificationsRead && (
                        <button
                          type="button"
                          onClick={onMarkAllNotificationsRead}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                        >
                          <CheckCheck className="w-3 h-3" />
                          Mark read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectModule('alerts');
                        }}
                        className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      >
                        Rules
                      </button>
                    </div>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                      No user threshold alerts triggered for current station telemetry.
                    </div>
                  ) : (
                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/80">
                      {notifications.slice(0, 6).map((n) => (
                        <div key={n.id} className="py-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className={`font-semibold ${
                                n.read
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {n.locationName} · {n.severity}
                            </span>
                            <span className="font-mono tabular-nums text-slate-400">
                              {new Date(n.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
                            {n.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <BundleExportControl
              activeModule={activeModule}
              bundle={bundle}
              history={history}
              comparisonBundles={comparisonBundles}
              tempUnit={tempUnit}
              windUnit={windUnit}
              soundEnabled={soundEnabled}
              onExportRecord={onExportRecord}
            />

            <button
              type="button"
              onClick={(e) => {
                playSpatialFromEvent('click', soundEnabled, e);
                onRefresh();
              }}
              aria-label="Refresh telemetry data"
              title="Refresh telemetry"
              className="p-1.5 sm:p-2 rounded-lg border ag-hairline text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            {/* Grouped Audio & Observatory Shortcuts Popover */}
            <div ref={utilitiesRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => {
                  setUtilitiesOpen((v) => !v);
                  setNotifOpen(false);
                  setGraphicsOpen(false);
                  setModeOpen(false);
                }}
                aria-expanded={utilitiesOpen}
                aria-label="Audio & shortcuts menu"
                title="Audio cues, ambient soundscape & keyboard shortcuts"
                className={`p-2 rounded-lg border transition-colors ${
                  soundEnabled || ambientAudioEnabled
                    ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300'
                    : 'ag-hairline text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
                }`}
              >
                {ambientAudioEnabled ? (
                  <AudioLines className="w-4 h-4 text-emerald-500" />
                ) : soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-cyan-500" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </button>

              {utilitiesOpen && (
                <div
                  role="dialog"
                  aria-label="Audio and observatory shortcuts"
                  className="absolute right-0 mt-2 w-64 rounded-2xl border ag-hairline ag-surface-elevated shadow-2xl p-2.5 space-y-1 z-50"
                >
                  <div className="px-2 py-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 border-b ag-hairline">
                    Audio &amp; Controls
                  </div>
                  {onToggleSound && (
                    <button
                      type="button"
                      onClick={(e) => {
                        const next = !soundEnabled;
                        onToggleSound();
                        if (next) playSpatialFromEvent('confirm', true, e);
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-cyan-500" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
                        UI Spatial Audio
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {soundEnabled ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  )}
                  {onToggleAmbientAudio && (
                    <button
                      type="button"
                      onClick={(e) => {
                        playSpatialFromEvent('switch', soundEnabled, e);
                        onToggleAmbientAudio();
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <AudioLines className={`w-3.5 h-3.5 ${ambientAudioEnabled ? 'text-emerald-500' : 'text-slate-400'}`} />
                        Weather Soundscape
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {ambientAudioEnabled ? 'ACTIVE' : 'OFF'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setUtilitiesOpen(false);
                      setShortcutsOpen(true);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Keyboard className="w-3.5 h-3.5 text-cyan-500" />
                      Keyboard Shortcuts
                    </span>
                    <kbd className="px-1.5 py-0.5 rounded border ag-hairline font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      ?
                    </kbd>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                playSpatialFromEvent('switch', soundEnabled, e);
                onToggleTheme();
              }}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              className="p-1.5 sm:p-2 rounded-lg border ag-hairline text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" aria-hidden="true" />

            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline text-slate-700 dark:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        {/* Non-sticky Tablet & Mobile Location Search Row */}
        <div className="lg:hidden px-4 py-2.5 border-b ag-hairline ag-surface flex items-center gap-2 no-print">
          <div className="flex-1 min-w-0">
            <LocationSearch
              currentLocation={currentLocation}
              recentLocations={recentLocations}
              onSelectLocation={onSelectLocation}
            />
          </div>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open quick command palette"
            className="p-2 rounded-xl border ag-hairline text-slate-600 dark:text-slate-300 shrink-0"
          >
            <Command className="w-4 h-4" />
          </button>
        </div>

        {/* Main Viewport with Smooth Module Transition */}
        <main
          id="ag-main-workspace"
          tabIndex={-1}
          className={`flex-1 w-full mx-auto focus:outline-none ${
            activeModeMeta.density === 'compact'
              ? 'p-3 sm:p-5 max-w-[1520px]'
              : activeModeMeta.density === 'spacious'
                ? 'p-5 sm:p-8 max-w-[1360px]'
                : 'p-4 sm:p-6 max-w-[1440px]'
          }`}
        >
          {activeModeMeta.hideSidebar && onChangeExperienceMode && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl border ag-hairline ag-surface-1 text-xs no-print">
              <div className="flex items-center gap-2 font-mono">
                <span className="text-cyan-600 dark:text-cyan-400 font-semibold">{activeModeMeta.label}</span>
                <span className="text-slate-500 dark:text-slate-400">· {activeModeMeta.description}</span>
              </div>
              <button
                type="button"
                onClick={() => onChangeExperienceMode('command')}
                className="px-2.5 py-1 rounded-lg border ag-hairline hover:border-cyan-500/50 text-xs font-medium whitespace-nowrap"
              >
                Return to Command Mode
              </button>
            </div>
          )}
          <motion.div
            key={activeModule}
            {...getEnterTransition('standard', graphicsQuality, motionProfile)}
          >
            {children}
          </motion.div>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        modules={flatModules}
        recentLocations={recentLocations}
        onSelectModule={onSelectModule}
        onSelectLocation={onSelectLocation}
        onChangeExperienceMode={onChangeExperienceMode}
        onToggleTheme={onToggleTheme}
        onToggleSound={onToggleSound}
        soundEnabled={soundEnabled}
        onRefresh={onRefresh}
        onStartTour={() => {
          setTourStep(0);
          setTourOpen(true);
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        theme={theme}
      />

      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts Reference"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border ag-hairline ag-surface-elevated p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b ag-hairline">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-cyan-500" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Observatory Keyboard Shortcuts
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close keyboard shortcuts"
                onClick={() => setShortcutsOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <div className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
                  Workspace & Modes
                </div>
                {[
                  { key: 'Ctrl / Cmd + K', desc: 'Open Global Command Palette' },
                  { key: 'Alt + 1 .. 5', desc: 'Switch Experience Mode (Command to Present)' },
                  { key: '?', desc: 'Open or close Keyboard Shortcuts' },
                  { key: 'Esc', desc: 'Dismiss active modal or popover' },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-3 py-1 border-b ag-hairline/50">
                    <span className="text-slate-600 dark:text-slate-300">{item.desc}</span>
                    <kbd className="px-2 py-0.5 rounded border ag-hairline ag-surface-1 font-mono text-[11px] text-slate-800 dark:text-slate-100 shrink-0">
                      {item.key}
                    </kbd>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
                  3D Planetary Explorer
                </div>
                {[
                  { key: 'R', desc: 'Re-center camera on active monitoring station' },
                  { key: '+ / -', desc: 'Zoom 3D planetary viewport in or out' },
                  { key: 'Arrow Keys', desc: 'Nudge orbital longitude and latitude tilt' },
                  { key: 'H', desc: 'Show or hide bottom Earth control dock' },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-3 py-1 border-b ag-hairline/50">
                    <span className="text-slate-600 dark:text-slate-300">{item.desc}</span>
                    <kbd className="px-2 py-0.5 rounded border ag-hairline ag-surface-1 font-mono text-[11px] text-slate-800 dark:text-slate-100 shrink-0">
                      {item.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span>Press ? anytime outside text inputs</span>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-sans font-medium"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {tourOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70"
          role="dialog"
          aria-modal="true"
          aria-label="AETHERGRID Observatory Guided Tour"
          onClick={() => setTourOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border ag-surface-elevated p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {[
              {
                title: '1. Planetary Command Center',
                body: 'Inspect live Open-Meteo surface observations, scrub through the 48-hour forecast timeline above the KPIs, and explore the Orthographic Hemisphere Projection.',
                target: 'command-center' as ModuleId,
              },
              {
                title: '2. 3D Planetary Explorer & Solar Terminator',
                body: 'Examine the 3D Earth with real astronomical UTC solar illumination, Fresnel scattering, polar aurora curtains, Haversine station distances, and a 2D equirectangular fallback.',
                target: 'planetary-explorer' as ModuleId,
              },
              {
                title: '3. Explainable Risk & Scenario Sandbox',
                body: 'Audit transparent thermal, cold, runoff, wind, and AQI equations and test hypothetical temperature, wind, and AQI deltas side-by-side.',
                target: 'risk-center' as ModuleId,
              },
              {
                title: '4. Grounded AI Environmental Copilot',
                body: 'Ask questions backed by live Open-Meteo tool calls, inspect cited sources, use optional voice dictation, and export briefings to Markdown.',
                target: 'copilot' as ModuleId,
              },
            ].map((step, idx, arr) =>
              idx !== tourStep ? null : (
                <div key={step.title} className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono text-cyan-500">
                    <span>Observatory Guided Tour ({idx + 1} / {arr.length})</span>
                    <button
                      type="button"
                      onClick={() => setTourOpen(false)}
                      className="text-slate-400 hover:text-slate-200"
                    >
                      Skip Tour
                    </button>
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {step.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {step.body}
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t ag-hairline">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModule(step.target);
                        setTourOpen(false);
                      }}
                      className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                    >
                      Open This Module
                    </button>
                    <div className="flex items-center gap-2">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => setTourStep(idx - 1)}
                          className="px-3 py-1.5 text-xs rounded-lg border ag-hairline"
                        >
                          Back
                        </button>
                      )}
                      {idx < arr.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setTourStep(idx + 1)}
                          className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white"
                        >
                          Next
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setTourOpen(false)}
                          className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white"
                        >
                          Finish
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
