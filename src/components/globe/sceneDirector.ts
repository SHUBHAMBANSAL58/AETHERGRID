import type { GeoLocation } from '../../types/aethergrid';

export type GlobeLayer = 'terrain' | 'weather' | 'aqi' | 'night';

export type SceneDirectorPresetId =
  | 'observatory-default'
  | 'solar-terminator'
  | 'thermal-sentinel'
  | 'polar-aurora'
  | 'night-lights';

export interface SceneDirectorPreset {
  id: SceneDirectorPresetId;
  label: string;
  shortLabel: string;
  description: string;
  layer: GlobeLayer;
  showClouds: boolean;
  showAtmosphere: boolean;
  showAurora: boolean;
  showScanSweep: boolean;
  showWindStreams: boolean;
  showThermalOverlay: boolean;
  showSmokeOverlay: boolean;
  solarOffsetHours: number;
  cameraMode: 'station' | 'fixed';
  targetLat?: number;
  targetLon?: number;
  distance: number;
}

export const SCENE_DIRECTOR_PRESETS: readonly SceneDirectorPreset[] = [
  {
    id: 'observatory-default',
    label: 'Observatory Standard',
    shortLabel: 'Standard',
    description: 'Balanced planetary terrain, live solar illumination, cloud veil, and atmospheric circulation.',
    layer: 'terrain',
    showClouds: true,
    showAtmosphere: true,
    showAurora: true,
    showScanSweep: true,
    showWindStreams: true,
    showThermalOverlay: false,
    showSmokeOverlay: false,
    solarOffsetHours: 0,
    cameraMode: 'station',
    distance: 4.05,
  },
  {
    id: 'solar-terminator',
    label: 'Solar Terminator Live',
    shortLabel: 'Terminator',
    description: 'Highlights twilight scattering band and zonal wind belts across the live day-night boundary.',
    layer: 'weather',
    showClouds: true,
    showAtmosphere: true,
    showAurora: true,
    showScanSweep: true,
    showWindStreams: true,
    showThermalOverlay: false,
    showSmokeOverlay: false,
    solarOffsetHours: -4,
    cameraMode: 'station',
    distance: 4.25,
  },
  {
    id: 'thermal-sentinel',
    label: 'Thermal & Aerosol Sentinel',
    shortLabel: 'Sentinel',
    description: 'Enables orbital thermal hotspot clusters, wildfire smoke dispersion plumes, and aerosol belts.',
    layer: 'aqi',
    showClouds: false,
    showAtmosphere: true,
    showAurora: false,
    showScanSweep: true,
    showWindStreams: true,
    showThermalOverlay: true,
    showSmokeOverlay: true,
    solarOffsetHours: 0,
    cameraMode: 'station',
    distance: 3.75,
  },
  {
    id: 'polar-aurora',
    label: 'Polar Aurora Oval',
    shortLabel: 'Aurora',
    description: 'High-latitude oblique framing tuned to inspect magnetospheric polar aurora curtains.',
    layer: 'night',
    showClouds: false,
    showAtmosphere: true,
    showAurora: true,
    showScanSweep: true,
    showWindStreams: false,
    showThermalOverlay: false,
    showSmokeOverlay: false,
    solarOffsetHours: 8,
    cameraMode: 'fixed',
    targetLat: 64,
    targetLon: -20,
    distance: 3.6,
  },
  {
    id: 'night-lights',
    label: 'Nocturnal City Grid',
    shortLabel: 'Night Grid',
    description: 'Shifts illumination to showcase urban night-light clusters and cross-continental telemetry arcs.',
    layer: 'night',
    showClouds: false,
    showAtmosphere: true,
    showAurora: true,
    showScanSweep: true,
    showWindStreams: false,
    showThermalOverlay: true,
    showSmokeOverlay: false,
    solarOffsetHours: 11,
    cameraMode: 'station',
    distance: 3.9,
  },
];

