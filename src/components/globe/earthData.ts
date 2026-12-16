import type { GeoLocation } from '../../types/aethergrid';

export const GLOBAL_MONITORING_CITIES: GeoLocation[] = [
  { id: 'delhi', name: 'New Delhi', country: 'India', admin1: 'Delhi', lat: 28.6139, lon: 77.209, timezone: 'Asia/Kolkata' },
  { id: 'mumbai', name: 'Mumbai', country: 'India', admin1: 'Maharashtra', lat: 19.076, lon: 72.8777, timezone: 'Asia/Kolkata' },
  { id: 'london', name: 'London', country: 'United Kingdom', admin1: 'England', lat: 51.5074, lon: -0.1278, timezone: 'Europe/London' },
  { id: 'tokyo', name: 'Tokyo', country: 'Japan', admin1: 'Tokyo', lat: 35.6762, lon: 139.6503, timezone: 'Asia/Tokyo' },
  { id: 'new-york', name: 'New York', country: 'United States', admin1: 'New York', lat: 40.7128, lon: -74.006, timezone: 'America/New_York' },
  { id: 'san-francisco', name: 'San Francisco', country: 'United States', admin1: 'California', lat: 37.7749, lon: -122.4194, timezone: 'America/Los_Angeles' },
  { id: 'singapore', name: 'Singapore', country: 'Singapore', admin1: 'Central Singapore', lat: 1.3521, lon: 103.8198, timezone: 'Asia/Singapore' },
  { id: 'zurich', name: 'Zurich', country: 'Switzerland', admin1: 'Zurich', lat: 47.3769, lon: 8.5417, timezone: 'Europe/Zurich' },
  { id: 'cairo', name: 'Cairo', country: 'Egypt', admin1: 'Cairo', lat: 30.0444, lon: 31.2357, timezone: 'Africa/Cairo' },
  { id: 'sao-paulo', name: 'Sao Paulo', country: 'Brazil', admin1: 'Sao Paulo', lat: -23.5505, lon: -46.6333, timezone: 'America/Sao_Paulo' },
  { id: 'sydney', name: 'Sydney', country: 'Australia', admin1: 'New South Wales', lat: -33.8688, lon: 151.2093, timezone: 'Australia/Sydney' },
  { id: 'reykjavik', name: 'Reykjavik', country: 'Iceland', admin1: 'Capital Region', lat: 64.1466, lon: -21.9426, timezone: 'Atlantic/Reykjavik' },
];

