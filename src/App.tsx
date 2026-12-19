import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import type {
  AlertNotificationItem,
  AlertRuleItem,
  EnvironmentBundle,
  ExperienceMode,
  GeoLocation,
  HistoricalResponse,
  ModuleId,
  SavedLocationItem,
  UserPreferences,
} from './types/aethergrid';
import {
  DEFAULT_COMMAND_WIDGET_ORDER,
  cycleWidgetSize,
  evaluateAlertRules,
  isCloudBackedRule,
  moveWidgetInOrder,
  normalizeWidgetOrder,
  resolveExperienceModeConfig,
  shouldLogAlertNotificationToCloud,
  upsertRecentLocations,
} from './lib/analytics';
import {
  auth,
  createAlertRuleInCloud,
  deleteAlertRuleInCloud,
  fetchAlertRules,
  fetchSavedLocations,
  logNotificationToCloud,
  logReportToCloud,
  removeLocationFromCloud,
  saveLocationToCloud,
  saveUserPreferencesToCloud,
  signInWithGoogle,
  signOutAccount,
  syncUserProfile,
  testFirestoreConnection,
  toggleAlertRuleInCloud,
} from './lib/firebase';
import { ambientSoundscape, playUiTone } from './lib/sound';
import { apiGetEnvironmentBundle } from './lib/apiClient';
import { GLOBAL_MONITORING_CITIES } from './components/globe/earthData';
import { AppShell } from './components/shell/AppShell';
import { ErrorBanner, LoadingSkeleton } from './components/ui/Primitives';

const EarthGlobe = React.lazy(() =>
  import('./components/globe/EarthGlobe').then((m) => ({ default: m.EarthGlobe }))
);
const ContextGraphModule = React.lazy(() =>
  import('./components/modules/ContextGraphModule').then((m) => ({ default: m.ContextGraphModule }))
);
const DeveloperPlatformModule = React.lazy(() =>
  import('./components/modules/DeveloperPlatformModule').then((m) => ({ default: m.DeveloperPlatformModule }))
);
const MapsAndGroundingModule = React.lazy(() =>
  import('./components/modules/MapsAndGroundingModule').then((m) => ({ default: m.MapsAndGroundingModule }))
);
const IntelligenceSuiteModule = React.lazy(() =>
  import('./components/modules/IntelligenceSuiteModule').then((m) => ({ default: m.IntelligenceSuiteModule }))
);
const VoiceAndAudioStudio = React.lazy(() =>
  import('./components/modules/VoiceAndAudioStudio').then((m) => ({ default: m.VoiceAndAudioStudio }))
);
const CreativeMediaStudio = React.lazy(() =>
  import('./components/modules/CreativeMediaStudio').then((m) => ({ default: m.CreativeMediaStudio }))
);
const SpatialAndWorldStudio = React.lazy(() =>
  import('./components/modules/SpatialAndWorldStudio').then((m) => ({ default: m.SpatialAndWorldStudio }))
);
const DecisionIntelligenceModule = React.lazy(() =>
  import('./components/modules/DecisionIntelligenceModule').then((m) => ({ default: m.DecisionIntelligenceModule }))
);
const BenchmarkLabModule = React.lazy(() =>
  import('./components/modules/BenchmarkLabModule').then((m) => ({ default: m.BenchmarkLabModule }))
);
const SentinelGame = React.lazy(() =>
  import('./components/game/SentinelGame').then((m) => ({ default: m.SentinelGame }))
);
import { CommandCenter } from './components/modules/CommandCenter';