export type ExplorationModeId =
  | 'orbit'
  | 'continent'
  | 'region'
  | 'city'
  | 'atmosphere'
  | 'environment'
  | 'night'
  | 'analyst'
  | 'cinematic';

export interface PlanetaryExplorationMode {
  id: ExplorationModeId;
  label: string;
  shortLabel: string;
  description: string;
  layer: GlobeLayer;
  showClouds: boolean;
  showAtmosphere: boolean;
  showAurora: boolean;
  showScanSweep: boolean;
  showWindStreams: boolean;
  showThermalOverlay: boolean;
  showSmokeOverlay: boolean;
  showGrid: boolean;
  atmosphereIntensity: number;
  solarOffsetHours: number;
  cameraMode: 'station' | 'fixed';
  targetLat?: number;
  targetLon?: number;
  distance: number;
}

export const PLANETARY_EXPLORATION_MODES: readonly PlanetaryExplorationMode[] = [
  {
    id: 'orbit',
    label: 'Orbit Overview',
    shortLabel: 'Orbit',
    description: 'Full orbital altitude showing planetary terminator, cloud decks, and global hub arcs.',
    layer: 'terrain',
    showClouds: true,
    showAtmosphere: true,
    showAurora: true,
    showScanSweep: true,
    showWindStreams: true,
    showThermalOverlay: false,
    showSmokeOverlay: false,
    showGrid: false,
    atmosphereIntensity: 0.84,
    solarOffsetHours: 0,
    cameraMode: 'station',
    distance: 4.35,
  },
  {
    id: 'continent',
    label: 'Continental Scale',
    shortLabel: 'Continent',
    description: 'Continental framing with topographic terrain relief, jet streams, and reference graticule.',
    layer: 'terrain',
    showClouds: true,
    showAtmosphere: true,
    showAurora: false,
    showScanSweep: false,
    showWindStreams: true,
    showThermalOverlay: false,
    showSmokeOverlay: false,
    showGrid: true,
    atmosphereIntensity: 0.78,
    solarOffsetHours: 0,
    cameraMode: 'station',
    distance: 3.35,
  },
  {
    id: 'region',
    label: 'Regional Corridor',
    shortLabel: 'Region',
    description: 'Regional scale pairing upwind aerosol corridors, thermal anomalies, and wind dispersion.',
    layer: 'aqi',
    showClouds: false,
    showAtmosphere: true,
    showAurora: false,
    showScanSweep: true,
    showWindStreams: true,
    showThermalOverlay: true,
    showSmokeOverlay: true,
    showGrid: true,
    atmosphereIntensity: 0.72,
    solarOffsetHours: 0,
    cameraMode: 'station',
    distance: 2.85,
  },
  {
    id: 'city',
    label: 'Urban Station Focus',
    shortLabel: 'City',
    description: 'Close-range station inspection minimizing global ornaments to emphasize urban telemetry.',
    layer: 'terrain',
    showClouds: false,
    showAtmosphere: true,
    showAurora: false,
    showScanSweep: false,
    showWindStreams: true,
    showThermalOverlay: false,
    showSmokeOverlay: false,
    showGrid: false,
    atmosphereIntensity: 0.65,
    solarOffsetHours: 0,
    cameraMode: 'station',
    distance: 2.48,
  },
  {
    id: 'atmosphere',
    label: 'Atmospheric Scattering',
    shortLabel: 'Atmosphere',
    description: 'Highlights Rayleigh limb scattering, zonal weather belts, cloud veil, and global circulation.',
    layer: 'weather',
    showClouds: true,
    showAtmosphere: true,
    showAurora: true,
    showScanSweep: false,
    showWindStreams: true,
    showThermalOverlay: false,
    showSmokeOverlay: false,
    showGrid: false,
    atmosphereIntensity: 1.18,
    solarOffsetHours: -3,
    cameraMode: 'station',
    distance: 4.05,
  },
  {
    id: 'environment',
    label: 'Environment & Hazards',
    shortLabel: 'Environment',
    description: 'Surfaces VIIRS-style thermal hotspots, wildfire smoke plumes, and particulate bands.',
    layer: 'aqi',
    showClouds: false,
    showAtmosphere: true,
    showAurora: false,
    showScanSweep: true,
    showWindStreams: true,
    showThermalOverlay: true,
    showSmokeOverlay: true,
    showGrid: false,
    atmosphereIntensity: 0.76,
    solarOffsetHours: 0,
    cameraMode: 'station',
    distance: 3.65,
  },
  {
    id: 'night',
    label: 'Nocturnal City Grid',
    shortLabel: 'Night',
    description: 'Shifts UTC terminator into astronomical night to expose emissive city clusters and polar aurora.',
    layer: 'night',
    showClouds: false,
    showAtmosphere: true,
    showAurora: true,
    showScanSweep: false,
    showWindStreams: false,
    showThermalOverlay: true,
    showSmokeOverlay: false,
    showGrid: false,
    atmosphereIntensity: 0.88,
    solarOffsetHours: 11,
    cameraMode: 'station',
    distance: 3.9,
  },
  {
    id: 'analyst',
    label: 'Scientific Analyst',
    shortLabel: 'Analyst',
    description: 'Strips decorative motion and cloud clutter, keeping lat/lon coordinate meridians and hazard layers.',
    layer: 'aqi',
    showClouds: false,
    showAtmosphere: true,
    showAurora: false,
    showScanSweep: false,
    showWindStreams: false,
    showThermalOverlay: true,
    showSmokeOverlay: true,
    showGrid: true,
    atmosphereIntensity: 0.52,
    solarOffsetHours: 0,
    cameraMode: 'station',
    distance: 3.2,
  },
  {
    id: 'cinematic',
    label: 'Cinematic Terminator',
    shortLabel: 'Cinematic',
    description: 'Oblique twilight framing balancing Rayleigh scattering, cloud decks, polar aurora, and orbital scan.',
    layer: 'terrain',
    showClouds: true,
    showAtmosphere: true,
    showAurora: true,
    showScanSweep: true,
    showWindStreams: true,
    showThermalOverlay: false,
    showSmokeOverlay: false,
    showGrid: false,
    atmosphereIntensity: 1.08,
    solarOffsetHours: -5,
    cameraMode: 'station',
    distance: 4.15,
  },
];

