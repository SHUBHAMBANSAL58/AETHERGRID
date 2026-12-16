import * as THREE from 'three';

export function createAtmosphereShaders(earthRadius: number) {
  // 1. Outer Rayleigh + Twilight Mie Scattering Limb (BackSide additive glow)
  const outerGeo = new THREE.SphereGeometry(earthRadius * 1.115, 48, 34);
  const outerMat = new THREE.ShaderMaterial({
    uniforms: {
      uColorInner: { value: new THREE.Color(0x38bdf8) },
      uColorOuter: { value: new THREE.Color(0x14b8a6) },
      uTwilightColor: { value: new THREE.Color(0xf59e0b) },
      uSunDir: { value: new THREE.Vector3(0.7, 0.4, 0.55).normalize() },
      uIntensity: { value: 0.84 },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorInner;
      uniform vec3 uColorOuter;
      uniform vec3 uTwilightColor;
      uniform vec3 uSunDir;
      uniform float uIntensity;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float rim = clamp(0.69 - dot(-vWorldNormal, viewDir), 0.0, 1.0);
        float fresnel = pow(rim, 2.75);
        float ndotl = dot(vWorldNormal, uSunDir);
        float sunTerm = smoothstep(-0.35, 0.85, ndotl);
        float twilightBand = exp(-pow(ndotl * 3.4, 2.0));
        vec3 col = mix(uColorOuter, uColorInner, sunTerm * 0.72 + 0.28);
        col = mix(col, uTwilightColor, twilightBand * 0.34);
        float alpha = fresnel * (0.32 + 0.68 * sunTerm + 0.14 * twilightBand) * uIntensity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });

  // 2. Inner Surface Grazing Fresnel Rim
  const innerGeo = new THREE.SphereGeometry(earthRadius * 1.018, 48, 34);
  const innerMat = new THREE.ShaderMaterial({
    uniforms: {
      uRimColor: { value: new THREE.Color(0x22d3ee) },
      uTwilightColor: { value: new THREE.Color(0xfb923c) },
      uSunDir: { value: new THREE.Vector3(0.7, 0.4, 0.55).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uRimColor;
      uniform vec3 uTwilightColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float rim = pow(clamp(1.0 - max(0.0, dot(vWorldNormal, viewDir)), 0.0, 1.0), 3.3);
        float ndotl = dot(vWorldNormal, uSunDir);
        float sunTerm = smoothstep(-0.22, 0.9, ndotl);
        float twilightBand = exp(-pow(ndotl * 3.8, 2.0));
        vec3 col = mix(uRimColor, uTwilightColor, twilightBand * 0.32);
        gl_FragColor = vec4(col, rim * (0.12 + 0.24 * sunTerm + 0.08 * twilightBand));
      }
    `,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });

  // 3. Polar Aurora Borealis / Australis Oval Curtains (60°–78° N/S)
  const auroraGeo = new THREE.SphereGeometry(earthRadius * 1.028, 48, 32);
  const auroraMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.7, 0.4, 0.55).normalize() },
      uColorA: { value: new THREE.Color(0x2dd4bf) },
      uColorB: { value: new THREE.Color(0x818cf8) },
    },
    vertexShader: `
      varying vec3 vLocalDir;
      varying vec3 vWorldNormal;
      void main() {
        vLocalDir = normalize(position);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vLocalDir;
      varying vec3 vWorldNormal;
      void main() {
        float absLat = abs(vLocalDir.y);
        // Aurora oval concentrated around ~64° to 76° latitude (sin(lat) ~ 0.87..0.97)
        float band = exp(-pow((absLat - 0.915) * 20.0, 2.0));
        if (band < 0.015) discard;
        float lon = atan(vLocalDir.z, vLocalDir.x);
        float waveA = 0.5 + 0.5 * sin(lon * 7.0 + uTime * 0.85 + sin(lon * 3.0 - uTime * 0.4));
        float waveB = 0.5 + 0.5 * cos(lon * 11.0 - uTime * 1.1);
        float curtain = pow(waveA * 0.65 + waveB * 0.35, 1.5);
        // Brighter along the nightside / twilight polar oval
        float nightMask = smoothstep(0.35, -0.35, dot(vWorldNormal, uSunDir));
        vec3 col = mix(uColorA, uColorB, waveB * 0.6);
        float alpha = band * curtain * (0.42 + 0.56 * nightMask);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });

  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);

  return {
    outerMesh,
    innerMesh,
    auroraMesh,
    setTime: (tSec: number) => {
      auroraMat.uniforms.uTime.value = tSec;
    },
    setIntensity: (intensity: number) => {
      outerMat.uniforms.uIntensity.value = Math.max(0.25, Math.min(1.35, intensity));
    },
    setSunDirection: (dir: THREE.Vector3) => {
      outerMat.uniforms.uSunDir.value.copy(dir).normalize();
      innerMat.uniforms.uSunDir.value.copy(dir).normalize();
      auroraMat.uniforms.uSunDir.value.copy(dir).normalize();
    },
    setModeColors: (mode: 'terrain' | 'weather' | 'aqi' | 'night') => {
      if (mode === 'aqi') {
        outerMat.uniforms.uColorInner.value.setHex(0xf59e0b);
        outerMat.uniforms.uColorOuter.value.setHex(0x14b8a6);
        innerMat.uniforms.uRimColor.value.setHex(0xfbbf24);
      } else if (mode === 'night') {
        outerMat.uniforms.uColorInner.value.setHex(0x3b82f6);
        outerMat.uniforms.uColorOuter.value.setHex(0x6366f1);
        innerMat.uniforms.uRimColor.value.setHex(0x60a5fa);
      } else {
        outerMat.uniforms.uColorInner.value.setHex(0x38bdf8);
        outerMat.uniforms.uColorOuter.value.setHex(0x14b8a6);
        innerMat.uniforms.uRimColor.value.setHex(0x22d3ee);
      }
    },
    dispose: () => {
      outerGeo.dispose();
      outerMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      auroraGeo.dispose();
      auroraMat.dispose();
    },
  };
}
