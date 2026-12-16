import type { GlobeLayer } from './sceneDirector';

export type ExplorerDockTabId = 'layers' | 'atmosphere' | 'camera' | 'presets';

export interface ExplorerDockTabMeta {
  id: ExplorerDockTabId;
  label: string;
  description: string;
}

export const EXPLORER_DOCK_TABS: readonly ExplorerDockTabMeta[] = [
  {
    id: 'layers',
    label: 'Layers',
    description: 'Surface lens modes and satellite hazard overlays',
  },
  {
    id: 'atmosphere',
    label: 'Atmosphere',
    description: 'Cloud veil, Rayleigh limb, aurora, wind streams, and fronts',
  },
  {
    id: 'camera',
    label: 'Camera',
    description: 'Orbital framing, zoom, pan, and solar terminator offset',
  },
  {
    id: 'presets',
    label: 'Presets',
    description: 'Exploration scales and Scene Director configurations',
  },
];

export interface OverlayToggleFlags {
  showClouds: boolean;
  showAtmosphere: boolean;
  showAurora: boolean;
  showScanSweep: boolean;
  showWindStreams: boolean;
  showGrid: boolean;
  showThermalOverlay: boolean;
  showSmokeOverlay: boolean;
  showOzoneAod: boolean;
  showParticulates: boolean;
  showFrontVectors: boolean;
}

export function countActiveOverlays(flags: OverlayToggleFlags): {
  surfaceHazardCount: number;
  atmosphereCount: number;
  totalActive: number;
} {
  const surfaceHazardCount = [
    flags.showThermalOverlay,
    flags.showSmokeOverlay,
    flags.showOzoneAod,
    flags.showParticulates,
  ].filter(Boolean).length;

  const atmosphereCount = [
    flags.showClouds,
    flags.showAtmosphere,
    flags.showAurora,
    flags.showWindStreams,
    flags.showFrontVectors,
    flags.showScanSweep,
    flags.showGrid,
  ].filter(Boolean).length;

  return {
    surfaceHazardCount,
    atmosphereCount,
    totalActive: surfaceHazardCount + atmosphereCount,
  };
}

export interface StageHudLineInput {
  locationLabel: string;
  coordsFormatted: string;
  solarDeclinationDeg: number;
  localSolarTime: string;
  timelineHour: number;
  layer: GlobeLayer;
  hoveredSummary?: string | null;
  activeOverlayNote?: string;
}

export function formatStageHudLines(input: StageHudLineInput): {
  title: string;
  primaryMeta: string;
  compactMeta: string;
  lensLine: string;
} {
  const declSign = input.solarDeclinationDeg >= 0 ? '+' : '';
  const declStr = `${declSign}${input.solarDeclinationDeg.toFixed(1)}°`;
  const lensLabel =
    input.layer === 'aqi' ? 'AQI' : input.layer.charAt(0).toUpperCase() + input.layer.slice(1);
  const timelineSuffix = input.timelineHour > 0 ? ` (+${input.timelineHour}h)` : '';

  return {
    title: input.locationLabel,
    primaryMeta: input.hoveredSummary
      ? input.hoveredSummary
      : `${input.coordsFormatted} · Decl ${declStr}`,
    compactMeta: input.hoveredSummary
      ? input.hoveredSummary
      : `${input.coordsFormatted} · ${declStr}`,
    lensLine: `${input.localSolarTime}${timelineSuffix} · ${lensLabel}${input.activeOverlayNote ?? ''}`,
  };
}
