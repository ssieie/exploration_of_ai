import * as THREE from 'three'
import type { TimeAtmosphereState } from './presets'

export interface SkyDomeHandle {
  readonly mesh: THREE.Mesh
  readonly material: THREE.ShaderMaterial
  update(elapsed: number, atmosphere: TimeAtmosphereState, cloudDensity: number): void
  dispose(): void
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uNightFactor;
  uniform float uCloudDensity;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // Vertical atmospheric gradient
    vec3 skyColor = y >= 0.0
      ? mix(uHorizonColor, uZenithColor, pow(clamp(y, 0.0, 1.0), 0.58))
      : mix(uHorizonColor, uGroundColor, pow(clamp(-y, 0.0, 1.0), 0.52));

    // Sun / Moon disc and atmospheric Mie halo
    vec3 sunDir = normalize(uSunDir);
    float sunDot = max(dot(dir, sunDir), 0.0);
    float halo = pow(sunDot, 10.0) * 0.36;
    float sunCore = smoothstep(0.9965, 0.9992, sunDot);
    vec3 celestialLight = uSunColor * (halo + sunCore * 1.4) * (1.0 - uNightFactor * 0.65);

    // Opposite moon glow during night
    vec3 moonDir = normalize(-sunDir * vec3(1.0, 0.85, 1.0));
    float moonDot = max(dot(dir, moonDir), 0.0);
    float moonDisc = smoothstep(0.997, 0.999, moonDot) * uNightFactor;
    float moonHalo = pow(moonDot, 18.0) * 0.25 * uNightFactor;
    skyColor += celestialLight + vec3(0.75, 0.88, 1.0) * (moonDisc * 0.95 + moonHalo);

    // Procedural drifting sky clouds above horizon
    if (y > 0.03 && uCloudDensity > 0.01) {
      vec2 cloudUv = dir.xz / (y + 0.22) * 1.15 + vec2(uTime * 0.014, uTime * 0.006);
      float n = fbm(cloudUv);
      float cloudMask = smoothstep(0.62 - uCloudDensity * 0.26, 0.82, n) * smoothstep(0.03, 0.24, y);
      vec3 cloudBright = mix(vec3(0.98, 0.97, 0.95), uSunColor, 0.35);
      vec3 cloudDark = mix(uHorizonColor * 0.85, vec3(0.14, 0.2, 0.32), uNightFactor);
      vec3 cloudColor = mix(cloudDark, cloudBright, 1.0 - uNightFactor * 0.78);
      skyColor = mix(skyColor, cloudColor, cloudMask * 0.62 * uCloudDensity);
    }

    // Crisp procedural stars at night
    if (uNightFactor > 0.05 && y > -0.15) {
      vec2 starUv = dir.xz / (abs(y) + 0.38);
      vec2 starGrid = floor(starUv * 78.0);
      vec2 cellFrac = fract(starUv * 78.0) - 0.5;
      float rnd = hash(starGrid);
      if (rnd > 0.968) {
        float starDot = smoothstep(0.32, 0.02, length(cellFrac));
        float twinkle = 0.58 + 0.42 * sin(uTime * 2.5 + rnd * 140.0);
        float horizonMask = smoothstep(-0.12, 0.18, y);
        skyColor += vec3(0.86, 0.94, 1.0) * starDot * twinkle * uNightFactor * horizonMask * 1.15;
      }
    }

    gl_FragColor = vec4(skyColor, 1.0);
  }
