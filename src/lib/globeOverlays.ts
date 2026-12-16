import type { EnvironmentBundle } from '../types/aethergrid';

export interface ThermalAnomalyCluster {
  id: string;
  region: string;
  lat: number;
  lon: number;
  frpMw: number;
  confidence: 'Nominal' | 'High';
  radiativeRadiusDeg: number;
}

export interface SmokePlumeCorridor {
  id: string;
  originRegion: string;
  points: [number, number][]; // [lon, lat][]
  aerosolOpticalDepth: number;
  widthDeg: number;
}

export type SynopticPressureRegime =
  | 'Deep Trough / Low'
  | 'Moderate Low'
  | 'Normal Barometric'
  | 'High / Ridge';

export interface WindVectorNode {
  lat: number;
  lon: number;
  speedKmh: number;
  azimuthDeg: number; // Direction of air parcel flow (downwind bearing, 0=N, 90=E)
  altitudeScale: number;
  isLocalStation: boolean;
}

export interface TroposphericFrontSegment {
  id: string;
  type: 'cold' | 'warm' | 'occluded';
  region: string;
  points: [number, number][]; // [lon, lat][]
  baroclinicStrength: number; // 0.3..1.0
}

export interface WindStreamParticleSeed {
  lat: number;
  lon: number;
  dLatPerSec: number;
  dLonPerSec: number;
  speedNormalized: number;
}

export interface WindAndFrontsField {
  regime: SynopticPressureRegime;
  pressureHpa: number;
  stationWindKmh: number;
  stationWindDirDeg: number;
  flowAzimuthDeg: number;
  coldFrontCount: number;
  warmFrontCount: number;
  occludedFrontCount: number;
  vectors: WindVectorNode[];
  fronts: TroposphericFrontSegment[];
  streamParticles: WindStreamParticleSeed[];
}

export interface GlobeOverlaySummary {
  thermalClusterCount: number;
  peakFrpMw: number;
  smokeCorridorCount: number;
  maxAod: number;
  localThermalElevated: boolean;
  localParticulateElevated: boolean;
  ozoneColumnDu: number;
  stationAod: number;
  windFrontCount: number;
  windVectorCount: number;
  pressureRegime: SynopticPressureRegime;
}

// Representative seasonal biomass & industrial thermal anomaly basins (illustrative satellite catalog)
export const THERMAL_ANOMALY_CLUSTERS: ThermalAnomalyCluster[] = [
  { id: 'ta-wusa', region: 'Northern California / Sierra Ridge', lat: 39.8, lon: -121.4, frpMw: 148, confidence: 'High', radiativeRadiusDeg: 4.4 },
  { id: 'ta-boreal-ca', region: 'Boreal Alberta Corridor', lat: 56.6, lon: -113.8, frpMw: 184, confidence: 'High', radiativeRadiusDeg: 5.1 },
  { id: 'ta-amazon', region: 'Southern Amazon Arc', lat: -9.8, lon: -55.4, frpMw: 212, confidence: 'High', radiativeRadiusDeg: 5.4 },
  { id: 'ta-med', region: 'Eastern Mediterranean Basin', lat: 38.2, lon: 23.6, frpMw: 116, confidence: 'High', radiativeRadiusDeg: 3.9 },
  { id: 'ta-congo', region: 'Central African Savanna Belt', lat: -6.4, lon: 22.8, frpMw: 195, confidence: 'High', radiativeRadiusDeg: 5.2 },
  { id: 'ta-siberia', region: 'Yakutia Boreal Taiga', lat: 62.3, lon: 124.2, frpMw: 228, confidence: 'High', radiativeRadiusDeg: 5.8 },
  { id: 'ta-sea', region: 'Indochina Agricultural Thermal Zone', lat: 18.7, lon: 99.4, frpMw: 134, confidence: 'Nominal', radiativeRadiusDeg: 4.1 },
  { id: 'ta-aus', region: 'Northern Territory Savanna', lat: -14.6, lon: 132.4, frpMw: 162, confidence: 'High', radiativeRadiusDeg: 4.6 },
];

