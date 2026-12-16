import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Flame,
  Globe,
  Grid3x3,
  Layers,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minimize2,
  Move,
  Pause,
  Play,
  Radar,
  RotateCcw,
  RotateCw,
  Ruler,
  Sparkles,
  Sun,
  Trash2,
  Wind,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  EnvironmentBundle,
  GeoLocation,
  GraphicsQuality,
  ModuleId,
  TempUnit,
  ThemeMode,
  WindUnit,
} from '../../types/aethergrid';
import {
  computeBearingDeg,
  computeSolarSubpoint,
  formatCoordsDMS,
  formatLocalSolarTime,
  formatTemperature,
  formatWindSpeed,
  haversineDistanceKm,
  normalizeGraphicsQuality,
  polylineDistanceKm,
  sphericalPolygonAreaKm2,
} from '../../lib/analytics';
import { createAtmosphereShaders } from './AtmosphereShader';
import { createCloudShell } from './CloudShader';
import { createEnvironmentalOverlayMaterial } from './EnvironmentalOverlayShader';
import { Equirectangular2DMap } from './Equirectangular2DMap';
import { buildOrbitalSystem } from './OrbitalSystem';
import { createPlanetSurfaceMaterial } from './PlanetSurfaceShader';
import {
  PLANETARY_EXPLORATION_MODES,
  SCENE_DIRECTOR_PRESETS,
  findExplorationMode,
  findSceneDirectorPreset,
  resolveExplorationCameraPose,
  resolvePresetCameraPose,
  type ExplorationModeId,
  type GlobeLayer,
  type SceneDirectorPresetId,
} from './sceneDirector';
import {
  GLOBAL_MONITORING_CITIES,
  REGIONAL_VIEWPOINTS,
  drawCloudVeilCanvas,
  drawProceduralEarthCanvas,
  drawProceduralEarthMasks,
  latLonToVector3Coords,
} from './earthData';
import {
  buildGlobeOverlaySummary,
  buildWindAndFrontsField,
  drawOzoneAndAodCanvas,
  drawSmokeDispersionCanvas,
  drawThermalAnomalyCanvas,
} from '../../lib/globeOverlays';
import { SectionHeader } from '../ui/Primitives';
import {
  EXPLORER_DOCK_TABS,
  countActiveOverlays,
  formatStageHudLines,
  type ExplorerDockTabId,
} from './dockConfig';

