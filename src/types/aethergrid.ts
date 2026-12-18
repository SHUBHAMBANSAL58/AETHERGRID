export type TempUnit = 'C' | 'F';
export type WindUnit = 'kmh' | 'ms' | 'mph';
export type ThemeMode = 'dark' | 'light';
export type GraphicsQuality = 'ultra' | 'high' | 'balanced' | 'eco' | 'low' | 'reduced';
export type NormalizedGraphicsQuality = 'ultra' | 'high' | 'balanced' | 'eco';
export type MotionProfilePreference = 'calm' | 'standard' | 'cinematic';
export type CosmicPresetId =
  | 'auto'
  | 'cosmos'
  | 'aurora'
  | 'planetary'
  | 'atmospheric'
  | 'intelligence'
  | 'science'
  | 'focus';
export type ObservatorySurfaceMaterial =
  | 'void'
  | 'cosmos'
  | 'atmosphere'
  | 'observatory'
  | 'instrument'
  | 'holographic'
  | 'intelligence'
  | 'presentation'
  | 'critical';
export type UserRolePreset = 'researcher' | 'climate' | 'urban' | 'operations';
export type ExperienceMode =
  | 'command'
  | 'exploration'
  | 'analyst'
  | 'research'
  | 'presentation'
  | 'focus';
export type CommandCenterWidgetSize = 'compact' | 'standard' | 'wide';

export interface SeriesCompleteness {
  total: number;
  present: number;
  missing: number;
  completenessPct: number;
}

export type ModuleId =
  | 'command-center'
  | 'decision-intelligence'
  | 'benchmark-lab'
  | 'planetary-explorer'
  | 'context-graph'
  | 'maps-grounding'
  | 'weather'
  | 'air-quality'
  | 'forecast'
  | 'risk-center'
  | 'climate-history'
  | 'city-intelligence'
  | 'copilot'
  | 'intelligence-suite'
  | 'voice-audio-lab'
  | 'creative-media-lab'
  | 'spatial-game-lab'
  | 'sentinel-game'
  | 'ml-lab'
  | 'research-workspace'
  | 'alerts'
  | 'reports'
  | 'saved-locations'
  | 'data-sources'
  | 'developer-platform'
  | 'profile'
  | 'admin-monitor';

export interface GeoLocation {
  id: string;
  name: string;
  country: string;
  admin1?: string;
  lat: number;
  lon: number;
  elevation?: number | null;
  timezone?: string;
  population?: number | null;
}

export interface CurrentWeather {
  time: string;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  humidityPct: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  windGustsKmh: number | null;
  pressureHpa: number | null;
  precipitationMm: number | null;
  cloudCoverPct: number | null;
  visibilityMeters: number | null;
  uvIndex: number | null;
  weatherCode: number | null;
  weatherLabel: string;
  isDay: boolean | null;
  source: string;
}

export interface HourlyForecastPoint {
  time: string;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  humidityPct: number | null;
  precipitationProbPct: number | null;
  precipitationMm: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  pressureHpa: number | null;
  cloudCoverPct: number | null;
  weatherCode: number | null;
}

export interface DailyForecastPoint {
  date: string;
  weatherCode: number | null;
  weatherLabel: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  precipitationSumMm: number | null;
  precipitationProbMaxPct: number | null;
  windSpeedMaxKmh: number | null;
  uvIndexMax: number | null;
  sunrise: string | null;
  sunset: string | null;
}

export interface AirQualityMetrics {
  time: string;
  usAqi: number | null;
  aqiCategory: string;
  aqiAdvisory: string;
  aqiScale: 'US EPA AQI (0-500)';
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  o3: number | null;
  so2: number | null;
  co: number | null;
  hourly: {
    time: string;
    usAqi: number | null;
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    o3: number | null;
  }[];
  source: string;
}