// Representative wind-advected smoke & biomass aerosol dispersion corridors
export const SMOKE_PLUME_CORRIDORS: SmokePlumeCorridor[] = [
  {
    id: 'sm-na',
    originRegion: 'Western North America -> Great Plains',
    points: [[-122, 40], [-112, 42.5], [-100, 44], [-86, 44.5]],
    aerosolOpticalDepth: 0.72,
    widthDeg: 5.6,
  },
  {
    id: 'sm-ca',
    originRegion: 'Boreal Canada -> North Atlantic Drift',
    points: [[-114, 56.5], [-96, 55.2], [-78, 52.8], [-58, 50.5]],
    aerosolOpticalDepth: 0.84,
    widthDeg: 6.4,
  },
  {
    id: 'sm-sa',
    originRegion: 'Amazon Basin -> Andean Foothill Plume',
    points: [[-54, -9.5], [-60, -13.2], [-63, -19.4], [-58, -26]],
    aerosolOpticalDepth: 0.79,
    widthDeg: 5.8,
  },
  {
    id: 'sm-af',
    originRegion: 'Congo Savanna -> Equatorial Atlantic Outflow',
    points: [[23, -6.5], [14, -5.8], [4, -5.1], [-8, -4.6]],
    aerosolOpticalDepth: 0.88,
    widthDeg: 6.8,
  },
  {
    id: 'sm-sib',
    originRegion: 'Siberia Taiga -> Sea of Okhotsk',
    points: [[122, 62], [134, 60.2], [146, 57.5], [158, 54.5]],
    aerosolOpticalDepth: 0.91,
    widthDeg: 6.9,
  },
  {
    id: 'sm-med',
    originRegion: 'Aegean -> Levantine Smoke Drift',
    points: [[23, 38.2], [27.5, 36.2], [32, 34.4], [35.5, 32.8]],
    aerosolOpticalDepth: 0.56,
    widthDeg: 4.3,
  },
  {
    id: 'sm-aus',
    originRegion: 'Top End Australia -> Timor Sea',
    points: [[133, -14.5], [126, -13.6], [118, -12.4], [110, -11.5]],
    aerosolOpticalDepth: 0.64,
    widthDeg: 4.8,
  },
];

export const AEROSOL_BASIN_HOTSPOTS: { region: string; lat: number; lon: number; aod: number; radiusDeg: number }[] = [
  { region: 'Sahara-Sahel Mineral Dust Belt', lat: 19.5, lon: 6.0, aod: 0.82, radiusDeg: 14 },
  { region: 'Arabian Peninsula Dust Corridor', lat: 23.0, lon: 46.5, aod: 0.76, radiusDeg: 10 },
  { region: 'Indo-Gangetic Aerosol Basin', lat: 27.2, lon: 80.4, aod: 0.91, radiusDeg: 9.5 },
  { region: 'East Asian Haze Corridor', lat: 36.4, lon: 115.2, aod: 0.74, radiusDeg: 10 },
  { region: 'Taklamakan Basin Dust Plume', lat: 39.2, lon: 83.4, aod: 0.68, radiusDeg: 8 },
];

export function computeOzoneColumnDu(latDeg: number, ozoneUgm3?: number | null): number {
  const absLat = Math.abs(latDeg);
  const zonalDu = 262 + 88 * Math.sin((Math.min(72, absLat) / 72) * (Math.PI / 2));
  const surfaceAdj =
    ozoneUgm3 !== null && ozoneUgm3 !== undefined
      ? Math.min(18, Math.max(-10, (ozoneUgm3 - 60) * 0.14))
      : 0;
  return Math.round(zonalDu + surfaceAdj);
}

function wrapLon(lon: number): number {
  let wrapped = lon;
  while (wrapped > 180) wrapped -= 360;
  while (wrapped < -180) wrapped += 360;
  return wrapped;
}

function clampLat(lat: number): number {
  return Math.max(-80, Math.min(80, lat));
}

export function classifySynopticPressureRegime(
  pressureHpa: number | null | undefined
): SynopticPressureRegime {
  if (pressureHpa === null || pressureHpa === undefined || Number.isNaN(pressureHpa)) {
    return 'Normal Barometric';
  }
  if (pressureHpa < 1002) return 'Deep Trough / Low';
  if (pressureHpa < 1009) return 'Moderate Low';
  if (pressureHpa > 1020) return 'High / Ridge';
  return 'Normal Barometric';
}

