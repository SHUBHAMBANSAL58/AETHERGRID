import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GoogleGenAI } from '@google/genai';
import { Box, ChevronDown, ChevronUp, Gamepad2, Globe, Loader2, Play, RotateCcw, Square, Upload } from 'lucide-react';
import type { GeoLocation } from '../../types/aethergrid';
import { apiCallAiEndpoint } from '../../lib/apiClient';
import { ErrorBanner, Panel, SectionHeader } from '../ui/Primitives';

interface GenieSessionHandle {
  send: (event: Record<string, unknown> | string) => Promise<void>;
  complete: () => Promise<void>;
  cancel: () => Promise<void>;
  detach?: () => void;
  transport: {
    setVideoElement: (el: HTMLVideoElement) => void;
  };
  receive: () => AsyncIterable<{ event_type?: string; error?: { message?: string } }>;
}

function createMicroReliefTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 650; i++) {
      const x = (i * 53) % 128;
      const y = (i * 97) % 128;
      const v = 100 + ((i * 29) % 56);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(2, 6, 18, 0.55)');
    grad.addColorStop(1, 'rgba(2, 6, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

async function compressImageTo16x9JpegBase64(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const srcAspect = bitmap.width / bitmap.height;
  const dstAspect = canvas.width / canvas.height;
  let sx = 0;
  let sy = 0;
  let sw = bitmap.width;
  let sh = bitmap.height;
  if (srcAspect > dstAspect) {
    sw = bitmap.height * dstAspect;
    sx = (bitmap.width - sw) / 2;
  } else {
    sh = bitmap.width / dstAspect;
    sy = (bitmap.height - sh) / 2;
  }
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
  const comma = dataUrl.indexOf(',');
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

const KEY_INPUT_MAP: Record<
  string,
  'key_w' | 'key_a' | 'key_s' | 'key_d' | 'arrow_up' | 'arrow_down' | 'arrow_left' | 'arrow_right'
> = {
  w: 'key_w',
  a: 'key_a',
  s: 'key_s',
  d: 'key_d',
  arrowup: 'arrow_up',
  arrowdown: 'arrow_down',
  arrowleft: 'arrow_left',
  arrowright: 'arrow_right',
};

export function SpatialAndWorldStudio({
  location,
  onLaunchSentinelGame,
}: {
  location: GeoLocation;
  onLaunchSentinelGame: () => void;
}) {
  const [tab, setTab] = useState<'diorama' | 'genie'>('diorama');

  // Three.js Diorama State & Controls
  const mountRef = useRef<HTMLDivElement>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [radarSpin, setRadarSpin] = useState(true);
  const [sunAzimuth, setSunAzimuth] = useState(38);

  const controlsStateRef = useRef({ radarSpin: true, sunAzimuth: 38, resetRequested: false });
  controlsStateRef.current.radarSpin = radarSpin;
  controlsStateRef.current.sunAzimuth = sunAzimuth;

  useEffect(() => {
    requestRenderRef.current?.();
  }, [radarSpin, sunAzimuth]);

  // Genie 4 Playable World State
  const videoRef = useRef<HTMLVideoElement>(null);
  const genieSessionRef = useRef<GenieSessionHandle | null>(null);
  const steerCooldownRef = useRef<number>(0);
  const [worldPrompt, setWorldPrompt] = useState(
    `First-person planetary drone scouting over ${location.name} coastal atmospheric research reserve at crisp golden hour, wind turbines and lidar towers across terraced hills with brisk coastal wind acoustics.`
  );
  const [worldSeedBase64, setWorldSeedBase64] = useState<string | null>(null);
  const [steerPrompt, setSteerPrompt] = useState('Gentle coastal sea breeze sweeping low clouds past the ridge');
  const [genieStatus, setGenieStatus] = useState<'idle' | 'connecting' | 'live' | 'stopping'>('idle');
  const [genieError, setGenieError] = useState<string | null>(null);

  // Three.js Observatory Diorama Mount
  useEffect(() => {
    if (tab !== 'diorama') return;
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const gl = renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuName = debugExt ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL)) : 'WebGL';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuName);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 460);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    if (!isSoftwareGl) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1322);
    scene.fog = new THREE.FogExp2(0x0b1322, 0.022);

    const camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || 800) / (container.clientHeight || 460),
      0.1,
      120
    );
    camera.position.set(13, 9.5, 14);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 7;
    controls.maxDistance = 30;
    controls.target.set(0, 1.5, 0);

    // Environment reflections & procedural micro-relief textures
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const reliefTex = createMicroReliefTexture(renderer.capabilities.getMaxAnisotropy());
    const contactTex = createContactShadowTexture();

    const hemi = new THREE.HemisphereLight(0x8ecae6, 0x1e293b, 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(12, 16, 10);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 45;
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
    }
    scene.add(keyLight);

    // Shared Materials
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.9,
      metalness: 0.05,
      bumpMap: reliefTex,
      bumpScale: 0.04,
      roughnessMap: reliefTex,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.78,
      metalness: 0.1,
      bumpMap: reliefTex,
      bumpScale: 0.02,
    });
    const alloyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.65 });
    const darkAlloyMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.55 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.2 });
    const dishMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.28, metalness: 0.55 });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const solarPanelMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.22, metalness: 0.72 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92, metalness: 0.02 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.88, metalness: 0.04 });
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    // 1. Sculpted terrain disc + perimeter curb
    const terrainGeo = new THREE.CylinderGeometry(11.5, 12.2, 1.2, 48);
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.position.y = -0.6;
    terrain.receiveShadow = !isSoftwareGl;
    scene.add(terrain);

    // 2. Concrete observatory foundation pad + stepped rim collar
    const padGeo = new THREE.CylinderGeometry(5.2, 5.6, 0.45, 32);
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = 0.22;
    pad.receiveShadow = !isSoftwareGl;
    pad.castShadow = !isSoftwareGl;
    scene.add(pad);

    const padTrimGeo = new THREE.TorusGeometry(5.15, 0.08, 8, 48);
    const padTrim = new THREE.Mesh(padTrimGeo, darkAlloyMat);
    padTrim.rotation.x = Math.PI / 2;
    padTrim.position.y = 0.45;
    scene.add(padTrim);

    // Contact shadow helper
    const shadowGeo = new THREE.CircleGeometry(1, 20);
    const addContactShadow = (x: number, z: number, y: number, radius: number) => {
      const m = new THREE.Mesh(shadowGeo, contactMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y + 0.015, z);
      m.scale.setScalar(radius);
      scene.add(m);
    };
    addContactShadow(0, 0, 0.445, 2.55);
    addContactShadow(-3.1, -1.8, 0.445, 0.72);

    // 3. Composite Central Observatory Group (base skirt, core cylinder, gantry ring, parapet, geodesic dome)
    const stationGroup = new THREE.Group();
    const baseSkirtGeo = new THREE.CylinderGeometry(2.15, 2.25, 0.35, 20);
    const baseSkirt = new THREE.Mesh(baseSkirtGeo, darkAlloyMat);
    baseSkirt.position.y = 0.62;
    stationGroup.add(baseSkirt);

    const coreGeo = new THREE.CylinderGeometry(1.75, 2.0, 2.0, 16);
    const core = new THREE.Mesh(coreGeo, alloyMat);
    core.position.y = 1.65;
    core.castShadow = !isSoftwareGl;
    stationGroup.add(core);

    const gantryGeo = new THREE.TorusGeometry(1.92, 0.09, 10, 28);
    const gantry = new THREE.Mesh(gantryGeo, darkAlloyMat);
    gantry.rotation.x = Math.PI / 2;
    gantry.position.y = 2.6;
    stationGroup.add(gantry);

    const domeGeo = new THREE.SphereGeometry(1.72, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 2.6;
    dome.castShadow = !isSoftwareGl;
    stationGroup.add(dome);
    scene.add(stationGroup);

    // 4. Composite Rotating Atmospheric Radar Dish Assembly
    const radarGroup = new THREE.Group();
    radarGroup.position.set(0, 4.42, 0);
    const mastGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.9, 12);
    const mast = new THREE.Mesh(mastGeo, darkAlloyMat);
    radarGroup.add(mast);
    const dishFrameGeo = new THREE.BoxGeometry(2.1, 0.42, 0.16);
    const dishFrame = new THREE.Mesh(dishFrameGeo, dishMat);
    dishFrame.position.y = 0.46;
    radarGroup.add(dishFrame);
    const feedArmGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8);
    const feedArm = new THREE.Mesh(feedArmGeo, alloyMat);
    feedArm.rotation.x = Math.PI / 2;
    feedArm.position.set(0, 0.46, 0.25);
    radarGroup.add(feedArm);
    const feedTipGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const feedTip = new THREE.Mesh(feedTipGeo, beaconMat);
    feedTip.position.set(0, 0.46, 0.48);
    radarGroup.add(feedTip);
    scene.add(radarGroup);

    // 5. Composite Lidar Telemetry Mast + Collar + Emissive Cyan Sensor Tip
    const lidarGroup = new THREE.Group();
    lidarGroup.position.set(-3.1, 0.44, -1.8);
    const towerFootGeo = new THREE.CylinderGeometry(0.45, 0.55, 0.28, 12);
    const towerFoot = new THREE.Mesh(towerFootGeo, darkAlloyMat);
    towerFoot.position.y = 0.14;
    lidarGroup.add(towerFoot);
    const towerGeo = new THREE.CylinderGeometry(0.16, 0.28, 4.6, 10);
    const tower = new THREE.Mesh(towerGeo, alloyMat);
    tower.position.y = 2.45;
    tower.castShadow = !isSoftwareGl;
    lidarGroup.add(tower);
    const collarGeo = new THREE.TorusGeometry(0.28, 0.05, 8, 16);
    const collar = new THREE.Mesh(collarGeo, darkAlloyMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 4.4;
    lidarGroup.add(collar);
    const beaconGeo = new THREE.SphereGeometry(0.24, 14, 12);
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = 4.95;
    lidarGroup.add(beacon);
    scene.add(lidarGroup);

    // 6. Composite Tilted Solar Telemetry Wings (mount plate, strut, frame rail, photovoltaic surface)
    const wingPositions: [number, number][] = [
      [3.3, 1.4],
      [3.3, -1.4],
    ];
    const strutGeo = new THREE.CylinderGeometry(0.1, 0.12, 1.0, 8);
    const frameGeo = new THREE.BoxGeometry(1.85, 0.07, 1.35);
    const cellGeo = new THREE.BoxGeometry(1.7, 0.04, 1.2);
    for (const [wx, wz] of wingPositions) {
      addContactShadow(wx, wz, 0.445, 0.7);
      const wingGroup = new THREE.Group();
      wingGroup.position.set(wx, 0.44, wz);
      const strut = new THREE.Mesh(strutGeo, darkAlloyMat);
      strut.position.y = 0.5;
      wingGroup.add(strut);
      const rail = new THREE.Mesh(frameGeo, alloyMat);
      rail.position.y = 1.0;
      rail.rotation.z = -0.35;
      wingGroup.add(rail);
      const panel = new THREE.Mesh(cellGeo, solarPanelMat);
      panel.position.set(0.01, 1.03, 0);
      panel.rotation.z = -0.35;
      panel.castShadow = !isSoftwareGl;
      wingGroup.add(panel);
      scene.add(wingGroup);
    }

    // 7. Composite Multi-Part Pines (trunk + lower bough + upper crown) via InstancedMesh + contact shadows
    const treeCount = 24;
    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.65, 7);
    const lowerConeGeo = new THREE.ConeGeometry(0.46, 0.95, 7);
    const upperConeGeo = new THREE.ConeGeometry(0.32, 0.85, 7);
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const lowerMesh = new THREE.InstancedMesh(lowerConeGeo, pineMat, treeCount);
    const upperMesh = new THREE.InstancedMesh(upperConeGeo, pineMat, treeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2 + 0.17;
      const rad = 7.4 + (i % 3) * 1.1;
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      const sc = 0.8 + (i % 4) * 0.16;

      addContactShadow(tx, tz, 0, 0.48 * sc);

      dummy.position.set(tx, 0.32 * sc, tz);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 0.88 * sc, tz);
      dummy.updateMatrix();
      lowerMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 1.4 * sc, tz);
      dummy.updateMatrix();
      upperMesh.setMatrixAt(i, dummy.matrix);
    }
    lowerMesh.castShadow = !isSoftwareGl;
    upperMesh.castShadow = !isSoftwareGl;
    scene.add(trunkMesh, lowerMesh, upperMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const afterDraw = (cb: () => void) => {
      const glCtx = renderer.getContext() as WebGL2RenderingContext;
      if (!glCtx || typeof glCtx.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      glCtx.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && glCtx.getSyncParameter(sync, glCtx.SYNC_STATUS);
        if (state === glCtx.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) glCtx.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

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

        if (controlsStateRef.current.resetRequested) {
          camera.position.set(13, 9.5, 14);
          controls.target.set(0, 1.5, 0);
          controlsStateRef.current.resetRequested = false;
        }

        const allowPassiveMotion =
          !isSoftwareGl &&
          !prefersReducedMotion &&
          !document.hidden &&
          controlsStateRef.current.radarSpin;

        if (controlsStateRef.current.radarSpin && !isSoftwareGl && !prefersReducedMotion) {
          radarGroup.rotation.y += 0.02;
        }
        const azRad = (controlsStateRef.current.sunAzimuth * Math.PI) / 180;
        keyLight.position.set(Math.cos(azRad) * 15, 14, Math.sin(azRad) * 15);
        beaconMat.emissiveIntensity = isSoftwareGl
          ? 1.75
          : 1.4 + Math.sin(nowMs * 0.004) * 0.7;

        controls.update();
        renderer.render(scene, camera);

        if (allowPassiveMotion) {
          renderDirty = true;
        }

        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;

    const onControlsChange = () => requestRender();
    const onVisibilityChange = () => {
      if (!document.hidden) requestRender();
    };
    controls.addEventListener('change', onControlsChange);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onResize = () => {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    requestRender();

    return () => {
      disposed = true;
      requestRenderRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('change', onControlsChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      pmrem.dispose();
      envTex.dispose();
      reliefTex.dispose();
      contactTex.dispose();
      [
        terrainGeo,
        padGeo,
        padTrimGeo,
        shadowGeo,
        baseSkirtGeo,
        coreGeo,
        gantryGeo,
        domeGeo,
        mastGeo,
        dishFrameGeo,
        feedArmGeo,
        feedTipGeo,
        towerFootGeo,
        towerGeo,
        collarGeo,
        beaconGeo,
        strutGeo,
        frameGeo,
        cellGeo,
        trunkGeo,
        lowerConeGeo,
        upperConeGeo,
      ].forEach((g) => g.dispose());
      [
        terrainMat,
        padMat,
        alloyMat,
        darkAlloyMat,
        domeMat,
        dishMat,
        beaconMat,
        solarPanelMat,
        trunkMat,
        pineMat,
        contactMat,
      ].forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [tab]);

  // Genie 4 WebRTC Live World Lifecycle & Keyboard Controls
  const stopGenieWorld = async () => {
    const sess = genieSessionRef.current;
    if (!sess) {
      setGenieStatus('idle');
      return;
    }
    setGenieStatus('stopping');
    genieSessionRef.current = null;
    try {
      await sess.complete();
    } catch {
      try {
        await sess.cancel();
      } catch {
        sess.detach?.();
      }
    } finally {
      setGenieStatus('idle');
    }
  };

  useEffect(() => {
    return () => {
      if (genieSessionRef.current) {
        genieSessionRef.current.complete().catch(() => {});
        genieSessionRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (genieStatus !== 'live') return;
    const held = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.repeat) return;
      const mapped = KEY_INPUT_MAP[e.key.toLowerCase()];
      const sess = genieSessionRef.current;
      if (!mapped || !sess) return;
      e.preventDefault();
      held.add(mapped);
      sess.send({ event_type: 'user_action', action: 'key_down', input: mapped }).catch(() => {});
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = KEY_INPUT_MAP[e.key.toLowerCase()];
      const sess = genieSessionRef.current;
      if (!mapped || !sess || !held.has(mapped)) return;
      held.delete(mapped);
      sess.send({ event_type: 'user_action', action: 'key_up', input: mapped }).catch(() => {});
    };
    const onBlur = () => {
      const sess = genieSessionRef.current;
      if (!sess) return;
      for (const input of held) {
        sess.send({ event_type: 'user_action', action: 'key_up', input }).catch(() => {});
      }
      held.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [genieStatus]);

  const handleSteerWorld = async () => {
    const sess = genieSessionRef.current;
    if (!sess || !steerPrompt.trim() || Date.now() < steerCooldownRef.current) return;
    steerCooldownRef.current = Date.now() + 2000;
    try {
      for (let i = 0; i < 10; i++) {
        if (!genieSessionRef.current) break;
        await sess.send(steerPrompt.trim());
        await new Promise((r) => setTimeout(r, 150));
      }
    } catch {
      // ignore transient steer errors
    }
  };

  const startGenieWorld = async () => {
    if (genieStatus !== 'idle') return;
    setGenieError(null);
    setGenieStatus('connecting');
    try {
      const data = await apiCallAiEndpoint<{ authToken: string; interactionId: string }>('/api/ai/genie/session', {
        method: 'POST',
      });

      const browserAi = new GoogleGenAI({
        apiKey: data.authToken,
        apiVersion: 'v1beta',
      });
      const session = (await browserAi.interactions.connect(data.interactionId, {
        transport: 'webrtc',
      })) as unknown as GenieSessionHandle;

      if (videoRef.current && session.transport?.setVideoElement) {
        session.transport.setVideoElement(videoRef.current);
      }

      genieSessionRef.current = session;

      (async () => {
        try {
          for await (const ev of session.receive()) {
            if (ev.event_type === 'error') {
              setGenieError(ev.error?.message || 'Genie 4 runtime session error.');
            } else if (ev.event_type === 'interaction.completed' || ev.event_type === 'interaction.canceled') {
              break;
            }
          }
        } catch (err) {
          setGenieError(err instanceof Error ? err.message : 'Genie 4 stream interrupted.');
        } finally {
          genieSessionRef.current = null;
          setGenieStatus('idle');
        }
      })();

      await session.send({
        event_type: 'world_setup',
        world_prompt: { text: worldPrompt },
        ...(worldSeedBase64
          ? { reference_image: { mime_type: 'image/jpeg', data: worldSeedBase64 } }
          : {}),
      });
      setGenieStatus('live');
    } catch (err) {
      setGenieError(err instanceof Error ? err.message : 'Unable to launch Genie 4 WebRTC world');
      setGenieStatus('idle');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="3D Diorama & Interactive Worlds"
        title={`3D Observatory Diorama, Genie Worlds & Orbital Sentinel — ${location.name}`}
        subtitle="Real-time procedural Three.js Telemetry Diorama, Genie 4 interactive WebRTC world simulation, and Orbital Aether Sentinel arcade defense"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border ag-hairline p-1 text-xs">
              <button
                type="button"
                onClick={() => setTab('diorama')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  tab === 'diorama' ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                3D Station Diorama
              </button>
              <button
                type="button"
                onClick={() => setTab('genie')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  tab === 'genie' ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                Genie 4 Playable World
              </button>
            </div>
            <button
              type="button"
              onClick={onLaunchSentinelGame}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Gamepad2 className="w-4 h-4" />
              Play Orbital Sentinel
            </button>
          </div>
        }
      />

      {tab === 'diorama' && (
        <Panel className="!p-0 overflow-hidden relative">
          <div ref={mountRef} className="w-full h-[480px] sm:h-[540px] bg-[#0b1322]" />

          <div className="absolute top-3 left-3 px-3 py-1.5 rounded-lg bg-slate-950/90 border border-cyan-500/35 text-[11px] font-mono text-cyan-300">
            {location.name} · 3D Atmospheric Telemetry Station
          </div>

          <div className="absolute inset-x-3 bottom-3 rounded-xl bg-slate-950/92 border border-slate-700/80 text-slate-100 px-3.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 font-semibold">
                <span>Observatory Controls</span>
                <button
                  type="button"
                  onClick={() => setDockOpen((v) => !v)}
                  aria-label={dockOpen ? 'Collapse 3D controls' : 'Expand 3D controls'}
                  className="p-1 rounded hover:bg-slate-800"
                >
                  {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>
              </div>
              {dockOpen && (
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={radarSpin}
                      onChange={(e) => setRadarSpin(e.target.checked)}
                    />
                    <span>Radar Sweep</span>
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <span>Solar Azimuth ({sunAzimuth}°)</span>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={sunAzimuth}
                      onChange={(e) => setSunAzimuth(Number(e.target.value))}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      controlsStateRef.current.resetRequested = true;
                      requestRenderRef.current?.();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 hover:border-cyan-500/60"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Orbit
                  </button>
                </div>
              )}
            </div>
          </div>
        </Panel>
      )}

      {tab === 'genie' && (
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Genie 4 Real-Time Interactive World (`models/genie-4`)</h3>
            <span className="text-xs font-mono text-cyan-600 dark:text-cyan-400">
              Requires billing-enabled API key · Ephemeral Token WebRTC (120s max)
            </span>
          </div>
          <textarea
            rows={2}
            value={worldPrompt}
            onChange={(e) => setWorldPrompt(e.target.value)}
            disabled={genieStatus !== 'idle'}
            aria-label="Genie 4 initial world prompt"
            className="w-full px-3.5 py-2 text-sm rounded-xl border ag-hairline ag-surface-1"
          />
          <div className="flex flex-wrap items-center gap-3">
            {genieStatus === 'idle' ? (
              <>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-xl border ag-hairline cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{worldSeedBase64 ? '16:9 Seed Frame Ready' : 'Optional Seed Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const b64 = await compressImageTo16x9JpegBase64(file);
                        setWorldSeedBase64(b64);
                      } catch {
                        setGenieError('Unable to process reference image.');
                      }
                    }}
                  />
                </label>
                {worldSeedBase64 && (
                  <button
                    type="button"
                    onClick={() => setWorldSeedBase64(null)}
                    className="text-xs text-slate-500 hover:text-rose-500 underline"
                  >
                    Clear Seed
                  </button>
                )}
                <button
                  type="button"
                  onClick={startGenieWorld}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white"
                >
                  <Play className="w-4 h-4" />
                  Initialize Genie 4 World
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={stopGenieWorld}
                disabled={genieStatus === 'stopping'}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl bg-rose-600 hover:bg-rose-700 text-white"
              >
                {genieStatus === 'connecting' || genieStatus === 'stopping' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Square className="w-4 h-4" />
                )}
                Stop World Session ({genieStatus})
              </button>
            )}
            {genieStatus === 'live' && (
              <div className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={steerPrompt}
                  onChange={(e) => setSteerPrompt(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border ag-hairline ag-surface-1"
                />
                <button
                  type="button"
                  onClick={handleSteerWorld}
                  className="px-3 py-1.5 text-xs rounded-lg border ag-hairline hover:border-cyan-500/50"
                >
                  Steer Environment
                </button>
              </div>
            )}
          </div>

          {genieError && <ErrorBanner title="Genie 4 World Notice" message={genieError} />}

          <div className="relative rounded-xl overflow-hidden border ag-hairline bg-slate-950 aspect-video max-h-[460px] w-full flex items-center justify-center">
            <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
            {genieStatus === 'idle' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-xs font-mono text-slate-400 p-6 text-center">
                <span>Press Initialize Genie 4 World to stream interactive WebRTC environment. Use WASD / Arrow keys when live.</span>
              </div>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