const _vec3 = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function EarthGlobe({
  currentLocation,
  savedLocations,
  onSelectLocation,
  theme,
  graphicsQuality = 'balanced',
  bundle = null,
  tempUnit = 'C',
  windUnit = 'kmh',
  variant = 'explorer',
  timelineHour,
  onTimelineHourChange,
  onNavigateModule,
  onAskCopilot,
}: {
  currentLocation: GeoLocation;
  savedLocations: GeoLocation[];
  onSelectLocation: (loc: GeoLocation) => void;
  theme: ThemeMode;
  graphicsQuality?: GraphicsQuality;
  bundle?: EnvironmentBundle | null;
  tempUnit?: TempUnit;
  windUnit?: WindUnit;
  variant?: 'explorer' | 'stage';
  timelineHour?: number;
  onTimelineHourChange?: (hour: number) => void;
  onNavigateModule?: (m: ModuleId) => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const isStage = variant === 'stage';
  const [activePresetId, setActivePresetId] = useState<SceneDirectorPresetId | 'custom'>('observatory-default');
  const [activeExplorationMode, setActiveExplorationMode] = useState<ExplorationModeId | 'custom'>('orbit');
  const [layer, setLayer] = useState<GlobeLayer>('terrain');
  const [autoRotate, setAutoRotate] = useState(false);
  const [showClouds, setShowClouds] = useState(true);
  const [showAtmosphere, setShowAtmosphere] = useState(true);
  const [showAurora, setShowAurora] = useState(true);
  const [showScanSweep, setShowScanSweep] = useState(true);
  const [showWindStreams, setShowWindStreams] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [enablePan, setEnablePan] = useState(false);
  const [showThermalOverlay, setShowThermalOverlay] = useState(false);
  const [showSmokeOverlay, setShowSmokeOverlay] = useState(false);
  const [showOzoneAod, setShowOzoneAod] = useState(false);
  const [showParticulates, setShowParticulates] = useState(false);
  const [showFrontVectors, setShowFrontVectors] = useState(false);
  const [solarOffsetHours, setSolarOffsetHours] = useState(0);
  const [localTimelineHour, setLocalTimelineHour] = useState(0);
  const [playingTimeline, setPlayingTimeline] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | 'split' | '2d'>('3d');
  const use2DFallback = viewMode === '2d';
  const show3DCanvas = viewMode !== '2d';
  const [dockCollapsed, setDockCollapsed] = useState(
    () => !isStage && typeof window !== 'undefined' && window.innerWidth < 640
  );
  const [dockTab, setDockTab] = useState<ExplorerDockTabId>('layers');
  const [hoveredCity, setHoveredCity] = useState<GeoLocation | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [coordFormat, setCoordFormat] = useState<'dd' | 'dms'>('dd');
  const [measureMode, setMeasureMode] = useState(false);
  const [waypoints, setWaypoints] = useState<GeoLocation[]>([]);

  const maxTimelineHour = Math.max(0, Math.min(47, (bundle?.hourly.length ?? 0) - 1));
  const effectiveTimelineHour =
    typeof timelineHour === 'number'
      ? Math.min(maxTimelineHour, Math.max(0, timelineHour))
      : Math.min(maxTimelineHour, Math.max(0, localTimelineHour));

  const updateTimelineHour = React.useCallback(
    (nextHour: number) => {
      if (onTimelineHourChange) {
        onTimelineHourChange(nextHour);
      } else {
        setLocalTimelineHour(nextHour);
      }
    },
    [onTimelineHourChange]
  );

  useEffect(() => {
    setLocalTimelineHour(0);
    setPlayingTimeline(false);
  }, [bundle?.location.lat, bundle?.location.lon, bundle?.fetchedAt]);

  useEffect(() => {
    if (!playingTimeline || maxTimelineHour === 0 || isStage) return;
    const timer = window.setInterval(() => {
      setLocalTimelineHour((prev) => {
        if (prev >= maxTimelineHour) {
          setPlayingTimeline(false);
          return 0;
        }
        return prev + 1;
      });
    }, 900);
    return () => window.clearInterval(timer);
  }, [playingTimeline, maxTimelineHour, isStage]);

  const projectedBundle = React.useMemo(() => {
    if (!bundle || effectiveTimelineHour <= 0) return bundle;
    const h = bundle.hourly[effectiveTimelineHour];
    if (!h) return bundle;
    const aq = bundle.airQuality.hourly[effectiveTimelineHour];
    return {
      ...bundle,
      current: {
        ...bundle.current,
        time: h.time,
        temperatureC: h.temperatureC ?? bundle.current.temperatureC,
        apparentTemperatureC: h.apparentTemperatureC ?? bundle.current.apparentTemperatureC,
        humidityPct: h.humidityPct ?? bundle.current.humidityPct,
        windSpeedKmh: h.windSpeedKmh ?? bundle.current.windSpeedKmh,
        windDirectionDeg: h.windDirectionDeg ?? bundle.current.windDirectionDeg,
        pressureHpa: h.pressureHpa ?? bundle.current.pressureHpa,
        precipitationMm: h.precipitationMm ?? bundle.current.precipitationMm,
        cloudCoverPct: h.cloudCoverPct ?? bundle.current.cloudCoverPct,
        weatherCode: h.weatherCode ?? bundle.current.weatherCode,
      },
      airQuality: {
        ...bundle.airQuality,
        usAqi: aq?.usAqi ?? bundle.airQuality.usAqi,
        pm25: aq?.pm25 ?? bundle.airQuality.pm25,
        pm10: aq?.pm10 ?? bundle.airQuality.pm10,
        no2: aq?.no2 ?? bundle.airQuality.no2,
        o3: aq?.o3 ?? bundle.airQuality.o3,
      },
    };
  }, [bundle, effectiveTimelineHour]);

  const overlaySummary = React.useMemo(
    () =>
      buildGlobeOverlaySummary(
        projectedBundle,
        showThermalOverlay,
        showSmokeOverlay,
        showOzoneAod,
        showFrontVectors
      ),
    [projectedBundle, showThermalOverlay, showSmokeOverlay, showOzoneAod, showFrontVectors]
  );

  const windFrontField = React.useMemo(
    () => buildWindAndFrontsField(currentLocation.lat, currentLocation.lon, projectedBundle),
    [currentLocation.lat, currentLocation.lon, projectedBundle]
  );

  const handleCityInteraction = React.useCallback(
    (loc: GeoLocation) => {
      if (measureMode) {
        setWaypoints((prev) => [...prev.slice(-7), loc]);
      } else {
        onSelectLocation(loc);
      }
    },
    [measureMode, onSelectLocation]
  );

  const measurePathKm = React.useMemo(() => polylineDistanceKm(waypoints), [waypoints]);
  const measureAreaKm2 = React.useMemo(() => sphericalPolygonAreaKm2(waypoints), [waypoints]);
  const currentDms = React.useMemo(
    () => formatCoordsDMS(currentLocation.lat, currentLocation.lon),
    [currentLocation.lat, currentLocation.lon]
  );

  const solarDate = React.useMemo(
    () => new Date(Date.now() + (solarOffsetHours + effectiveTimelineHour) * 3_600_000),
    [solarOffsetHours, effectiveTimelineHour]
  );
  const solarSubpoint = React.useMemo(() => computeSolarSubpoint(solarDate), [solarDate]);
  const localSolarTime = React.useMemo(
    () => formatLocalSolarTime(solarDate, currentLocation.lon),
    [solarDate, currentLocation.lon]
  );

  const citiesToPlot = React.useMemo(() => {
    const merged = [...GLOBAL_MONITORING_CITIES];
    for (const s of [currentLocation, ...savedLocations]) {
      if (!merged.some((m) => Math.abs(m.lat - s.lat) < 0.25 && Math.abs(m.lon - s.lon) < 0.25)) {
        merged.push(s);
      }
    }
    return merged;
  }, [currentLocation, savedLocations]);

  const onSelectRef = useRef(handleCityInteraction);
  onSelectRef.current = handleCityInteraction;
  const layerRef = useRef(layer);
  layerRef.current = layer;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const showCloudsRef = useRef(showClouds);
  showCloudsRef.current = showClouds;
  const showAtmosphereRef = useRef(showAtmosphere);
  showAtmosphereRef.current = showAtmosphere;
  const showAuroraRef = useRef(showAurora);
  showAuroraRef.current = showAurora;
  const showScanSweepRef = useRef(showScanSweep);
  showScanSweepRef.current = showScanSweep;
  const showWindStreamsRef = useRef(showWindStreams);
  showWindStreamsRef.current = showWindStreams;
  const showGridRef = useRef(showGrid);
  showGridRef.current = showGrid;
  const graphicsQualityRef = useRef(normalizeGraphicsQuality(graphicsQuality));
  graphicsQualityRef.current = normalizeGraphicsQuality(graphicsQuality);
  const enablePanRef = useRef(enablePan);
  enablePanRef.current = enablePan;
  const showThermalRef = useRef(showThermalOverlay);
  showThermalRef.current = showThermalOverlay;
  const showSmokeRef = useRef(showSmokeOverlay);
  showSmokeRef.current = showSmokeOverlay;
  const showOzoneAodRef = useRef(showOzoneAod);
  showOzoneAodRef.current = showOzoneAod;
  const showParticulatesRef = useRef(showParticulates);
  showParticulatesRef.current = showParticulates;
  const showFrontVectorsRef = useRef(showFrontVectors);
  showFrontVectorsRef.current = showFrontVectors;
  const bundleRef = useRef(projectedBundle);
  bundleRef.current = projectedBundle;
  const solarSubpointRef = useRef(solarSubpoint);
  solarSubpointRef.current = solarSubpoint;
  const citiesRef = useRef(citiesToPlot);
  citiesRef.current = citiesToPlot;
  const activeLocRef = useRef(currentLocation);
  activeLocRef.current = currentLocation;

  const sceneRefs = useRef<{
    earthTex?: THREE.CanvasTexture;
    earthCanvas?: HTMLCanvasElement;
    setPlanetLayer?: (layer: GlobeLayer) => void;
    setPlanetSunDir?: (dir: THREE.Vector3) => void;
    cloudMesh?: THREE.Mesh;
    setCloudSunDir?: (dir: THREE.Vector3) => void;
    setOverlaySunDir?: (dir: THREE.Vector3) => void;
    thermalMesh?: THREE.Mesh;
    thermalCanvas?: HTMLCanvasElement;
    thermalTex?: THREE.CanvasTexture;
    smokeMesh?: THREE.Mesh;
    smokeCanvas?: HTMLCanvasElement;
    smokeTex?: THREE.CanvasTexture;
    ozoneMesh?: THREE.Mesh;
    ozoneCanvas?: HTMLCanvasElement;
    ozoneTex?: THREE.CanvasTexture;
    atmosphereInner?: THREE.Mesh;
    atmosphereOuter?: THREE.Mesh;
    auroraMesh?: THREE.Mesh;
    scanRing?: THREE.Mesh;
    windStreams?: THREE.Points;
    particulateCloud?: THREE.Points;
    rebuildParticulates?: (lat: number, lon: number, pm25?: number | null) => void;
    frontVectorGroup?: THREE.Group;
    rebuildWindAndFronts?: (lat: number, lon: number, bundle?: EnvironmentBundle | null) => void;
    graticuleGroup?: THREE.Group;
    controls?: OrbitControls;
    keyLight?: THREE.DirectionalLight;
    setAtmosphereSunDir?: (dir: THREE.Vector3) => void;
    setAtmosphereMode?: (m: GlobeLayer) => void;
    setAtmosphereIntensity?: (v: number) => void;
    requestRender?: () => void;
    requestResize?: () => void;
    rebuildMarkers?: () => void;
    rebuildArcs?: (active: GeoLocation, hubs: GeoLocation[]) => void;
    focusLocation?: (loc: { lat: number; lon: number }, distance?: number) => void;
    zoomCamera?: (factor: number) => void;
    rotateBy?: (dLon: number, dLat: number) => void;
  }>({});

  // Mount Three.js WebGL scene once
  useEffect(() => {
    if (!show3DCanvas) return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL initialization unavailable; switched to 2D projection.');
      setViewMode('2d');
      return;
    }

    const width = Math.max(280, container.clientWidth);
    const height = Math.max(280, container.clientHeight);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL context lost; switched to 2D map projection.');
      setViewMode('2d');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    const bgHex = themeRef.current === 'light' ? 0x0b1629 : 0x04070e;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.032);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const computeResponsiveFov = (aspect: number) =>
      aspect < 1 ? Math.min(56, 42 / Math.max(0.75, aspect)) : 42;
    const initialAspect = width / height;
    const camera = new THREE.PerspectiveCamera(computeResponsiveFov(initialAspect), initialAspect, 0.1, 100);
    camera.position.set(0, 1.35, 4.05);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = enablePanRef.current;
    controls.minDistance = 2.35;
    controls.maxDistance = 6.8;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = 0.55;

    // 3-point Observatory Lighting Rig (key light aligned to astronomical solar subpoint)
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x091020, 0.55);
    scene.add(hemi);
    const [sx, sy, sz] = latLonToVector3Coords(
      solarSubpointRef.current.lat,
      solarSubpointRef.current.lon,
      8
    );
    const keyLight = new THREE.DirectionalLight(0xfff1db, 2.05);
    keyLight.position.set(sx, sy, sz);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.78);
    rimLight.position.set(-sx * 0.6, -sy * 0.4, -sz * 0.6);
    scene.add(rimLight);

    // Earth procedural albedo + linear PBR roughness/bump/emissive maps
    const earthCanvas = document.createElement('canvas');
    earthCanvas.width = isSoftwareGl ? 1024 : 1536;
    earthCanvas.height = isSoftwareGl ? 512 : 768;
    drawProceduralEarthCanvas(earthCanvas, layerRef.current, themeRef.current);

    const earthTex = new THREE.CanvasTexture(earthCanvas);
    earthTex.colorSpace = THREE.SRGBColorSpace;
    earthTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const maskW = isSoftwareGl ? 512 : 1024;
    const maskH = isSoftwareGl ? 256 : 512;
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = maskW;
    roughCanvas.height = maskH;
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = maskW;
    bumpCanvas.height = maskH;
    const nightCanvas = document.createElement('canvas');
    nightCanvas.width = maskW;
    nightCanvas.height = maskH;
    drawProceduralEarthMasks(roughCanvas, bumpCanvas, nightCanvas);

    const roughnessTex = new THREE.CanvasTexture(roughCanvas);
    roughnessTex.colorSpace = THREE.NoColorSpace;
    const bumpTex = new THREE.CanvasTexture(bumpCanvas);
    bumpTex.colorSpace = THREE.NoColorSpace;
    const nightTex = new THREE.CanvasTexture(nightCanvas);
    nightTex.colorSpace = THREE.SRGBColorSpace;

    // Procedural translucent cloud shell (terminator-aware CloudShader)
    const cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = 512;
    cloudCanvas.height = 256;
    drawCloudVeilCanvas(cloudCanvas);
    const cloudTex = new THREE.CanvasTexture(cloudCanvas);
    cloudTex.colorSpace = THREE.SRGBColorSpace;

    // Composite Earth Group
    const earthGroup = new THREE.Group();
    scene.add(earthGroup);

    const earthRadius = 1.25;
    const sphereGeo = new THREE.SphereGeometry(earthRadius, isSoftwareGl ? 36 : 56, isSoftwareGl ? 24 : 40);
    const initialSunDir = new THREE.Vector3(sx, sy, sz).normalize();
    const planetSurface = createPlanetSurfaceMaterial({
      earthTex,
      roughnessTex,
      bumpTex,
      nightTex,
      sunDir: initialSunDir,
      initialLayer: layerRef.current,
    });
    const earthMat = planetSurface.material;
    const earthMesh = new THREE.Mesh(sphereGeo, earthMat);
    earthGroup.add(earthMesh);

    const cloudShell = createCloudShell(earthRadius, cloudTex);
    const cloudMesh = cloudShell.mesh;
    cloudShell.setSunDirection(initialSunDir);
    cloudMesh.visible = showCloudsRef.current;
    earthGroup.add(cloudMesh);

    // Toggleable Satellite Overlay 1: Infrared Thermal Anomalies (VIIRS/MODIS-style hotspots)
    const thermalCanvas = document.createElement('canvas');
    thermalCanvas.width = 1024;
    thermalCanvas.height = 512;
    drawThermalAnomalyCanvas(thermalCanvas, bundleRef.current);
    const thermalTex = new THREE.CanvasTexture(thermalCanvas);
    thermalTex.colorSpace = THREE.SRGBColorSpace;
    thermalTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const thermalGeo = new THREE.SphereGeometry(earthRadius * 1.007, 44, 28);
    const thermalOverlay = createEnvironmentalOverlayMaterial('thermal', thermalTex);
    thermalOverlay.setSunDirection(initialSunDir);
    const thermalMesh = new THREE.Mesh(thermalGeo, thermalOverlay.material);
    thermalMesh.visible = showThermalRef.current;
    thermalMesh.renderOrder = 2;
    earthGroup.add(thermalMesh);

    // Toggleable Satellite Overlay 2: Wildfire Smoke & Aerosol Plume Dispersion
    const smokeCanvas = document.createElement('canvas');
    smokeCanvas.width = 1024;
    smokeCanvas.height = 512;
    drawSmokeDispersionCanvas(smokeCanvas, bundleRef.current);
    const smokeTex = new THREE.CanvasTexture(smokeCanvas);
    smokeTex.colorSpace = THREE.SRGBColorSpace;
    smokeTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const smokeGeo = new THREE.SphereGeometry(earthRadius * 1.015, 44, 28);
    const smokeOverlay = createEnvironmentalOverlayMaterial('smoke', smokeTex);
    smokeOverlay.setSunDirection(initialSunDir);
    const smokeMesh = new THREE.Mesh(smokeGeo, smokeOverlay.material);
    smokeMesh.visible = showSmokeRef.current;
    smokeMesh.renderOrder = 3;
    earthGroup.add(smokeMesh);

    // Toggleable Satellite Overlay 3: Stratospheric Ozone Column & Aerosol Optical Depth (AOD)
    const ozoneCanvas = document.createElement('canvas');
    ozoneCanvas.width = 1024;
    ozoneCanvas.height = 512;
    drawOzoneAndAodCanvas(ozoneCanvas, bundleRef.current);
    const ozoneTex = new THREE.CanvasTexture(ozoneCanvas);
    ozoneTex.colorSpace = THREE.SRGBColorSpace;
    ozoneTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const ozoneGeo = new THREE.SphereGeometry(earthRadius * 1.021, 44, 28);
    const ozoneOverlay = createEnvironmentalOverlayMaterial('ozone', ozoneTex);
    ozoneOverlay.setSunDirection(initialSunDir);
    const ozoneMesh = new THREE.Mesh(ozoneGeo, ozoneOverlay.material);
    ozoneMesh.visible = showOzoneAodRef.current;
    ozoneMesh.renderOrder = 4;
    earthGroup.add(ozoneMesh);

    // Custom GLSL Fresnel + Rayleigh/Mie Atmosphere & Polar Aurora Shaders
    const atmosphere = createAtmosphereShaders(earthRadius);
    atmosphere.setModeColors(layerRef.current);
    atmosphere.setSunDirection(new THREE.Vector3(sx, sy, sz));
    atmosphere.innerMesh.visible = showAtmosphereRef.current;
    atmosphere.outerMesh.visible = showAtmosphereRef.current;
    atmosphere.auroraMesh.visible = showAuroraRef.current;
    earthGroup.add(atmosphere.innerMesh, atmosphere.outerMesh, atmosphere.auroraMesh);

    // Modular Orbital System + Satellite + Geographic Connection Arcs + Wind Streams + Particulates + Front Vectors
    const orbital = buildOrbitalSystem(earthRadius);
    orbital.scanRing.visible = showScanSweepRef.current;
    orbital.windStreams.visible = showWindStreamsRef.current;
    orbital.particulateCloud.visible = showParticulatesRef.current;
    orbital.frontVectorGroup.visible = showFrontVectorsRef.current;
    orbital.graticuleGroup.visible = showGridRef.current;
    orbital.rebuildParticulates(
      activeLocRef.current.lat,
      activeLocRef.current.lon,
      bundleRef.current?.airQuality.pm25
    );
    orbital.rebuildWindAndFronts(
      activeLocRef.current.lat,
      activeLocRef.current.lon,
      bundleRef.current
    );
    earthGroup.add(orbital.group);
    scene.add(orbital.stars);
    orbital.rebuildConnectionArcs(activeLocRef.current, citiesRef.current);

    // Interactive City Markers Group
    const markersGroup = new THREE.Group();
    earthGroup.add(markersGroup);
    const markerMeshes: THREE.Mesh[] = [];
    const pinGeo = new THREE.SphereGeometry(0.028, 12, 12);
    const activeRingGeo = new THREE.RingGeometry(0.04, 0.058, 24);
    let activeStationRing: THREE.Mesh | null = null;

    const rebuildMarkers = () => {
      activeStationRing = null;
      while (markersGroup.children.length > 0) {
        const child = markersGroup.children[0] as THREE.Mesh;
        markersGroup.remove(child);
        if (child.material && !Array.isArray(child.material)) {
          child.material.dispose();
        }
      }
      markerMeshes.length = 0;

      const active = activeLocRef.current;
      for (const city of citiesRef.current) {
        const isActive = Math.abs(city.lat - active.lat) < 0.2 && Math.abs(city.lon - active.lon) < 0.2;
        const [px, py, pz] = latLonToVector3Coords(city.lat, city.lon, earthRadius + 0.016);
        const mat = new THREE.MeshStandardMaterial({
          color: isActive ? 0xf59e0b : 0x22d3ee,
          emissive: isActive ? 0xf59e0b : 0x0891b2,
          emissiveIntensity: isActive ? 0.95 : 0.45,
          roughness: 0.28,
        });
        const pin = new THREE.Mesh(pinGeo, mat);
        pin.position.set(px, py, pz);
        pin.scale.setScalar(isActive ? 1.38 : 1);
        pin.userData.city = city;
        pin.layers.set(1);
        pin.layers.enable(0);
        markersGroup.add(pin);
        markerMeshes.push(pin);

        if (isActive) {
          const ringMat = new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88,
          });
          const ring = new THREE.Mesh(activeRingGeo, ringMat);
          ring.position.set(px, py, pz);
          _vec3.set(px, py, pz).multiplyScalar(2);
          ring.lookAt(_vec3);
          markersGroup.add(ring);
          activeStationRing = ring;
        }
      }
    };
    rebuildMarkers();

    // Paced rendering (on-demand + software-WebGL afterDraw)
    let transitionTarget: THREE.Vector3 | null = null;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let isUpdatingControls = false;
    let disposed = false;
    let prevTickMs = performance.now();
    let elapsedSimSec = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((nowMs) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min((nowMs - prevTickMs) / 1000, 0.05);
        prevTickMs = nowMs;

        if (transitionTarget) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, transitionTarget.x, 6.5, dt || 0.016);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, transitionTarget.y, 6.5, dt || 0.016);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, transitionTarget.z, 6.5, dt || 0.016);
          camera.lookAt(0, 0, 0);
          if (camera.position.distanceTo(transitionTarget) < 0.03) {
            camera.position.copy(transitionTarget);
            transitionTarget = null;
          } else {
            renderDirty = true;
          }
        }

        const allowPassiveMotion =
          !isSoftwareGl &&
          !prefersReducedMotion &&
          !document.hidden &&
          (autoRotateRef.current || graphicsQualityRef.current !== 'eco');

        controls.autoRotate = !isSoftwareGl && autoRotateRef.current && !document.hidden;
        if (allowPassiveMotion) {
          elapsedSimSec += dt || 0.016;
          if (cloudMesh.visible) {
            cloudMesh.rotation.y += controls.autoRotate ? 0.0005 : 0.00022;
            cloudShell.setTime(elapsedSimSec);
          }
          if (smokeMesh.visible) {
            smokeMesh.rotation.y += controls.autoRotate ? 0.00042 : 0.0002;
            smokeOverlay.setTime(elapsedSimSec);
          }
          if (thermalMesh.visible) {
            thermalOverlay.setTime(elapsedSimSec);
          }
          if (ozoneMesh.visible) {
            ozoneOverlay.setTime(elapsedSimSec);
          }
          orbital.primaryOrbit.rotation.z += controls.autoRotate ? 0.0012 : 0.00065;
          orbital.polarOrbit.rotation.z -= controls.autoRotate ? 0.0008 : 0.00045;
          if (orbital.scanRing.visible) {
            orbital.scanRing.rotation.z += controls.autoRotate ? 0.0022 : 0.0011;
          }
          orbital.updatePulses(elapsedSimSec);
          orbital.updateWindStreams(elapsedSimSec);
          orbital.updateParticulates(elapsedSimSec, bundleRef.current?.airQuality.pm25);
          orbital.updateFrontVectors(elapsedSimSec);
          atmosphere.setTime(elapsedSimSec);
          if (activeStationRing) {
            const pulseWave = Math.sin(elapsedSimSec * 2.6);
            activeStationRing.scale.setScalar(1 + 0.16 * pulseWave);
            const rMat = activeStationRing.material as THREE.MeshBasicMaterial;
            rMat.opacity = 0.68 + 0.24 * Math.cos(elapsedSimSec * 2.6);
          }
          renderDirty = true;
        }
        isUpdatingControls = true;
        controls.update();
        isUpdatingControls = false;
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const defaultDist = width < 480 ? 4.85 : 4.05;
    const focusLocation = (loc: { lat: number; lon: number }, distance?: number) => {
      const targetDist = distance ?? ((mountRef.current?.clientWidth ?? width) < 480 ? 4.85 : 4.05);
      const [tx, ty, tz] = latLonToVector3Coords(loc.lat, loc.lon, targetDist);
      if (isSoftwareGl) {
        transitionTarget = null;
        camera.position.set(tx, ty, tz);
        camera.lookAt(0, 0, 0);
        isUpdatingControls = true;
        controls.update();
        isUpdatingControls = false;
      } else {
        transitionTarget = new THREE.Vector3(tx, ty, tz);
      }
      requestRender();
    };

    const zoomCamera = (factor: number) => {
      transitionTarget = null;
      const dist = THREE.MathUtils.clamp(camera.position.length() * factor, 2.4, 6.6);
      camera.position.setLength(dist);
      isUpdatingControls = true;
      controls.update();
      isUpdatingControls = false;
      requestRender();
    };

    const rotateBy = (dLon: number, dLat: number) => {
      transitionTarget = null;
      const spherical = new THREE.Spherical().setFromVector3(camera.position);
      spherical.theta += dLon;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi + dLat, 0.25, Math.PI - 0.25);
      camera.position.setFromSpherical(spherical);
      camera.lookAt(0, 0, 0);
      isUpdatingControls = true;
      controls.update();
      isUpdatingControls = false;
      requestRender();
    };

    // Snap initial camera position immediately on mount
    const [ix, iy, iz] = latLonToVector3Coords(
      activeLocRef.current.lat,
      activeLocRef.current.lon,
      defaultDist
    );
    camera.position.set(ix, iy, iz);
    camera.lookAt(0, 0, 0);
    controls.update();

    controls.addEventListener('start', () => {
      transitionTarget = null;
    });
    controls.addEventListener('change', () => {
      if (!isUpdatingControls) {
        requestRender();
      }
    });

    // Raycasting for marker hover & click
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let lastHoverCheck = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = Date.now();
      if (now - lastHoverCheck < 60) return;
      lastHoverCheck = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(markerMeshes, false);
      if (hits.length > 0) {
        const city = hits[0].object.userData.city as GeoLocation;
        setHoveredCity(city);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredCity(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(markerMeshes, false);
      if (hits.length > 0) {
        const city = hits[0].object.userData.city as GeoLocation;
        onSelectRef.current(city);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('click', onClick);

    let lastResizeW = width;
    let lastResizeH = height;
    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(280, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      if (w === lastResizeW && h === lastResizeH) return;
      lastResizeW = w;
      lastResizeH = h;
      const nextAspect = w / h;
      camera.aspect = nextAspect;
      camera.fov = computeResponsiveFov(nextAspect);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      isUpdatingControls = true;
      controls.update();
      isUpdatingControls = false;
      renderer.render(scene, camera);
      requestRender();
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => handleResize()) : null;
    resizeObserver?.observe(container);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        prevTickMs = performance.now();
        requestRender();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    sceneRefs.current = {
      earthTex,
      earthCanvas,
      setPlanetLayer: planetSurface.setLayerMode,
      setPlanetSunDir: planetSurface.setSunDirection,
      cloudMesh,
      setCloudSunDir: cloudShell.setSunDirection,
      setOverlaySunDir: (dir: THREE.Vector3) => {
        thermalOverlay.setSunDirection(dir);
        smokeOverlay.setSunDirection(dir);
        ozoneOverlay.setSunDirection(dir);
      },
      thermalMesh,
      thermalCanvas,
      thermalTex,
      smokeMesh,
      smokeCanvas,
      smokeTex,
      ozoneMesh,
      ozoneCanvas,
      ozoneTex,
      atmosphereInner: atmosphere.innerMesh,
      atmosphereOuter: atmosphere.outerMesh,
      auroraMesh: atmosphere.auroraMesh,
      scanRing: orbital.scanRing,
      windStreams: orbital.windStreams,
      particulateCloud: orbital.particulateCloud,
      rebuildParticulates: orbital.rebuildParticulates,
      frontVectorGroup: orbital.frontVectorGroup,
      rebuildWindAndFronts: orbital.rebuildWindAndFronts,
      graticuleGroup: orbital.graticuleGroup,
      controls,
      keyLight,
      setAtmosphereSunDir: atmosphere.setSunDirection,
      setAtmosphereMode: atmosphere.setModeColors,
      setAtmosphereIntensity: atmosphere.setIntensity,
      requestRender,
      requestResize: handleResize,
      rebuildMarkers,
      rebuildArcs: orbital.rebuildConnectionArcs,
      focusLocation,
      zoomCamera,
      rotateBy,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('click', onClick);
      controls.dispose();
      sphereGeo.dispose();
      earthMat.dispose();
      earthTex.dispose();
      roughnessTex.dispose();
      bumpTex.dispose();
      nightTex.dispose();
      cloudShell.dispose();
      cloudTex.dispose();
      thermalGeo.dispose();
      thermalOverlay.dispose();
      thermalTex.dispose();
      smokeGeo.dispose();
      smokeOverlay.dispose();
      smokeTex.dispose();
      ozoneGeo.dispose();
      ozoneOverlay.dispose();
      ozoneTex.dispose();
      atmosphere.dispose();
      orbital.dispose();
      pinGeo.dispose();
      activeRingGeo.dispose();
      renderer.dispose();
    };
  }, [show3DCanvas]);

  useEffect(() => {
    if (!show3DCanvas) return;
    const raf = requestAnimationFrame(() => {
      sceneRefs.current.requestResize?.();
    });
    return () => cancelAnimationFrame(raf);
  }, [viewMode, show3DCanvas]);

  // Sync texture layer, atmosphere shader palette & theme changes
  useEffect(() => {
    const { earthCanvas, earthTex, setPlanetLayer, setAtmosphereMode, requestRender } = sceneRefs.current;
    if (earthCanvas && earthTex && requestRender) {
      drawProceduralEarthCanvas(earthCanvas, layer, theme);
      earthTex.needsUpdate = true;
      setPlanetLayer?.(layer);
      setAtmosphereMode?.(layer);
      requestRender();
    }
  }, [layer, theme]);

  // Sync cloud, thermal anomaly, wildfire smoke, aurora, & atmosphere shell visibility
  useEffect(() => {
    if (sceneRefs.current.cloudMesh) {
      sceneRefs.current.cloudMesh.visible = showClouds;
      sceneRefs.current.requestRender?.();
    }
  }, [showClouds]);

  useEffect(() => {
    if (sceneRefs.current.auroraMesh) {
      sceneRefs.current.auroraMesh.visible = showAurora;
      sceneRefs.current.requestRender?.();
    }
  }, [showAurora]);

  useEffect(() => {
    if (sceneRefs.current.scanRing) {
      sceneRefs.current.scanRing.visible = showScanSweep;
      sceneRefs.current.requestRender?.();
    }
  }, [showScanSweep]);

  useEffect(() => {
    if (sceneRefs.current.windStreams) {
      sceneRefs.current.windStreams.visible = showWindStreams;
      sceneRefs.current.requestRender?.();
    }
  }, [showWindStreams]);

  useEffect(() => {
    if (sceneRefs.current.graticuleGroup) {
      sceneRefs.current.graticuleGroup.visible = showGrid;
      sceneRefs.current.requestRender?.();
    }
  }, [showGrid]);

  useEffect(() => {
    sceneRefs.current.requestRender?.();
  }, [graphicsQuality]);

  useEffect(() => {
    if (sceneRefs.current.controls) {
      sceneRefs.current.controls.enablePan = enablePan;
    }
  }, [enablePan]);

  useEffect(() => {
    const { thermalMesh, requestRender } = sceneRefs.current;
    if (thermalMesh) {
      thermalMesh.visible = showThermalOverlay;
      requestRender?.();
    }
  }, [showThermalOverlay]);

  useEffect(() => {
    const { smokeMesh, requestRender } = sceneRefs.current;
    if (smokeMesh) {
      smokeMesh.visible = showSmokeOverlay;
      requestRender?.();
    }
  }, [showSmokeOverlay]);

  useEffect(() => {
    const { ozoneMesh, requestRender } = sceneRefs.current;
    if (ozoneMesh) {
      ozoneMesh.visible = showOzoneAod;
      requestRender?.();
    }
  }, [showOzoneAod]);

  useEffect(() => {
    const { particulateCloud, requestRender } = sceneRefs.current;
    if (particulateCloud) {
      particulateCloud.visible = showParticulates;
      requestRender?.();
    }
  }, [showParticulates]);

  useEffect(() => {
    const { frontVectorGroup, requestRender } = sceneRefs.current;
    if (frontVectorGroup) {
      frontVectorGroup.visible = showFrontVectors;
      requestRender?.();
    }
  }, [showFrontVectors]);

  useEffect(() => {
    const {
      thermalCanvas,
      thermalTex,
      smokeCanvas,
      smokeTex,
      ozoneCanvas,
      ozoneTex,
      rebuildParticulates,
      rebuildWindAndFronts,
      requestRender,
    } = sceneRefs.current;
    if (thermalCanvas && thermalTex) {
      drawThermalAnomalyCanvas(thermalCanvas, projectedBundle);
      thermalTex.needsUpdate = true;
    }
    if (smokeCanvas && smokeTex) {
      drawSmokeDispersionCanvas(smokeCanvas, projectedBundle);
      smokeTex.needsUpdate = true;
    }
    if (ozoneCanvas && ozoneTex) {
      drawOzoneAndAodCanvas(ozoneCanvas, projectedBundle);
      ozoneTex.needsUpdate = true;
    }
    rebuildParticulates?.(currentLocation.lat, currentLocation.lon, projectedBundle?.airQuality.pm25);
    rebuildWindAndFronts?.(currentLocation.lat, currentLocation.lon, projectedBundle);
    requestRender?.();
  }, [projectedBundle, currentLocation.lat, currentLocation.lon]);

  useEffect(() => {
    const { atmosphereInner, atmosphereOuter, requestRender } = sceneRefs.current;
    if (atmosphereInner && atmosphereOuter) {
      atmosphereInner.visible = showAtmosphere;
      atmosphereOuter.visible = showAtmosphere;
      requestRender?.();
    }
  }, [showAtmosphere]);

  // Sync astronomical solar terminator direction & night-lights shader mask
  useEffect(() => {
    const {
      keyLight,
      setPlanetSunDir,
      setCloudSunDir,
      setOverlaySunDir,
      setAtmosphereSunDir,
      requestRender,
    } = sceneRefs.current;
    if (keyLight && setAtmosphereSunDir && requestRender) {
      const [sx, sy, sz] = latLonToVector3Coords(solarSubpoint.lat, solarSubpoint.lon, 8);
      keyLight.position.set(sx, sy, sz);
      const sunNorm = new THREE.Vector3(sx, sy, sz).normalize();
      setPlanetSunDir?.(sunNorm);
      setCloudSunDir?.(sunNorm);
      setOverlaySunDir?.(sunNorm);
      setAtmosphereSunDir(sunNorm);
      requestRender();
    }
  }, [solarSubpoint]);

  // Sync marker pins, connection arcs & camera focus on location change
  useEffect(() => {
    const { rebuildMarkers, rebuildArcs, rebuildParticulates, focusLocation, requestRender } = sceneRefs.current;
    if (rebuildMarkers && focusLocation && requestRender) {
      rebuildMarkers();
      rebuildArcs?.(currentLocation, citiesToPlot);
      rebuildParticulates?.(currentLocation.lat, currentLocation.lon, bundle?.airQuality.pm25);
      focusLocation(currentLocation);
      requestRender();
    }
  }, [currentLocation, citiesToPlot, bundle?.airQuality.pm25]);

  useEffect(() => {
    sceneRefs.current.requestRender?.();
  }, [autoRotate]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!viewportRef.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await viewportRef.current.requestFullscreen();
      }
    } catch {
      // Fallback safely if fullscreen API blocked in embedded iframe
      setIsFullscreen((v) => !v);
    }
  };

  // Keyboard accessibility for 3D scene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((v) => !v);
      } else if (!use2DFallback) {
        if (e.key === 'r' || e.key === 'R') {
          sceneRefs.current.focusLocation?.(currentLocation);
        } else if (e.key === '+' || e.key === '=') {
          sceneRefs.current.zoomCamera?.(0.88);
        } else if (e.key === '-') {
          sceneRefs.current.zoomCamera?.(1.14);
        } else if (e.key === 'ArrowLeft') {
          sceneRefs.current.rotateBy?.(-0.18, 0);
        } else if (e.key === 'ArrowRight') {
          sceneRefs.current.rotateBy?.(0.18, 0);
        } else if (e.key === 'ArrowUp') {
          sceneRefs.current.rotateBy?.(0, -0.14);
        } else if (e.key === 'ArrowDown') {
          sceneRefs.current.rotateBy?.(0, 0.14);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentLocation, use2DFallback]);

  const hoveredDistanceKm = hoveredCity
    ? haversineDistanceKm(currentLocation.lat, currentLocation.lon, hoveredCity.lat, hoveredCity.lon)
    : null;
  const hoveredBearingDeg = hoveredCity
    ? computeBearingDeg(currentLocation.lat, currentLocation.lon, hoveredCity.lat, hoveredCity.lon)
    : null;

  const applyScenePreset = (presetId: SceneDirectorPresetId) => {
    const preset = findSceneDirectorPreset(presetId);
    setActivePresetId(preset.id);
    setActiveExplorationMode('custom');
    setLayer(preset.layer);
    setShowClouds(preset.showClouds);
    setShowAtmosphere(preset.showAtmosphere);
    setShowAurora(preset.showAurora);
    setShowScanSweep(preset.showScanSweep);
    setShowWindStreams(preset.showWindStreams);
    setShowThermalOverlay(preset.showThermalOverlay);
    setShowSmokeOverlay(preset.showSmokeOverlay);
    setSolarOffsetHours(preset.solarOffsetHours);
    sceneRefs.current.setAtmosphereIntensity?.(0.84);
    if (!use2DFallback) {
      const pose = resolvePresetCameraPose(preset, currentLocation);
      sceneRefs.current.focusLocation?.({ lat: pose.lat, lon: pose.lon }, pose.distance);
    }
  };

  const applyExplorationMode = (modeId: ExplorationModeId) => {
    const mode = findExplorationMode(modeId);
    setActiveExplorationMode(mode.id);
    setActivePresetId('custom');
    setLayer(mode.layer);
    setShowClouds(mode.showClouds);
    setShowAtmosphere(mode.showAtmosphere);
    setShowAurora(mode.showAurora);
    setShowScanSweep(mode.showScanSweep);
    setShowWindStreams(mode.showWindStreams);
    setShowThermalOverlay(mode.showThermalOverlay);
    setShowSmokeOverlay(mode.showSmokeOverlay);
    setShowGrid(mode.showGrid);
    setSolarOffsetHours(mode.solarOffsetHours);
    sceneRefs.current.setAtmosphereIntensity?.(mode.atmosphereIntensity);
    if (!use2DFallback) {
      const pose = resolveExplorationCameraPose(mode, currentLocation);
      sceneRefs.current.focusLocation?.({ lat: pose.lat, lon: pose.lon }, pose.distance);
    }
  };

  const overlayCounts = countActiveOverlays({
    showClouds,
    showAtmosphere,
    showAurora,
    showScanSweep,
    showWindStreams,
    showGrid,
    showThermalOverlay,
    showSmokeOverlay,
    showOzoneAod,
    showParticulates,
    showFrontVectors,
  });

  const activeOverlayNote = [
    showThermalOverlay ? ` · Thermal (${overlaySummary.thermalClusterCount})` : '',
    showSmokeOverlay ? ` · Smoke (${overlaySummary.smokeCorridorCount})` : '',
    showFrontVectors
      ? ` · Wind ${formatWindSpeed(windFrontField.stationWindKmh, windUnit)} · ${windFrontField.fronts.length} Fronts`
      : '',
  ].join('');

  const hudLines = formatStageHudLines({
    locationLabel: hoveredCity
      ? `${hoveredCity.name}, ${hoveredCity.country}`
      : `${currentLocation.name}, ${currentLocation.country}`,
    coordsFormatted:
      coordFormat === 'dd'
        ? `${currentLocation.lat.toFixed(2)}°, ${currentLocation.lon.toFixed(2)}°`
        : currentDms.formatted,
    solarDeclinationDeg: solarSubpoint.lat,
    localSolarTime,
    timelineHour: effectiveTimelineHour,
    layer,
    hoveredSummary:
      hoveredCity && hoveredDistanceKm !== null
        ? `${hoveredDistanceKm.toLocaleString()} km · Bearing ${hoveredBearingDeg}° from ${currentLocation.name}`
        : null,
    activeOverlayNote,
  });

  return (
    <div className={isStage ? 'h-full flex flex-col' : 'space-y-4'}>
      {!isStage && (
        <>
          <SectionHeader
            eyebrow="3D Geospatial Observatory"
            title="Planetary Explorer"
            subtitle="Interactive 3D Earth with astronomical solar terminator, Fresnel scattering, spatial distance tool, and 2D projection."
            action={
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                <span>
                  Target: {currentLocation.name} ·{' '}
                  {coordFormat === 'dd'
                    ? `${currentLocation.lat.toFixed(2)}°, ${currentLocation.lon.toFixed(2)}°`
                    : currentDms.formatted}{' '}
                  · {localSolarTime}
                </span>
                <button
                  type="button"
                  onClick={() => setCoordFormat((f) => (f === 'dd' ? 'dms' : 'dd'))}
                  className="px-2 py-0.5 rounded border ag-hairline text-[11px] hover:border-cyan-500/50 text-cyan-600 dark:text-cyan-400"
                >
                  {coordFormat === 'dd' ? 'Show DMS' : 'Show DD'}
                </button>
                <button
                  type="button"
                  onClick={() => setMeasureMode((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] transition-colors ${
                    measureMode
                      ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      : 'ag-hairline hover:border-cyan-500/50'
                  }`}
                >
                  <Ruler className="w-3 h-3" />
                  {measureMode ? 'Measuring Path/Area' : 'Measure Area'}
                </button>
              </div>
            }
          />

          {webglError && (
            <div className="text-xs text-amber-600 dark:text-amber-400 font-mono">{webglError}</div>
          )}

          {measureMode && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/8 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
              <div className="space-y-0.5">
                <div className="text-amber-600 dark:text-amber-300 font-semibold">
                  Multi-Waypoint Spatial Measure ({waypoints.length} points selected — click cities on globe, 2D map, or cards)
                </div>
                <div className="text-slate-700 dark:text-slate-300">
                  Path Distance: {measurePathKm.toLocaleString()} km
                  {waypoints.length >= 3
                    ? ` · Enclosed Spherical Area: ${measureAreaKm2.toLocaleString()} km²`
                    : ' · Select >= 3 points for enclosed polygon area'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {waypoints.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setWaypoints([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ag-hairline text-slate-600 dark:text-slate-300 hover:text-rose-500"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear Waypoints
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}

      <div
        ref={viewportRef}
        data-testid={isStage ? 'planetary-stage-viewport' : 'planetary-explorer-viewport'}
        className={`relative rounded-2xl border ag-hairline bg-[#04070E] overflow-hidden shadow-lg ${
          isFullscreen
            ? 'fixed inset-3 z-50 h-auto'
            : isStage
              ? 'h-[395px] sm:h-[420px] lg:h-[445px] w-full flex-1'
              : 'h-[470px] sm:h-[580px]'
        }`}
      >
        <div
          className={
            viewMode === 'split'
              ? 'grid grid-cols-1 lg:grid-cols-2 w-full h-full divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80'
              : 'w-full h-full'
          }
        >
          <div
            ref={mountRef}
            data-testid="earth-globe-canvas-mount"
            className={`${viewMode === '2d' ? 'hidden' : 'block'} w-full h-full min-w-0 min-h-[240px] overflow-hidden [&>canvas]:block [&>canvas]:w-full [&>canvas]:h-full`}
          />
          {viewMode !== '3d' && (
            <div className="w-full h-full min-w-0 min-h-[220px] overflow-hidden">
              <Equirectangular2DMap
                cities={citiesToPlot}
                currentLocation={currentLocation}
                hoveredCity={hoveredCity}
                waypoints={measureMode ? waypoints : []}
                showThermalOverlay={showThermalOverlay}
                showSmokeOverlay={showSmokeOverlay}
                onHoverCity={setHoveredCity}
                onSelectLocation={handleCityInteraction}
              />
            </div>
          )}
        </div>

        {/* Top coordinate HUD + Stage/Solar controls aligned cleanly without overlap */}
        <div className="absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-2 pointer-events-none">
          <div className="pointer-events-none min-w-0 rounded-xl border border-slate-700/85 bg-[#060C18]/94 px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs text-slate-200 font-mono tabular-nums max-w-[228px] sm:max-w-sm">
            <div className="text-cyan-400 font-medium truncate">
              {hudLines.title}
            </div>
            <div className="text-slate-300 mt-0.5 text-[10px] sm:text-[11px] truncate">
              <span className="sm:hidden">{hudLines.compactMeta}</span>
              <span className="hidden sm:inline">{hudLines.primaryMeta}</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 truncate">
              {hudLines.lensLine}
            </div>
          </div>

          {isStage ? (
            <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                aria-pressed={autoRotate}
                title="Toggle orbital auto-rotation"
                className={`px-2 sm:px-2.5 py-1.5 rounded-lg border text-[11px] font-mono transition-colors whitespace-nowrap ${
                  autoRotate
                    ? 'border-cyan-500/60 bg-cyan-600/80 text-white'
                    : 'border-slate-700/80 bg-[#080E1B]/90 text-slate-200 hover:border-cyan-500/50'
                }`}
              >
                <RotateCw className="w-3 h-3 inline mr-1" />
                Orbit
              </button>
              {onNavigateModule && (
                <button
                  type="button"
                  onClick={() => onNavigateModule('planetary-explorer')}
                  className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span className="sm:hidden">Explorer</span>
                  <span className="hidden sm:inline">Full Explorer</span>
                </button>
              )}
            </div>
          ) : (
            !use2DFallback && (
              <div className="hidden sm:flex pointer-events-auto items-center gap-2 rounded-xl border border-slate-700/80 bg-[#080E1B]/92 px-3 py-2 text-xs text-slate-200">
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <label htmlFor="ag-solar-offset" className="font-mono text-[11px] text-slate-300 whitespace-nowrap">
                  Solar UTC {solarOffsetHours >= 0 ? `+${solarOffsetHours}h` : `${solarOffsetHours}h`}
                </label>
                <input
                  id="ag-solar-offset"
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={solarOffsetHours}
                  onChange={(e) => setSolarOffsetHours(Number(e.target.value))}
                  className="w-20 accent-amber-400 cursor-pointer"
                  aria-label="Simulate UTC solar terminator hour offset"
                />
                {solarOffsetHours !== 0 && (
                  <button
                    type="button"
                    onClick={() => setSolarOffsetHours(0)}
                    className="text-[11px] font-mono text-cyan-400 hover:underline whitespace-nowrap"
                  >
                    Now
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Exit globe fullscreen' : 'Enter globe fullscreen'}
                  title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Globe'}
                  className="ml-1 p-1 rounded-md text-slate-300 hover:bg-slate-800"
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            )
          )}
        </div>

        {/* Collapsible Unified Bottom Control Dock */}
        <div className="absolute inset-x-3 bottom-3 z-10 flex flex-col items-center pointer-events-none">
          {!isStage && (
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="pointer-events-auto mb-1.5 px-3 py-1 rounded-t-lg border border-slate-700 bg-[#080E1B]/95 text-[11px] font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
            </button>
          )}

          {isStage ? (
            <div className="pointer-events-auto max-w-full rounded-xl border border-slate-700/85 bg-[#060C18]/94 px-1.5 sm:px-2 py-1 flex flex-nowrap items-center gap-0.5 sm:gap-1 overflow-x-auto text-[10px] sm:text-[11px] text-slate-200">
              <Layers className="hidden sm:block w-3.5 h-3.5 text-cyan-400 mr-0.5 shrink-0" />
              {(['terrain', 'weather', 'aqi', 'night'] as GlobeLayer[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setActivePresetId('custom');
                    setLayer(m);
                  }}
                  className={`px-1 sm:px-1.5 py-0.5 sm:py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                    layer === m
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {m === 'aqi' ? 'AQI' : m.charAt(0).toUpperCase() + m.slice(1)}
                </button>
              ))}
              <span className="w-px h-3.5 bg-slate-700/80 mx-0.5 shrink-0" aria-hidden="true" />
              <button
                type="button"
                aria-pressed={showThermalOverlay}
                onClick={() => {
                  setActivePresetId('custom');
                  setShowThermalOverlay((v) => !v);
                }}
                className={`px-1 sm:px-1.5 py-0.5 sm:py-1 rounded-md font-medium inline-flex items-center gap-0.5 sm:gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  showThermalOverlay
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
                title="Toggle satellite thermal anomalies overlay"
              >
                <Flame className="hidden sm:block w-3 h-3" />
                Thermal
              </button>
              <button
                type="button"
                aria-pressed={showSmokeOverlay}
                onClick={() => {
                  setActivePresetId('custom');
                  setShowSmokeOverlay((v) => !v);
                }}
                className={`px-1 sm:px-1.5 py-0.5 sm:py-1 rounded-md font-medium inline-flex items-center gap-0.5 sm:gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  showSmokeOverlay
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
                title="Toggle wildfire smoke dispersion overlay"
              >
                <Wind className="hidden sm:block w-3 h-3" />
                Smoke
              </button>
              {!use2DFallback && (
                <button
                  type="button"
                  aria-label="Reset globe camera"
                  onClick={() => sceneRefs.current.focusLocation?.(currentLocation)}
                  className="p-0.5 sm:p-1 rounded-md text-slate-300 hover:bg-slate-800 shrink-0"
                  title="Re-center active station"
                >
                  <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewMode((v) => (v === '2d' ? '3d' : '2d'))}
                className="px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
              >
                {use2DFallback ? <Globe className="hidden sm:block w-3.5 h-3.5" /> : <MapIcon className="hidden sm:block w-3.5 h-3.5" />}
                {use2DFallback ? '3D' : '2D'}
              </button>
            </div>
          ) : (
            !dockCollapsed && (
              <div className="pointer-events-auto max-w-full w-fit rounded-xl border border-slate-700/85 bg-[#060C18]/94 px-2.5 py-2 flex flex-col gap-2 text-[11px] text-slate-200 shadow-xl">
                {/* Dock Header Tabs + Persistent View Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-800/90">
                  <div className="flex items-center gap-1" role="tablist" aria-label="Explorer control groups">
                    {EXPLORER_DOCK_TABS.map((tab) => {
                      const active = dockTab === tab.id;
                      const countNote =
                        tab.id === 'layers' && overlayCounts.surfaceHazardCount > 0
                          ? ` (${overlayCounts.surfaceHazardCount})`
                          : tab.id === 'atmosphere' && overlayCounts.atmosphereCount > 0
                            ? ` (${overlayCounts.atmosphereCount})`
                            : '';
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          title={tab.description}
                          onClick={() => setDockTab(tab.id)}
                          className={`px-2 py-1 rounded-md font-medium transition-colors whitespace-nowrap tabular-nums ${
                            active
                              ? 'bg-cyan-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800/90 hover:text-white'
                          }`}
                        >
                          {tab.label}
                          {countNote && <span className="opacity-80 font-mono">{countNote}</span>}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!use2DFallback && (
                      <button
                        type="button"
                        aria-label="Reset globe camera"
                        onClick={() => sceneRefs.current.focusLocation?.(currentLocation)}
                        title="Re-center active station (R)"
                        className="px-2 py-1 rounded-md text-slate-300 hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    )}
                    <div className="inline-flex items-center rounded-md bg-slate-900 border border-slate-700/80 p-0.5">
                      {(
                        [
                          { id: '3d', label: '3D' },
                          { id: 'split', label: 'Split' },
                          { id: '2d', label: '2D' },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          aria-pressed={viewMode === mode.id}
                          onClick={() => setViewMode(mode.id)}
                          className={`px-2 py-0.5 rounded font-medium transition-colors whitespace-nowrap ${
                            viewMode === mode.id
                              ? 'bg-cyan-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Tab Panel Body */}
                {dockTab === 'layers' && (
                  <div className="flex flex-wrap items-center justify-center gap-1">
                    <div className="flex flex-wrap items-center gap-0.5 pr-1.5 sm:border-r border-slate-700/80">
                      <Layers className="w-3.5 h-3.5 text-cyan-400 mr-0.5 shrink-0" />
                      {(['terrain', 'weather', 'aqi', 'night'] as GlobeLayer[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setActivePresetId('custom');
                            setLayer(m);
                          }}
                          className={`px-2 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                            layer === m
                              ? 'bg-cyan-600 text-white'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {m === 'aqi' ? 'AQI' : m.charAt(0).toUpperCase() + m.slice(1)}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      aria-pressed={showThermalOverlay}
                      onClick={() => {
                        setActivePresetId('custom');
                        setShowThermalOverlay((v) => !v);
                      }}
                      className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                        showThermalOverlay
                          ? 'bg-orange-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Toggle satellite thermal anomalies overlay"
                    >
                      <Flame className="w-3 h-3" />
                      Thermal
                    </button>
                    <button
                      type="button"
                      aria-pressed={showSmokeOverlay}
                      onClick={() => {
                        setActivePresetId('custom');
                        setShowSmokeOverlay((v) => !v);
                      }}
                      className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                        showSmokeOverlay
                          ? 'bg-amber-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Toggle wildfire smoke dispersion overlay"
                    >
                      <Wind className="w-3 h-3" />
                      Smoke
                    </button>
                    {!use2DFallback && (
                      <>
                        <button
                          type="button"
                          aria-pressed={showOzoneAod}
                          onClick={() => {
                            setActivePresetId('custom');
                            setShowOzoneAod((v) => !v);
                          }}
                          className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            showOzoneAod ? 'bg-indigo-600/85 text-white' : 'text-slate-300 hover:bg-slate-800'
                          }`}
                          title="Toggle stratospheric ozone column and aerosol optical depth (AOD) layer"
                        >
                          Ozone/AOD
                        </button>
                        <button
                          type="button"
                          aria-pressed={showParticulates}
                          onClick={() => {
                            setActivePresetId('custom');
                            setShowParticulates((v) => !v);
                          }}
                          className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            showParticulates ? 'bg-amber-600/80 text-white' : 'text-slate-300 hover:bg-slate-800'
                          }`}
                          title="Toggle 3D suspended particulate density particle system"
                        >
                          Particulates
                        </button>
                      </>
                    )}
                  </div>
                )}

                {dockTab === 'atmosphere' && (
                  <div className="flex flex-wrap items-center justify-center gap-1">
                    {use2DFallback ? (
                      <span className="text-slate-400 font-mono px-2 py-1">
                        3D atmospheric shaders pause in 2D map mode — switch to 3D or Split to adjust clouds, aurora, and fronts.
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-pressed={showClouds}
                          onClick={() => {
                            setActivePresetId('custom');
                            setShowClouds((v) => !v);
                          }}
                          className={`px-2 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                            showClouds ? 'bg-slate-700 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
                          }`}
                        >
                          Clouds
                        </button>
                        <button
                          type="button"
                          aria-pressed={showAtmosphere}
                          onClick={() => {
                            setActivePresetId('custom');
                            setShowAtmosphere((v) => !v);
                          }}
                          className={`px-2 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                            showAtmosphere ? 'bg-slate-700 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
                          }`}
                        >
                          Atmos
                        </button>
                        <button
                          type="button"
                          aria-pressed={showAurora}
                          onClick={() => {
                            setActivePresetId('custom');
                            setShowAurora((v) => !v);
                          }}
                          className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            showAurora ? 'bg-slate-700 text-teal-300' : 'text-slate-400 hover:bg-slate-800'
                          }`}
                          title="Toggle polar aurora borealis/australis shader"
                        >
                          <Sparkles className="w-3 h-3" />
                          Aurora
                        </button>
                        <button
                          type="button"
                          aria-pressed={showWindStreams}
                          onClick={() => {
                            setActivePresetId('custom');
                            setShowWindStreams((v) => !v);
                          }}
                          className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            showWindStreams ? 'bg-slate-700 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
                          }`}
                          title="Toggle atmospheric jet-stream and trade-wind particle streams"
                        >
                          <Wind className="w-3 h-3" />
                          Streams
                        </button>
                        <button
                          type="button"
                          aria-pressed={showFrontVectors}
                          onClick={() => {
                            setActivePresetId('custom');
                            setShowFrontVectors((prev) => {
                              const next = !prev;
                              if (next) setShowWindStreams(true);
                              return next;
                            });
                          }}
                          className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            showFrontVectors ? 'bg-teal-600 text-white' : 'text-slate-400 hover:bg-slate-800'
                          }`}
                          title="Toggle real-time global wind stream vectors and tropospheric pressure fronts"
                        >
                          <Wind className="w-3 h-3" />
                          Wind &amp; Fronts
                        </button>
                        <button
                          type="button"
                          aria-pressed={showScanSweep}
                          onClick={() => {
                            setActivePresetId('custom');
                            setShowScanSweep((v) => !v);
                          }}
                          className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            showScanSweep ? 'bg-slate-700 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
                          }`}
                          title="Toggle orbital telemetry scan sweep arc"
                        >
                          <Radar className="w-3 h-3" />
                          Scan
                        </button>
                        <button
                          type="button"
                          aria-pressed={showGrid}
                          onClick={() => {
                            setActiveExplorationMode('custom');
                            setShowGrid((v) => !v);
                          }}
                          className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            showGrid ? 'bg-slate-700 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
                          }`}
                          title="Toggle geographic latitude and longitude graticule"
                        >
                          <Grid3x3 className="w-3 h-3" />
                          Grid
                        </button>
                      </>
                    )}
                  </div>
                )}

                {dockTab === 'camera' && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {!use2DFallback && (
                      <>
                        <button
                          type="button"
                          aria-pressed={autoRotate}
                          onClick={() => setAutoRotate((v) => !v)}
                          className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            autoRotate ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <RotateCw className="w-3 h-3" />
                          Orbit
                        </button>
                        <button
                          type="button"
                          aria-pressed={enablePan}
                          onClick={() => setEnablePan((v) => !v)}
                          className={`px-2 py-1 rounded-md font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                            enablePan ? 'bg-slate-700 text-amber-300' : 'text-slate-300 hover:bg-slate-800'
                          }`}
                          title="Toggle free camera panning"
                        >
                          <Move className="w-3 h-3" />
                          Pan
                        </button>
                        <button
                          type="button"
                          aria-label="Zoom in globe"
                          onClick={() => sceneRefs.current.zoomCamera?.(0.86)}
                          className="px-2 py-1 rounded-md text-slate-300 hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          Zoom In
                        </button>
                        <button
                          type="button"
                          aria-label="Zoom out globe"
                          onClick={() => sceneRefs.current.zoomCamera?.(1.16)}
                          className="px-2 py-1 rounded-md text-slate-300 hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                          Zoom Out
                        </button>
                        <button
                          type="button"
                          onClick={toggleFullscreen}
                          aria-label={isFullscreen ? 'Exit globe fullscreen' : 'Enter globe fullscreen'}
                          className="px-2 py-1 rounded-md text-slate-300 hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                          {isFullscreen ? 'Exit Full' : 'Fullscreen'}
                        </button>
                        <div className="flex sm:hidden items-center gap-1.5 pl-1.5 border-l border-slate-700/80">
                          <Sun className="w-3 h-3 text-amber-400" />
                          <span className="font-mono text-[10px] text-slate-300">
                            {solarOffsetHours >= 0 ? `+${solarOffsetHours}h` : `${solarOffsetHours}h`}
                          </span>
                          <input
                            type="range"
                            min={-12}
                            max={12}
                            step={1}
                            value={solarOffsetHours}
                            onChange={(e) => setSolarOffsetHours(Number(e.target.value))}
                            className="w-16 accent-amber-400 cursor-pointer"
                            aria-label="Simulate UTC solar terminator hour offset"
                          />
                        </div>
                      </>
                    )}
                    {use2DFallback && (
                      <span className="text-slate-400 font-mono px-2 py-1">
                        Camera framing applies to 3D and Split modes.
                      </span>
                    )}
                  </div>
                )}

                {dockTab === 'presets' && (
                  <div className="flex flex-col gap-1.5 max-w-[660px]">
                    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Planetary Exploration Modes">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 mr-1">
                        <Globe className="w-3 h-3 text-cyan-400" />
                        Scale:
                      </span>
                      {PLANETARY_EXPLORATION_MODES.map((mode) => {
                        const active = activeExplorationMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            aria-pressed={active}
                            title={mode.description}
                            onClick={() => applyExplorationMode(mode.id)}
                            className={`px-2 py-0.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-cyan-600 text-white'
                                : 'text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {mode.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Planetary Scene Director presets">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 mr-1">
                        <Compass className="w-3 h-3 text-cyan-400" />
                        Director:
                      </span>
                      {SCENE_DIRECTOR_PRESETS.map((preset) => {
                        const active = activePresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={active}
                            title={preset.description}
                            onClick={() => applyScenePreset(preset.id)}
                            className={`px-2 py-0.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-cyan-600 text-white'
                                : 'text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {preset.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>

      {!isStage && (
        <>
          {/* 4D Spatio-Temporal Synchronization Scrubber */}
          {maxTimelineHour > 0 && (
            <div className="rounded-xl border ag-hairline ag-surface px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <Clock className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {effectiveTimelineHour === 0
                    ? '4D Planetary State: Live'
                    : `4D Forecast Synchronization (+${effectiveTimelineHour}h)`}
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {localSolarTime}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
                <button
                  type="button"
                  onClick={() => setPlayingTimeline((p) => !p)}
                  aria-label={playingTimeline ? 'Pause 4D timeline' : 'Play 4D timeline'}
                  className="p-1.5 rounded-lg border ag-hairline text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 transition-colors"
                >
                  {playingTimeline ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={maxTimelineHour}
                  step={1}
                  value={effectiveTimelineHour}
                  onChange={(e) => {
                    setPlayingTimeline(false);
                    updateTimelineHour(Number(e.target.value));
                  }}
                  aria-label="Scrub 4D planetary forecast timeline"
                  className="flex-1 accent-cyan-500 cursor-pointer"
                />
                <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 w-11 text-right">
                  {effectiveTimelineHour === 0 ? 'NOW' : `+${effectiveTimelineHour}h`}
                </span>
                {effectiveTimelineHour !== 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlayingTimeline(false);
                      updateTimelineHour(0);
                    }}
                    aria-label="Reset 4D timeline to live state"
                    className="p-1.5 rounded-lg border ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Synchronized Live Station Telemetry Bar & Regional Camera Presets */}
          <div className="rounded-xl border ag-hairline ag-surface p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono tabular-nums">
          <div>
            <span className="text-slate-500 dark:text-slate-400">Active Station: </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">{currentLocation.name}</span>
          </div>
          {projectedBundle ? (
            <>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Temp: </span>
                <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                  {formatTemperature(projectedBundle.current.temperatureC, tempUnit)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Wind: </span>
                <span>{formatWindSpeed(projectedBundle.current.windSpeedKmh, windUnit)}</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">US AQI: </span>
                <span className="font-semibold">{projectedBundle.airQuality.usAqi ?? 'Unavailable'}</span>
                <span className="text-slate-500 dark:text-slate-400"> ({projectedBundle.airQuality.aqiCategory})</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Composite Risk: </span>
                <span className="font-semibold">{projectedBundle.risk.overallScore ?? '—'}/100</span>
              </div>
            </>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">Synchronizing surface telemetry...</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!use2DFallback &&
            REGIONAL_VIEWPOINTS.map((reg) => (
              <button
                key={reg.id}
                type="button"
                onClick={() => sceneRefs.current.focusLocation?.({ lat: reg.lat, lon: reg.lon }, reg.distance)}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg border ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/50 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors whitespace-nowrap"
              >
                {reg.label}
              </button>
            ))}
          {onNavigateModule && (
            <button
              type="button"
              onClick={() => onNavigateModule('maps-grounding')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border ag-hairline text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 transition-colors whitespace-nowrap"
            >
              <MapPin className="w-3 h-3 text-cyan-500" />
              Open in Google Maps
            </button>
          )}
          {onAskCopilot && (
            <button
              type="button"
              onClick={() =>
                onAskCopilot(
                  `Analyze orbital and surface environmental intelligence for ${currentLocation.name}, ${currentLocation.country} (${currentLocation.lat.toFixed(2)}, ${currentLocation.lon.toFixed(2)}), including live weather, air quality, and composite risk drivers.`
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border ag-hairline text-violet-700 dark:text-violet-300 hover:border-violet-500/50 transition-colors whitespace-nowrap"
            >
              <Bot className="w-3 h-3" />
              Ask Copilot
            </button>
          )}
          {onNavigateModule && (
            <button
              type="button"
              onClick={() => onNavigateModule('weather')}
              className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white whitespace-nowrap"
            >
              Inspect Surface Weather
            </button>
          )}
        </div>

        <div className="w-full pt-2.5 border-t ag-hairline flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Active Layer ({layer === 'aqi' ? 'Air Quality' : layer}):
            </span>
            <span>
              {layer === 'terrain' && 'Procedural elevation relief, ocean specular mask & station arcs'}
              {layer === 'weather' && 'Illustrative equatorial thermal band + live Open-Meteo station telemetry'}
              {layer === 'aqi' && 'Illustrative urban aerosol corridors + verified US EPA AQI & PM2.5'}
              {layer === 'night' && 'Astronomical UTC solar terminator + procedural city night-lights emissive mask'}
            </span>
            <span className="inline-flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 ml-1">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" aria-hidden="true" />
                Active Hub
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" aria-hidden="true" />
                Station
              </span>
              {layer === 'aqi' && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-orange-400 inline-block" aria-hidden="true" />
                  Aerosol Band
                </span>
              )}
              {layer === 'weather' && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" aria-hidden="true" />
                  Thermal Belt
                </span>
              )}
              {showThermalOverlay && (
                <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-sm bg-orange-500 inline-block" aria-hidden="true" />
                  Thermal Anomalies ({overlaySummary.thermalClusterCount} hotspots · Peak {overlaySummary.peakFrpMw} MW FRP)
                </span>
              )}
              {showSmokeOverlay && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 inline-block" aria-hidden="true" />
                  Smoke Plumes ({overlaySummary.smokeCorridorCount} corridors · Max AOD {overlaySummary.maxAod})
                </span>
              )}
              {showOzoneAod && (
                <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400 inline-block" aria-hidden="true" />
                  Ozone {overlaySummary.ozoneColumnDu} DU · Station AOD {overlaySummary.stationAod}
                </span>
              )}
              {showParticulates && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" aria-hidden="true" />
                  3D Particulates ({bundle?.airQuality.pm25 !== null && bundle?.airQuality.pm25 !== undefined ? `${bundle.airQuality.pm25.toFixed(1)} µg/m³` : 'Global Belt'})
                </span>
              )}
              {showFrontVectors && (
                <span className="inline-flex flex-wrap items-center gap-2 text-teal-600 dark:text-teal-300 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" aria-hidden="true" />
                    Cold ({windFrontField.coldFrontCount})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" aria-hidden="true" />
                    Warm ({windFrontField.warmFrontCount})
                  </span>
                  {windFrontField.occludedFrontCount > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-violet-400 inline-block" aria-hidden="true" />
                      Occluded ({windFrontField.occludedFrontCount})
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" aria-hidden="true" />
                    {formatWindSpeed(windFrontField.stationWindKmh, windUnit)} @ {Math.round(windFrontField.stationWindDirDeg)}° · {Math.round(windFrontField.pressureHpa)} hPa ({windFrontField.regime})
                  </span>
                </span>
              )}
            </span>
          </div>
          <span className="font-mono text-[10px]">
            Note: Global cloud/thermal/smoke/ozone overlays combine atmospheric reference fields with live station thresholds; numeric telemetry is Open-Meteo data.
          </span>
        </div>
      </div>

      {/* Quick station selector below viewport */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {GLOBAL_MONITORING_CITIES.map((city) => {
          const isSelected = Math.abs(city.lat - currentLocation.lat) < 0.2 && Math.abs(city.lon - currentLocation.lon) < 0.2;
          const distKm = !isSelected
            ? haversineDistanceKm(currentLocation.lat, currentLocation.lon, city.lat, city.lon)
            : null;
          return (
            <button
              key={city.id}
              type="button"
              onMouseEnter={() => setHoveredCity(city)}
              onMouseLeave={() => setHoveredCity(null)}
              onClick={() => handleCityInteraction(city)}
              className={`p-2.5 rounded-xl border text-left transition-colors ${
                isSelected
                  ? 'border-cyan-500 bg-cyan-500/12 text-slate-900 dark:text-white'
                  : 'ag-surface hover:border-cyan-500/40 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="text-xs font-semibold truncate">{city.name}</div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                {city.lat.toFixed(1)}°, {city.lon.toFixed(1)}°
              </div>
              {distKm !== null && (
                <div className="text-[10px] font-mono tabular-nums text-cyan-600/80 dark:text-cyan-400/80 mt-0.5">
                  {distKm.toLocaleString()} km away
                </div>
              )}
            </button>
          );
        })}
      </div>
        </>
      )}
    </div>
  );
}