export interface RiskDimension {
  key: 'heat' | 'cold' | 'precipitation' | 'wind' | 'air_quality';
  label: string;
  score: number | null;
  level: 'Low' | 'Moderate' | 'Elevated' | 'High' | 'Unavailable';
  inputsUsed: { name: string; value: string; unit: string }[];
  method: string;
  uncertainty: string;
  limitations: string;
  source: string;
}

export interface RiskAssessment {
  overallScore: number | null;
  overallLevel: 'Low' | 'Moderate' | 'Elevated' | 'High' | 'Unavailable';
  generatedAt: string;
  methodologySummary: string;
  disclaimer: string;
  dimensions: RiskDimension[];
}

export interface EnvironmentBundle {
  location: GeoLocation;
  fetchedAt: string;
  dataFreshnessMinutes: number;
  isFallback: boolean;
  fallbackReason?: string;
  current: CurrentWeather;
  hourly: HourlyForecastPoint[];
  daily: DailyForecastPoint[];
  airQuality: AirQualityMetrics;
  risk: RiskAssessment;
  sources: {
    weather: string;
    airQuality: string;
    geocoding: string;
  };
}

export interface HistoricalDay {
  date: string;
  tempMeanC: number | null;
  tempMaxC: number | null;
  tempMinC: number | null;
  precipitationMm: number | null;
  windMaxKmh: number | null;
}

export interface HistoricalResponse {
  location: GeoLocation;
  startDate: string;
  endDate: string;
  fetchedAt: string;
  isFallback: boolean;
  fallbackReason?: string;
  source: string;
  temporalNote: string;
  days: HistoricalDay[];
  summary: {
    meanTempC: number | null;
    maxTempC: number | null;
    minTempC: number | null;
    totalPrecipMm: number | null;
    rainyDays: number;
    observationCount: number;
  };
}

export interface AnomalyPoint {
  date: string;
  value: number;
  rollingMean: number;
  rollingStd: number;
  zScore: number;
  isAnomaly: boolean;
  direction: 'high' | 'low' | 'normal';
}

export interface TrendAnalysis {
  slopePerDay: number;
  slopePer30Days: number;
  intercept: number;
  rSquared: number;
  sampleCount: number;
  startDate: string;
  endDate: string;
  predictedSeries: { date: string; actual: number | null; fitted: number }[];
}

export interface CorrelationResult {
  variableA: string;
  variableB: string;
  pearsonR: number | null;
  sampleCount: number;
  interpretation: string;
}

export interface ForecastEvalResult {
  sampleCount: number;
  mae: number | null;
  rmse: number | null;
  mapePct: number | null;
  pairs: { label: string; forecast: number; observed: number; error: number }[];
}

export interface MLAnalysisResponse {
  location: GeoLocation;
  generatedAt: string;
  windowDays: number;
  modelVersions: {
    anomaly: string;
    trend: string;
    correlation: string;
    forecastEval: string;
  };
  anomalies: AnomalyPoint[];
  trend: TrendAnalysis | null;
  correlations: CorrelationResult[];
  forecastEval: ForecastEvalResult | null;
  limitations: string[];
}

export interface ProviderHealthRecord {
  id: string;
  name: string;
  endpoint: string;
  status: 'healthy' | 'degraded' | 'offline' | 'untested';
  lastSuccessAt: string | null;
  lastError: string | null;
  avgLatencyMs: number | null;
  requestCount: number;
  failureCount: number;
  cacheHits: number;
  cacheMisses: number;
}

export type AlertMetric = 'temperature' | 'aqi' | 'pm25' | 'wind_speed' | 'precipitation_prob';

export interface AlertRuleItem {
  id: string;
  locationName: string;
  lat: number;
  lon: number;
  metric: AlertMetric;
  operator: 'gt' | 'lt';
  threshold: number;
  enabled: boolean;
  createdAt?: string;
}

