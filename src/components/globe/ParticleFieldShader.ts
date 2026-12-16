import * as THREE from 'three';

export type ParticleFieldKind = 'wind' | 'particulate' | 'pulse';

export interface ParticleFieldUniformConfig {
  colorHex: number;
  pointSize: number;
  opacity: number;
  softness: number;
}

export function resolveParticleFieldUniformConfig(
  kind: ParticleFieldKind,
  pm25?: number | null
): ParticleFieldUniformConfig {
  if (kind === 'pulse') {
    return {
      colorHex: 0xfbbf24,
      pointSize: 0.068,
      opacity: 0.95,
      softness: 0.22,
    };
  }
  if (kind === 'wind') {
    return {
      colorHex: 0x67e8f9,
      pointSize: 0.042,
      opacity: 0.72,
      softness: 0.26,
    };
  }

  const pmLevel = pm25 !== null && pm25 !== undefined && Number.isFinite(pm25) ? pm25 : 28;
  const severity = Math.max(0.25, Math.min(1, pmLevel / 110));
  const colorHex = pmLevel >= 55 ? 0xfb7185 : pmLevel >= 25 ? 0xf59e0b : 0xfbbf24;
  return {
    colorHex,
    pointSize: 0.05,
    opacity: Number((0.46 + severity * 0.48).toFixed(3)),
    softness: 0.2,
  };
}

export function createParticleFieldMaterial(
  kind: ParticleFieldKind,
  pm25?: number | null
) {
  const cfg = resolveParticleFieldUniformConfig(kind, pm25);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(cfg.colorHex) },
      uSize: { value: cfg.pointSize },
      uOpacity: { value: cfg.opacity },
      uSoftness: { value: cfg.softness },
      uTime: { value: 0.0 },
      uScale: { value: 185.0 },
    },
    vertexShader: `
      uniform float uSize;
      uniform float uScale;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float dist = max(0.85, -mvPosition.z);
        gl_PointSize = clamp(uSize * (uScale / dist), 2.5, 16.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uSoftness;
      uniform float uTime;
      void main() {
        vec2 coord = gl_PointCoord - vec2(0.5);
        float r = length(coord);
        if (r > 0.5) discard;
        float core = smoothstep(0.5, uSoftness, r);
        float halo = smoothstep(0.5, 0.06, r) * 0.45;
        float shimmer = 0.92 + 0.08 * sin(uTime * 2.4);
        float alpha = clamp((core + halo) * uOpacity * shimmer, 0.0, 1.0);
        gl_FragColor = vec4(uColor * (0.95 + core * 0.25), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: kind === 'pulse' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });

  return {
    material,
    setTime: (tSec: number) => {
      material.uniforms.uTime.value = tSec;
    },
    setPm25: (nextPm25?: number | null) => {
      const next = resolveParticleFieldUniformConfig('particulate', nextPm25);
      material.uniforms.uColor.value.setHex(next.colorHex);
      material.uniforms.uOpacity.value = next.opacity;
    },
    dispose: () => {
      material.dispose();
    },
  };
}
