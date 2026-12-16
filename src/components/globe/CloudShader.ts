import * as THREE from 'three';

export function resolveCloudShaderDefaults() {
  return {
    opacity: 0.66,
    twilightScatter: 0.28,
    driftSpeed: 0.014,
  };
}

export function createCloudShell(earthRadius: number, cloudTex: THREE.Texture) {
  const defaults = resolveCloudShaderDefaults();
  const geometry = new THREE.SphereGeometry(earthRadius * 1.012, 40, 28);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uCloudMap: { value: cloudTex },
      uSunDir: { value: new THREE.Vector3(0.7, 0.4, 0.55).normalize() },
      uTime: { value: 0 },
      uOpacity: { value: defaults.opacity },
      uTwilightScatter: { value: defaults.twilightScatter },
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
      uniform sampler2D uCloudMap;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uTwilightScatter;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      void main() {
        vec2 shiftedUv = vec2(fract(vUv.x + uTime * 0.0045), vUv.y);
        vec4 sampleCol = texture2D(uCloudMap, shiftedUv);
        float density = clamp(max(sampleCol.r, sampleCol.a) * 1.12, 0.0, 1.0);
        if (density < 0.03) discard;
        float ndotl = dot(normalize(vWorldNormal), normalize(uSunDir));
        float dayTerm = smoothstep(-0.22, 0.65, ndotl);
        float twilight = exp(-pow(ndotl * 3.8, 2.0));
        vec3 dayColor = vec3(0.92, 0.97, 1.0);
        vec3 nightColor = vec3(0.14, 0.22, 0.34);
        vec3 twilightColor = vec3(0.96, 0.72, 0.52);
        vec3 finalCol = mix(nightColor, dayColor, dayTerm);
        finalCol = mix(finalCol, twilightColor, twilight * uTwilightScatter);
        float alpha = density * uOpacity * (0.28 + 0.72 * dayTerm + 0.14 * twilight);
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1;

  return {
    mesh,
    setTime: (tSec: number) => {
      material.uniforms.uTime.value = tSec;
    },
    setSunDirection: (dir: THREE.Vector3) => {
      material.uniforms.uSunDir.value.copy(dir).normalize();
    },
    setOpacity: (opacity: number) => {
      material.uniforms.uOpacity.value = Math.max(0.1, Math.min(1, opacity));
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