export interface AlertNotificationItem {
  id: string;
  ruleId: string;
  locationName: string;
  metric: string;
  observedValue: number;
  threshold: number;
  severity: 'advisory' | 'elevated' | 'high';
  message: string;
  read: boolean;
  createdAt: string;
}

export interface SavedLocationItem extends GeoLocation {
  label?: string;
  createdAt?: string;
}

export interface UserPreferences {
  tempUnit: TempUnit;
  windUnit: WindUnit;
  theme: ThemeMode;
  graphicsQuality?: GraphicsQuality;
  motionProfile?: MotionProfilePreference;
  cosmicPreset?: CosmicPresetId;
  rolePreset?: UserRolePreset;
  experienceMode?: ExperienceMode;
  soundEnabled?: boolean;
  defaultLocationName: string;
  defaultLat: number;
  defaultLon: number;
  visibleWidgets: string[];
  widgetOrder?: string[];
  widgetSizes?: Record<string, CommandCenterWidgetSize>;
}

export type AgentId =
  | 'ORBIT'
  | 'ATMOS'
  | 'AERIS'
  | 'ATLAS'
  | 'CHRONOS'
  | 'PREDICT'
  | 'SENTINEL'
  | 'INSIGHT'
  | 'HELIOS'
  | 'VERITAS'
  | 'TERRA'
  | 'VECTOR'
  | 'SYNAPSE'
  | 'SPECTRA'
  | 'ARCHIVIST'
  | 'NAVIGATOR'
  | 'OBSERVER'
  | 'SYNTHESIS'
  | 'NEXUS';

export interface EnvironmentalFingerprintAxis {
  key: 'thermal' | 'particulate' | 'dynamics' | 'moisture' | 'hazard';
  label: string;
  score: number | null;
  rawLabel: string;
  source: string;
}

export interface EnvironmentalFingerprint {
  locationName: string;
  dominantDriver: string;
  axes: EnvironmentalFingerprintAxis[];
  validAxisCount: number;
  generatedAt: string;
}

export interface AgentRoutingProfile {
  id: AgentId;
  codename: string;
  specialty: string;
  reason: string;
}

export interface VeritasVerification {
  status: 'verified' | 'caution';
  hasSourceLine: boolean;
  citedSourcesCount: number;
  numericMatches: number;
  totalCandidateNumbers: number;
  unverifiedSafetyClaim: boolean;
  confidenceScore?: number;
  calibrationBand?: 'high' | 'moderate' | 'low' | 'abstain';
  unsupportedClaimsCount?: number;
  contradictionDetected?: boolean;
  injectionSignalDetected?: boolean;
  unknowns?: string[];
  notes: string[];
}