`

export function createSkyDome(): SkyDomeHandle {
  const geometry = new THREE.SphereGeometry(52, 40, 28)
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uZenithColor: { value: new THREE.Color(0x3b7fb8) },
      uHorizonColor: { value: new THREE.Color(0xcbe3ea) },
      uGroundColor: { value: new THREE.Color(0xa8c2be) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
      uSunColor: { value: new THREE.Color(0xfff5e0) },
      uNightFactor: { value: 0 },
      uCloudDensity: { value: 0.65 },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'AtmosphericSkyDome'
  mesh.frustumCulled = false

  return {
    mesh,
    material,
    update(elapsed, atmosphere, cloudDensity) {
      const u = material.uniforms
      if (u.uTime) u.uTime.value = elapsed
      if (u.uZenithColor) (u.uZenithColor.value as THREE.Color).setHex(atmosphere.skyZenithHex)
      if (u.uHorizonColor) (u.uHorizonColor.value as THREE.Color).setHex(atmosphere.skyHorizonHex)
      if (u.uGroundColor) (u.uGroundColor.value as THREE.Color).setHex(atmosphere.skyGroundHex)
      if (u.uSunDir) {
        ;(u.uSunDir.value as THREE.Vector3).set(
          atmosphere.sunDirection[0],
          atmosphere.sunDirection[1],
          atmosphere.sunDirection[2],
        )
      }
      if (u.uSunColor) (u.uSunColor.value as THREE.Color).setHex(atmosphere.sunColorHex)
      if (u.uNightFactor) u.uNightFactor.value = atmosphere.nightFactor
      if (u.uCloudDensity) u.uCloudDensity.value = cloudDensity
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export interface LivingWaterHandle {
  readonly material: THREE.ShaderMaterial
  triggerRipple(worldX: number, worldZ: number, nowSec: number): void
  update(
    elapsed: number,
    windStrength: number,
    shallowHex: number,
    deepHex: number,
    atmosphere: TimeAtmosphereState,
  ): void
}

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWind;
  uniform vec2 uRippleCenter;
  uniform float uRippleAge;
  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying float vRippleRing;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float w1 = sin(worldPos.x * 3.8 + uTime * (1.8 + uWind * 0.9)) * cos(worldPos.z * 3.4 - uTime * 1.4);
    float w2 = sin((worldPos.x + worldPos.z) * 5.2 - uTime * 2.3) * 0.5;
    float wave = (w1 + w2) * (0.014 + uWind * 0.009);

    // Interactive expanding click ripple
    float dist = length(worldPos.xz - uRippleCenter);
    float ringFront = uRippleAge * 2.4;
    float rippleEnv = exp(-uRippleAge * 1.35) * exp(-abs(dist - ringFront) * 4.8) * step(0.001, uRippleAge);
    float rippleWave = sin((dist - ringFront) * 18.0) * rippleEnv * 0.055;

    worldPos.y += wave + rippleWave;
    vWorldPos = worldPos.xyz;
    vWaveHeight = wave;
    vRippleRing = rippleEnv;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyHorizon;
  uniform float uNightFactor;
  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying float vRippleRing;

  void main() {
    // Radial basin depth approximation + animated caustic glints
    float distFromBasin = length(vWorldPos.xz - vec2(0.42, 0.58));
    float depthFactor = clamp(1.0 - distFromBasin / 2.2, 0.0, 1.0);

    float causticA = sin(vWorldPos.x * 9.0 + uTime * 2.1 + sin(vWorldPos.z * 6.5 - uTime));
    float causticB = cos(vWorldPos.z * 8.5 - uTime * 1.7 + cos(vWorldPos.x * 5.5 + uTime * 1.2));
    float caustic = smoothstep(0.45, 0.98, (causticA * causticB) * 0.5 + 0.5);

    vec3 waterBase = mix(uShallowColor, uDeepColor, depthFactor * 0.78);
    waterBase *= mix(1.0, 0.42, uNightFactor);

    // Pseudo-normal from analytic wave derivatives for Fresnel + sun glints
    vec3 normal = normalize(vec3(
      cos(vWorldPos.x * 4.2 + uTime * 2.1) * 0.14,
      1.0,
      sin(vWorldPos.z * 3.9 - uTime * 1.7) * 0.14
    ));
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);

    vec3 sunDir = normalize(uSunDir);
    vec3 halfVec = normalize(sunDir + viewDir);
    float spec = pow(max(dot(normal, halfVec), 0.0), 54.0) * (1.0 - uNightFactor * 0.6);

    // Subtle shoreline foam & click ripple ring highlight
    float shoreFoam = smoothstep(1.38, 1.88, distFromBasin) * 0.28;
    float rippleFoam = vRippleRing * 0.65;

    vec3 color = mix(waterBase, uSkyHorizon, fresnel * 0.52);
    color += vec3(0.75, 0.95, 0.92) * caustic * 0.14 * (1.0 - uNightFactor * 0.55);
    color += uSunColor * spec * 0.9;
    color = mix(color, vec3(0.95, 0.99, 1.0), clamp(shoreFoam + rippleFoam, 0.0, 0.78));

    gl_FragColor = vec4(color, 0.87);
  }
`

