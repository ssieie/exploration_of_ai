import * as THREE from 'three'
import { createSeededRandom, fbm2D, getIslandPerimeterRadius, sampleIslandTopHeight } from './noise'
import { BIOME_PALETTES } from './presets'
import type {
  FireflyShaderHandle,
  LivingWaterHandle,
  MistShaderHandle,
  WaterfallShaderHandle,
} from './shaders'
import type { SanctuaryBiome, SanctuaryLandmarkMeta, SanctuaryParams } from './types'

const WATERFALL_ANGLE = 1.02

function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  const c = Math.max(0, Math.min(1, t))
  return [a[0] + (b[0] - a[0]) * c, a[1] + (b[1] - a[1]) * c, a[2] + (b[2] - a[2]) * c]
}

const srgbColorScratch = new THREE.Color()

/**
 * Converts sRGB triplet [0..1] into linear space required by Three.js vertex color buffers
 * so meadow greens, sandstone banks, and basalt cliffs stay rich and painterly under ACES.
 */
function pushSrgbVertexColor(target: number[], rgb: readonly [number, number, number]): void {
  srgbColorScratch.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace)
  target.push(srgbColorScratch.r, srgbColorScratch.g, srgbColorScratch.b)
}

export interface IslandMeshPair {
  readonly topGeometry: THREE.BufferGeometry
  readonly underGeometry: THREE.BufferGeometry
  readonly waterfallLip: THREE.Vector3
  readonly lipDirection: THREE.Vector3
}

/**
 * Generates the sculpted smooth top terrain and craggy faceted floating cliff underbelly
 * sharing an exact watertight outer perimeter contour.
 */
export function createFloatingIslandGeometry(
  seed: number,
  relief: number,
  waterLevel: number,
  biome: SanctuaryBiome,
): IslandMeshPair {
  const palette = BIOME_PALETTES[biome]
  const radialRings = 26
  const angularSegments = 64

  // --- TOP MEADOW SURFACE ---
  const topPositions: number[] = []
  const topColors: number[] = []
  const topIndices: number[] = []

  // Center vertex (index 0)
  const centerSample = sampleIslandTopHeight(0, 0, seed, relief)
  topPositions.push(0, centerSample.height, 0)
  const centerColor =
    centerSample.height < waterLevel + 0.1
      ? palette.sandBank
      : mixRgb(palette.grassLow, palette.grassHigh, 0.35)
  pushSrgbVertexColor(topColors, centerColor)

  const perimeterRing: Array<{ x: number; y: number; z: number; theta: number; maxR: number }> = []

  for (let ring = 1; ring <= radialRings; ring += 1) {
    const frac = ring / radialRings
    for (let seg = 0; seg < angularSegments; seg += 1) {
      const theta = (seg / angularSegments) * Math.PI * 2
      const maxR = getIslandPerimeterRadius(theta, seed)
      const r = frac * maxR
      const x = Math.cos(theta) * r
      const z = Math.sin(theta) * r
      const sample = sampleIslandTopHeight(x, z, seed, relief)

      topPositions.push(x, sample.height, z)

      // Biome vertex coloring by elevation, moisture, and cliff proximity
      const grassMix = Math.max(
        0,
        Math.min(
          1,
          (sample.height - 0.1) / 1.15 + (fbm2D(x * 0.9, z * 0.9, seed + 19, 2) - 0.5) * 0.3,
        ),
      )
      let rgb = mixRgb(palette.grassLow, palette.grassHigh, grassMix)

      // Sandy pebble shoreline inside basin and outflow channel
      if (sample.height < waterLevel + 0.12) {
        const wetT = Math.max(0, Math.min(1, (waterLevel + 0.12 - sample.height) / 0.24))
        rgb = mixRgb(rgb, palette.sandBank, wetT * 0.92)
      }

      // Exposed cliff lip stone near outer rim
      if (frac > 0.85) {
        const rimT = (frac - 0.85) / 0.15
        rgb = mixRgb(rgb, palette.rockTop, rimT * 0.85)
      }

      pushSrgbVertexColor(topColors, rgb)

      if (ring === radialRings) {
        perimeterRing.push({ x, y: sample.height, z, theta, maxR })
      }
    }
  }

  // Center fan triangles (counter-clockwise looking from +Y)
  for (let seg = 0; seg < angularSegments; seg += 1) {
    const nextSeg = (seg + 1) % angularSegments
    topIndices.push(0, 1 + nextSeg, 1 + seg)
  }

  // Concentric quad rings
  for (let ring = 1; ring < radialRings; ring += 1) {
    const rowA = 1 + (ring - 1) * angularSegments
    const rowB = 1 + ring * angularSegments
    for (let seg = 0; seg < angularSegments; seg += 1) {
      const nextSeg = (seg + 1) % angularSegments
      const a0 = rowA + seg
      const a1 = rowA + nextSeg
      const b0 = rowB + seg
      const b1 = rowB + nextSeg
      topIndices.push(a0, a1, b1)
      topIndices.push(a0, b1, b0)
    }
  }

  const topGeometry = new THREE.BufferGeometry()
  topGeometry.setAttribute('position', new THREE.Float32BufferAttribute(topPositions, 3))
  topGeometry.setAttribute('color', new THREE.Float32BufferAttribute(topColors, 3))
  topGeometry.setIndex(topIndices)
  topGeometry.computeVertexNormals()

  // --- UNDERSIDE FACETED CLIFF SPIRE ---
  const underRings = 14
  const underPositions: number[] = []
  const underColors: number[] = []
  const underIndices: number[] = []

  // Ring 0 is the exact outer perimeter lip shared with top surface
  for (let seg = 0; seg < angularSegments; seg += 1) {
    const p = perimeterRing[seg]!
    underPositions.push(p.x, p.y, p.z)
    pushSrgbVertexColor(underColors, palette.rockTop)
  }

  for (let u = 1; u <= underRings; u += 1) {
    const t = u / underRings
    for (let seg = 0; seg < angularSegments; seg += 1) {
      const p = perimeterRing[seg]!
      const ridgeNoise = fbm2D(
        Math.cos(p.theta) * 2.1 + t * 1.4,
        Math.sin(p.theta) * 2.1 - t * 1.1,
        seed + 411,
        3,
      )
      const strataStep = Math.sin(t * Math.PI * 5.0 + ridgeNoise * 2.5) * 0.08 * (1 - t)
      const radialScale = Math.pow(1 - t, 0.72) * (0.86 + ridgeNoise * 0.28 + strataStep)
      const r = p.maxR * radialScale
      const x = Math.cos(p.theta) * r
      const z = Math.sin(p.theta) * r

      // Hanging stalactite depth variation
      const dropDepth = 3.85 + ridgeNoise * 1.15
      const y = p.y * (1 - t) - Math.pow(t, 0.92) * dropDepth

      underPositions.push(x, y, z)
      const shade = mixRgb(palette.rockTop, palette.rockUnder, Math.min(1, t * 1.15))
      pushSrgbVertexColor(underColors, shade)
    }
  }

  // Bottom spire apex
  const apexIndex = (underRings + 1) * angularSegments
  underPositions.push(0, -4.55, 0)
  pushSrgbVertexColor(underColors, [
    palette.rockUnder[0] * 0.82,
    palette.rockUnder[1] * 0.82,
    palette.rockUnder[2] * 0.82,
  ])

  for (let u = 0; u < underRings; u += 1) {
    const rowA = u * angularSegments
    const rowB = (u + 1) * angularSegments
    for (let seg = 0; seg < angularSegments; seg += 1) {
      const nextSeg = (seg + 1) % angularSegments
      const a0 = rowA + seg
      const a1 = rowA + nextSeg
      const b0 = rowB + seg
      const b1 = rowB + nextSeg
      underIndices.push(a0, a1, b1)
      underIndices.push(a0, b1, b0)
    }
  }

  const lastRow = underRings * angularSegments
  for (let seg = 0; seg < angularSegments; seg += 1) {
    const nextSeg = (seg + 1) % angularSegments
    underIndices.push(lastRow + seg, lastRow + nextSeg, apexIndex)
  }

  const indexedUnder = new THREE.BufferGeometry()
  indexedUnder.setAttribute('position', new THREE.Float32BufferAttribute(underPositions, 3))
  indexedUnder.setAttribute('color', new THREE.Float32BufferAttribute(underColors, 3))
  indexedUnder.setIndex(underIndices)

  // Convert to non-indexed for crisp stylized chiseled rock facets
  const underGeometry = indexedUnder.toNonIndexed()
  indexedUnder.dispose()
  underGeometry.computeVertexNormals()

  const lipRadius = getIslandPerimeterRadius(WATERFALL_ANGLE, seed)
  const lipDir = new THREE.Vector3(Math.cos(WATERFALL_ANGLE), 0, Math.sin(WATERFALL_ANGLE))
  const waterfallLip = new THREE.Vector3(
    lipDir.x * (lipRadius - 0.08),
    waterLevel,
    lipDir.z * (lipRadius - 0.08),
  )

  return {
    topGeometry,
    underGeometry,
    waterfallLip,
    lipDirection: lipDir,
  }
}

