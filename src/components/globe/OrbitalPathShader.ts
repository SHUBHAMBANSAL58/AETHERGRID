import * as THREE from 'three';

export function resolveOrbitalPathDefaults() {
  return {
    pulseSpeed: 0.42,
    opacity: 0.72,
    pulseWidth: 0.16,
  };
}

export function buildProgressArcGeometry(points: THREE.Vector3[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const count = points.length;
  const progress = new Float32Array(count);
  const denom = Math.max(1, count - 1);
  for (let i = 0; i < count; i++) {
    progress[i] = i / denom;
  }
  geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));
  return geo;
}

export function createOrbitalArcMaterial() {
  const defaults = resolveOrbitalPathDefaults();
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulseSpeed: { value: defaults.pulseSpeed },
      uOpacity: { value: defaults.opacity },
      uColorBase: { value: new THREE.Color(0x0ea5e9) },
      uColorPulse: { value: new THREE.Color(0xfbbf24) },
    },
    vertexShader: `
      attribute float aProgress;
      varying float vProgress;
      void main() {
        vProgress = aProgress;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPulseSpeed;
      uniform float uOpacity;
      uniform vec3 uColorBase;
      uniform vec3 uColorPulse;
      varying float vProgress;
      void main() {
        float phase = fract(vProgress - uTime * uPulseSpeed);
        float packet = smoothstep(0.18, 0.0, phase) + smoothstep(0.84, 1.0, phase) * 0.45;
        float arcFade = sin(vProgress * 3.14159265);
        vec3 col = mix(uColorBase, uColorPulse, clamp(packet, 0.0, 1.0));
        float alpha = uOpacity * (0.28 + 0.55 * arcFade + 0.65 * packet);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