export function buildWindAndFrontsField(
  activeLat: number,
  activeLon: number,
  bundle?: EnvironmentBundle | null,
  streamCount = 180
): WindAndFrontsField {
  const pressureHpa =
    bundle?.current.pressureHpa !== null &&
    bundle?.current.pressureHpa !== undefined &&
    !Number.isNaN(bundle.current.pressureHpa)
      ? bundle.current.pressureHpa
      : 1013.2;

  const stationWindKmh =
    bundle?.current.windSpeedKmh !== null &&
    bundle?.current.windSpeedKmh !== undefined &&
    !Number.isNaN(bundle.current.windSpeedKmh)
      ? Math.max(0, bundle.current.windSpeedKmh)
      : 18;

  const stationWindDirDeg =
    bundle?.current.windDirectionDeg !== null &&
    bundle?.current.windDirectionDeg !== undefined &&
    !Number.isNaN(bundle.current.windDirectionDeg)
      ? ((bundle.current.windDirectionDeg % 360) + 360) % 360
      : 265;

  // Meteorological direction is where wind comes FROM; streamline flow points downwind (+180 deg)
  const flowAzimuthDeg = (stationWindDirDeg + 180) % 360;
  const regime = classifySynopticPressureRegime(pressureHpa);

  // Baroclinic trough amplitude increases as sea-level pressure drops below 1013 hPa
  const pressureDeficit = Math.max(-18, Math.min(28, 1013.2 - pressureHpa));
  const baroclinicBoost = Math.max(0.35, Math.min(1.0, 0.52 + pressureDeficit / 35));
  const waveLatShift = Math.max(-5, Math.min(6, pressureDeficit * 0.18));

  const vectors: WindVectorNode[] = [];

  // 1. Local mesoscale wind vector ring centered on the active station
  const localOffsets: [number, number, number][] = [
    [0, 0, 1.0],
    [6, 0, 0.94],
    [-6, 0, 0.9],
    [0, 8, 0.92],
    [0, -8, 0.92],
    [4.5, 6.5, 0.88],
  ];
  const cyclonicCurvature = pressureHpa < 1009 ? (activeLat >= 0 ? -12 : 12) : pressureHpa > 1020 ? (activeLat >= 0 ? 10 : -10) : 0;

  localOffsets.forEach(([dLat, dLon, factor], idx) => {
    const lat = clampLat(activeLat + dLat);
    const lon = wrapLon(activeLon + dLon);
    const azimuthDeg = ((flowAzimuthDeg + cyclonicCurvature * (idx === 0 ? 0 : 0.65)) % 360 + 360) % 360;
    vectors.push({
      lat,
      lon,
      speedKmh: Number(Math.max(6, stationWindKmh * factor).toFixed(1)),
      azimuthDeg,
      altitudeScale: 1.038,
      isLocalStation: true,
    });
  });

  // 2. Planetary Ferrel Westerlies (±45° Rossby wave belt) + Subtropical Trade Easterlies (±16°)
  for (let lon = -165; lon <= 165; lon += 30) {
    const nhWaveAzimuth = 90 - Math.sin(((lon + 20) * Math.PI) / 90) * (18 + baroclinicBoost * 16);
    vectors.push({
      lat: clampLat(45 + Math.sin((lon * Math.PI) / 90) * (4 + waveLatShift * 0.4)),
      lon: wrapLon(lon),
      speedKmh: Number((46 + baroclinicBoost * 34 + Math.cos((lon * Math.PI) / 60) * 10).toFixed(1)),
      azimuthDeg: (nhWaveAzimuth + 360) % 360,
      altitudeScale: 1.036,
      isLocalStation: false,
    });

    const shWaveAzimuth = 90 + Math.sin(((lon + 15) * Math.PI) / 90) * 18;
    vectors.push({
      lat: clampLat(-47 - Math.sin((lon * Math.PI) / 90) * 3.8),
      lon: wrapLon(lon + 15),
      speedKmh: Number((54 + baroclinicBoost * 26).toFixed(1)),
      azimuthDeg: (shWaveAzimuth + 360) % 360,
      altitudeScale: 1.036,
      isLocalStation: false,
    });

    // Trade wind vectors (NE trades NH ~245 deg, SE trades SH ~295 deg)
    if (Math.abs(lon) % 60 === 15) {
      vectors.push({
        lat: 16,
        lon: wrapLon(lon),
        speedKmh: 26,
        azimuthDeg: 245,
        altitudeScale: 1.032,
        isLocalStation: false,
      });
      vectors.push({
        lat: -16,
        lon: wrapLon(lon + 30),
        speedKmh: 28,
        azimuthDeg: 295,
        altitudeScale: 1.032,
        isLocalStation: false,
      });
    }
  }

  // 3. Tropospheric Pressure Fronts: global synoptic baroclinic zones + active-station dynamic frontal boundary
  const stationFrontType: 'cold' | 'warm' | 'occluded' =
    pressureHpa < 1001
      ? 'occluded'
      : (activeLat >= 0 && (flowAzimuthDeg > 90 && flowAzimuthDeg < 270)) || pressureHpa < 1009
        ? 'cold'
        : 'warm';

  const perpRad = ((flowAzimuthDeg + 90) * Math.PI) / 180;
  const frontHalfSpan = 9 + baroclinicBoost * 6;
  const cosLatScale = Math.max(0.45, Math.cos((activeLat * Math.PI) / 180));
  const stationFrontPts: [number, number][] = [-1, -0.5, 0, 0.5, 1].map((s) => {
    const bow = (1 - s * s) * (stationFrontType === 'cold' ? 2.6 : 1.9);
    const bowAzRad = (flowAzimuthDeg * Math.PI) / 180;
    const dLat = Math.cos(perpRad) * frontHalfSpan * s * 0.62 + Math.cos(bowAzRad) * bow;
    const dLon = (Math.sin(perpRad) * frontHalfSpan * s + Math.sin(bowAzRad) * bow) / cosLatScale;
    return [wrapLon(activeLon + dLon), clampLat(activeLat + dLat)];
  });

  const fronts: TroposphericFrontSegment[] = [
    {
      id: 'fr-station-synoptic',
      type: stationFrontType,
      region: `${bundle?.location.name ?? 'Station'} Baroclinic Boundary`,
      points: stationFrontPts,
      baroclinicStrength: Number(Math.max(0.45, baroclinicBoost).toFixed(2)),
    },
    {
      id: 'fr-natl-cold',
      type: 'cold',
      region: 'North Atlantic Polar Cold Front',
      points: [
        [-64, clampLat(40 + waveLatShift * 0.3)],
        [-48, clampLat(45 + waveLatShift * 0.45)],
        [-32, clampLat(48 + waveLatShift * 0.4)],
        [-16, clampLat(45 + waveLatShift * 0.2)],
        [-4, 41],
      ],
      baroclinicStrength: Number(Math.min(1, 0.65 + baroclinicBoost * 0.25).toFixed(2)),
    },
    {
      id: 'fr-npac-warm',
      type: 'warm',
      region: 'North Pacific Warm Sector',
      points: [[-162, 36], [-148, 41], [-134, 44], [-122, 42]],
      baroclinicStrength: 0.72,
    },
    {
      id: 'fr-kuroshio-cold',
      type: 'cold',
      region: 'Kuroshio Baroclinic Trough',
      points: [[136, 33], [148, 38], [162, 42], [176, 40]],
      baroclinicStrength: 0.78,
    },
    {
      id: 'fr-so-warm',
      type: 'warm',
      region: 'Southern Ocean Roaring Forties Front',
      points: [[-44, -46], [-26, -49], [-8, -47], [10, -44]],
      baroclinicStrength: 0.75,
    },
  ];

  // 4. Streamline particle field blending planetary circulation with local station vector
  const flowRad = (flowAzimuthDeg * Math.PI) / 180;
  const localDegPerSec = Math.max(4, Math.min(26, stationWindKmh * 0.42));
  const streamParticles: WindStreamParticleSeed[] = [];

  for (let i = 0; i < streamCount; i++) {
    const isLocalCluster = i < Math.floor(streamCount * 0.22);
    if (isLocalCluster) {
      const ang = i * 2.3999632;
      const rad = 16 * Math.sqrt(((i % 24) + 1) / 25);
      const lat = clampLat(activeLat + Math.sin(ang) * rad * 0.62);
      const lon = wrapLon(activeLon + Math.cos(ang) * rad);
      const dLatPerSec = Math.cos(flowRad) * localDegPerSec * 0.45;
      const dLonPerSec = (Math.sin(flowRad) * localDegPerSec) / Math.max(0.4, Math.cos((lat * Math.PI) / 180));
      streamParticles.push({
        lat,
        lon,
        dLatPerSec,
        dLonPerSec,
        speedNormalized: Math.min(1, stationWindKmh / 65),
      });
    } else {
      const band = i % 4;
      const baseLat = band === 0 ? 42 : band === 1 ? -43 : band === 2 ? 15 : -15;
      const lat = clampLat(baseLat + Math.sin(i * 1.73) * 8.0);
      const lon = ((i * 137.508) % 360) - 180;
      const zonalDir = band < 2 ? 1 : -1;
      const dLonPerSec = zonalDir * (10 + (i % 5) * 2.5 + baroclinicBoost * 4);
      const dLatPerSec = Math.sin((lon * Math.PI) / 90) * (band < 2 ? 2.1 : 1.1);
      streamParticles.push({
        lat,
        lon,
        dLatPerSec,
        dLonPerSec,
        speedNormalized: band < 2 ? 0.72 : 0.48,
      });
    }
  }

  return {
    regime,
    pressureHpa,
    stationWindKmh,
    stationWindDirDeg,
    flowAzimuthDeg,
    coldFrontCount: fronts.filter((f) => f.type === 'cold').length,
    warmFrontCount: fronts.filter((f) => f.type === 'warm').length,
    occludedFrontCount: fronts.filter((f) => f.type === 'occluded').length,
    vectors,
    fronts,
    streamParticles,
  };
}

