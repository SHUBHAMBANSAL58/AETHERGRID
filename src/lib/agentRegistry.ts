import type { AgentId } from '../types/aethergrid';

export interface AgentDirectoryEntry {
  id: AgentId;
  codename: string;
  role: string;
  specialty: string;
  authorizedTools: string[];
  dataBoundary: string;
}

export interface ResearchWorkflowDefinition {
  id:
    | 'location-briefing'
    | 'city-benchmark'
    | 'data-quality-audit'
    | 'historical-anomaly'
    | 'comprehensive-research-report';
  title: string;
  description: string;
  leadAgents: AgentId[];
  steps: string[];
}

export const AETHERGRID_AGENT_DIRECTORY: AgentDirectoryEntry[] = [
  {
    id: 'NEXUS',
    codename: 'NEXUS-Orchestrator',
    role: 'Routing & Multi-Agent Coordinator',
    specialty: 'Classifies environmental query domains, dispatches specialist agents, and merges tool outputs.',
    authorizedTools: ['classifyAgentTeam', 'groundingMode: station-tools | google-search | google-maps'],
    dataBoundary: 'Never fabricates metrics; delegates telemetry retrieval strictly to grounded provider adapters.',
  },
  {
    id: 'ORBIT',
    codename: 'ORBIT-Planetary',
    role: 'Spatial & Orbital Telemetry',
    specialty: 'Coordinate systems (DD/DMS), UTC solar subpoint geometry, Haversine paths, and spherical polygons.',
    authorizedTools: ['computeSolarSubpoint', 'formatCoordsDMS', 'haversineDistanceKm', 'sphericalPolygonAreaKm2'],
    dataBoundary: 'Astronomical terminator uses solar declination approximation; not a satellite orbital propagator.',
  },
  {
    id: 'ATMOS',
    codename: 'ATMOS-Meteorology',
    role: 'Surface Weather & Forecast Analyst',
    specialty: 'Live surface meteorology, 48h temperature/wind trajectories, Beaufort wind rose, and 10d NWP outlooks.',
    authorizedTools: ['get_city_telemetry'],
    dataBoundary: 'Distinguishes observed surface conditions from gridded Numerical Weather Prediction forecasts.',
  },
  {
    id: 'AERIS',
    codename: 'AERIS-AirQuality',
    role: 'Air Quality & Particulate Specialist',
    specialty: 'US EPA AQI (0–500) classification across PM2.5, PM10, NO₂, O₃, SO₂, and CO.',
    authorizedTools: ['get_city_telemetry'],
    dataBoundary: 'Assimilated atmospheric chemistry grids do not replace local regulatory compliance monitors.',
  },
  {
    id: 'ATLAS',
    codename: 'ATLAS-Geospatial',
    role: 'Multi-City Comparative Benchmark',
    specialty: 'Synchronized cross-city atmospheric & particulate comparisons across global monitoring hubs.',
    authorizedTools: ['get_city_telemetry', '/api/compare'],
    dataBoundary: 'Missing metrics at any station remain null and are omitted from rankings.',
  },
  {
    id: 'CHRONOS',
    codename: 'CHRONOS-Climate',
    role: 'Historical ERA5 Reanalysis',
    specialty: 'Trailing 7–90 day ERA5 reanalysis summaries, thermal extremes, and cumulative precipitation.',
    authorizedTools: ['get_historical_summary', '/api/history', '/api/research/datasets'],
    dataBoundary: 'Explicitly distinguishes short-window weather history from 30-year climatological normals.',
  },
  {
    id: 'PREDICT',
    codename: 'PREDICT-Science',
    role: 'Statistical ML & Model Evaluation',
    specialty: 'Trailing 7-day rolling z-score anomalies, OLS trends, Pearson r correlations, and holdout MAE/RMSE.',
    authorizedTools: ['/api/ml/analyze'],
    dataBoundary: 'Statistical models only; Pearson r denotes linear association and never causal proof.',
  },
  {
    id: 'SENTINEL',
    codename: 'SENTINEL-Risk',
    role: 'Explainable Multi-Hazard Risk',
    specialty: '5-dimension weighted exposure scoring and transparent hypothetical what-if sensitivity checks.',
    authorizedTools: ['get_risk_and_scenario_audit'],
    dataBoundary: 'Decision-support index only; never issues official government emergency directives.',
  },
  {
    id: 'INSIGHT',
    codename: 'INSIGHT-Research',
    role: 'Provenance & Executive Synthesis',
    specialty: 'Structured executive summaries, PDF dossiers, dataset lineage audits, and Geo-Story corridors.',
    authorizedTools: ['get_data_completeness_audit', 'buildProvenanceRecord'],
    dataBoundary: 'Every quantitative statement must trace back to verified endpoint outputs.',
  },
  {
    id: 'HELIOS',
    codename: 'HELIOS-SolarPhysics',
    role: 'Solar Radiative & Photochemical Analyst',
    specialty: 'Solar UV index, NASA POWER radiative flux, astronomical zenith/terminator declination, and photochemical O₃ sensitivity.',
    authorizedTools: ['get_geophysical_and_dispersion_audit', 'get_city_telemetry', 'computeSolarSubpoint'],
    dataBoundary: 'Solar subpoint uses astronomical equations; surface radiative exposure varies with local cloud optical depth.',
  },
  {
    id: 'TERRA',
    codename: 'TERRA-Geophysical',
    role: 'Biogeophysical & Solar-Terrain Specialist',
    specialty: 'Station geodesy (DMS), solar subpoint declination, local solar time, and terrain-energy exposure context.',
    authorizedTools: ['get_geophysical_and_dispersion_audit', 'computeSolarSubpoint', 'formatCoordsDMS'],
    dataBoundary: 'Solar subpoint uses astronomical declination equations; gridded models smooth sub-kilometer relief.',
  },
  {
    id: 'VECTOR',
    codename: 'VECTOR-Kinematics',
    role: 'Atmospheric Kinematics & Dispersion',
    specialty: '8-sector Beaufort wind rose kinematics, gust shear analysis, and downwind advection vectors.',
    authorizedTools: ['get_geophysical_and_dispersion_audit', 'computeWindRoseBins', 'formatCompassDirection'],
    dataBoundary: 'Provides 2D surface advection vectors only; not a 3D Lagrangian chemical dispersion simulator.',
  },
  {
    id: 'SYNAPSE',
    codename: 'SYNAPSE-Synthesis',
    role: 'Cross-Domain Signal & Fingerprint Analyst',
    specialty: '5-axis Environmental Fingerprint synthesis and hourly Pearson covariance across thermal, vapor, and PM2.5.',
    authorizedTools: ['get_geophysical_and_dispersion_audit', 'computeEnvironmentalFingerprint', 'pearsonCorrelation'],
    dataBoundary: 'Statistical covariance highlights coupled signals only; never implies causal attribution.',
  },
  {
    id: 'SPECTRA',
    codename: 'SPECTRA-ChemSpectrum',
    role: 'Atmospheric Chemistry & Aerosol Spectrum',
    specialty: 'Multi-pollutant spectral breakdown across PM2.5, PM10, NO₂, O₃, SO₂, CO, and regional AOD gradients.',
    authorizedTools: ['get_city_telemetry', 'normalizePollutantComparisonAxes'],
    dataBoundary: 'Evaluates chemical burden from assimilated CAMS/Open-Meteo chemistry fields; never fabricates regulatory exceedances.',
  },
  {
    id: 'ARCHIVIST',
    codename: 'ARCHIVIST-Lineage',
    role: 'Context Graph & Provenance Custodian',
    specialty: 'Tracks dataset lineage, unit/period compatibility warnings, missing-field flags, and historical record preservation.',
    authorizedTools: ['get_data_completeness_audit', 'buildEnvironmentalContextGraph', 'buildProvenanceRecord'],
    dataBoundary: 'Preserves null values and highlights short-window vs 30-year climate baseline mismatches.',
  },
  {
    id: 'NAVIGATOR',
    codename: 'NAVIGATOR-Spatial',
    role: 'Geodesy & Corridor Routing Analyst',
    specialty: 'Great-circle corridors, multi-waypoint Geo-Stories, Haversine bearings, and 3D/2D spatial alignment.',
    authorizedTools: ['computeBearingDeg', 'haversineDistanceKm', 'polylineDistanceKm', 'sphericalPolygonAreaKm2'],
    dataBoundary: 'Uses WGS84 spherical geodesy for great-circle paths; not a street-level turn-by-turn router.',
  },
  {
    id: 'OBSERVER',
    codename: 'OBSERVER-Telemetry',
    role: 'Adapter Freshness & Sensor Health Monitor',
    specialty: 'Audits upstream provider latency, cache hit efficiency, fallback status, and hourly stream completeness.',
    authorizedTools: ['/api/health', 'get_data_completeness_audit', 'summarizeProviderHealth'],
    dataBoundary: 'Reports live adapter diagnostics from /api/health without inventing synthetic uptime.',
  },
  {
    id: 'SYNTHESIS',
    codename: 'SYNTHESIS-Executive',
    role: 'Cross-Module Executive Synthesizer',
    specialty: 'Distills multi-domain telemetry, risk calibration, and uncertainty notes into executive dossiers and PDF/CSV bundles.',
    authorizedTools: ['buildExecutiveAssessmentModel', 'get_risk_and_scenario_audit'],
    dataBoundary: 'Every synthesized conclusion must cite observed indicators and explicit methodology disclaimers.',
  },
  {
    id: 'VERITAS',
    codename: 'VERITAS-Auditor',
    role: 'Deterministic Citation & Grounding Verifier',
    specialty: 'Audits final Copilot responses for explicit provider attribution, numeric alignment, and safety framing.',
    authorizedTools: ['verifyCopilotGrounding'],
    dataBoundary: 'Flags any answer missing "Sources:" or resembling unauthorized emergency directives.',
  },
];