/**
 * Generates a custom pond surface whose boundary stays strictly inside the island
 * cliffs while smoothly reaching the exact waterfall lip notch.
 */
export function createPondSurfaceGeometry(seed: number, waterLevel: number): THREE.BufferGeometry {
  const rings = 14
  const segments = 56
  const positions: number[] = [0.42, waterLevel, 0.58]
  const indices: number[] = []

  for (let r = 1; r <= rings; r += 1) {
    const frac = r / rings
    for (let s = 0; s < segments; s += 1) {
      const theta = (s / segments) * Math.PI * 2
      const maxIslandR = getIslandPerimeterRadius(theta, seed)
      // Angle delta to waterfall outflow channel
      const angleDiff = Math.atan2(
        Math.sin(theta - WATERFALL_ANGLE),
        Math.cos(theta - WATERFALL_ANGLE),
      )
      const channelBoost = Math.exp(-(angleDiff * angleDiff) / 0.022)
      const outerR = Math.min(maxIslandR - 0.02, 2.35 + channelBoost * (maxIslandR - 2.32))
      const x = 0.42 * (1 - frac * 0.65) + Math.cos(theta) * (outerR * frac)
      const z = 0.58 * (1 - frac * 0.65) + Math.sin(theta) * (outerR * frac)
      positions.push(x, waterLevel, z)
    }
  }

  for (let s = 0; s < segments; s += 1) {
    const next = (s + 1) % segments
    indices.push(0, 1 + next, 1 + s)
  }

  for (let r = 1; r < rings; r += 1) {
    const rowA = 1 + (r - 1) * segments
    const rowB = 1 + r * segments
    for (let s = 0; s < segments; s += 1) {
      const next = (s + 1) % segments
      indices.push(rowA + s, rowA + next, rowB + next)
      indices.push(rowA + s, rowB + next, rowB + s)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Generates an arched waterfall cascade ribbon plunging from the cliff lip into the sky mist.
 */
export function createWaterfallRibbonGeometry(
  lip: THREE.Vector3,
  dir: THREE.Vector3,
  dropHeight = 4.6,
): THREE.BufferGeometry {
  const segX = 12
  const segY = 28
  const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize()

  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let iy = 0; iy <= segY; iy += 1) {
    const v = iy / segY
    // Smooth parabolic trajectory over the lip
    const forward = Math.sin(v * Math.PI * 0.5) * 0.82 + v * 0.28
    const down = Math.pow(v, 1.55) * dropHeight
    const halfWidth = 0.34 + v * 0.18

    for (let ix = 0; ix <= segX; ix += 1) {
      const u = ix / segX
      const lateral = (u - 0.5) * 2 * halfWidth
      // Subtle convex water sheet curve
      const bulge = Math.sin(u * Math.PI) * 0.06
      const px = lip.x + dir.x * (forward + bulge) + right.x * lateral
      const py = lip.y - down
      const pz = lip.z + dir.z * (forward + bulge) + right.z * lateral

      positions.push(px, py, pz)
      uvs.push(u, v)
    }
  }

  const rowStride = segX + 1
  for (let iy = 0; iy < segY; iy += 1) {
    for (let ix = 0; ix < segX; ix += 1) {
      const a = iy * rowStride + ix
      const b = a + 1
      const c = (iy + 1) * rowStride + ix
      const d = c + 1
      indices.push(a, c, b)
      indices.push(b, c, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Generates an East-Asian curved flared pavilion roof surface with graceful upturned corners.
 */
function createFlaredRoofGeometry(baseHalfWidth = 1.08, height = 0.72): THREE.BufferGeometry {
  const segs = 14
  const positions: number[] = []
  const indices: number[] = []

  // Build 4 curved triangular roof slopes meeting at apex (0, height, 0)
  for (let side = 0; side < 4; side += 1) {
    const angle = (side * Math.PI) / 2
    const cosA = Math.cos(angle)
    const sinA = Math.sin(angle)
    const baseVertexOffset = positions.length / 3

    for (let r = 0; r <= segs; r += 1) {
      const t = r / segs // 0 = eaves, 1 = ridge apex
      const rowSpan = 1 - t
      const yCurve = Math.pow(t, 1.48) * height
      // Slight upturned eaves flare
      const eavesLift = Math.pow(1 - t, 3.2) * 0.12

      for (let c = 0; c <= segs; c += 1) {
        const s = (c / segs) * 2 - 1 // -1..1 along edge
        const localX = s * baseHalfWidth * rowSpan
        const localZ = baseHalfWidth * rowSpan
        // Corner pagoda sweep upward
        const cornerFlare = Math.pow(Math.abs(s), 2.4) * Math.pow(1 - t, 2.2) * 0.16
        const rx = localX * cosA - localZ * sinA
        const rz = localX * sinA + localZ * cosA
        positions.push(rx, yCurve + eavesLift + cornerFlare, rz)
      }
    }

    const stride = segs + 1
    for (let r = 0; r < segs; r += 1) {
      for (let c = 0; c < segs; c += 1) {
        const a = baseVertexOffset + r * stride + c
        const b = a + 1
        const d = baseVertexOffset + (r + 1) * stride + c
        const e = d + 1
        indices.push(a, b, e)
        indices.push(a, e, d)
      }
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export interface SwayingTreeEntry {
  readonly pivot: THREE.Group
  readonly baseRotX: number
  readonly baseRotZ: number
  readonly phase: number
  readonly flexibility: number
}

export interface FloatingShardEntry {
  readonly group: THREE.Group
  readonly baseY: number
  readonly phase: number
  readonly speed: number
  readonly bobAmplitude: number
}

export interface DriftingCloudEntry {
  readonly group: THREE.Group
  readonly orbitRadius: number
  readonly baseAngle: number
  readonly baseY: number
  readonly angularSpeed: number
}

export interface SanctuaryWorld {
  readonly root: THREE.Group
  readonly waterMesh: THREE.Mesh
  readonly lanternLight: THREE.PointLight
  readonly pierLanternLight: THREE.PointLight
  readonly lanternMaterials: readonly THREE.MeshStandardMaterial[]
  readonly crystalMaterial: THREE.MeshStandardMaterial
  readonly cloudMaterial: THREE.MeshStandardMaterial
  readonly swayingTrees: readonly SwayingTreeEntry[]
  readonly shards: readonly FloatingShardEntry[]
  readonly clouds: readonly DriftingCloudEntry[]
  readonly inspectableMeshes: readonly THREE.Mesh[]
  readonly treeCount: number
  readonly grassInstances: number
  readonly triangles: number
  readonly vertices: number
  dispose(): void
}

function tagLandmark(
  obj: THREE.Object3D,
  meta: SanctuaryLandmarkMeta,
  inspectables: THREE.Mesh[],
): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.userData.landmarkMeta = meta
      inspectables.push(child)
    }
  })
}

export function buildSanctuaryWorld(
  params: SanctuaryParams,
  waterShader: LivingWaterHandle,
  waterfallShader: WaterfallShaderHandle,
  fireflyShader: FireflyShaderHandle,
  mistShader: MistShaderHandle,
): SanctuaryWorld {
  const root = new THREE.Group()
  root.name = 'SkySanctuaryWorld'

  const palette = BIOME_PALETTES[params.biome]
  const rng = createSeededRandom(params.seed)
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const inspectableMeshes: THREE.Mesh[] = []
  const swayingTrees: SwayingTreeEntry[] = []
  const shards: FloatingShardEntry[] = []
  const clouds: DriftingCloudEntry[] = []
  const lanternMaterials: THREE.MeshStandardMaterial[] = []

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g)
    return g
  }
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m)
    return m
  }

  // 1. Floating Island Terrain (Smooth Top + Faceted Cliff Underbelly)
  const islandPair = createFloatingIslandGeometry(
    params.seed,
    params.terrainRelief,
    params.waterLevel,
    params.biome,
  )
  trackGeo(islandPair.topGeometry)
  trackGeo(islandPair.underGeometry)

  const topTerrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
    }),
  )
  const underCliffMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.08,
      flatShading: true,
    }),
  )

  const topTerrainMesh = new THREE.Mesh(islandPair.topGeometry, topTerrainMat)
  topTerrainMesh.name = 'IslandMeadowTerrain'
  topTerrainMesh.receiveShadow = true
  topTerrainMesh.castShadow = true
  root.add(topTerrainMesh)
  tagLandmark(
    topTerrainMesh,
    {
      id: 'island-terrain',
      title: '程序化浮岛台地',
      category: 'fBm 噪声地形 · 顶点着色',
      description: `4 层分形噪声雕琢山脊、水潭与瀑布缺口（起伏度 ${params.terrainRelief.toFixed(2)}）`,
    },
    inspectableMeshes,
  )

  const underCliffMesh = new THREE.Mesh(islandPair.underGeometry, underCliffMat)
  underCliffMesh.name = 'IslandCliffUnderbelly'
  underCliffMesh.castShadow = true
  underCliffMesh.receiveShadow = true
  root.add(underCliffMesh)
  tagLandmark(
    underCliffMesh,
    {
      id: 'island-cliff',
      title: '玄武浮岩底部岩脊',
      category: '非索引切面岩体建模',
      description: '与表层水密衔接的倒置山根，切面法线强化低多边形光影棱角',
    },
    inspectableMeshes,
  )

  // 2. Luminous Crystal Veins embedded into the underbelly cliff
  const crystalMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.crystalHex,
      emissive: palette.crystalHex,
      emissiveIntensity: 0.8,
      roughness: 0.22,
      metalness: 0.3,
    }),
  )
  const crystalGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0))
  const crystalGroup = new THREE.Group()
  crystalGroup.name = 'UnderbellyCrystalVeins'
  for (let c = 0; c < 14; c += 1) {
    const theta = (c / 14) * Math.PI * 2 + rng() * 0.28
    const depthFrac = 0.24 + rng() * 0.48
    const r = getIslandPerimeterRadius(theta, params.seed) * Math.pow(1 - depthFrac, 0.72) * 1.02
    const y = -0.78 - depthFrac * 2.9
    const shard = new THREE.Mesh(crystalGeo, crystalMaterial)
    shard.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r)
    shard.scale.set(0.7 + rng() * 0.7, 1.7 + rng() * 1.35, 0.7 + rng() * 0.7)
    shard.rotation.set((rng() - 0.5) * 0.55, theta, (rng() - 0.5) * 0.55 + 0.45)
    crystalGroup.add(shard)
  }
  root.add(crystalGroup)
  tagLandmark(
    crystalGroup,
    {
      id: 'crystal-veins',
      title: '浮空晶脉簇',
      category: '昼夜响应自发光矿物',
      description: '嵌入岛底岩脊的晶体矿脉，入夜后随光照周期增强自发光亮度',
    },
    inspectableMeshes,
  )

  // 3. Living Pond Water Surface & Cascading Waterfall
  const pondGeo = trackGeo(createPondSurfaceGeometry(params.seed, params.waterLevel))
  const waterMesh = new THREE.Mesh(pondGeo, waterShader.material)
  waterMesh.name = 'LivingPondWater'
  root.add(waterMesh)
  tagLandmark(
    waterMesh,
    {
      id: 'pond-water',
      title: '山涧灵潭（支持点击激起涟漪）',
      category: 'GLSL 实时动态水面着色器',
      description: '自定义顶点波浪、焦散闪烁、菲涅尔天光反射与点击交互波纹扩散',
    },
    inspectableMeshes,
  )

  const waterfallGeo = trackGeo(
    createWaterfallRibbonGeometry(islandPair.waterfallLip, islandPair.lipDirection, 4.7),
  )
  const waterfallMesh = new THREE.Mesh(waterfallGeo, waterfallShader.material)
  waterfallMesh.name = 'SkyWaterfall'
  root.add(waterfallMesh)
  tagLandmark(
    waterfallMesh,
    {
      id: 'sky-waterfall',
      title: '悬崖飞瀑与水雾',
      category: 'GLSL 流动条纹 + 粒子云雾',
      description: '沿岛屿缺口倾泻而下的抛物线水帘，流速与摆动受风力参数驱动',
    },
    inspectableMeshes,
  )

  // Rising Mist Particles around the waterfall plunge
  const mistCount = 46
  const mistPos = new Float32Array(mistCount * 3)
  const mistPhase = new Float32Array(mistCount)
  const mistScale = new Float32Array(mistCount)
  for (let i = 0; i < mistCount; i += 1) {
    const spread = (rng() - 0.5) * 1.15
    const rightX = -islandPair.lipDirection.z
    const rightZ = islandPair.lipDirection.x
    const fwd = 0.55 + rng() * 0.85
    mistPos[i * 3] = islandPair.waterfallLip.x + islandPair.lipDirection.x * fwd + rightX * spread
    mistPos[i * 3 + 1] = islandPair.waterfallLip.y - 1.4 - rng() * 2.8
    mistPos[i * 3 + 2] =
      islandPair.waterfallLip.z + islandPair.lipDirection.z * fwd + rightZ * spread
    mistPhase[i] = rng()
    mistScale[i] = 1.4 + rng() * 1.6
  }
  const mistGeo = trackGeo(new THREE.BufferGeometry())
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3))
  mistGeo.setAttribute('aPhase', new THREE.BufferAttribute(mistPhase, 1))
  mistGeo.setAttribute('aScale', new THREE.BufferAttribute(mistScale, 1))
  const mistPoints = new THREE.Points(mistGeo, mistShader.material)
  mistPoints.name = 'WaterfallMist'
  root.add(mistPoints)

  // 4. Eastern Minimalist Timber Observatory Pavilion on Hillock (-1.55, -1.25)
  const pavX = -1.55
  const pavZ = -1.25
  const pavY = sampleIslandTopHeight(pavX, pavZ, params.seed, params.terrainRelief).height

  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2c0b6, roughness: 0.9, metalness: 0.05 }),
  )
  const timberMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x764f38, roughness: 0.72, metalness: 0.06 }),
  )
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.roofHex,
      roughness: 0.58,
      metalness: 0.18,
      side: THREE.DoubleSide,
    }),
  )
  const lanternMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffa84c,
      emissiveIntensity: 0.6,
      roughness: 0.4,
    }),
  )
  lanternMaterials.push(lanternMat)

  const pavilionGroup = new THREE.Group()
  pavilionGroup.name = 'HillockTeaPavilion'
  pavilionGroup.position.set(pavX, pavY, pavZ)
  pavilionGroup.rotation.y = 0.52

  // Deep stone foundation anchoring into uneven terrain
  const baseGeo = trackGeo(new THREE.BoxGeometry(1.52, 0.82, 1.52))
  const baseMesh = new THREE.Mesh(baseGeo, stoneMat)
  baseMesh.position.y = -0.32
  baseMesh.castShadow = true
  baseMesh.receiveShadow = true
  pavilionGroup.add(baseMesh)

  const deckGeo = trackGeo(new THREE.BoxGeometry(1.66, 0.09, 1.66))
  const deckMesh = new THREE.Mesh(deckGeo, timberMat)
  deckMesh.position.y = 0.13
  deckMesh.castShadow = true
  deckMesh.receiveShadow = true
  pavilionGroup.add(deckMesh)

  // 4 Timber Columns
  const colGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 1.08, 12))
  for (const sx of [-0.62, 0.62] as const) {
    for (const sz of [-0.62, 0.62] as const) {
      const col = new THREE.Mesh(colGeo, timberMat)
      col.position.set(sx, 0.7, sz)
      col.castShadow = true
      pavilionGroup.add(col)
    }
  }

  // Low Wooden Veranda Railing on 3 sides (open front facing the pond)
  const railGeo = trackGeo(new THREE.BoxGeometry(1.24, 0.07, 0.06))
  for (const [rx, rz, rot] of [
    [0, -0.62, 0],
    [-0.62, 0, Math.PI / 2],
    [0.62, 0, Math.PI / 2],
  ] as const) {
    const rail = new THREE.Mesh(railGeo, timberMat)
    rail.position.set(rx, 0.42, rz)
    rail.rotation.y = rot
    rail.castShadow = true
    pavilionGroup.add(rail)
  }

  // Flared Curved Roof + Finial
  const roofGeo = trackGeo(createFlaredRoofGeometry(1.18, 0.68))
  const roofMesh = new THREE.Mesh(roofGeo, roofMat)
  roofMesh.position.y = 1.18
  roofMesh.castShadow = true
  roofMesh.receiveShadow = true
  pavilionGroup.add(roofMesh)

  const finialGeo = trackGeo(new THREE.ConeGeometry(0.08, 0.24, 8))
  const finialMesh = new THREE.Mesh(finialGeo, timberMat)
  finialMesh.position.y = 1.94
  pavilionGroup.add(finialMesh)

  // Hanging Paper Lantern inside Pavilion
  const lanternGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 14))
  const lanternMesh = new THREE.Mesh(lanternGeo, lanternMat)
  lanternMesh.position.set(0, 1.02, 0)
  pavilionGroup.add(lanternMesh)

  const lanternLight = new THREE.PointLight(0xffb45c, 1.2, 6.5, 1.7)
  lanternLight.position.set(0, 0.96, 0)
  pavilionGroup.add(lanternLight)

  root.add(pavilionGroup)
  tagLandmark(
    pavilionGroup,
    {
      id: 'tea-pavilion',
      title: '观岚木亭与纸灯',
      category: '程序化曲面飞檐建筑',
      description: '四坡起翘曲面飞檐、木柱栏杆与随黄昏自动点亮的暖光吊灯',
    },
    inspectableMeshes,
  )

  // 5. Stepping Stone Trail & Wooden Pier over the Pond
  const stoneStepGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 9))
  const trailPoints: readonly [number, number][] = [
    [-0.92, -0.58],
    [-0.68, -0.26],
    [-0.45, 0.05],
    [-0.24, 0.34],
  ]
  for (const [tx, tz] of trailPoints) {
    const ty = sampleIslandTopHeight(tx, tz, params.seed, params.terrainRelief).height
    if (ty > params.waterLevel + 0.02) {
      const step = new THREE.Mesh(stoneStepGeo, stoneMat)
      step.position.set(tx, ty + 0.02, tz)
      step.rotation.y = rng() * Math.PI
      step.receiveShadow = true
      root.add(step)
    }
  }

  // Miniature Wooden Dock extending into Pond
  const pierGroup = new THREE.Group()
  pierGroup.name = 'WoodenPondPier'
  pierGroup.position.set(-0.08, params.waterLevel + 0.08, 0.56)
  pierGroup.rotation.y = 0.28

  const plankGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.05, 0.15))
  for (let i = 0; i < 5; i += 1) {
    const plank = new THREE.Mesh(plankGeo, timberMat)
    plank.position.set(0, 0, i * 0.18 - 0.16)
    plank.castShadow = true
    plank.receiveShadow = true
    pierGroup.add(plank)
  }

  const postGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.04, 0.65, 8))
  for (const [px, pz] of [
    [-0.32, -0.14],
    [0.32, -0.14],
    [-0.32, 0.54],
    [0.32, 0.54],
  ] as const) {
    const post = new THREE.Mesh(postGeo, timberMat)
    post.position.set(px, -0.16, pz)
    post.castShadow = true
    pierGroup.add(post)
  }

  // Tiny Pier Lantern on front-right mooring post
  const pierLanternMesh = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.085, 0)),
    lanternMat,
  )
  pierLanternMesh.position.set(0.32, 0.24, 0.54)
  pierGroup.add(pierLanternMesh)

  const pierLanternLight = new THREE.PointLight(0xffb45c, 0.7, 3.6, 1.8)
  pierLanternLight.position.set(0.32, 0.3, 0.54)
  pierGroup.add(pierLanternLight)

  root.add(pierGroup)
  tagLandmark(
    pierGroup,
    {
      id: 'wooden-pier',
      title: '临水木栈桥',
      category: '水岸构筑物',
      description: '随水位高度自动贴合的木质栈道与系泊灯柱',
    },
    inspectableMeshes,
  )

  // 6. Procedural Stylized Trees (Wind-Swaying) & Shoreline Boulders
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.trunkHex, roughness: 0.9, metalness: 0.03 }),
  )
  const foliageMaterials = palette.foliagePalette.map((hex) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.78,
        metalness: 0.04,
        flatShading: true,
      }),
    ),
  )

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.095, 0.72, 7))
  const branchGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.04, 0.42, 6))
  const canopyPuffGeo = trackGeo(new THREE.DodecahedronGeometry(0.34, 1))
  const pineTierGeo = trackGeo(new THREE.ConeGeometry(0.42, 0.65, 7))

  const placedTrees: Array<{ x: number; z: number }> = []
  const targetTrees = Math.max(4, Math.round(6 + params.floraDensity * 16))
  const treeLandmarkMeta: SanctuaryLandmarkMeta = {
    id: 'stylized-flora',
    title: params.biome === 'alpine' ? '覆雪云杉林' : '风拂冠木林',
    category: '泊松分布程序化植被',
    description: '避让水域、步道与亭台的程序化林木，随风力强度相位摆动',
  }

  for (let attempt = 0; attempt < 220 && placedTrees.length < targetTrees; attempt += 1) {
    const theta = rng() * Math.PI * 2
    const maxR = getIslandPerimeterRadius(theta, params.seed)
    const r = Math.sqrt(rng()) * (maxR - 0.68)
    const x = Math.cos(theta) * r
    const z = Math.sin(theta) * r

    // Avoid pavilion, pier, and stepping path
    if (Math.hypot(x - pavX, z - pavZ) < 1.48) continue
    if (Math.hypot(x + 0.1, z - 0.5) < 1.15) continue
    const sample = sampleIslandTopHeight(x, z, params.seed, params.terrainRelief)
    if (sample.height < params.waterLevel + 0.16 || sample.channelMask > 0.22) continue

    const tooClose = placedTrees.some((p) => Math.hypot(p.x - x, p.z - z) < 0.74)
    if (tooClose) continue

    placedTrees.push({ x, z })
    const scale = 0.72 + rng() * 0.68
    const treePivot = new THREE.Group()
    treePivot.position.set(x, sample.height - 0.08, z)
    const leanX = (rng() - 0.5) * 0.12
    const leanZ = (rng() - 0.5) * 0.12
    treePivot.rotation.set(leanX, rng() * Math.PI * 2, leanZ)
    treePivot.scale.setScalar(scale)

    const trunk = new THREE.Mesh(trunkGeo, trunkMat)
    trunk.position.y = 0.34
    trunk.castShadow = true
    trunk.receiveShadow = true
    treePivot.add(trunk)

    if (params.biome === 'alpine' || rng() < 0.38) {
      // Multi-tiered stylized conifer / cedar pine
      for (let tier = 0; tier < 3; tier += 1) {
        const tierMat =
          params.biome === 'alpine' && tier === 2
            ? foliageMaterials[2]!
            : foliageMaterials[tier % foliageMaterials.length]!
        const cone = new THREE.Mesh(pineTierGeo, tierMat)
        cone.position.y = 0.62 + tier * 0.34
        const s = 1 - tier * 0.24
        cone.scale.set(s, 0.92 + tier * 0.08, s)
        cone.rotation.y = tier * 0.7
        cone.castShadow = true
        cone.receiveShadow = true
        treePivot.add(cone)
      }
    } else {
      // Sculpted bonsai / broadleaf cluster tree with side branches
      const branchA = new THREE.Mesh(branchGeo, trunkMat)
      branchA.position.set(0.14, 0.58, 0)
      branchA.rotation.z = -0.58
      branchA.castShadow = true
      treePivot.add(branchA)

      const matMain = foliageMaterials[Math.floor(rng() * foliageMaterials.length)]!
      const matAccent = foliageMaterials[Math.floor(rng() * foliageMaterials.length)]!
      const puffs: readonly [number, number, number, number][] = [
        [0, 0.94, 0, 1.05],
        [0.29, 0.8, 0.08, 0.76],
        [-0.24, 0.84, -0.12, 0.72],
        [0.05, 1.15, -0.06, 0.64],
      ]
      for (let pIdx = 0; pIdx < puffs.length; pIdx += 1) {
        const [px, py, pz, ps] = puffs[pIdx]!
        const puff = new THREE.Mesh(canopyPuffGeo, pIdx % 2 === 0 ? matMain : matAccent)
        puff.position.set(px, py, pz)
        puff.scale.set(ps * 1.1, ps * 0.82, ps)
        puff.castShadow = true
        puff.receiveShadow = true
        treePivot.add(puff)
      }
    }

    root.add(treePivot)
    tagLandmark(treePivot, treeLandmarkMeta, inspectableMeshes)
    swayingTrees.push({
      pivot: treePivot,
      baseRotX: leanX,
      baseRotZ: leanZ,
      phase: rng() * Math.PI * 2,
      flexibility: 0.025 + (1.4 - scale) * 0.018,
    })
  }

  // Mossy Shoreline & Overlook Boulders
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(0.28, 0))
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(
        palette.rockTop[0],
        palette.rockTop[1],
        palette.rockTop[2],
        THREE.SRGBColorSpace,
      ),
      roughness: 0.92,
      metalness: 0.05,
      flatShading: true,
    }),
  )
  for (let b = 0; b < 14; b += 1) {
    const theta = rng() * Math.PI * 2
    const maxR = getIslandPerimeterRadius(theta, params.seed)
    const r = 1.1 + rng() * (maxR - 1.6)
    const bx = Math.cos(theta) * r
    const bz = Math.sin(theta) * r
    if (Math.hypot(bx - pavX, bz - pavZ) < 1.35) continue
    const sample = sampleIslandTopHeight(bx, bz, params.seed, params.terrainRelief)
    if (sample.height < params.waterLevel - 0.14) continue

    const boulder = new THREE.Mesh(rockGeo, rockMat)
    boulder.position.set(bx, sample.height - 0.06, bz)
    boulder.scale.set(0.6 + rng() * 1.15, 0.45 + rng() * 0.7, 0.6 + rng() * 1.05)
    boulder.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI)
    boulder.castShadow = true
    boulder.receiveShadow = true
    root.add(boulder)
  }

  // 7. Instanced Meadow Grass Blades & Wildflowers (only 2 draw calls!)
  const maxGrass = Math.max(80, Math.round(140 + params.floraDensity * 420))
  const grassGeo = trackGeo(new THREE.ConeGeometry(0.032, 0.22, 4))
  grassGeo.translate(0, 0.11, 0)
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.02,
    }),
  )

  const dummy = new THREE.Object3D()
  const grassTransforms: Array<{ mat: THREE.Matrix4; color: THREE.Color }> = []
  const flowerTransforms: Array<{ mat: THREE.Matrix4; color: THREE.Color }> = []

  for (let i = 0; i < maxGrass * 2 && grassTransforms.length < maxGrass; i += 1) {
    const theta = rng() * Math.PI * 2
    const maxR = getIslandPerimeterRadius(theta, params.seed)
    const r = Math.sqrt(rng()) * (maxR - 0.5)
    const gx = Math.cos(theta) * r
    const gz = Math.sin(theta) * r
    if (Math.hypot(gx - pavX, gz - pavZ) < 1.28) continue
    const sample = sampleIslandTopHeight(gx, gz, params.seed, params.terrainRelief)
    if (sample.height < params.waterLevel + 0.12 || sample.channelMask > 0.2) continue

    dummy.position.set(gx, sample.height - 0.02, gz)
    dummy.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI * 2, (rng() - 0.5) * 0.3)
    const s = 0.65 + rng() * 0.9
    dummy.scale.set(s, s * (0.8 + rng() * 0.6), s)
    dummy.updateMatrix()

    const gRgb = mixRgb(palette.grassLow, palette.grassHigh, rng())
    grassTransforms.push({
      mat: dummy.matrix.clone(),
      color: new THREE.Color().setRGB(gRgb[0], gRgb[1], gRgb[2], THREE.SRGBColorSpace),
    })

    if (rng() < 0.22 && flowerTransforms.length < 110) {
      dummy.position.set(gx, sample.height + 0.12 * s, gz)
      dummy.scale.setScalar(0.55 + rng() * 0.55)
      dummy.updateMatrix()
      const fHex = palette.flowerPalette[Math.floor(rng() * palette.flowerPalette.length)]!
      flowerTransforms.push({
        mat: dummy.matrix.clone(),
        color: new THREE.Color(fHex),
      })
    }
  }

  const grassInstanced = new THREE.InstancedMesh(grassGeo, grassMat, grassTransforms.length)
  grassInstanced.name = 'MeadowGrassInstanced'
  grassInstanced.receiveShadow = true
  for (let i = 0; i < grassTransforms.length; i += 1) {
    grassInstanced.setMatrixAt(i, grassTransforms[i]!.mat)
    grassInstanced.setColorAt(i, grassTransforms[i]!.color)
  }
  grassInstanced.instanceMatrix.needsUpdate = true
  if (grassInstanced.instanceColor) grassInstanced.instanceColor.needsUpdate = true
  root.add(grassInstanced)

  if (flowerTransforms.length > 0) {
    const flowerGeo = trackGeo(new THREE.OctahedronGeometry(0.055, 0))
    const flowerMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.05 }),
    )
    const flowerInstanced = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerTransforms.length)
    flowerInstanced.name = 'MeadowFlowersInstanced'
    for (let i = 0; i < flowerTransforms.length; i += 1) {
      flowerInstanced.setMatrixAt(i, flowerTransforms[i]!.mat)
      flowerInstanced.setColorAt(i, flowerTransforms[i]!.color)
    }
    flowerInstanced.instanceMatrix.needsUpdate = true
    if (flowerInstanced.instanceColor) flowerInstanced.instanceColor.needsUpdate = true
    root.add(flowerInstanced)
  }

  // 8. Detached Floating Satellite Shards around the Island
  const shardTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(
        palette.grassHigh[0],
        palette.grassHigh[1],
        palette.grassHigh[2],
        THREE.SRGBColorSpace,
      ),
      roughness: 0.88,
      flatShading: true,
    }),
  )
  const shardBaseGeo = trackGeo(new THREE.ConeGeometry(0.45, 0.95, 6))
  shardBaseGeo.rotateX(Math.PI)
  const shardCapGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.45, 0.14, 6))
  const shardCount = Math.max(2, Math.min(12, Math.round(params.shardCount)))

  for (let s = 0; s < shardCount; s += 1) {
    let theta = (s / shardCount) * Math.PI * 2 + (rng() - 0.5) * 0.35
    // Keep the waterfall corridor visually unobstructed
    const diffWf = Math.atan2(Math.sin(theta - WATERFALL_ANGLE), Math.cos(theta - WATERFALL_ANGLE))
    if (Math.abs(diffWf) < 0.36) {
      theta = WATERFALL_ANGLE + (diffWf >= 0 ? 0.44 : -0.44)
    }
    const dist = 5.75 + rng() * 2.15
    const baseY = -2.2 + rng() * 3.1
    const sc = 0.55 + rng() * 0.82

    const shardGroup = new THREE.Group()
    shardGroup.name = `FloatingShard_${s + 1}`
    shardGroup.position.set(Math.cos(theta) * dist, baseY, Math.sin(theta) * dist)
    shardGroup.rotation.y = rng() * Math.PI * 2
    shardGroup.scale.setScalar(sc)

    const rockPart = new THREE.Mesh(shardBaseGeo, rockMat)
    rockPart.position.y = -0.42
    rockPart.castShadow = true
    shardGroup.add(rockPart)

    const capPart = new THREE.Mesh(shardCapGeo, shardTopMat)
    capPart.position.y = 0.08
    capPart.castShadow = true
    capPart.receiveShadow = true
    shardGroup.add(capPart)

    if (s % 2 === 0) {
      const miniCrystal = new THREE.Mesh(crystalGeo, crystalMaterial)
      miniCrystal.position.set(0, -0.78, 0)
      miniCrystal.scale.set(0.35, 0.72, 0.35)
      shardGroup.add(miniCrystal)
    }

    root.add(shardGroup)
    tagLandmark(
      shardGroup,
      {
        id: `floating-shard-${s + 1}`,
        title: `悬浮伴生碎岩 #${s + 1}`,
        category: '独立相位悬停系统',
        description: '环绕主岛缓慢上下起伏的伴生空岛碎块与底部晶簇',
      },
      inspectableMeshes,
    )
    shards.push({
      group: shardGroup,
      baseY,
      phase: rng() * Math.PI * 2,
      speed: 0.55 + rng() * 0.5,
      bobAmplitude: 0.14 + rng() * 0.16,
    })
  }

  // 9. Stylized Sculpted Low-Poly Drifting Clouds
  const cloudMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7f8f5,
      roughness: 0.94,
      metalness: 0,
      transparent: true,
      opacity: 0.9,
      flatShading: true,
    }),
  )
  const cloudPuffGeo = trackGeo(new THREE.IcosahedronGeometry(0.62, 1))
  const cloudClusterCount = 6
  for (let c = 0; c < cloudClusterCount; c += 1) {
    const cloudGroup = new THREE.Group()
    cloudGroup.name = `DriftingCloud_${c + 1}`
    const orbitRadius = 7.4 + rng() * 3.8
    const baseAngle = (c / cloudClusterCount) * Math.PI * 2 + rng() * 0.4
    const baseY = c % 2 === 0 ? 2.8 + rng() * 1.9 : -3.2 + rng() * 1.3

    const puffSpecs: readonly [number, number, number, number][] = [
      [0, 0, 0, 1.15],
      [0.72, -0.08, 0.12, 0.85],
      [-0.68, -0.1, -0.08, 0.8],
      [0.24, 0.24, -0.18, 0.72],
    ]
    for (const [px, py, pz, ps] of puffSpecs) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMaterial)
      puff.position.set(px, py, pz)
      puff.scale.set(ps * 1.25, ps * 0.62, ps * 0.95)
      cloudGroup.add(puff)
    }

    cloudGroup.position.set(
      Math.cos(baseAngle) * orbitRadius,
      baseY,
      Math.sin(baseAngle) * orbitRadius,
    )
    cloudGroup.lookAt(0, baseY, 0)
    root.add(cloudGroup)
    clouds.push({
      group: cloudGroup,
      orbitRadius,
      baseAngle,
      baseY,
      angularSpeed: 0.025 + rng() * 0.022,
    })
  }

  // 10. Floating Fireflies (emerge warmly at dusk & night)
  const fireflyCount = 72
  const ffPos = new Float32Array(fireflyCount * 3)
  const ffPhase = new Float32Array(fireflyCount)
  const ffRadius = new Float32Array(fireflyCount)
  const ffSpeed = new Float32Array(fireflyCount)
  for (let i = 0; i < fireflyCount; i += 1) {
    const theta = rng() * Math.PI * 2
    const r = 0.4 + Math.sqrt(rng()) * 3.9
    const fx = Math.cos(theta) * r
    const fz = Math.sin(theta) * r
    const fy =
      sampleIslandTopHeight(fx, fz, params.seed, params.terrainRelief).height + 0.35 + rng() * 1.55
    ffPos[i * 3] = fx
    ffPos[i * 3 + 1] = Math.max(params.waterLevel + 0.25, fy)
    ffPos[i * 3 + 2] = fz
    ffPhase[i] = rng() * Math.PI * 2
    ffRadius[i] = 0.18 + rng() * 0.42
    ffSpeed[i] = 0.4 + rng() * 0.65
  }
  const ffGeo = trackGeo(new THREE.BufferGeometry())
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3))
  ffGeo.setAttribute('aPhase', new THREE.BufferAttribute(ffPhase, 1))
  ffGeo.setAttribute('aRadius', new THREE.BufferAttribute(ffRadius, 1))
  ffGeo.setAttribute('aSpeed', new THREE.BufferAttribute(ffSpeed, 1))
  const fireflyPoints = new THREE.Points(ffGeo, fireflyShader.material)
  fireflyPoints.name = 'SanctuaryFireflies'
  root.add(fireflyPoints)

  // Compute aggregate polygon statistics
  let totalVertices = 0
  let totalTriangles = 0
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      const geo = obj.geometry
      const pos = geo.getAttribute('position')
      const count = obj.count
      if (pos) totalVertices += pos.count * count
      if (geo.index) totalTriangles += Math.round((geo.index.count / 3) * count)
      else if (pos) totalTriangles += Math.round((pos.count / 3) * count)
    } else if (obj instanceof THREE.Mesh) {
      const geo = obj.geometry
      const pos = geo.getAttribute('position')
      if (pos) totalVertices += pos.count
      if (geo.index) totalTriangles += Math.round(geo.index.count / 3)
      else if (pos) totalTriangles += Math.round(pos.count / 3)
    }
  })

  return {
    root,
    waterMesh,
    lanternLight,
    pierLanternLight,
    lanternMaterials,
    crystalMaterial,
    cloudMaterial,
    swayingTrees,
    shards,
    clouds,
    inspectableMeshes,
    treeCount: placedTrees.length,
    grassInstances: grassTransforms.length,
    triangles: totalTriangles,
    vertices: totalVertices,
    dispose() {
      for (const geo of geometries) geo.dispose()
      for (const mat of materials) mat.dispose()
    },
  }
}