export function createLivingWaterMaterial(shallowHex: number, deepHex: number): LivingWaterHandle {
  let rippleStartSec = -99

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: 0.9 },
      uRippleCenter: { value: new THREE.Vector2(0.42, 0.58) },
      uRippleAge: { value: 0 },
      uShallowColor: { value: new THREE.Color(shallowHex) },
      uDeepColor: { value: new THREE.Color(deepHex) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
      uSunColor: { value: new THREE.Color(0xfff5e0) },
      uSkyHorizon: { value: new THREE.Color(0xcbe3ea) },
      uNightFactor: { value: 0 },
    },
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

  return {
    material,
    triggerRipple(worldX, worldZ, nowSec) {
      rippleStartSec = nowSec
      const uCenter = material.uniforms.uRippleCenter
      if (uCenter) {
        ;(uCenter.value as THREE.Vector2).set(worldX, worldZ)
      }
    },
    update(elapsed, windStrength, nextShallowHex, nextDeepHex, atmosphere) {
      const u = material.uniforms
      if (u.uTime) u.uTime.value = elapsed
      if (u.uWind) u.uWind.value = windStrength
      if (u.uRippleAge) {
        const age = rippleStartSec > -50 ? Math.max(0, elapsed - rippleStartSec) : 0
        u.uRippleAge.value = age < 5.5 ? age : 0
      }
      if (u.uShallowColor) (u.uShallowColor.value as THREE.Color).setHex(nextShallowHex)
      if (u.uDeepColor) (u.uDeepColor.value as THREE.Color).setHex(nextDeepHex)
      if (u.uSunDir) {
        ;(u.uSunDir.value as THREE.Vector3).set(
          atmosphere.sunDirection[0],
          atmosphere.sunDirection[1],
          atmosphere.sunDirection[2],
        )
      }
      if (u.uSunColor) (u.uSunColor.value as THREE.Color).setHex(atmosphere.sunColorHex)
      if (u.uSkyHorizon) (u.uSkyHorizon.value as THREE.Color).setHex(atmosphere.skyHorizonHex)
      if (u.uNightFactor) u.uNightFactor.value = atmosphere.nightFactor
    },
  }
}

export interface WaterfallShaderHandle {
  readonly material: THREE.ShaderMaterial
  update(elapsed: number, windStrength: number, shallowHex: number, nightFactor: number): void
}

const WATERFALL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWind;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    // Gentle breeze flutter toward the bottom of the cascade
    float flutter = sin(uv.y * 12.0 - uTime * 7.5) * 0.035 * uv.y * (0.6 + uWind * 0.5);
    pos.x += flutter;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`

const WATERFALL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uWaterColor;
  uniform float uNightFactor;
  varying vec2 vUv;

  void main() {
    float flow = vUv.y * 4.5 - uTime * 2.8;
    float streakA = sin(vUv.x * 26.0 + sin(flow * 2.0) * 1.4) * 0.5 + 0.5;
    float streakB = sin(vUv.x * 42.0 - flow * 3.1) * 0.5 + 0.5;
    float foam = smoothstep(0.55, 0.92, streakA * 0.65 + streakB * 0.45);

    // Extra white foam at crest and dissipating mist fade at tail
    float crestFoam = smoothstep(0.18, 0.0, vUv.y);
    float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    float tailFade = smoothstep(1.0, 0.68, vUv.y);

    vec3 baseCol = mix(uWaterColor, uWaterColor * 0.45, uNightFactor);
    vec3 foamCol = mix(vec3(0.96, 0.99, 1.0), vec3(0.68, 0.85, 0.92), uNightFactor);
    vec3 color = mix(baseCol, foamCol, clamp(foam * 0.72 + crestFoam * 0.8, 0.0, 1.0));

    float alpha = (0.62 + foam * 0.34 + crestFoam * 0.25) * edgeFade * tailFade;
    gl_FragColor = vec4(color, alpha);
  }
`

