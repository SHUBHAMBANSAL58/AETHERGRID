import * as THREE from 'three';
import type { GlobeLayer } from './sceneDirector';

export interface TerminatorShadeSample {
  nightMask: number;
  twilightBand: number;
  dayFactor: number;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure TypeScript reference matching the PlanetSurfaceShader GLSL terminator calculation.
 */
export function computeTerminatorBlend(ndotl: number): TerminatorShadeSample {
  const clamped = Math.max(-1, Math.min(1, ndotl));
  const nightMask = smoothstep(0.16, -0.24, clamped);
  const twilightBand = Math.exp(-Math.pow(clamped * 4.2, 2));
  const dayFactor = smoothstep(-0.18, 0.48, clamped);
  return {
    nightMask: Number(nightMask.toFixed(4)),
    twilightBand: Number(twilightBand.toFixed(4)),
    dayFactor: Number(dayFactor.toFixed(4)),
  };
}

export function computeOceanSpecularGlint(
  ndotl: number,
  ndoth: number,
  roughnessFactor: number
): number {
  const oceanMask = 1 - smoothstep(0.32, 0.58, roughnessFactor);
  const daySun = smoothstep(-0.08, 0.35, ndotl);
  const spec = Math.pow(Math.max(0, Math.min(1, ndoth)), 42) * oceanMask * daySun;
  return Number(spec.toFixed(4));
}

export function resolvePlanetShaderUniformDefaults(layer: GlobeLayer) {
  return {
    uTwilightBoost: layer === 'night' ? 0.3 : 0.24,
    uTerminatorWarmth: layer === 'night' ? 0.42 : layer === 'weather' ? 0.34 : layer === 'aqi' ? 0.36 : 0.28,
    uHeatTintIntensity: layer === 'aqi' ? 0.16 : layer === 'weather' ? 0.12 : 0.0,
    emissiveIntensity: layer === 'night' ? 1.25 : 0.72,
  };
}

export interface TerminatorSolarAngleSummary {
  solarElevationCos: number;
  zone: 'daylight' | 'twilight_terminator' | 'nightside';
  twilightIntensity: number;
}

/**
 * Deterministic planetary lighting state classifier for any station coordinate vs UTC sun direction.
 */
export function computeTerminatorSolarAngleSummary(
  sunDir: { x: number; y: number; z: number },
  latDeg: number,
  lonDeg: number
): TerminatorSolarAngleSummary {
  const phi = (latDeg * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;
  const nx = -Math.cos(phi) * Math.cos(theta);
  const ny = Math.sin(phi);
  const nz = Math.cos(phi) * Math.sin(theta);
  const sLen = Math.hypot(sunDir.x, sunDir.y, sunDir.z) || 1;
  const ndotl = Math.max(-1, Math.min(1, (nx * sunDir.x + ny * sunDir.y + nz * sunDir.z) / sLen));
  const sample = computeTerminatorBlend(ndotl);
  const zone: TerminatorSolarAngleSummary['zone'] =
    ndotl > 0.12 ? 'daylight' : ndotl < -0.14 ? 'nightside' : 'twilight_terminator';
  return {
    solarElevationCos: Number(ndotl.toFixed(4)),
    zone,
    twilightIntensity: sample.twilightBand,
  };
}

export function createPlanetSurfaceMaterial({
  earthTex,
  roughnessTex,
  bumpTex,
  nightTex,
  sunDir,
  initialLayer,
}: {
  earthTex: THREE.Texture;
  roughnessTex: THREE.Texture;
  bumpTex: THREE.Texture;
  nightTex: THREE.Texture;
  sunDir: THREE.Vector3;
  initialLayer: GlobeLayer;
}) {
  const defaults = resolvePlanetShaderUniformDefaults(initialLayer);
  const uniforms = {
    uSunDir: { value: sunDir.clone().normalize() },
    uTwilightBoost: { value: defaults.uTwilightBoost },
    uTerminatorWarmth: { value: defaults.uTerminatorWarmth },
    uHeatTintIntensity: { value: defaults.uHeatTintIntensity },
  };

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: earthTex,
    roughnessMap: roughnessTex,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.16,
    bumpMap: bumpTex,
    bumpScale: 0.028,
    emissive: new THREE.Color(0xfbbf24),
    emissiveMap: nightTex,
    emissiveIntensity: defaults.emissiveIntensity,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uTwilightBoost = uniforms.uTwilightBoost;
    shader.uniforms.uTerminatorWarmth = uniforms.uTerminatorWarmth;
    shader.uniforms.uHeatTintIntensity = uniforms.uHeatTintIntensity;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vAgWorldNormal;\nvarying vec3 vAgWorldPos;'
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvAgWorldNormal = normalize(mat3(modelMatrix) * objectNormal);\nvAgWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uSunDir;
uniform float uTwilightBoost;
uniform float uTerminatorWarmth;
uniform float uHeatTintIntensity;
varying vec3 vAgWorldNormal;
varying vec3 vAgWorldPos;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 agN = normalize(vAgWorldNormal);
        vec3 agSunDirN = normalize(uSunDir);
        float agSunDot = dot(agN, agSunDirN);
        float agNightMask = smoothstep(0.16, -0.24, agSunDot);
        float agTwilightBand = exp(-pow(agSunDot * 4.2, 2.0));
        float agTerminatorBloom = exp(-pow((agSunDot - 0.04) * 6.0, 2.0));
        vec3 agViewDir = normalize(cameraPosition - vAgWorldPos);
        float agLimb = pow(clamp(1.0 - max(0.0, dot(agN, agViewDir)), 0.0, 1.0), 3.0);
        float agOceanMask = 1.0 - smoothstep(0.55, 0.78, roughnessFactor);
        vec3 agHalfVec = normalize(agSunDirN + agViewDir);
        float agDaySun = smoothstep(-0.08, 0.35, agSunDot);
        float agSpecular = pow(max(dot(agN, agHalfVec), 0.0), 88.0) * agOceanMask * agDaySun;
        totalEmissiveRadiance *= (0.14 + 0.86 * agNightMask);
        totalEmissiveRadiance += vec3(0.46, 0.19, 0.07) * agTwilightBand * uTwilightBoost;
        totalEmissiveRadiance += vec3(0.55, 0.24, 0.10) * agTerminatorBloom * agLimb * (uTerminatorWarmth + uTwilightBoost * 0.45);
        totalEmissiveRadiance += vec3(0.06, 0.25, 0.38) * agLimb * (0.16 + uHeatTintIntensity);
        totalEmissiveRadiance += vec3(0.08, 0.14, 0.22) * agSpecular;`
      )
      .replace(
        '#include <opaque_fragment>',
        `float agTerminatorShadow = mix(0.62, 1.0, smoothstep(-0.22, 0.18, dot(normalize(vAgWorldNormal), normalize(uSunDir))));
        outgoingLight *= agTerminatorShadow;
        #include <opaque_fragment>`
      );
  };

  material.customProgramCacheKey = () => 'aethergrid_planet_surface_v12000';

  return {
    material,
    sunUniform: uniforms.uSunDir,
    setLayerMode: (layer: GlobeLayer) => {
      const next = resolvePlanetShaderUniformDefaults(layer);
      uniforms.uTwilightBoost.value = next.uTwilightBoost;
      uniforms.uTerminatorWarmth.value = next.uTerminatorWarmth;
      uniforms.uHeatTintIntensity.value = next.uHeatTintIntensity;
      material.emissiveIntensity = next.emissiveIntensity;
    },
    setSunDirection: (dir: THREE.Vector3) => {
      uniforms.uSunDir.value.copy(dir).normalize();
    },
  };
}