// Simplified natural-earth continental coastline polygons [lon, lat][]
export const CONTINENT_POLYGONS: [number, number][][] = [
  // North America
  [[-168, 65], [-160, 71], [-136, 69], [-125, 72], [-95, 74], [-78, 70], [-62, 66], [-55, 52], [-66, 44], [-75, 35], [-81, 25], [-83, 30], [-90, 29], [-97, 26], [-96, 19], [-87, 21], [-83, 10], [-78, 8], [-85, 11], [-94, 15], [-105, 20], [-112, 28], [-117, 32], [-124, 40], [-125, 49], [-137, 58], [-152, 60], [-165, 55]],
  // Greenland
  [[-52, 60], [-42, 60], [-20, 70], [-18, 81], [-50, 83], [-70, 77], [-55, 68]],
  // South America
  [[-78, 9], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-38, -14], [-41, -22], [-48, -28], [-54, -34], [-62, -41], [-67, -50], [-68, -55], [-74, -52], [-73, -40], [-70, -20], [-81, -5], [-78, 9]],
  // Europe
  [[-9, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [8, 54], [8, 58], [5, 61], [15, 69], [28, 71], [42, 67], [60, 69], [60, 52], [45, 43], [35, 45], [29, 41], [23, 37], [18, 40], [12, 44], [9, 44], [3, 42], [-5, 36]],
  // UK & Ireland
  [[-6, 50], [1, 51], [-2, 58], [-6, 57], [-10, 53]],
  // Africa
  [[-17, 15], [-15, 27], [-6, 36], [10, 37], [12, 33], [25, 32], [33, 31], [43, 12], [51, 12], [45, 2], [40, -10], [35, -24], [28, -33], [18, -35], [14, -22], [12, -6], [9, 4], [2, 6], [-8, 5], [-16, 11]],
  // Madagascar
  [[44, -25], [47, -25], [50, -15], [49, -12], [44, -18]],
  // Asia
  [[28, 41], [40, 42], [50, 40], [54, 26], [59, 22], [44, 13], [35, 29], [36, 37], [42, 43], [52, 55], [60, 69], [90, 74], [125, 73], [170, 66], [162, 55], [142, 53], [135, 44], [128, 35], [122, 38], [120, 31], [114, 22], [108, 20], [109, 12], [103, 2], [100, 13], [96, 16], [90, 22], [80, 13], [77, 8], [72, 20], [67, 24], [58, 25]],
  // Japan
  [[130, 31], [135, 34], [141, 38], [145, 44], [140, 42], [136, 36], [131, 34]],
  // Indonesia / SE Asia Islands
  [[96, 5], [105, -6], [115, -8], [117, 1], [108, 1]],
  // Australia
  [[114, -22], [122, -17], [131, -12], [136, -15], [142, -11], [146, -18], [153, -27], [150, -37], [141, -38], [131, -32], [115, -34], [114, -22]],
  // New Zealand
  [[167, -46], [173, -41], [178, -37], [174, -35], [171, -42]],
  // Antarctica rim
  [[-180, -72], [-120, -73], [-60, -64], [0, -70], [60, -68], [120, -67], [180, -72], [180, -89], [-180, -89]],
];

// Secondary regional population & coastal light corridors for authentic night-hemisphere rendering
const REGIONAL_NIGHT_CORRIDORS: [number, number, number][] = [
  [-79.38, 43.65, 1.0], // Toronto
  [-87.62, 41.87, 1.0], // Chicago
  [-95.36, 29.76, 0.9], // Houston
  [-118.24, 34.05, 1.1], // Los Angeles
  [-99.13, 19.43, 1.1], // Mexico City
  [-74.07, 4.71, 0.8], // Bogota
  [-58.38, -34.6, 1.0], // Buenos Aires
  [-43.17, -22.9, 1.0], // Rio
  [2.35, 48.85, 1.2], // Paris
  [13.4, 52.52, 1.0], // Berlin
  [12.49, 41.9, 0.9], // Rome
  [-3.7, 40.41, 0.9], // Madrid
  [37.61, 55.75, 1.1], // Moscow
  [28.97, 41.0, 1.0], // Istanbul
  [55.27, 25.2, 1.1], // Dubai
  [3.37, 6.52, 1.0], // Lagos
  [28.04, -26.2, 0.9], // Johannesburg
  [36.82, -1.29, 0.8], // Nairobi
  [67.0, 24.86, 0.9], // Karachi
  [90.41, 23.81, 1.0], // Dhaka
  [100.5, 13.75, 1.0], // Bangkok
  [106.84, -6.2, 1.1], // Jakarta
  [121.47, 31.23, 1.3], // Shanghai
  [116.4, 39.9, 1.2], // Beijing
  [114.16, 22.31, 1.2], // Hong Kong / PRD
  [126.97, 37.56, 1.1], // Seoul
  [144.96, -37.81, 0.9], // Melbourne
];

/**
 * Deterministically smooths angular continental coastline polygons using Chaikin corner-cutting
 * plus subtle fractal coastal perturbation while preserving Antarctic seam boundaries.
 */