const LiveWeatherModule = React.lazy(() =>
  import('./components/modules/WeatherAndAqiViews').then((m) => ({ default: m.LiveWeatherModule }))
);
const AirQualityModule = React.lazy(() =>
  import('./components/modules/WeatherAndAqiViews').then((m) => ({ default: m.AirQualityModule }))
);
const RiskCenterModule = React.lazy(() =>
  import('./components/modules/WeatherAndAqiViews').then((m) => ({ default: m.RiskCenterModule }))
);
const ForecastIntelligenceModule = React.lazy(() =>
  import('./components/modules/ForecastAndMLModule').then((m) => ({ default: m.ForecastIntelligenceModule }))
);
const MLLabModule = React.lazy(() =>
  import('./components/modules/ForecastAndMLModule').then((m) => ({ default: m.MLLabModule }))
);
const CityIntelligenceModule = React.lazy(() =>
  import('./components/modules/ClimateAndCityModules').then((m) => ({ default: m.CityIntelligenceModule }))
);
const ClimateHistoryModule = React.lazy(() =>
  import('./components/modules/ClimateAndCityModules').then((m) => ({ default: m.ClimateHistoryModule }))
);
const CopilotModule = React.lazy(() =>
  import('./components/modules/CopilotModule').then((m) => ({ default: m.CopilotModule }))
);
const ResearchWorkspaceModule = React.lazy(() =>
  import('./components/modules/ResearchWorkspaceModule').then((m) => ({ default: m.ResearchWorkspaceModule }))
);
const AlertsModule = React.lazy(() =>
  import('./components/modules/OperationsModules').then((m) => ({ default: m.AlertsModule }))
);
const DataSourcesAndAdminModule = React.lazy(() =>
  import('./components/modules/OperationsModules').then((m) => ({ default: m.DataSourcesAndAdminModule }))
);
const ProfilePreferencesModule = React.lazy(() =>
  import('./components/modules/OperationsModules').then((m) => ({ default: m.ProfilePreferencesModule }))
);
const ReportsModule = React.lazy(() =>
  import('./components/modules/OperationsModules').then((m) => ({ default: m.ReportsModule }))
);
const SavedLocationsModule = React.lazy(() =>
  import('./components/modules/OperationsModules').then((m) => ({ default: m.SavedLocationsModule }))
);

const DEFAULT_PREFS: UserPreferences = {
  tempUnit: 'C',
  windUnit: 'kmh',
  theme: 'dark',
  graphicsQuality: 'balanced',
  rolePreset: 'researcher',
  experienceMode: 'command',
  motionProfile: 'standard',
  cosmicPreset: 'auto',
  soundEnabled: false,
  defaultLocationName: GLOBAL_MONITORING_CITIES[0].name,
  defaultLat: GLOBAL_MONITORING_CITIES[0].lat,
  defaultLon: GLOBAL_MONITORING_CITIES[0].lon,
  visibleWidgets: [...DEFAULT_COMMAND_WIDGET_ORDER],
  widgetOrder: [...DEFAULT_COMMAND_WIDGET_ORDER],
  widgetSizes: {},
};

const DEFAULT_RULES: AlertRuleItem[] = [
  {
    id: 'default-aqi-rule',
    locationName: 'New Delhi',
    lat: 28.6139,
    lon: 77.209,
    metric: 'aqi',
    operator: 'gt',
    threshold: 150,
    enabled: true,
  },
];