export const RESEARCH_WORKFLOWS: ResearchWorkflowDefinition[] = [
  {
    id: 'location-briefing',
    title: 'Station Situation & Risk Briefing',
    description: 'Fetches live surface telemetry, US AQI spectrum, completeness metrics, and synthesizes a VERITAS-audited briefing.',
    leadAgents: ['NEXUS', 'ATMOS', 'AERIS', 'SPECTRA', 'VECTOR', 'SENTINEL', 'OBSERVER', 'SYNTHESIS', 'VERITAS'],
    steps: [
      'Fetch verified live weather, forecast & AQI bundle',
      'Audit hourly sensor completeness & data freshness',
      'Generate VERITAS-grounded NEXUS operational summary',
    ],
  },
  {
    id: 'city-benchmark',
    title: 'Cross-City Comparative Benchmark',
    description: 'Synchronizes telemetry across your active station and benchmark global hubs (New Delhi, Tokyo, London, Reykjavik) to compare AQI & thermal stress.',
    leadAgents: ['NEXUS', 'ATLAS', 'AERIS', 'SPECTRA', 'NAVIGATOR', 'VERITAS'],
    steps: [
      'Query multi-city telemetry snapshot (/api/compare)',
      'Rank verified air-quality and thermal load across stations',
      'Synthesize comparative resilience insights via NEXUS',
    ],
  },
  {
    id: 'data-quality-audit',
    title: 'Dataset Freshness & NASA Cross-Check',
    description: 'Computes Open-Meteo non-null hourly coverage and validates recent temperatures against NASA POWER CERES/MERRA-2.',
    leadAgents: ['NEXUS', 'INSIGHT', 'ARCHIVIST', 'OBSERVER', 'CHRONOS', 'TERRA', 'VERITAS'],
    steps: [
      'Evaluate hourly series completeness & provenance lineage',
      'Cross-validate Open-Meteo ERA5 vs NASA POWER satellite T2M',
      'Compile data-trust & limitation audit summary',
    ],
  },
  {
    id: 'historical-anomaly',
    title: '30-Day Anomaly & Trend Analysis',
    description: 'Runs trailing 30-day rolling z-score anomaly detection, OLS slope regression, and 7-day holdout accuracy metrics.',
    leadAgents: ['NEXUS', 'CHRONOS', 'ARCHIVIST', 'PREDICT', 'SYNAPSE', 'VERITAS'],
    steps: [
      'Execute ERA5 30-day statistical ML pipeline (/api/ml/analyze)',
      'Inspect outlier z-scores, OLS trend slope & holdout MAE/RMSE',
      'Produce grounded statistical synthesis with uncertainty caveats',
    ],
  },
  {
    id: 'comprehensive-research-report',
    title: 'Comprehensive Multi-Agent Research Dossier',
    description: 'Synthesizes live weather, EPA AQI, 30-day ERA5 ML anomalies, NASA POWER cross-validation, and a VERITAS-audited executive brief.',
    leadAgents: ['NEXUS', 'ATMOS', 'AERIS', 'CHRONOS', 'PREDICT', 'INSIGHT', 'ARCHIVIST', 'SYNTHESIS', 'VERITAS'],
    steps: [
      'Acquire live surface meteorology & EPA AQI telemetry bundle',
      'Run 30-day ERA5 statistical trend & anomaly detection pipeline',
      'Cross-validate temperatures against NASA POWER CERES/MERRA-2',
      'Compile VERITAS-audited executive research dossier',
    ],
  },
];

export function getAgentById(id: AgentId): AgentDirectoryEntry | undefined {
  return AETHERGRID_AGENT_DIRECTORY.find((a) => a.id === id);
}
