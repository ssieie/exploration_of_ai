import * as THREE from 'three'
import type { CoastalLighting } from './presets'

export interface CoastalOceanHandle {
  readonly material: THREE.ShaderMaterial
  update(elapsed: number, scrollX: number, waveIntensity: number, lighting: CoastalLighting): void
}

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScrollX;
  uniform float uWaveIntensity;
  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying float vShoreDist;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    // Shoreline sits near z = -3.4; ocean extends toward -Z
    float shoreDist = max(0.0, -3.4 - worldPos.z);
    vShoreDist = shoreDist;

    float sx = worldPos.x + uScrollX;
    float swell1 = sin(worldPos.z * 0.72 + uTime * 2.0 + sin(sx * 0.28) * 1.1);
    float swell2 = cos(sx * 0.55 - worldPos.z * 0.48 + uTime * 1.55) * 0.5;
    float shoreDamp = smoothstep(0.0, 2.4, shoreDist);
    float h = (swell1 + swell2) * 0.14 * uWaveIntensity * (0.35 + 0.65 * shoreDamp);

    worldPos.y += h;
    vWorldPos = worldPos.xyz;
    vWaveHeight = h;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uScrollX;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uHorizonColor;
  uniform float uNightFactor;
  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying float vShoreDist;

  void main() {
    float depthT = smoothstep(0.0, 14.0, vShoreDist);
    vec3 waterColor = mix(uShallowColor, uDeepColor, depthT);

    float sx = vWorldPos.x + uScrollX;

    // Animated layered surf foam washing toward the beach
    float wavePhase = vShoreDist * 1.65 - uTime * 2.1 + sin(sx * 0.45) * 0.85;
    float surfBand = smoothstep(0.68, 0.94, sin(wavePhase)) * smoothstep(5.5, 0.2, vShoreDist);
    float lipFoam = smoothstep(1.35, 0.0, vShoreDist + sin(sx * 0.7 + uTime * 1.6) * 0.32);
    float foamMask = clamp(lipFoam * 0.88 + surfBand * 0.62, 0.0, 0.95);

    // Subtle analytic surface normal for ocean sun glitter & sky reflection
    vec3 normal = normalize(vec3(
      cos(sx * 0.8 + uTime * 1.8) * 0.12,
      1.0,
      cos(vWorldPos.z * 0.95 + uTime * 2.1) * 0.16
    ));
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.2);

    vec3 sunDir = normalize(uSunDir);
    vec3 halfVec = normalize(sunDir + viewDir);
    float sunGlint = pow(max(dot(normal, halfVec), 0.0), 85.0) * (1.0 - uNightFactor * 0.4);
    float broadSparkle = pow(max(dot(normal, halfVec), 0.0), 16.0) * 0.28;

    vec3 col = mix(waterColor, uHorizonColor, fresnel * 0.56);
    col += uSunColor * (sunGlint * 1.4 + broadSparkle);
    vec3 foamColor = mix(vec3(0.97, 0.99, 1.0), vec3(0.68, 0.78, 0.9), uNightFactor);
    col = mix(col, foamColor, foamMask);

    // Distance atmospheric blend into horizon
    float dist = length(vWorldPos.xz - cameraPosition.xz);
    float fogFactor = smoothstep(22.0, 56.0, dist);
    col = mix(col, uHorizonColor, fogFactor);

    gl_FragColor = vec4(col, 0.95);
  }