function loadLocalPrefs(): UserPreferences {
  try {
    const raw = localStorage.getItem('aethergrid_prefs');
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    // ignore storage failures
  }
  return DEFAULT_PREFS;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { errorMessage: string | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { errorMessage: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { errorMessage: error.message || 'Unexpected rendering error' };
  }
  render() {
    if (this.state.errorMessage) {
      return (
        <div className="min-h-screen p-8 bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-slate-100">
          <ErrorBanner
            title="Application View Error"
            message={this.state.errorMessage}
            onRetry={() => this.setState({ errorMessage: null })}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const initialQuery = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialAutostartGame = initialQuery?.get('autostart') === '1';
  const initialGameFlag = initialQuery?.get('game') === '1';

  const [prefs, setPrefs] = useState<UserPreferences>(loadLocalPrefs);
  const [activeModule, setActiveModule] = useState<ModuleId>(
    initialGameFlag ? 'sentinel-game' : 'command-center'
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsBannerDismissed, setMapsBannerDismissed] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<GeoLocation>(GLOBAL_MONITORING_CITIES[0]);
  const [recentLocations, setRecentLocations] = useState<GeoLocation[]>(() => {
    try {
      const raw = localStorage.getItem('aethergrid_recent_locs');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 5);
      }
    } catch {
      // ignore
    }
    return [GLOBAL_MONITORING_CITIES[0]];
  });
  const [bundle, setBundle] = useState<EnvironmentBundle | null>(null);
  const [loadingBundle, setLoadingBundle] = useState(true);
  const [bundleError, setBundleError] = useState<string | null>(null);

  const [historyData, setHistoryData] = useState<HistoricalResponse | null>(null);
  const [comparisonBundles, setComparisonBundles] = useState<EnvironmentBundle[]>([]);

  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [savedLocations, setSavedLocations] = useState<SavedLocationItem[]>(() => {
    try {
      const raw = localStorage.getItem('aethergrid_saved_locs');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return GLOBAL_MONITORING_CITIES.slice(0, 3);
  });

  const [alertRules, setAlertRules] = useState<AlertRuleItem[]>(() => {
    try {
      const raw = localStorage.getItem('aethergrid_rules');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return DEFAULT_RULES;
  });

  const [cloudRulesSyncedUid, setCloudRulesSyncedUid] = useState<string | null>(null);
  const [cloudRuleIds, setCloudRuleIds] = useState<Set<string>>(() => new Set());
  const [notifications, setNotifications] = useState<AlertNotificationItem[]>([]);
  const [copilotDraftQuery, setCopilotDraftQuery] = useState<{ id: number; prompt: string } | null>(null);
  const [ambientAudioEnabled, setAmbientAudioEnabled] = useState(false);
  const suppressedTriggersRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef<boolean>(Boolean(prefs.soundEnabled));
  soundEnabledRef.current = Boolean(prefs.soundEnabled);

  useEffect(() => {
    if (ambientAudioEnabled) {
      ambientSoundscape.start(bundle);
    } else {
      ambientSoundscape.stop();
    }
  }, [ambientAudioEnabled, bundle]);

  useEffect(() => () => ambientSoundscape.stop(), []);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('aethergrid_prefs', JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  // Startup Firestore probe + Auth listener + Google Maps Quota listener
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    testFirestoreConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const cloudPrefs = await syncUserProfile(nextUser, prefs);
          setPrefs(cloudPrefs);
          const [cloudLocs, cloudRules] = await Promise.all([
            fetchSavedLocations(nextUser.uid),
            fetchAlertRules(nextUser.uid),
          ]);
          if (cloudLocs.length > 0) setSavedLocations(cloudLocs);
          setCloudRuleIds(new Set(cloudRules.map((r) => r.id)));
          setCloudRulesSyncedUid(nextUser.uid);
          if (cloudRules.length > 0) setAlertRules(cloudRules);
        } catch (err) {
          console.error('Profile sync notice:', err);
        }
      } else {
        setCloudRulesSyncedUid(null);
        setCloudRuleIds(new Set());
      }
    });
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuota);
      unsub();
    };
  }, []);

  const fetchBundleForLocation = useCallback(async (loc: GeoLocation) => {
    setLoadingBundle(true);
    setBundleError(null);
    try {
      const json = await apiGetEnvironmentBundle(loc);
      setBundle(json);
    } catch (err) {
      setBundleError(err instanceof Error ? err.message : 'Unable to fetch environment telemetry');
    } finally {
      setLoadingBundle(false);
    }
  }, []);

  useEffect(() => {
    fetchBundleForLocation(currentLocation);
  }, [currentLocation, fetchBundleForLocation]);

  // Evaluate alert rules when bundle or rules update (with duplicate suppression)
  useEffect(() => {
    if (!bundle) return;
    const nowIso = new Date().toISOString();
    const candidates = evaluateAlertRules(alertRules, bundle, nowIso);
    const fresh: AlertNotificationItem[] = [];
    for (const c of candidates) {
      const dedupeKey = `${c.ruleId}:${c.locationName}:${bundle.current.time}`;
      if (!suppressedTriggersRef.current.has(dedupeKey)) {
        suppressedTriggersRef.current.add(dedupeKey);
        fresh.push({ ...c, id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` });
        if (
          user &&
          shouldLogAlertNotificationToCloud({
            userUid: user.uid,
            syncedUid: cloudRulesSyncedUid,
            cloudRuleIds,
            ruleId: c.ruleId,
          })
        ) {
          logNotificationToCloud(user.uid, c).catch(() => {});
        }
      }
    }
    if (fresh.length > 0) {
      setNotifications((prev) => [...fresh, ...prev].slice(0, 40));
      playUiTone('alert', soundEnabledRef.current, { pan: 0.45 });
    }
  }, [bundle, alertRules, user, cloudRulesSyncedUid, cloudRuleIds]);

  const handleUpdatePrefs = async (next: UserPreferences) => {
    setPrefs(next);
    if (user) {
      await saveUserPreferencesToCloud(user, next).catch(() => {});
    }
  };

  const handleToggleTheme = () => {
    handleUpdatePrefs({ ...prefs, theme: prefs.theme === 'dark' ? 'light' : 'dark' });
  };

  const handleSelectLocation = useCallback((loc: GeoLocation) => {
    setCurrentLocation(loc);
    setRecentLocations((prev) => {
      const next = upsertRecentLocations(prev, loc, 5);
      try {
        localStorage.setItem('aethergrid_recent_locs', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleSignIn = async () => {
    setAuthNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAuthNotice(
          `Add "${host}" to Firebase Console (project animated-bucksaw-sfx4d) → Authentication → Settings → Authorized domains to enable Google Sign-In. Live telemetry and local workspace features remain active.`
        );
      } else {
        setAuthNotice(msg || 'Google sign-in popup was cancelled or blocked.');
      }
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
  };

  const isCurrentSaved = savedLocations.some(
    (s) => Math.abs(s.lat - currentLocation.lat) < 0.05 && Math.abs(s.lon - currentLocation.lon) < 0.05
  );

  const handleToggleSaveLocation = async () => {
    if (isCurrentSaved) {
      const target = savedLocations.find(
        (s) => Math.abs(s.lat - currentLocation.lat) < 0.05 && Math.abs(s.lon - currentLocation.lon) < 0.05
      );
      if (target) await handleRemoveSavedLocation(target.id);
      return;
    }
    let id = `loc_${Date.now()}`;
    if (user) {
      id = await saveLocationToCloud(user.uid, currentLocation);
    }
    const next = [{ ...currentLocation, id }, ...savedLocations];
    setSavedLocations(next);
    try {
      localStorage.setItem('aethergrid_saved_locs', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleRemoveSavedLocation = async (id: string) => {
    if (user) {
      await removeLocationFromCloud(user.uid, id).catch(() => {});
    }
    const next = savedLocations.filter((l) => l.id !== id);
    setSavedLocations(next);
    try {
      localStorage.setItem('aethergrid_saved_locs', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleCreateRule = async (ruleInput: Omit<AlertRuleItem, 'id'>) => {
    let id = `rule_${Date.now()}`;
    if (user) {
      try {
        id = await createAlertRuleInCloud(user.uid, ruleInput);
        setCloudRuleIds((prev) => {
          const nextIds = new Set(prev);
          nextIds.add(id);
          return nextIds;
        });
      } catch {
        // Keep local fallback if cloud write fails
      }
    }
    const next = [{ ...ruleInput, id }, ...alertRules];
    setAlertRules(next);
    try {
      localStorage.setItem('aethergrid_rules', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleToggleRule = async (rule: AlertRuleItem) => {
    if (user && isCloudBackedRule(user.uid, cloudRulesSyncedUid, cloudRuleIds, rule.id)) {
      await toggleAlertRuleInCloud(user.uid, rule).catch(() => {});
    }
    const next = alertRules.map((r) => (r.id === rule.id ? { ...r, enabled: !r.enabled } : r));
    setAlertRules(next);
    try {
      localStorage.setItem('aethergrid_rules', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleDeleteRule = async (id: string) => {
    if (user && isCloudBackedRule(user.uid, cloudRulesSyncedUid, cloudRuleIds, id)) {
      await deleteAlertRuleInCloud(user.uid, id).catch(() => {});
      setCloudRuleIds((prev) => {
        const nextIds = new Set(prev);
        nextIds.delete(id);
        return nextIds;
      });
    }
    const next = alertRules.filter((r) => r.id !== id);
    setAlertRules(next);
    try {
      localStorage.setItem('aethergrid_rules', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleToggleWidget = (widgetId: string) => {
    const exists = prefs.visibleWidgets.includes(widgetId);
    const nextWidgets = exists
      ? prefs.visibleWidgets.filter((w) => w !== widgetId)
      : [...prefs.visibleWidgets, widgetId];
    handleUpdatePrefs({ ...prefs, visibleWidgets: nextWidgets });
  };

  const handleMoveWidget = (widgetId: string, direction: 'up' | 'down') => {
    const currentOrder = normalizeWidgetOrder(prefs.widgetOrder);
    const nextOrder = moveWidgetInOrder(currentOrder, widgetId, direction);
    handleUpdatePrefs({ ...prefs, widgetOrder: nextOrder });
  };

  const handleCycleWidgetSize = (widgetId: string) => {
    const nextSizes = {
      ...(prefs.widgetSizes ?? {}),
      [widgetId]: cycleWidgetSize(prefs.widgetSizes?.[widgetId]),
    };
    handleUpdatePrefs({ ...prefs, widgetSizes: nextSizes });
  };

  const handleResetLayout = () => {
    handleUpdatePrefs({
      ...prefs,
      visibleWidgets: [...DEFAULT_COMMAND_WIDGET_ORDER],
      widgetOrder: [...DEFAULT_COMMAND_WIDGET_ORDER],
      widgetSizes: {},
    });
  };

  const handleChangeExperienceMode = (experienceMode: ExperienceMode) => {
    const modeMeta = resolveExperienceModeConfig(experienceMode);
    handleUpdatePrefs({ ...prefs, experienceMode });
    setActiveModule(modeMeta.defaultModule);
  };

  const handleAskCopilot = useCallback((prompt: string) => {
    setCopilotDraftQuery({ id: Date.now(), prompt });
    setActiveModule('copilot');
  }, []);

  const unreadAlertsCount = notifications.filter((n) => !n.read).length;

  const renderModule = () => {
    if (activeModule === 'planetary-explorer') {
      return (
        <Suspense fallback={<LoadingSkeleton rows={5} />}>
          <EarthGlobe
            currentLocation={currentLocation}
            savedLocations={savedLocations}
            onSelectLocation={handleSelectLocation}
            theme={prefs.theme}
            graphicsQuality={prefs.graphicsQuality ?? 'balanced'}
            bundle={bundle}
            tempUnit={prefs.tempUnit}
            windUnit={prefs.windUnit}
            onNavigateModule={setActiveModule}
            onAskCopilot={handleAskCopilot}
          />
        </Suspense>
      );
    }

    if (activeModule === 'climate-history') {
      return (
        <ClimateHistoryModule
          location={currentLocation}
          tempUnit={prefs.tempUnit}
          history={historyData}
          onHistoryLoaded={setHistoryData}
        />
      );
    }

    if (activeModule === 'city-intelligence') {
      return (
        <CityIntelligenceModule
          currentLocation={currentLocation}
          tempUnit={prefs.tempUnit}
          windUnit={prefs.windUnit}
          comparisonBundles={comparisonBundles}
          onComparisonUpdated={setComparisonBundles}
          user={user}
        />
      );
    }

    if (activeModule === 'maps-grounding') {
      return (
        <MapsAndGroundingModule
          currentLocation={currentLocation}
          savedLocations={savedLocations}
          bundle={bundle}
          onSelectLocation={handleSelectLocation}
          onNavigateModule={setActiveModule}
          onAskCopilot={handleAskCopilot}
          quotaExceeded={mapsQuotaExceeded}
        />
      );
    }

    if (activeModule === 'copilot') {
      return (
        <CopilotModule
          location={currentLocation}
          bundle={bundle}
          tempUnit={prefs.tempUnit}
          rolePreset={prefs.rolePreset ?? 'researcher'}
          user={user}
          draftQuery={copilotDraftQuery}
          onClearDraftQuery={() => setCopilotDraftQuery(null)}
          onNavigate={setActiveModule}
        />
      );
    }

    if (activeModule === 'intelligence-suite') {
      return (
        <IntelligenceSuiteModule
          location={currentLocation}
          bundle={bundle}
          user={user}
        />
      );
    }

    if (activeModule === 'voice-audio-lab') {
      return <VoiceAndAudioStudio location={currentLocation} user={user} />;
    }

    if (activeModule === 'creative-media-lab') {
      return (
        <CreativeMediaStudio
          location={currentLocation}
          bundle={bundle}
          user={user}
        />
      );
    }

    if (activeModule === 'spatial-game-lab') {
      return (
        <SpatialAndWorldStudio
          location={currentLocation}
          onLaunchSentinelGame={() => setActiveModule('sentinel-game')}
        />
      );
    }

    if (activeModule === 'alerts') {
      return (
        <AlertsModule
          location={currentLocation}
          rules={alertRules}
          notifications={notifications}
          onCreateRule={handleCreateRule}
          onToggleRule={handleToggleRule}
          onDeleteRule={handleDeleteRule}
          onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
        />
      );
    }

    if (activeModule === 'saved-locations') {
      return (
        <SavedLocationsModule
          savedLocations={savedLocations}
          currentLocation={currentLocation}
          onSelectLocation={(loc) => {
            handleSelectLocation(loc);
            setActiveModule('command-center');
          }}
          onSaveCurrent={handleToggleSaveLocation}
          onRemoveLocation={handleRemoveSavedLocation}
        />
      );
    }

    if (activeModule === 'context-graph') {
      return (
        <ContextGraphModule
          bundle={bundle}
          history={historyData}
          rules={alertRules}
          notifications={notifications}
          onNavigate={setActiveModule}
          onAskCopilot={handleAskCopilot}
        />
      );
    }

    if (activeModule === 'developer-platform') {
      return (
        <DeveloperPlatformModule
          currentLocation={currentLocation}
          onNavigate={setActiveModule}
        />
      );
    }

    if (activeModule === 'data-sources') {
      return <DataSourcesAndAdminModule mode="sources" />;
    }

    if (activeModule === 'admin-monitor') {
      return <DataSourcesAndAdminModule mode="admin" />;
    }

    if (activeModule === 'benchmark-lab') {
      return <BenchmarkLabModule onNavigate={setActiveModule} />;
    }

    if (activeModule === 'profile') {
      return (
        <ProfilePreferencesModule
          user={user}
          prefs={prefs}
          onUpdatePrefs={handleUpdatePrefs}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
        />
      );
    }

    // Modules requiring the active EnvironmentBundle
    if (loadingBundle && !bundle) {
      return <LoadingSkeleton rows={5} />;
    }
    if (bundleError && !bundle) {
      return (
        <ErrorBanner
          message={bundleError}
          onRetry={() => fetchBundleForLocation(currentLocation)}
        />
      );
    }
    if (!bundle) return null;

    switch (activeModule) {
      case 'decision-intelligence':
        return (
          <DecisionIntelligenceModule
            bundle={bundle}
            history={historyData}
            onHistoryLoaded={setHistoryData}
            rules={alertRules}
            notifications={notifications}
            rolePreset={prefs.rolePreset ?? 'researcher'}
            tempUnit={prefs.tempUnit}
            windUnit={prefs.windUnit}
            onNavigate={setActiveModule}
            onAskCopilot={handleAskCopilot}
          />
        );
      case 'command-center':
        return (
          <CommandCenter
            bundle={bundle}
            history={historyData}
            tempUnit={prefs.tempUnit}
            windUnit={prefs.windUnit}
            theme={prefs.theme}
            graphicsQuality={prefs.graphicsQuality ?? 'balanced'}
            rolePreset={prefs.rolePreset ?? 'researcher'}
            onSelectRolePreset={(rolePreset) => handleUpdatePrefs({ ...prefs, rolePreset })}
            experienceMode={prefs.experienceMode ?? 'command'}
            onChangeExperienceMode={handleChangeExperienceMode}
            isSaved={isCurrentSaved}
            onToggleSaveLocation={handleToggleSaveLocation}
            savedLocations={savedLocations}
            onSelectLocation={handleSelectLocation}
            visibleWidgets={prefs.visibleWidgets}
            widgetOrder={prefs.widgetOrder}
            widgetSizes={prefs.widgetSizes}
            onToggleWidget={handleToggleWidget}
            onMoveWidget={handleMoveWidget}
            onCycleWidgetSize={handleCycleWidgetSize}
            onResetLayout={handleResetLayout}
            notifications={notifications}
            motionProfile={prefs.motionProfile ?? 'standard'}
            soundEnabled={Boolean(prefs.soundEnabled)}
            onNavigate={setActiveModule}
            onAskCopilot={handleAskCopilot}
          />
        );
      case 'weather':
        return (
          <LiveWeatherModule
            bundle={bundle}
            tempUnit={prefs.tempUnit}
            windUnit={prefs.windUnit}
          />
        );
      case 'air-quality':
        return (
          <AirQualityModule
            bundle={bundle}
            comparisonBundles={comparisonBundles}
            onComparisonUpdated={setComparisonBundles}
          />
        );
      case 'forecast':
        return (
          <ForecastIntelligenceModule
            bundle={bundle}
            tempUnit={prefs.tempUnit}
            windUnit={prefs.windUnit}
            onOpenMLLab={() => setActiveModule('ml-lab')}
          />
        );
      case 'ml-lab':
        return (
          <MLLabModule
            bundle={bundle}
            tempUnit={prefs.tempUnit}
            windUnit={prefs.windUnit}
            user={user}
          />
        );
      case 'research-workspace':
        return (
          <ResearchWorkspaceModule
            bundle={bundle}
            tempUnit={prefs.tempUnit}
            rolePreset={prefs.rolePreset ?? 'researcher'}
          />
        );
      case 'risk-center':
        return <RiskCenterModule bundle={bundle} soundEnabled={Boolean(prefs.soundEnabled)} />;
      case 'reports':
        return (
          <ReportsModule
            bundle={bundle}
            history={historyData}
            comparisonBundles={comparisonBundles}
            tempUnit={prefs.tempUnit}
            windUnit={prefs.windUnit}
            soundEnabled={Boolean(prefs.soundEnabled)}
            user={user}
          />
        );
      default:
        return null;
    }
  };

  if (activeModule === 'sentinel-game') {
    return (
      <MotionConfig reducedMotion={prefs.motionProfile === 'calm' ? 'always' : 'user'}>
        <AppErrorBoundary key="sentinel-game">
          <Suspense fallback={<LoadingSkeleton rows={6} />}>
            <SentinelGame
              autostart={initialAutostartGame}
              onExit={() => setActiveModule('spatial-game-lab')}
            />
          </Suspense>
        </AppErrorBoundary>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={prefs.motionProfile === 'calm' ? 'always' : 'user'}>
      {mapsQuotaExceeded && !mapsBannerDismissed && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm sticky top-0 z-50 shadow-sm flex items-center justify-between gap-4">
          <span className="flex-1 text-center">
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            type="button"
            onClick={() => setMapsBannerDismissed(true)}
            className="px-2 py-0.5 rounded bg-amber-900/10 hover:bg-amber-900/20 font-semibold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
      <AppShell
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        currentLocation={currentLocation}
        recentLocations={recentLocations}
        onSelectLocation={handleSelectLocation}
        theme={prefs.theme}
        graphicsQuality={prefs.graphicsQuality ?? 'balanced'}
        onChangeGraphicsQuality={(graphicsQuality) => handleUpdatePrefs({ ...prefs, graphicsQuality })}
        experienceMode={prefs.experienceMode ?? 'command'}
        onChangeExperienceMode={handleChangeExperienceMode}
        motionProfile={prefs.motionProfile ?? 'standard'}
        cosmicPreset={prefs.cosmicPreset ?? 'auto'}
        onChangeCosmicPreset={(cosmicPreset) => handleUpdatePrefs({ ...prefs, cosmicPreset })}
        dataFreshnessMinutes={bundle?.dataFreshnessMinutes}
        liveTelemetry={
          bundle
            ? {
                windSpeedKmh: bundle.current.windSpeedKmh,
                cloudCoverPct: bundle.current.cloudCoverPct,
                usAqi: bundle.airQuality.usAqi,
              }
            : undefined
        }
        bundle={bundle}
        history={historyData}
        comparisonBundles={comparisonBundles}
        tempUnit={prefs.tempUnit}
        windUnit={prefs.windUnit}
        onExportRecord={(reportType, format) => {
          if (user && bundle) {
            logReportToCloud(user.uid, {
              reportType: reportType === 'full_bundle' ? 'weather' : reportType,
              format: format === 'pdf' ? 'pdf_print' : format,
              locationName: bundle.location.name,
              period: bundle.fetchedAt.slice(0, 10),
            }).catch(() => {});
          }
        }}
        soundEnabled={Boolean(prefs.soundEnabled)}
        onToggleSound={() => handleUpdatePrefs({ ...prefs, soundEnabled: !prefs.soundEnabled })}
        ambientAudioEnabled={ambientAudioEnabled}
        onToggleAmbientAudio={() => setAmbientAudioEnabled((v) => !v)}
        onToggleTheme={handleToggleTheme}
        onRefresh={() => fetchBundleForLocation(currentLocation)}
        refreshing={loadingBundle}
        unreadAlertsCount={unreadAlertsCount}
        notifications={notifications}
        onMarkAllNotificationsRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        user={user}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      >
        {authNotice && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-amber-500/35 bg-amber-50/90 dark:bg-amber-950/35 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-start justify-between gap-3"
          >
            <div className="space-y-1 max-w-3xl">
              <div className="font-semibold text-amber-950 dark:text-amber-100">
                Google Sign-In Domain Authorization Needed
              </div>
              <p className="leading-relaxed">{authNotice}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {typeof window !== 'undefined' && authNotice.includes('Authorized domains') && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(window.location.hostname).catch(() => {});
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-500/45 bg-amber-500/10 hover:bg-amber-500/20 font-medium transition-colors"
                >
                  Copy Domain
                </button>
              )}
              <button
                type="button"
                onClick={() => setAuthNotice(null)}
                className="px-2.5 py-1.5 rounded-lg border ag-hairline bg-white/80 dark:bg-slate-900/70 hover:border-amber-500/50 text-slate-800 dark:text-slate-100 font-medium transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        <AppErrorBoundary key={activeModule}>
          <Suspense fallback={<LoadingSkeleton rows={5} />}>
            {renderModule()}
          </Suspense>
        </AppErrorBoundary>
      </AppShell>
    </MotionConfig>
  );
}