export function buildGlobeOverlaySummary(
  bundle: EnvironmentBundle | null | undefined,
  showThermal: boolean,
  showSmoke: boolean,
  showOzoneAod = false,
  showWindAndFronts = false
): GlobeOverlaySummary {
  const tempC = bundle?.current.temperatureC ?? null;
  const pm25 = bundle?.airQuality.pm25 ?? null;
  const usAqi = bundle?.airQuality.usAqi ?? null;

  const localThermalElevated = tempC !== null && tempC >= 32;
  const localParticulateElevated =
    (pm25 !== null && pm25 >= 25) || (usAqi !== null && usAqi >= 100);

  const dynamicFrp =
    localThermalElevated && tempC !== null ? Math.round(90 + (tempC - 30) * 18) : 0;
  const peakFrpMw = Math.max(
    dynamicFrp,
    ...THERMAL_ANOMALY_CLUSTERS.map((c) => c.frpMw)
  );
  const dynamicAod =
    pm25 !== null
      ? Number(Math.min(1.4, Math.max(0.08, 0.1 + pm25 / 110)).toFixed(2))
      : 0.16;
  const maxAod = Math.max(
    dynamicAod,
    ...SMOKE_PLUME_CORRIDORS.map((s) => s.aerosolOpticalDepth)
  );
  const ozoneColumnDu = showOzoneAod
    ? computeOzoneColumnDu(bundle?.location.lat ?? 28.6, bundle?.airQuality.o3)
    : 0;

  const pressureRegime = classifySynopticPressureRegime(bundle?.current.pressureHpa);
  const windField = showWindAndFronts
    ? buildWindAndFrontsField(
        bundle?.location.lat ?? 28.6,
        bundle?.location.lon ?? 77.2,
        bundle
      )
    : null;

  return {
    thermalClusterCount: showThermal
      ? THERMAL_ANOMALY_CLUSTERS.length + (localThermalElevated ? 1 : 0)
      : 0,
    peakFrpMw: showThermal ? peakFrpMw : 0,
    smokeCorridorCount: showSmoke
      ? SMOKE_PLUME_CORRIDORS.length + (localParticulateElevated ? 1 : 0)
      : 0,
    maxAod: showSmoke ? maxAod : 0,
    localThermalElevated,
    localParticulateElevated,
    ozoneColumnDu,
    stationAod: showOzoneAod ? dynamicAod : 0,
    windFrontCount: windField ? windField.fronts.length : 0,
    windVectorCount: windField ? windField.vectors.length : 0,
    pressureRegime,
  };
}