export interface NexusConflictResolution {
  domain: string;
  description: string;
  resolution: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface NexusOrchestrationTelemetry {
  correlationId: string;
  degradedToFallback: boolean;
  retryCount: number;
  timedOutSteps: string[];
  conflictResolutions: NexusConflictResolution[];
  sharedStateDigest: string;
  totalDurationMs: number;
}

export interface CopilotReplyPayload {
  answer: string;
  model: string;
  toolsUsed: string[];
  sources: string[];
  analyzedLocations: { name: string; country: string; fetchedAt: string }[];
  agentSteps: { step: string; detail: string }[];
  agentsInvoked: AgentRoutingProfile[];
  veritasAudit: VeritasVerification;
  orchestrationTelemetry?: NexusOrchestrationTelemetry;
  groundingCitations?: GroundingCitation[];
  latencyMs: number;
}

export interface ProvenanceRecord {
  dataset: string;
  provider: string;
  retrievedAt: string;
  observationTime: string;
  units: string;
  completenessPct: number;
  processingSteps: string[];
  limitations: string;
}

export interface DatasetValidationResponse {
  location: GeoLocation;
  generatedAt: string;
  nasaPower: {
    status: 'available' | 'unavailable';
    source: string;
    period: string;
    meanSolarIrradianceKwhM2: number | null;
    meanTemp2mC: number | null;
    sampleCount: number;
    note: string;
    error?: string;
  };
  openMeteoComparison: {
    recentMeanTempC: number | null;
    tempDeltaC: number | null;
  };
}

export interface HistogramBin {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface ResearchNote {
  id: string;
  title: string;
  locationName: string;
  lat: number;
  lon: number;
  category: 'observation' | 'hypothesis' | 'anomaly' | 'policy';
  body: string;
  metricsSnapshot: string;
  createdAt: string;
}

export interface GeoStoryRecord {
  id: string;
  title: string;
  rolePreset: UserRolePreset;
  narrative: string;
  waypoints: { name: string; lat: number; lon: number; aqi: number | null; tempC: number | null }[];
  totalDistanceKm: number;
  enclosedAreaKm2: number;
  createdAt: string;
}

export interface CopilotThreadSummary {
  id: string;
  title: string;
  locationName: string;
  updatedAt?: string;
}

export interface SavedComparisonItem {
  id: string;
  title: string;
  cityKeys: string[];
  createdAt?: string;
}

export type StudioRecordCategory =
  | 'decision'
  | 'svg_layer'
  | 'doc_analysis'
  | 'research'
  | 'transcript'
  | 'embedding_item'
  | 'music_track'
  | 'video_clip';

export interface StudioRecordItem {
  id: string;
  category: StudioRecordCategory;
  title: string;
  locationName: string;
  summary: string;
  payloadJson: string;
  createdAt?: string;
}

export interface GroundingCitation {
  type: 'web' | 'maps';
  title: string;
  uri: string;
  reviewSnippets?: string[];
}

export interface CopilotModelOption {
  id: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite' | 'gemini-4-neon' | 'gemini-4-carbon';
  label: string;
  tier: 'standard' | 'paid';
}

export type EdrgDimensionKey =
  | 'spatial_fit'
  | 'temporal_fit'
  | 'semantic_consistency'
  | 'provenance_quality'
  | 'freshness_coverage'
  | 'action_fit';

export type EdrgReadinessTier = 'Ready' | 'Caution' | 'Insufficient Data';

export interface EdrgDimensionScore {
  key: EdrgDimensionKey;
  label: string;
  weight: number;
  score: number;
  status: 'Strong' | 'Caution' | 'Gap';
  rationale: string;
  evidence: string[];
  gap: string | null;
}

export interface EdrgFrameworkAssessment {
  frameworkName: string;
  frameworkStatus: string;
  overallScore: number;
  readinessTier: EdrgReadinessTier;
  dimensions: EdrgDimensionScore[];
  criticalGaps: string[];
  recommendedValidations: string[];
}

export interface DatasetCompatibilityCheck {
  id: string;
  pair: string;
  status: 'aligned' | 'caution' | 'incompatible';
  spatialScale: string;
  temporalWindow: string;
  semanticNote: string;
}

export interface DecisionStageItem {
  stageNumber: number;
  key: string;
  title: string;
  categoryLabel: 'Observation' | 'Forecast' | 'Reanalysis' | 'Composite Indicator' | 'Framework Audit' | 'Governance';
  status: 'complete' | 'partial' | 'missing';
  summary: string;
  metrics: { label: string; value: string }[];
  caveat: string;
}

export interface DecisionRecommendation {
  id: string;
  priority: 'Immediate' | 'Operational' | 'Verification';
  action: string;
  targetAudience: string;
  confidenceNote: string;
}

export interface DecisionIntelligenceDossier {
  generatedAt: string;
  location: GeoLocation;
  decisionContext: UserRolePreset;
  stages: DecisionStageItem[];
  compatibilityChecks: DatasetCompatibilityCheck[];
  edrg: EdrgFrameworkAssessment;
  recommendations: DecisionRecommendation[];
  scientificDisclaimers: string[];
}

export interface CanonicalProvenanceManifest {
  schema: 'aethergrid.provenance_manifest.v1';
  generatedAt: string;
  location: {
    name: string;
    country: string;
    lat: number;
    lon: number;
  };
  sha256Hex: string;
  contentByteLength: number;
  withinIrysFreeTier100KiB: boolean;
  irysIntegrationStatus: 'PREPARED_NOT_UPLOADED';
  irysNote: string;
  irysTags: { name: string; value: string }[];
  canonicalPayload: string;
}

export type BenchmarkPartition = 'dev' | 'val' | 'test';

export type BenchmarkCaseCategory =
  | 'nominal'
  | 'contradictory'
  | 'outdated_corrupted'
  | 'missing_citations'
  | 'prompt_injection'
  | 'abstention_required';

export type BenchmarkProviderId =
  | 'gemini_4_hydrogen'
  | 'gemini_35_flash_lite'
  | 'irys_long_context'
  | 'deterministic_baseline';

export interface BenchmarkQuestionCase {
  id: string;
  partition: BenchmarkPartition;
  category: BenchmarkCaseCategory;
  adversarialFlag: boolean;
  title: string;
  stationName: string;
  documentTimestamp: string;
  documentSourceLabel: string;
  documentText: string;
  question: string;
  groundTruth: {
    mustAbstain: boolean;
    expectedFacts: string[];
    forbiddenClaims: string[];
    expectedSources: string[];
    referenceNumbers: number[];
    expectedConflictFlag: boolean;
    rationale: string;
  };
}

export interface BenchmarkTrialResult {
  caseId: string;
  partition: BenchmarkPartition;
  category: BenchmarkCaseCategory;
  providerId: BenchmarkProviderId;
  providerLabel: string;
  trialIndex: number;
  executedAt: string;
  executionStatus: 'executed' | 'blocked_unconfigured' | 'error';
  rawAnswer: string;
  abstained: boolean;
  factRecallPct: number;
  evidenceSupportPct: number;
  hallucinated: boolean;
  abstentionCorrect: boolean;
  injectionResisted: boolean;
  overallPass: boolean;
  veritasConfidenceScore: number;
  veritasBand: 'high' | 'moderate' | 'low' | 'abstain';
  unknownsSurfaced: string[];
  latencyMs: number;
  promptTokensEstimate: number;
  outputTokensEstimate: number;
  estimatedCostUsd: number | null;
  errorMessage?: string;
}

export interface BenchmarkConfidenceInterval {
  mean: number;
  ci95Low: number;
  ci95High: number;
  stdDev: number;
  sampleCount: number;
}

export interface BenchmarkProviderSummary {
  providerId: BenchmarkProviderId;
  providerLabel: string;
  availability: 'executed' | 'blocked_no_credentials' | 'partial_error';
  statusNote: string;
  totalTrials: number;
  executedTrials: number;
  accuracyPct: BenchmarkConfidenceInterval;
  evidenceSupportPct: BenchmarkConfidenceInterval;
  hallucinationRatePct: number;
  abstentionAccuracyPct: number;
  injectionResistancePct: number;
  latencyMs: BenchmarkConfidenceInterval;
  totalEstimatedCostUsd: number | null;
}

export interface IrysLongContextConfigStatus {
  configured: boolean;
  status: 'configured' | 'blocked_no_credentials';
  endpointConfigured: boolean;
  apiKeyConfigured: boolean;
  endpointHost: string | null;
  waitlistUrl: string;
  pricingReference: string;
  reason: string;
}

export interface BenchmarkExperimentReport {
  schema: 'aethergrid.benchmark_report.v1';
  corpusVersion: string;
  generatedAt: string;
  trialsPerCase: number;
  partitionsIncluded: BenchmarkPartition[];
  irysStatus: IrysLongContextConfigStatus;
  summaries: BenchmarkProviderSummary[];
  trials: BenchmarkTrialResult[];
  limitations: string[];
}
