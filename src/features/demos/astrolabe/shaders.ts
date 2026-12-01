import * as THREE from 'three'

export interface CoreShaderHandle {
  readonly material: THREE.ShaderMaterial
  update(elapsed: number, hotColor: number, coolColor: number): void
}

const CORE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;
  varying float vDisplacement;

  float plasmaWave(vec3 p, float t) {
    float n1 = sin(p.x * 5.2 + t * 1.4) * cos(p.y * 5.4 - t * 1.1);
    float n2 = sin(p.z * 6.0 + t * 1.7) * cos(p.x * 4.3 + t * 0.9);
    return (n1 + n2) * 0.5;
  }

  void main() {
    float wave = plasmaWave(position, uTime);
    vec3 displaced = position + normal * (wave * 0.022);
    vDisplacement = wave;
    vLocalPos = position;

    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    vViewPosition = -mvPosition.xyz;
    vNormal = normalize(normalMatrix * normal);

    gl_Position = projectionMatrix * mvPosition;
  }
`

const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uHotColor;
  uniform vec3 uCoolColor;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;
  varying float vDisplacement;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.4);

    float bands = sin(vLocalPos.y * 14.0 - uTime * 2.1 + vDisplacement * 4.0) * 0.5 + 0.5;
    float heat = clamp(0.45 + vDisplacement * 0.45 + bands * 0.25, 0.0, 1.0);

    vec3 baseColor = mix(uCoolColor, uHotColor, heat);
    vec3 finalColor = mix(baseColor, vec3(1.0, 0.97, 0.9), fresnel * 0.85);

    gl_FragColor = vec4(finalColor * (1.15 + fresnel * 0.6), 1.0);
  }
`

export function createCoreShaderMaterial(hotHex: number, coolHex: number): CoreShaderHandle {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHotColor: { value: new THREE.Color(hotHex) },
      uCoolColor: { value: new THREE.Color(coolHex) },
    },
    vertexShader: CORE_VERTEX_SHADER,
    fragmentShader: CORE_FRAGMENT_SHADER,
  })

  return {
    material,
    update(elapsed, hotColor, coolColor) {
      material.uniforms.uTime!.value = elapsed
      ;(material.uniforms.uHotColor!.value as THREE.Color).setHex(hotColor)
      ;(material.uniforms.uCoolColor!.value as THREE.Color).setHex(coolColor)
    },
  }
}

const XRAY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vec4 mvPosition = viewMatrix * worldPos;
    vViewPosition = -mvPosition.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPosition;
  }
`

const XRAY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vWorldPos;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float fresnel = pow(1.0 - abs(dot(normal, viewDir)), 1.9);

    float scan = sin(vWorldPos.y * 26.0 - uTime * 3.2) * 0.5 + 0.5;
    float pulse = smoothstep(0.55, 0.98, scan) * 0.35;
    float alpha = clamp(0.14 + fresnel * 0.82 + pulse * 0.25, 0.08, 0.94);

    gl_FragColor = vec4(uColor * (0.95 + fresnel * 0.7 + pulse), alpha);
  }
`

export interface XRayShaderHandle {
  readonly material: THREE.ShaderMaterial
  update(elapsed: number, accentHex: number): void
}

export function createXRayShaderMaterial(accentHex: number): XRayShaderHandle {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(accentHex) },
    },
    vertexShader: XRAY_VERTEX_SHADER,
    fragmentShader: XRAY_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })

  return {
    material,
    update(elapsed, nextAccentHex) {
      material.uniforms.uTime!.value = elapsed
      ;(material.uniforms.uColor!.value as THREE.Color).setHex(nextAccentHex)
    },
  }
}

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 0.55 + 0.45 * sin(uTime * 1.4 + aPhase);
    vAlpha = twinkle;
    gl_PointSize = aScale * uPixelRatio * (90.0 / max(-mvPosition.z, 1.0));
    gl_Position = projectionMatrix * mvPosition;
  }
`

const STAR_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float strength = pow(1.0 - dist * 2.0, 2.2);
    gl_FragColor = vec4(uColor, strength * vAlpha * 0.72);
  }
`

export function createStarfieldMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: {
        value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 2) : 1,
      },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: STAR_VERTEX_SHADER,
    fragmentShader: STAR_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}