export function drawThermalAnomalyCanvas(
  canvas: HTMLCanvasElement,
  bundle?: EnvironmentBundle | null
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);

  const lonToX = (lon: number) => ((lon + 180) / 360) * w;
  const latToY = (lat: number) => ((90 - lat) / 180) * h;

  const clusters: ThermalAnomalyCluster[] = [...THERMAL_ANOMALY_CLUSTERS];
  const tempC = bundle?.current.temperatureC ?? null;
  if (bundle && tempC !== null && tempC >= 30) {
    clusters.push({
      id: 'ta-live-station',
      region: `${bundle.location.name} Live Thermal Signature`,
      lat: bundle.location.lat,
      lon: bundle.location.lon,
      frpMw: Math.round(85 + (tempC - 28) * 16),
      confidence: tempC >= 34 ? 'High' : 'Nominal',
      radiativeRadiusDeg: 4.5,
    });
  }

  for (let i = 0; i < clusters.length; i++) {
    const c = clusters[i];
    const cx = lonToX(c.lon);
    const cy = latToY(c.lat);
    const radiusPx = Math.max(12, (c.radiativeRadiusDeg / 180) * h * 1.9);

    const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, radiusPx);
    halo.addColorStop(0, 'rgba(255, 247, 237, 0.98)');
    halo.addColorStop(0.22, 'rgba(251, 146, 60, 0.92)');
    halo.addColorStop(0.55, 'rgba(239, 68, 68, 0.55)');
    halo.addColorStop(1, 'rgba(153, 27, 27, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    ctx.fill();

    for (let s = 0; s < 5; s++) {
      const ang = (i * 1.7 + s * 1.256) % (Math.PI * 2);
      const dist = radiusPx * (0.18 + ((s * 0.21) % 0.45));
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + Math.sin(ang) * dist * 0.72;
      const subGrad = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, 4.5);
      subGrad.addColorStop(0, 'rgba(254, 240, 138, 0.96)');
      subGrad.addColorStop(0.6, 'rgba(249, 115, 22, 0.75)');
      subGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = subGrad;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawSmokeDispersionCanvas(
  canvas: HTMLCanvasElement,
  bundle?: EnvironmentBundle | null
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);

  const lonToX = (lon: number) => ((lon + 180) / 360) * w;
  const latToY = (lat: number) => ((90 - lat) / 180) * h;

  const corridors: SmokePlumeCorridor[] = [...SMOKE_PLUME_CORRIDORS];
  const pm25 = bundle?.airQuality.pm25 ?? null;
  const usAqi = bundle?.airQuality.usAqi ?? null;
  if (bundle && ((pm25 !== null && pm25 >= 25) || (usAqi !== null && usAqi >= 90))) {
    const dirRad = (((bundle.current.windDirectionDeg ?? 255) + 180) * Math.PI) / 180;
    const dLon = Math.sin(dirRad) * 14;
    const dLat = Math.cos(dirRad) * 8;
    corridors.push({
      id: 'sm-live-station',
      originRegion: `${bundle.location.name} Advected Aerosol Plume`,
      points: [
        [bundle.location.lon, bundle.location.lat],
        [bundle.location.lon + dLon * 0.45, bundle.location.lat + dLat * 0.45],
        [bundle.location.lon + dLon, bundle.location.lat + dLat],
      ],
      aerosolOpticalDepth: Number(Math.min(1.15, 0.45 + (pm25 ?? 25) / 120).toFixed(2)),
      widthDeg: 5.2,
    });
  }

  for (const plume of corridors) {
    const pts = plume.points.map(([lon, lat]) => ({
      x: lonToX(lon),
      y: latToY(lat),
    }));
    if (pts.length < 2) continue;

    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const segPos = t * (pts.length - 1);
      const idx = Math.min(pts.length - 2, Math.floor(segPos));
      const localT = segPos - idx;
      const px = pts[idx].x + (pts[idx + 1].x - pts[idx].x) * localT;
      const py = pts[idx].y + (pts[idx + 1].y - pts[idx].y) * localT;

      const spreadPx = ((plume.widthDeg / 180) * h) * (0.65 + t * 1.15);
      const alphaCore = Math.min(0.46, plume.aerosolOpticalDepth * 0.5) * (1 - t * 0.55);

      const grad = ctx.createRadialGradient(px, py, 1, px, py, spreadPx);
      if (t < 0.25) {
        grad.addColorStop(0, `rgba(217, 119, 6, ${alphaCore.toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(148, 163, 184, ${(alphaCore * 0.72).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
      } else {
        grad.addColorStop(0, `rgba(203, 213, 225, ${alphaCore.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(100, 116, 139, ${(alphaCore * 0.52).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(100, 116, 139, 0)');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, spreadPx, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawOzoneAndAodCanvas(
  canvas: HTMLCanvasElement,
  bundle?: EnvironmentBundle | null
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);

  const bandGrad = ctx.createLinearGradient(0, 0, 0, h);
  bandGrad.addColorStop(0, 'rgba(99, 102, 241, 0.26)');
  bandGrad.addColorStop(0.18, 'rgba(45, 212, 191, 0.22)');
  bandGrad.addColorStop(0.36, 'rgba(34, 211, 238, 0.14)');
  bandGrad.addColorStop(0.5, 'rgba(14, 165, 233, 0.08)');
  bandGrad.addColorStop(0.64, 'rgba(34, 211, 238, 0.14)');
  bandGrad.addColorStop(0.82, 'rgba(45, 212, 191, 0.22)');
  bandGrad.addColorStop(1, 'rgba(139, 92, 246, 0.30)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, 0, w, h);

  const lonToX = (lon: number) => ((lon + 180) / 360) * w;
  const latToY = (lat: number) => ((90 - lat) / 180) * h;

  const hotspots = [...AEROSOL_BASIN_HOTSPOTS];
  const pm25 = bundle?.airQuality.pm25 ?? null;
  if (bundle && pm25 !== null && pm25 >= 12) {
    hotspots.push({
      region: `${bundle.location.name} Station AOD`,
      lat: bundle.location.lat,
      lon: bundle.location.lon,
      aod: Number(Math.min(1.35, 0.12 + pm25 / 105).toFixed(2)),
      radiusDeg: 7.5,
    });
  }

  for (const spot of hotspots) {
    const cx = lonToX(spot.lon);
    const cy = latToY(spot.lat);
    const radPx = Math.max(14, (spot.radiusDeg / 180) * h * 1.45);
    const aodAlpha = Math.min(0.62, 0.22 + spot.aod * 0.42);
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, radPx);
    grad.addColorStop(0, `rgba(245, 158, 11, ${aodAlpha.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(217, 119, 6, ${(aodAlpha * 0.52).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(217, 119, 6, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radPx, 0, Math.PI * 2);
    ctx.fill();
  }
}

export interface ParticulateFieldSeed {
  lat: number;
  lon: number;
  altitudeScale: number;
  driftSpeed: number;
  phase: number;
}

export function generateParticulateFieldSeeds(
  activeLat: number,
  activeLon: number,
  count = 200
): ParticulateFieldSeed[] {
  const seeds: ParticulateFieldSeed[] = [];
  for (let i = 0; i < count; i++) {
    const localCluster = i < Math.floor(count * 0.32);
    const hotspot = AEROSOL_BASIN_HOTSPOTS[i % AEROSOL_BASIN_HOTSPOTS.length];
    const centerLat = localCluster ? activeLat : hotspot.lat;
    const centerLon = localCluster ? activeLon : hotspot.lon;
    const angle = i * 2.3999632;
    const radiusDeg = (localCluster ? 10 : hotspot.radiusDeg * 1.15) * Math.sqrt(((i % 29) + 1) / 30);
    const lat = Math.max(-80, Math.min(80, centerLat + Math.sin(angle) * radiusDeg * 0.65));
    let lon = centerLon + Math.cos(angle) * radiusDeg;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    seeds.push({
      lat,
      lon,
      altitudeScale: 1.018 + (i % 7) * 0.0045,
      driftSpeed: 1.8 + (i % 5) * 0.65,
      phase: (i * 0.71) % (Math.PI * 2),
    });
  }
  return seeds;
}