export function subdivideCoastlinePolygon(
  poly: readonly [number, number][],
  iterations = 2,
  roughnessDeg = 0.65
): [number, number][] {
  if (poly.length < 3) return poly.map(([lon, lat]) => [lon, lat]);

  let pts: [number, number][] = poly.map(([lon, lat]) => [lon, lat]);
  const safeIters = Math.max(0, Math.min(3, iterations));

  for (let iter = 0; iter < safeIters; iter++) {
    const next: [number, number][] = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const [lon0, lat0] = pts[i];
      const [lon1, lat1] = pts[(i + 1) % n];

      // Preserve exact dateline / polar cap bounding edges on Antarctica
      const isSeamEdge =
        Math.abs(lon1 - lon0) > 120 ||
        (Math.abs(lat0) > 85 && Math.abs(lat1) > 85);

      if (isSeamEdge) {
        next.push([lon0, lat0]);
        continue;
      }

      const qLon = lon0 * 0.75 + lon1 * 0.25;
      const qLat = lat0 * 0.75 + lat1 * 0.25;
      const rLon = lon0 * 0.25 + lon1 * 0.75;
      const rLat = lat0 * 0.25 + lat1 * 0.75;

      // Normal perturbation scales down per refinement pass for organic inlets/capes
      const dx = lon1 - lon0;
      const dy = lat1 - lat0;
      const segLen = Math.hypot(dx, dy);
      const amp = Math.min(roughnessDeg / (iter + 1), segLen * 0.085);
      const nx = segLen > 1e-4 ? -dy / segLen : 0;
      const ny = segLen > 1e-4 ? dx / segLen : 0;

      const phaseQ = Math.sin(qLon * 0.37 + qLat * 0.53 + iter * 1.9);
      const phaseR = Math.cos(rLon * 0.43 - rLat * 0.47 + iter * 2.7);

      next.push([
        Math.max(-180, Math.min(180, qLon + nx * amp * phaseQ)),
        Math.max(-89, Math.min(89, qLat + ny * amp * phaseQ)),
      ]);
      next.push([
        Math.max(-180, Math.min(180, rLon + nx * amp * phaseR)),
        Math.max(-89, Math.min(89, rLat + ny * amp * phaseR)),
      ]);
    }
    pts = next;
  }

  return pts;
}

const SMOOTHED_CONTINENT_POLYGONS: [number, number][][] = CONTINENT_POLYGONS.map((poly) =>
  subdivideCoastlinePolygon(poly, 2, 0.72)
);

export function latLonToVector3Coords(lat: number, lon: number, radius: number): [number, number, number] {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return [x, y, z];
}