export function createWaterfallShaderMaterial(shallowHex: number): WaterfallShaderHandle {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: 0.9 },
      uWaterColor: { value: new THREE.Color(shallowHex) },
      uNightFactor: { value: 0 },
    },
    vertexShader: WATERFALL_VERTEX_SHADER,
    fragmentShader: WATERFALL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

  return {
    material,
    update(elapsed, windStrength, nextShallowHex, nightFactor) {
      const u = material.uniforms
      if (u.uTime) u.uTime.value = elapsed
      if (u.uWind) u.uWind.value = windStrength
      if (u.uWaterColor) (u.uWaterColor.value as THREE.Color).setHex(nextShallowHex)
      if (u.uNightFactor) u.uNightFactor.value = nightFactor
    },
  }
}

export interface FireflyShaderHandle {
  readonly material: THREE.ShaderMaterial
  update(elapsed: number, visibility: number): void
}

const FIREFLY_VERTEX_SHADER = /* glsl */ `
  attribute float aPhase;
  attribute float aRadius;
  attribute float aSpeed;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vGlow;

  void main() {
    vec3 pos = position;
    float t = uTime * aSpeed + aPhase;
    pos.x += sin(t * 1.1) * aRadius;
    pos.y += sin(t * 1.6 + 1.3) * 0.28;
    pos.z += cos(t * 0.95) * aRadius;

    vGlow = 0.45 + 0.55 * sin(uTime * 3.1 + aPhase * 2.0);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = (6.0 + vGlow * 6.5) * uPixelRatio * (10.0 / max(-mvPos.z, 1.0));
    gl_Position = projectionMatrix * mvPos;
  }
`

const FIREFLY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uVisibility;
  varying float vGlow;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float core = pow(1.0 - d * 2.0, 2.4);
    vec3 col = mix(vec3(0.68, 0.98, 0.56), vec3(1.0, 0.88, 0.48), vGlow);
    gl_FragColor = vec4(col * 1.4, core * vGlow * uVisibility);
  }
`

export function createFireflyShaderMaterial(): FireflyShaderHandle {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: {
        value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 2) : 1,
      },
      uVisibility: { value: 0.15 },
    },
    vertexShader: FIREFLY_VERTEX_SHADER,
    fragmentShader: FIREFLY_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  return {
    material,
    update(elapsed, visibility) {
      if (material.uniforms.uTime) material.uniforms.uTime.value = elapsed
      if (material.uniforms.uVisibility) material.uniforms.uVisibility.value = visibility
    },
  }
}

export interface MistShaderHandle {
  readonly material: THREE.ShaderMaterial
  update(elapsed: number, tintHex: number, opacityScale: number): void
}

const MIST_VERTEX_SHADER = /* glsl */ `
  attribute float aPhase;
  attribute float aScale;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    float life = fract(aPhase + uTime * 0.24);
    vec3 pos = position;
    pos.y += (0.5 - life) * 1.2;
    pos.x += sin(life * 5.0 + aPhase * 6.28) * 0.45 * life;
    pos.z += cos(life * 4.0 + aPhase * 6.28) * 0.45 * life;

    vAlpha = sin(life * 3.14159) * 0.42;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aScale * (0.7 + life * 1.1) * uPixelRatio * (46.0 / max(-mvPos.z, 1.0));
    gl_Position = projectionMatrix * mvPos;
  }
`

const MIST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTint;
  uniform float uOpacityScale;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(uTint, soft * vAlpha * uOpacityScale);
  }
`

export function createMistShaderMaterial(): MistShaderHandle {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: {
        value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 2) : 1,
      },
      uTint: { value: new THREE.Color(0xeef7f7) },
      uOpacityScale: { value: 1 },
    },
    vertexShader: MIST_VERTEX_SHADER,
    fragmentShader: MIST_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  })

  return {
    material,
    update(elapsed, tintHex, opacityScale) {
      if (material.uniforms.uTime) material.uniforms.uTime.value = elapsed
      if (material.uniforms.uTint) (material.uniforms.uTint.value as THREE.Color).setHex(tintHex)
      if (material.uniforms.uOpacityScale) material.uniforms.uOpacityScale.value = opacityScale
    },
  }
}