export function findSceneDirectorPreset(id: SceneDirectorPresetId): SceneDirectorPreset {
  return SCENE_DIRECTOR_PRESETS.find((p) => p.id === id) ?? SCENE_DIRECTOR_PRESETS[0];
}

export function findExplorationMode(id: ExplorationModeId): PlanetaryExplorationMode {
  return PLANETARY_EXPLORATION_MODES.find((m) => m.id === id) ?? PLANETARY_EXPLORATION_MODES[0];
}

export function resolvePresetCameraPose(
  preset: Pick<SceneDirectorPreset, 'cameraMode' | 'targetLat' | 'targetLon' | 'distance'>,
  activeLocation: Pick<GeoLocation, 'lat' | 'lon'>
): { lat: number; lon: number; distance: number } {
  const rawLat = preset.cameraMode === 'fixed' && preset.targetLat !== undefined ? preset.targetLat : activeLocation.lat;
  const rawLon = preset.cameraMode === 'fixed' && preset.targetLon !== undefined ? preset.targetLon : activeLocation.lon;

  const lat = Math.max(-85, Math.min(85, Number.isFinite(rawLat) ? rawLat : 0));
  let lon = Number.isFinite(rawLon) ? rawLon : 0;
  while (lon > 180) lon -= 360;
  while (lon < -180) lon += 360;

  const distance = Math.max(2.4, Math.min(6.5, Number.isFinite(preset.distance) ? preset.distance : 4.05));
  return { lat, lon, distance };
}

export const resolveExplorationCameraPose = resolvePresetCameraPose;