export function drawProceduralEarthCanvas(
  canvas: HTMLCanvasElement,
  mode: 'terrain' | 'weather' | 'aqi' | 'night',
  theme: 'dark' | 'light'
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const lonToX = (lon: number) => ((lon + 180) / 360) * w;
  const latToY = (lat: number) => ((90 - lat) / 180) * h;

  // Deep Bathymetric Ocean Base with Equatorial Thermal Banding
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (mode === 'night') {
    oceanGrad.addColorStop(0, '#02050d');
    oceanGrad.addColorStop(0.25, '#040c1c');
    oceanGrad.addColorStop(0.5, '#07152c');
    oceanGrad.addColorStop(0.75, '#040c1c');
    oceanGrad.addColorStop(1, '#02050d');
  } else if (theme === 'light') {
    oceanGrad.addColorStop(0, '#08223b');
    oceanGrad.addColorStop(0.35, '#0c3356');
    oceanGrad.addColorStop(0.5, '#0f3f67');
    oceanGrad.addColorStop(0.65, '#0c3356');
    oceanGrad.addColorStop(1, '#08223b');
  } else {
    oceanGrad.addColorStop(0, '#040d1b');
    oceanGrad.addColorStop(0.25, '#071a33');
    oceanGrad.addColorStop(0.5, '#0b2546');
    oceanGrad.addColorStop(0.75, '#071a33');
    oceanGrad.addColorStop(1, '#040d1b');
  }
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle Ocean Trench / Current Contours
  ctx.lineWidth = 1;
  ctx.strokeStyle = mode === 'night' ? 'rgba(56, 189, 248, 0.05)' : 'rgba(56, 189, 248, 0.08)';
  for (let i = 0; i < 6; i++) {
    const baseY = h * (0.2 + i * 0.12);
    ctx.beginPath();
    for (let x = 0; x <= w; x += 24) {
      const y = baseY + Math.sin((x / w) * Math.PI * 4 + i * 1.4) * (h * 0.025);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Subtle Lat/Lon Graticule Lines
  ctx.strokeStyle = mode === 'night' ? 'rgba(56, 189, 248, 0.08)' : 'rgba(148, 163, 184, 0.11)';
  ctx.lineWidth = 1;
  for (let lon = -150; lon <= 180; lon += 30) {
    const x = lonToX(lon);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = latToY(lat);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Equator highlight
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.18)';
  ctx.beginPath();
  ctx.moveTo(0, latToY(0));
  ctx.lineTo(w, latToY(0));
  ctx.stroke();

  const tracePoly = (poly: [number, number][]) => {
    ctx.beginPath();
    poly.forEach(([lon, lat], idx) => {
      const x = lonToX(lon);
      const y = latToY(lat);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  };

  // Bathymetric Continental Shelf Contours (soft shallow sea gradient halos around smoothed coasts)
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const poly of SMOOTHED_CONTINENT_POLYGONS) {
    tracePoly(poly);
    ctx.lineWidth = Math.max(8, w * 0.012);
    ctx.strokeStyle =
      mode === 'night'
        ? 'rgba(14, 116, 144, 0.09)'
        : mode === 'aqi'
          ? 'rgba(20, 184, 166, 0.11)'
          : 'rgba(14, 165, 233, 0.12)';
    ctx.stroke();
    ctx.lineWidth = Math.max(3.5, w * 0.005);
    ctx.strokeStyle =
      mode === 'night' ? 'rgba(56, 189, 248, 0.11)' : 'rgba(56, 189, 248, 0.16)';
    ctx.stroke();
  }

  // Biome-graded Continental Fill Gradient (Polar Ice -> Boreal -> Temperate -> Tropical -> Polar Ice)
  const biomeGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (mode === 'night') {
    biomeGrad.addColorStop(0, '#132036');
    biomeGrad.addColorStop(0.14, '#0f1c2e');
    biomeGrad.addColorStop(0.5, '#0c1828');
    biomeGrad.addColorStop(0.84, '#0f1c2e');
    biomeGrad.addColorStop(1, '#1a2d47');
  } else if (mode === 'aqi') {
    biomeGrad.addColorStop(0, '#30485e');
    biomeGrad.addColorStop(0.16, '#1f3745');
    biomeGrad.addColorStop(0.5, '#19313d');
    biomeGrad.addColorStop(0.84, '#243c4c');
    biomeGrad.addColorStop(1, '#4c677d');
  } else if (mode === 'weather') {
    biomeGrad.addColorStop(0, '#3a576e');
    biomeGrad.addColorStop(0.18, '#173e4c');
    biomeGrad.addColorStop(0.5, '#16453e');
    biomeGrad.addColorStop(0.82, '#1a3c4a');
    biomeGrad.addColorStop(1, '#58748a');
  } else {
    biomeGrad.addColorStop(0, '#4d6b80');    // Arctic frost
    biomeGrad.addColorStop(0.16, '#1f4247'); // Boreal taiga
    biomeGrad.addColorStop(0.32, '#244b43'); // Temperate canopy
    biomeGrad.addColorStop(0.42, '#3a4a3a'); // Subtropical belt
    biomeGrad.addColorStop(0.5, '#1a473a');  // Equatorial rainforest
    biomeGrad.addColorStop(0.68, '#284a40'); // Southern temperate
    biomeGrad.addColorStop(0.85, '#3d586b'); // Sub-Antarctic
    biomeGrad.addColorStop(1, '#68859c');    // Antarctic ice cap
  }

  // Major Cordillera & Highland Basins for Relief Shading (Andes, Rockies, Alps, Himalayas, Ethiopian Highlands)
  const cordilleras: [number, number, number][] = [
    [-112, 46, 12],
    [-69, -18, 13],
    [10, 46, 7],
    [84, 31, 15],
    [38, 9, 8],
    [138, 36, 6],
  ];

  // Continental Landmasses with Biome Shading, Highland Relief & Refined Coastlines
  for (const poly of SMOOTHED_CONTINENT_POLYGONS) {
    tracePoly(poly);
    ctx.fillStyle = biomeGrad;
    ctx.fill();

    // Clip interior for subtle topographic ridge texture and continental shadow
    ctx.save();
    ctx.clip();

    // Subtle interior coastal darkening for 3D continental shelf depth
    ctx.lineWidth = Math.max(6, w * 0.008);
    ctx.strokeStyle = mode === 'night' ? 'rgba(6, 12, 24, 0.36)' : 'rgba(8, 22, 34, 0.28)';
    ctx.stroke();

    // Mountain highland highlights inside continental bounds
    for (const [mLon, mLat, mRad] of cordilleras) {
      const mx = lonToX(mLon);
      const my = latToY(mLat);
      const mr = (mRad / 180) * h;
      const mGrad = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
      mGrad.addColorStop(0, mode === 'night' ? 'rgba(56, 189, 248, 0.08)' : 'rgba(148, 163, 184, 0.16)');
      mGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Crisp restrained coastline rim (no neon bloom)
    tracePoly(poly);
    ctx.lineWidth = Math.max(1.1, w * 0.0012);
    ctx.strokeStyle =
      mode === 'night'
        ? 'rgba(56, 189, 248, 0.28)'
        : mode === 'aqi'
          ? 'rgba(245, 158, 11, 0.34)'
          : mode === 'weather'
            ? 'rgba(56, 189, 248, 0.32)'
            : 'rgba(103, 232, 249, 0.26)';
    ctx.stroke();
  }

  // Mode-specific thematic overlay
  if (mode === 'weather') {
    const eqGrad = ctx.createLinearGradient(0, latToY(35), 0, latToY(-35));
    eqGrad.addColorStop(0, 'rgba(6, 182, 212, 0.04)');
    eqGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.14)');
    eqGrad.addColorStop(1, 'rgba(6, 182, 212, 0.04)');
    ctx.fillStyle = eqGrad;
    ctx.fillRect(0, latToY(35), w, latToY(-35) - latToY(35));
  } else if (mode === 'aqi') {
    // Illustrative aerosol belt shading over major monitoring corridors
    for (const city of GLOBAL_MONITORING_CITIES) {
      const cx = lonToX(city.lon);
      const cy = latToY(city.lat);
      const radPx = Math.max(24, w * 0.028);
      const rad = ctx.createRadialGradient(cx, cy, 2, cx, cy, radPx);
      const highDust = city.lat > 10 && city.lat < 40 && city.lon > 25 && city.lon < 120;
      rad.addColorStop(0, highDust ? 'rgba(245, 158, 11, 0.32)' : 'rgba(20, 184, 166, 0.24)');
      rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, radPx, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (mode === 'night') {
    for (const city of GLOBAL_MONITORING_CITIES) {
      const cx = lonToX(city.lon);
      const cy = latToY(city.lat);
      const radPx = Math.max(18, w * 0.02);
      const rad = ctx.createRadialGradient(cx, cy, 1, cx, cy, radPx);
      rad.addColorStop(0, 'rgba(251, 191, 36, 0.9)');
      rad.addColorStop(0.45, 'rgba(245, 158, 11, 0.28)');
      rad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, radPx, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export const REGIONAL_VIEWPOINTS: { id: string; label: string; lat: number; lon: number; distance: number }[] = [
  { id: 'global', label: 'Global Orbital', lat: 20, lon: 15, distance: 4.35 },
  { id: 'americas', label: 'Americas', lat: 22, lon: -82, distance: 3.6 },
  { id: 'europe-africa', label: 'EMEA Corridor', lat: 32, lon: 18, distance: 3.45 },
  { id: 'asia-pacific', label: 'Asia-Pacific', lat: 24, lon: 108, distance: 3.5 },
];

export function drawProceduralEarthMasks(
  roughnessCanvas: HTMLCanvasElement,
  bumpCanvas: HTMLCanvasElement,
  nightLightsCanvas: HTMLCanvasElement
) {
  const w = roughnessCanvas.width;
  const h = roughnessCanvas.height;
  const rCtx = roughnessCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const nCtx = nightLightsCanvas.getContext('2d');
  if (!rCtx || !bCtx || !nCtx) return;

  const lonToX = (lon: number) => ((lon + 180) / 360) * w;
  const latToY = (lat: number) => ((90 - lat) / 180) * h;

  // Oceans: calibrated ~0.66 roughness removes harsh white spotlight washout while retaining subtle solar glint
  rCtx.fillStyle = 'rgb(168, 168, 168)';
  rCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = 'rgb(28, 28, 28)';
  bCtx.fillRect(0, 0, w, h);

  nCtx.fillStyle = 'rgb(0, 0, 0)';
  nCtx.fillRect(0, 0, w, h);

  // Continents: matte land roughness (~0.86) + raised continental shelf & smoothed coastlines
  for (const poly of SMOOTHED_CONTINENT_POLYGONS) {
    const trace = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      poly.forEach(([lon, lat], idx) => {
        const x = lonToX(lon);
        const y = latToY(lat);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    };

    trace(rCtx);
    rCtx.fillStyle = 'rgb(220, 220, 220)';
    rCtx.fill();

    trace(bCtx);
    bCtx.fillStyle = 'rgb(168, 168, 168)';
    bCtx.fill();
    bCtx.strokeStyle = 'rgb(218, 218, 218)';
    bCtx.lineWidth = Math.max(1.5, w * 0.003);
    bCtx.stroke();
  }

  // City clusters & regional orbital urbanization belts in night emissive mask
  for (const city of GLOBAL_MONITORING_CITIES) {
    const cx = lonToX(city.lon);
    const cy = latToY(city.lat);
    const radPx = Math.max(14, w * 0.028);
    const rad = nCtx.createRadialGradient(cx, cy, 0.5, cx, cy, radPx);
    rad.addColorStop(0, 'rgba(255, 206, 110, 1)');
    rad.addColorStop(0.38, 'rgba(245, 158, 11, 0.48)');
    rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    nCtx.fillStyle = rad;
    nCtx.beginPath();
    nCtx.arc(cx, cy, radPx, 0, Math.PI * 2);
    nCtx.fill();
  }

  for (const [lon, lat, weight] of REGIONAL_NIGHT_CORRIDORS) {
    const cx = lonToX(lon);
    const cy = latToY(lat);
    const radPx = Math.max(9, w * 0.017 * weight);
    const rad = nCtx.createRadialGradient(cx, cy, 0.5, cx, cy, radPx);
    rad.addColorStop(0, 'rgba(253, 210, 118, 0.92)');
    rad.addColorStop(0.45, 'rgba(217, 119, 6, 0.34)');
    rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    nCtx.fillStyle = rad;
    nCtx.beginPath();
    nCtx.arc(cx, cy, radPx, 0, Math.PI * 2);
    nCtx.fill();
  }
}

export function drawCloudVeilCanvas(canvas: HTMLCanvasElement) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);

  // Subtle deterministic synoptic cloud bands (purely procedural atmospheric layer)
  for (let i = 0; i < 72; i++) {
    const cx = (i * 173.1) % w;
    const bandLat = i % 3 === 0 ? 0.27 : i % 3 === 1 ? 0.5 : 0.73;
    const cy = h * bandLat + Math.sin(i * 1.3) * (h * 0.08);
    const rx = (28 + (i % 5) * 16) * (w / 512);
    const ry = (7 + (i % 4) * 3.5) * (h / 256);

    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, rx);
    grad.addColorStop(0, 'rgba(226, 244, 255, 0.14)');
    grad.addColorStop(0.55, 'rgba(186, 230, 253, 0.06)');
    grad.addColorStop(1, 'rgba(186, 230, 253, 0)');

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