`

export function createCoastalOceanMaterial(
  shallowHex: number,
  deepHex: number,
): CoastalOceanHandle {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScrollX: { value: 0 },
      uWaveIntensity: { value: 1 },
      uShallowColor: { value: new THREE.Color(shallowHex) },
      uDeepColor: { value: new THREE.Color(deepHex) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, -0.8).normalize() },
      uSunColor: { value: new THREE.Color(0xfff6e5) },
      uHorizonColor: { value: new THREE.Color(0xbfe6f0) },
      uNightFactor: { value: 0 },
    },
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
    transparent: true,
  })

  return {
    material,
    update(elapsed, scrollX, waveIntensity, lighting) {
      const u = material.uniforms
      if (u.uTime) u.uTime.value = elapsed
      if (u.uScrollX) u.uScrollX.value = scrollX
      if (u.uWaveIntensity) u.uWaveIntensity.value = waveIntensity
      if (u.uShallowColor) (u.uShallowColor.value as THREE.Color).setHex(lighting.oceanShallowHex)
      if (u.uDeepColor) (u.uDeepColor.value as THREE.Color).setHex(lighting.oceanDeepHex)
      if (u.uSunDir) {
        ;(u.uSunDir.value as THREE.Vector3).set(
          lighting.sunDir[0],
          lighting.sunDir[1],
          lighting.sunDir[2],
        )
      }
      if (u.uSunColor) (u.uSunColor.value as THREE.Color).setHex(lighting.sunColorHex)
      if (u.uHorizonColor) (u.uHorizonColor.value as THREE.Color).setHex(lighting.skyHorizonHex)
      if (u.uNightFactor) u.uNightFactor.value = lighting.nightFactor
    },
  }
}

export interface CoastalSkyHandle {
  readonly mesh: THREE.Mesh
  update(elapsed: number, lighting: CoastalLighting): void
  dispose(): void
}

const COASTAL_SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const COASTAL_SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uNightFactor;
  varying vec3 vDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec3 dir = normalize(vDir);
    float y = max(dir.y, 0.0);
    vec3 col = mix(uHorizon, uZenith, pow(y, 0.55));

    vec3 sunDir = normalize(uSunDir);
    float sDot = max(dot(dir, sunDir), 0.0);
    float disc = smoothstep(0.996, 0.999, sDot);
    float glow = pow(sDot, 9.0) * 0.42;
    col += uSunColor * (disc * 1.45 + glow) * (1.0 - uNightFactor * 0.55);

    if (dir.y > 0.04) {
      vec2 uv = dir.xz / (dir.y + 0.24) * 1.1 + vec2(uTime * 0.015, 0.0);
      float c = noise(uv) * 0.65 + noise(uv * 2.1 + 3.2) * 0.35;
      float cloud = smoothstep(0.56, 0.82, c) * smoothstep(0.04, 0.22, dir.y);
      vec3 cloudCol = mix(vec3(0.99, 0.97, 0.94), uSunColor, 0.35);
      cloudCol = mix(cloudCol, vec3(0.18, 0.26, 0.4), uNightFactor * 0.85);
      col = mix(col, cloudCol, cloud * 0.55);
    }

    if (uNightFactor > 0.1 && dir.y > 0.03) {
      vec2 starUv = (dir.xz / (dir.y + 0.36)) * 78.0;
      vec2 grid = floor(starUv);
      vec2 cellFrac = fract(starUv) - 0.5;
      float r = hash(grid);
      if (r > 0.968) {
        float dotMask = smoothstep(0.28, 0.03, length(cellFrac));
        float twinkle = 0.58 + 0.42 * sin(uTime * 2.8 + r * 95.0);
        col += vec3(0.88, 0.95, 1.0) * dotMask * twinkle * uNightFactor * smoothstep(0.03, 0.2, dir.y) * 1.15;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`

export function createCoastalSkyDome(): CoastalSkyHandle {
  const geo = new THREE.SphereGeometry(72, 36, 24)
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(0x2c86cb) },
      uHorizon: { value: new THREE.Color(0xbfe6f0) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, -0.8).normalize() },
      uSunColor: { value: new THREE.Color(0xfff6e5) },
      uNightFactor: { value: 0 },
    },
    vertexShader: COASTAL_SKY_VERT,
    fragmentShader: COASTAL_SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = 'CoastalSkyDome'
  mesh.frustumCulled = false

  return {
    mesh,
    update(elapsed, lighting) {
      const u = mat.uniforms
      if (u.uTime) u.uTime.value = elapsed
      if (u.uZenith) (u.uZenith.value as THREE.Color).setHex(lighting.skyZenithHex)
      if (u.uHorizon) (u.uHorizon.value as THREE.Color).setHex(lighting.skyHorizonHex)
      if (u.uSunDir) {
        ;(u.uSunDir.value as THREE.Vector3).set(
          lighting.sunDir[0],
          lighting.sunDir[1],
          lighting.sunDir[2],
        )
      }
      if (u.uSunColor) (u.uSunColor.value as THREE.Color).setHex(lighting.sunColorHex)
      if (u.uNightFactor) u.uNightFactor.value = lighting.nightFactor
    },
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}
