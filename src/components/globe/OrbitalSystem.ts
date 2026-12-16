import * as THREE from 'three';
import type { EnvironmentBundle, GeoLocation } from '../../types/aethergrid';
import {
  buildWindAndFrontsField,
  generateParticulateFieldSeeds,
} from '../../lib/globeOverlays';
import { latLonToVector3Coords } from './earthData';
import { buildProgressArcGeometry, createOrbitalArcMaterial } from './OrbitalPathShader';
import { createParticleFieldMaterial } from './ParticleFieldShader';

export function buildOrbitalSystem(earthRadius: number) {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // Primary Equatorial Telemetry Orbit
  const primaryOrbitGeo = new THREE.TorusGeometry(earthRadius * 1.34, 0.0038, 8, 128);
  const primaryOrbitMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.34,
  });
  const primaryOrbit = new THREE.Mesh(primaryOrbitGeo, primaryOrbitMat);
  primaryOrbit.rotation.x = Math.PI * 0.42;
  primaryOrbit.rotation.y = Math.PI * 0.14;
  group.add(primaryOrbit);
  disposables.push(primaryOrbitGeo, primaryOrbitMat);

  // Secondary Polar Monitoring Orbit
  const polarOrbitGeo = new THREE.TorusGeometry(earthRadius * 1.43, 0.0025, 8, 128);
  const polarOrbitMat = new THREE.MeshBasicMaterial({
    color: 0x2dd4bf,
    transparent: true,
    opacity: 0.18,
  });
  const polarOrbit = new THREE.Mesh(polarOrbitGeo, polarOrbitMat);
  polarOrbit.rotation.x = Math.PI * 0.12;
  polarOrbit.rotation.y = Math.PI * 0.48;
  group.add(polarOrbit);
  disposables.push(polarOrbitGeo, polarOrbitMat);

  // Equatorial Holographic Telemetry Reference Ring
  const eqRingGeo = new THREE.TorusGeometry(earthRadius * 1.19, 0.0018, 6, 128);
  const eqRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.18,
  });
  const equatorialRing = new THREE.Mesh(eqRingGeo, eqRingMat);
  equatorialRing.rotation.x = Math.PI * 0.5;
  group.add(equatorialRing);
  disposables.push(eqRingGeo, eqRingMat);

  // Toggleable Orbital Telemetry Scan Sweep Arc
  const scanRingGeo = new THREE.RingGeometry(
    earthRadius * 1.23,
    earthRadius * 1.244,
    48,
    1,
    0,
    Math.PI * 0.45
  );
  const scanRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const scanRing = new THREE.Mesh(scanRingGeo, scanRingMat);
  scanRing.rotation.x = Math.PI * 0.5;
  group.add(scanRing);
  disposables.push(scanRingGeo, scanRingMat);

  // Composite 5-Part Observatory Satellite Model
  const satGroup = new THREE.Group();
  const busGeo = new THREE.CylinderGeometry(0.022, 0.025, 0.05, 6);
  const busMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.22,
  });
  const foilGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.016, 6);
  const foilMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.9,
    roughness: 0.28,
  });
  const panelGeo = new THREE.BoxGeometry(0.095, 0.003, 0.032);
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    metalness: 0.45,
    roughness: 0.48,
  });
  const dishGeo = new THREE.ConeGeometry(0.018, 0.014, 16, 1, true);
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.78,
    roughness: 0.2,
    side: THREE.DoubleSide,
  });
  const mastGeo = new THREE.CylinderGeometry(0.002, 0.002, 0.036, 8);
  const mastMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    metalness: 0.6,
    roughness: 0.35,
  });

  const bus = new THREE.Mesh(busGeo, busMat);
  const foil = new THREE.Mesh(foilGeo, foilMat);
  foil.position.y = -0.014;
  const panelL = new THREE.Mesh(panelGeo, panelMat);
  panelL.position.x = -0.074;
  const panelR = new THREE.Mesh(panelGeo, panelMat);
  panelR.position.x = 0.074;
  const dish = new THREE.Mesh(dishGeo, dishMat);
  dish.position.y = -0.032;
  dish.rotation.x = Math.PI;
  const mast = new THREE.Mesh(mastGeo, mastMat);
  mast.position.y = 0.04;

  satGroup.add(bus, foil, panelL, panelR, dish, mast);
  satGroup.position.set(earthRadius * 1.34, 0, 0);
  primaryOrbit.add(satGroup);
  disposables.push(
    busGeo,
    busMat,
    foilGeo,
    foilMat,
    panelGeo,
    panelMat,
    dishGeo,
    dishMat,
    mastGeo,
    mastMat
  );

  // Geographic Hub Connection Arcs + Traveling Signal Pulse Packets
  const arcsGroup = new THREE.Group();
  group.add(arcsGroup);
  const arcLineMat = createOrbitalArcMaterial();
  disposables.push(arcLineMat);

  const MAX_PULSES = 6;
  const activeCurves: THREE.QuadraticBezierCurve3[] = [];
  const pulsePositions = new Float32Array(MAX_PULSES * 3);
  const pulseGeo = new THREE.BufferGeometry();
  const pulseAttr = new THREE.BufferAttribute(pulsePositions, 3);
  pulseGeo.setAttribute('position', pulseAttr);
  const pulseShader = createParticleFieldMaterial('pulse');
  const pulsePoints = new THREE.Points(pulseGeo, pulseShader.material);
  group.add(pulsePoints);
  disposables.push(pulseGeo, pulseShader);

  const tmpVec = new THREE.Vector3();

  const updatePulses = (elapsedSec: number) => {
    arcLineMat.uniforms.uTime.value = elapsedSec;
    pulseShader.setTime(elapsedSec);
    if (activeCurves.length === 0) {
      pulsePoints.visible = false;
      return;
    }
    pulsePoints.visible = true;
    for (let i = 0; i < MAX_PULSES; i++) {
      const curve = activeCurves[i % activeCurves.length];
      const t = (elapsedSec * 0.28 + i * 0.23) % 1;
      curve.getPoint(t, tmpVec);
      pulsePositions[i * 3] = tmpVec.x;
      pulsePositions[i * 3 + 1] = tmpVec.y;
      pulsePositions[i * 3 + 2] = tmpVec.z;
    }
    pulseAttr.needsUpdate = true;
  };

  const rebuildConnectionArcs = (active: GeoLocation, hubs: GeoLocation[]) => {
    while (arcsGroup.children.length > 0) {
      const child = arcsGroup.children[0] as THREE.Line;
      arcsGroup.remove(child);
      child.geometry.dispose();
    }
    activeCurves.length = 0;

    const [ax, ay, az] = latLonToVector3Coords(active.lat, active.lon, earthRadius + 0.012);
    const startVec = new THREE.Vector3(ax, ay, az);

    const targets = hubs
      .filter((h) => Math.abs(h.lat - active.lat) > 1 || Math.abs(h.lon - active.lon) > 1)
      .slice(0, 5);

    for (const target of targets) {
      const [bx, by, bz] = latLonToVector3Coords(target.lat, target.lon, earthRadius + 0.012);
      const endVec = new THREE.Vector3(bx, by, bz);
      const midVec = startVec.clone().add(endVec).multiplyScalar(0.5);
      const dist = startVec.distanceTo(endVec);
      midVec.normalize().multiplyScalar(earthRadius + 0.14 + dist * 0.22);

      const curve = new THREE.QuadraticBezierCurve3(startVec, midVec, endVec);
      activeCurves.push(curve);
      const pts = curve.getPoints(36);
      const arcGeo = buildProgressArcGeometry(pts);
      const line = new THREE.Line(arcGeo, arcLineMat);
      arcsGroup.add(line);
    }
    updatePulses(0.35);
  };

  // Real-Time Telemetry-Driven Atmospheric Wind Stream Particle Flow (zero per-frame alloc)
  const WIND_PARTICLE_COUNT = 180;
  const windLat = new Float32Array(WIND_PARTICLE_COUNT);
  const windLon = new Float32Array(WIND_PARTICLE_COUNT);
  const windDLat = new Float32Array(WIND_PARTICLE_COUNT);
  const windDLon = new Float32Array(WIND_PARTICLE_COUNT);
  const windPositions = new Float32Array(WIND_PARTICLE_COUNT * 3);
  const windShellRadius = earthRadius * 1.028;

  const windGeo = new THREE.BufferGeometry();
  const windAttr = new THREE.BufferAttribute(windPositions, 3);
  windGeo.setAttribute('position', windAttr);
  const windShader = createParticleFieldMaterial('wind');
  const windStreams = new THREE.Points(windGeo, windShader.material);
  group.add(windStreams);
  disposables.push(windGeo, windShader);

  const updateWindStreams = (elapsedSec: number) => {
    if (!windStreams.visible) return;
    windShader.setTime(elapsedSec);
    const degToRad = Math.PI / 180;
    for (let i = 0; i < WIND_PARTICLE_COUNT; i++) {
      let lat = windLat[i] + windDLat[i] * elapsedSec * 0.35 + Math.sin(elapsedSec * 0.45 + i * 0.7) * 1.1;
      lat = Math.max(-82, Math.min(82, lat));
      let lon = (windLon[i] + elapsedSec * windDLon[i]) % 360;
      if (lon > 180) lon -= 360;
      if (lon < -180) lon += 360;

      const phi = (90 - lat) * degToRad;
      const theta = (lon + 180) * degToRad;
      const sinPhi = Math.sin(phi);
      windPositions[i * 3] = -windShellRadius * sinPhi * Math.cos(theta);
      windPositions[i * 3 + 1] = windShellRadius * Math.cos(phi);
      windPositions[i * 3 + 2] = windShellRadius * sinPhi * Math.sin(theta);
    }
    windAttr.needsUpdate = true;
  };

  // Toggleable 3D Particulate Density Aerosol Particle Field
  const PARTICLE_COUNT = 200;
  let particulateSeeds = generateParticulateFieldSeeds(28.6139, 77.209, PARTICLE_COUNT);
  const partPositions = new Float32Array(PARTICLE_COUNT * 3);
  const partGeo = new THREE.BufferGeometry();
  const partAttr = new THREE.BufferAttribute(partPositions, 3);
  partGeo.setAttribute('position', partAttr);
  const partShader = createParticleFieldMaterial('particulate', 28);
  const particulateCloud = new THREE.Points(partGeo, partShader.material);
  particulateCloud.visible = false;
  group.add(particulateCloud);
  disposables.push(partGeo, partShader);

  const updateParticulates = (elapsedSec: number, pm25?: number | null) => {
    partShader.setPm25(pm25);
    partShader.setTime(elapsedSec);
    if (!particulateCloud.visible) return;
    const degToRad = Math.PI / 180;
    for (let i = 0; i < particulateSeeds.length; i++) {
      const s = particulateSeeds[i];
      const lat = s.lat + Math.sin(elapsedSec * 0.4 + s.phase) * 1.4;
      let lon = (s.lon + elapsedSec * s.driftSpeed * 0.4) % 360;
      if (lon > 180) lon -= 360;
      if (lon < -180) lon += 360;
      const r = earthRadius * s.altitudeScale;
      const phi = (90 - lat) * degToRad;
      const theta = (lon + 180) * degToRad;
      const sinPhi = Math.sin(phi);
      partPositions[i * 3] = -r * sinPhi * Math.cos(theta);
      partPositions[i * 3 + 1] = r * Math.cos(phi);
      partPositions[i * 3 + 2] = r * sinPhi * Math.sin(theta);
    }
    partAttr.needsUpdate = true;
  };
  const rebuildParticulates = (lat: number, lon: number, pm25?: number | null) => {
    particulateSeeds = generateParticulateFieldSeeds(lat, lon, PARTICLE_COUNT);
    updateParticulates(0, pm25);
  };
  updateParticulates(0, 28);

  // Toggleable Tropospheric Pressure Fronts + Global & Local Wind Stream Vector Arrows
  const frontVectorGroup = new THREE.Group();
  frontVectorGroup.visible = false;
  frontVectorGroup.renderOrder = 6;
  const frontRadius = earthRadius * 1.038;
  const coldFrontMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.94 });
  const warmFrontMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.94 });
  const occludedFrontMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.94 });
  const coldTickMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.92 });
  const warmTickMat = new THREE.LineBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.92 });
  const occludedTickMat = new THREE.LineBasicMaterial({ color: 0xd8b4fe, transparent: true, opacity: 0.92 });

  const MAX_VECTOR_ARROWS = 64;
  const stratArrowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94 });
  const stratArrowGeo = new THREE.ConeGeometry(0.022, 0.062, 8);
  const arrowInstancedMesh = new THREE.InstancedMesh(stratArrowGeo, stratArrowMat, MAX_VECTOR_ARROWS);
  arrowInstancedMesh.count = 0;
  arrowInstancedMesh.frustumCulled = false;
  arrowInstancedMesh.renderOrder = 6;

  const shaftInstGeo = new THREE.CylinderGeometry(0.0044, 0.0044, 1, 6);
  const shaftInstMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86 });
  const shaftInstancedMesh = new THREE.InstancedMesh(shaftInstGeo, shaftInstMat, MAX_VECTOR_ARROWS);
  shaftInstancedMesh.count = 0;
  shaftInstancedMesh.frustumCulled = false;
  shaftInstancedMesh.renderOrder = 6;

  frontVectorGroup.add(arrowInstancedMesh, shaftInstancedMesh);
  disposables.push(
    coldFrontMat,
    warmFrontMat,
    occludedFrontMat,
    coldTickMat,
    warmTickMat,
    occludedTickMat,
    stratArrowMat,
    stratArrowGeo,
    shaftInstMat,
    shaftInstGeo
  );

  const frontDynamicObjects: THREE.Object3D[] = [];
  const frontDynamicGeos: THREE.BufferGeometry[] = [];
  const _startV = new THREE.Vector3();
  const _endV = new THREE.Vector3();
  const _midV = new THREE.Vector3();
  const _dirV = new THREE.Vector3();
  const _upY = new THREE.Vector3(0, 1, 0);
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3(1, 1, 1);
  const _mat4 = new THREE.Matrix4();
  const _localArrowColor = new THREE.Color(0xfbbf24);
  const _globalArrowColor = new THREE.Color(0x5eead4);
  const _localShaftColor = new THREE.Color(0xf59e0b);
  const _globalShaftColor = new THREE.Color(0x2dd4bf);

  const clearDynamicFrontObjects = () => {
    for (const obj of frontDynamicObjects) {
      frontVectorGroup.remove(obj);
    }
    frontDynamicObjects.length = 0;
    for (const g of frontDynamicGeos) {
      g.dispose();
    }
    frontDynamicGeos.length = 0;
  };

  const rebuildWindAndFronts = (
    lat: number,
    lon: number,
    bundle?: EnvironmentBundle | null
  ) => {
    const field = buildWindAndFrontsField(lat, lon, bundle, WIND_PARTICLE_COUNT);

    // Sync streamline particle positions & velocities
    for (let i = 0; i < WIND_PARTICLE_COUNT; i++) {
      const seed = field.streamParticles[i % field.streamParticles.length];
      windLat[i] = seed.lat;
      windLon[i] = seed.lon;
      windDLat[i] = seed.dLatPerSec;
      windDLon[i] = seed.dLonPerSec;
    }
    updateWindStreams(0);

    // Rebuild 3D pressure front tubes + wind vector shafts & directional arrowheads
    clearDynamicFrontObjects();

    const coldTickPositions: number[] = [];
    const warmTickPositions: number[] = [];
    const occludedTickPositions: number[] = [];

    for (const front of field.fronts) {
      const pts = front.points.map(([pLon, pLat]) => {
        const [x, y, z] = latLonToVector3Coords(pLat, pLon, frontRadius);
        return new THREE.Vector3(x, y, z);
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeRadius = front.id === 'fr-station-synoptic' ? 0.0085 : 0.0065;
      const tubeGeo = new THREE.TubeGeometry(curve, 32, tubeRadius, 6, false);
      const mat =
        front.type === 'cold'
          ? coldFrontMat
          : front.type === 'warm'
            ? warmFrontMat
            : occludedFrontMat;
      const tubeMesh = new THREE.Mesh(tubeGeo, mat);
      tubeMesh.renderOrder = 6;
      frontVectorGroup.add(tubeMesh);
      frontDynamicObjects.push(tubeMesh);
      frontDynamicGeos.push(tubeGeo);

      // Perpendicular meteorological front teeth / pips
      const sampled = curve.getPoints(28);
      for (let i = 2; i < sampled.length - 2; i += 3) {
        const p = sampled[i];
        const nextP = sampled[i + 1];
        _dirV.subVectors(nextP, p).normalize();
        _startV.copy(p).normalize();
        _endV.crossVectors(_startV, _dirV).normalize().multiplyScalar(0.045);
        const tickTarget =
          front.type === 'warm'
            ? warmTickPositions
            : front.type === 'occluded'
              ? occludedTickPositions
              : coldTickPositions;
        tickTarget.push(p.x, p.y, p.z, p.x + _endV.x, p.y + _endV.y, p.z + _endV.z);
      }
    }

    if (coldTickPositions.length > 0) {
      const coldTickGeo = new THREE.BufferGeometry();
      coldTickGeo.setAttribute('position', new THREE.Float32BufferAttribute(coldTickPositions, 3));
      const coldTicks = new THREE.LineSegments(coldTickGeo, coldTickMat);
      coldTicks.renderOrder = 6;
      frontVectorGroup.add(coldTicks);
      frontDynamicObjects.push(coldTicks);
      frontDynamicGeos.push(coldTickGeo);
    }
    if (warmTickPositions.length > 0) {
      const warmTickGeo = new THREE.BufferGeometry();
      warmTickGeo.setAttribute('position', new THREE.Float32BufferAttribute(warmTickPositions, 3));
      const warmTicks = new THREE.LineSegments(warmTickGeo, warmTickMat);
      warmTicks.renderOrder = 6;
      frontVectorGroup.add(warmTicks);
      frontDynamicObjects.push(warmTicks);
      frontDynamicGeos.push(warmTickGeo);
    }
    if (occludedTickPositions.length > 0) {
      const occludedTickGeo = new THREE.BufferGeometry();
      occludedTickGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(occludedTickPositions, 3)
      );
      const occludedTicks = new THREE.LineSegments(occludedTickGeo, occludedTickMat);
      occludedTicks.renderOrder = 6;
      frontVectorGroup.add(occludedTicks);
      frontDynamicObjects.push(occludedTicks);
      frontDynamicGeos.push(occludedTickGeo);
    }

    let arrowIdx = 0;

    for (const vec of field.vectors) {
      if (arrowIdx >= MAX_VECTOR_ARROWS) break;
      const shellR = earthRadius * Math.max(1.044, vec.altitudeScale + 0.008);
      const azRad = (vec.azimuthDeg * Math.PI) / 180;
      const degSpan = Math.max(5.5, Math.min(12.5, 5.0 + vec.speedKmh * 0.09));
      const cosLat = Math.max(0.38, Math.cos((vec.lat * Math.PI) / 180));
      const endLat = Math.max(-82, Math.min(82, vec.lat + Math.cos(azRad) * degSpan * 0.65));
      const endLon = vec.lon + (Math.sin(azRad) * degSpan) / cosLat;

      const [sx, sy, sz] = latLonToVector3Coords(vec.lat, vec.lon, shellR);
      const [ex, ey, ez] = latLonToVector3Coords(endLat, endLon, shellR);
      _startV.set(sx, sy, sz);
      _endV.set(ex, ey, ez);
      const len = _startV.distanceTo(_endV);
      if (len < 0.001) continue;
      _dirV.subVectors(_endV, _startV).normalize();
      _midV.copy(_startV).add(_endV).multiplyScalar(0.5);

      _quat.setFromUnitVectors(_upY, _dirV);

      // Shaft cylinder connecting start to end
      _scale.set(vec.isLocalStation ? 1.25 : 1.0, len, vec.isLocalStation ? 1.25 : 1.0);
      _mat4.compose(_midV, _quat, _scale);
      shaftInstancedMesh.setMatrixAt(arrowIdx, _mat4);
      shaftInstancedMesh.setColorAt(
        arrowIdx,
        vec.isLocalStation ? _localShaftColor : _globalShaftColor
      );

      // Directional cone arrowhead at tip
      const arrowScale = vec.isLocalStation ? 1.25 : 0.96;
      _scale.set(arrowScale, arrowScale, arrowScale);
      _mat4.compose(_endV, _quat, _scale);
      arrowInstancedMesh.setMatrixAt(arrowIdx, _mat4);
      arrowInstancedMesh.setColorAt(
        arrowIdx,
        vec.isLocalStation ? _localArrowColor : _globalArrowColor
      );
      arrowIdx++;
    }

    arrowInstancedMesh.count = arrowIdx;
    arrowInstancedMesh.instanceMatrix.needsUpdate = true;
    if (arrowInstancedMesh.instanceColor) {
      arrowInstancedMesh.instanceColor.needsUpdate = true;
    }

    shaftInstancedMesh.count = arrowIdx;
    shaftInstancedMesh.instanceMatrix.needsUpdate = true;
    if (shaftInstancedMesh.instanceColor) {
      shaftInstancedMesh.instanceColor.needsUpdate = true;
    }
  };

  rebuildWindAndFronts(28.6139, 77.209, null);
  group.add(frontVectorGroup);

  const updateFrontVectors = (elapsedSec: number) => {
    if (!frontVectorGroup.visible) return;
    const pulse = 0.76 + 0.18 * Math.sin(elapsedSec * 1.8);
    stratArrowMat.opacity = pulse;
    shaftInstMat.opacity = pulse * 0.88;
  };

  // Instanced Deep Space Starfield
  const starCount = 260;
  const starGeo = new THREE.SphereGeometry(0.013, 6, 6);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
  const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < starCount; i++) {
    const r = 10.5 + (i % 8) * 1.35;
    const theta = i * 2.39996;
    const phi = Math.acos(1 - (2 * (i + 0.5)) / starCount);
    dummy.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta)
    );
    const s = 0.42 + (i % 5) * 0.22;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    stars.setMatrixAt(i, dummy.matrix);
  }
  stars.computeBoundingSphere();
  disposables.push(starGeo, starMat);

  // Geographic Latitude / Longitude Reference Graticule
  const graticuleGroup = new THREE.Group();
  graticuleGroup.visible = false;
  const gratMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.16,
  });
  disposables.push(gratMat);
  const gratRadius = earthRadius * 1.004;
  for (const latDeg of [-60, -30, 0, 30, 60]) {
    const latRad = (latDeg * Math.PI) / 180;
    const rRing = Math.cos(latRad) * gratRadius;
    const yOff = Math.sin(latRad) * gratRadius;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 72; s++) {
      const a = (s / 72) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rRing, yOff, Math.sin(a) * rRing));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    graticuleGroup.add(new THREE.LineLoop(geo, gratMat));
    disposables.push(geo);
  }
  for (let m = 0; m < 6; m++) {
    const lonRad = (m * Math.PI) / 6;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 72; s++) {
      const a = (s / 72) * Math.PI * 2;
      const x = Math.cos(a) * Math.cos(lonRad) * gratRadius;
      const y = Math.sin(a) * gratRadius;
      const z = Math.cos(a) * Math.sin(lonRad) * gratRadius;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    graticuleGroup.add(new THREE.LineLoop(geo, gratMat));
    disposables.push(geo);
  }
  group.add(graticuleGroup);

  return {
    group,
    stars,
    primaryOrbit,
    polarOrbit,
    equatorialRing,
    scanRing,
    windStreams,
    particulateCloud,
    frontVectorGroup,
    graticuleGroup,
    updatePulses,
    updateWindStreams,
    updateParticulates,
    rebuildParticulates,
    rebuildWindAndFronts,
    updateFrontVectors,
    rebuildConnectionArcs,
    dispose: () => {
      clearDynamicFrontObjects();
      while (arcsGroup.children.length > 0) {
        const child = arcsGroup.children[0] as THREE.Line;
        arcsGroup.remove(child);
        child.geometry.dispose();
      }
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
