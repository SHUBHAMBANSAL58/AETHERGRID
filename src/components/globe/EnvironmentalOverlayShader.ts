import * as THREE from 'three';

export type EnvironmentalOverlayKind = 'thermal' | 'smoke' | 'ozone';

export interface EnvironmentalOverlayDefaults {
  opacity: number;
  nightBoost: number;
  twilightScatter: number;
  pulseRate: number;
  polygonOffsetFactor: number;
}

export function resolveEnvironmentalOverlayDefaults(
  kind: EnvironmentalOverlayKind
): EnvironmentalOverlayDefaults {
  switch (kind) {
    case 'thermal':
      return {
        opacity: 0.94,
        nightBoost: 1.18,
        twilightScatter: 0.18,
        pulseRate: 1.9,
        polygonOffsetFactor: -1,
      };
    case 'smoke':
      return {
        opacity: 0.88,
        nightBoost: 0.45,
        twilightScatter: 0.42,
        pulseRate: 0.55,
        polygonOffsetFactor: -2,
      };
    case 'ozone':
      return {
        opacity: 0.78,
        nightBoost: 0.68,
        twilightScatter: 0.25,
        pulseRate: 0.75,
        polygonOffsetFactor: -3,
      };
  }
}

export function createEnvironmentalOverlayMaterial(
  kind: EnvironmentalOverlayKind,
  texture: THREE.Texture
) {
  const defaults = resolveEnvironmentalOverlayDefaults(kind);
  const modeCode = kind === 'thermal' ? 0.0 : kind === 'smoke' ? 1.0 : 2.0;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uSunDir: { value: new THREE.Vector3(0.7, 0.4, 0.55).normalize() },
      uTime: { value: 0.0 },
      uOpacity: { value: defaults.opacity },
      uNightBoost: { value: defaults.nightBoost },
      uTwilightScatter: { value: defaults.twilightScatter },
      uPulseRate: { value: defaults.pulseRate },
      uMode: { value: modeCode },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uNightBoost;
      uniform float uTwilightScatter;
      uniform float uPulseRate;
      uniform float uMode;
      varying vec2 vUv;
      varying vec3 vWorldNormal;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.02) discard;

        float ndotl = dot(normalize(vWorldNormal), normalize(uSunDir));
        float dayTerm = smoothstep(-0.22, 0.58, ndotl);
        float twilight = exp(-pow(ndotl * 3.6, 2.0));
        float pulse = 0.92 + 0.08 * sin(uTime * uPulseRate + vUv.x * 12.566);

        vec3 col = tex.rgb;
        float alphaScale = 1.0;

        if (uMode < 0.5) {
          // Infrared thermal hotspots glow crisply in twilight & nightside
          float nightFactor = mix(uNightBoost, 0.86, dayTerm);
          col = tex.rgb * nightFactor * pulse + vec3(0.18, 0.05, 0.0) * twilight * uTwilightScatter;
          alphaScale = mix(1.0, 0.88, dayTerm);
        } else if (uMode < 1.5) {
          // Wildfire smoke plumes catch forward Mie twilight scatter
          vec3 ambient = mix(tex.rgb * uNightBoost, tex.rgb, dayTerm);
          vec3 scatterCol = vec3(0.96, 0.62, 0.34) * twilight * uTwilightScatter;
          col = ambient + scatterCol * tex.a;
          alphaScale = mix(0.62, 1.0, dayTerm) + twilight * 0.14;
        } else {
          // Stratospheric ozone & AOD UV band with subtle atmospheric breathing
          col = mix(tex.rgb * 0.72, tex.rgb * 1.06, 0.35 + 0.65 * dayTerm) * pulse;
          alphaScale = 0.84 + 0.16 * dayTerm;
        }

        gl_FragColor = vec4(col, clamp(tex.a * uOpacity * alphaScale, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: defaults.polygonOffsetFactor,
  });

  return {
    material,
    setSunDirection: (dir: THREE.Vector3) => {
      material.uniforms.uSunDir.value.copy(dir).normalize();
    },
    setTime: (tSec: number) => {
      material.uniforms.uTime.value = tSec;
    },
    setOpacity: (opacity: number) => {
      material.uniforms.uOpacity.value = Math.max(0.05, Math.min(1, opacity));
    },
    dispose: () => {
      material.dispose();
    },
  };
}
