import * as THREE from 'three'
import { MATERIAL_FINISHES, createSeededRng } from './presets'
import type { ProceduralTextureSet } from './proceduralTextures'
import type { CoreShaderHandle } from './shaders'
import type { AstrolabeParams, PartMetadata } from './types'

export interface SpurGearOptions {
  readonly teeth: number
  readonly module: number
  readonly thickness: number
  readonly boreRadius: number
  readonly spokeCount?: number
}

/**
 * Generates an involute-inspired toothed spur gear using Shape + ExtrudeGeometry.
 * Pitch radius = (module * teeth) / 2 so meshing gears align cleanly at (r1 + r2).
 */
export function createSpurGearGeometry(options: SpurGearOptions): {
  geometry: THREE.ExtrudeGeometry
  pitchRadius: number
  outerRadius: number
  rootRadius: number
} {
  const teeth = Math.max(8, Math.round(options.teeth))
  const mod = Math.max(0.04, options.module)
  const thickness = Math.max(0.05, options.thickness)
  const pitchRadius = (mod * teeth) / 2
  const addendum = mod * 0.86
  const dedendum = mod * 1.06
  const outerRadius = pitchRadius + addendum
  const rootRadius = Math.max(options.boreRadius + 0.08, pitchRadius - dedendum)

  const shape = new THREE.Shape()
  const stepAngle = (Math.PI * 2) / teeth

  for (let i = 0; i < teeth; i += 1) {
    const baseAngle = i * stepAngle
    const aRootStart = baseAngle - stepAngle * 0.36
    const aFlankStart = baseAngle - stepAngle * 0.24
    const aPitchStart = baseAngle - stepAngle * 0.175
    const aTipStart = baseAngle - stepAngle * 0.105
    const aTipEnd = baseAngle + stepAngle * 0.105
    const aPitchEnd = baseAngle + stepAngle * 0.175
    const aFlankEnd = baseAngle + stepAngle * 0.24
    const aRootEnd = baseAngle + stepAngle * 0.36

    const pRootStartX = Math.cos(aRootStart) * rootRadius
    const pRootStartY = Math.sin(aRootStart) * rootRadius

    if (i === 0) {
      shape.moveTo(pRootStartX, pRootStartY)
    } else {
      shape.lineTo(pRootStartX, pRootStartY)
    }

    shape.lineTo(Math.cos(aFlankStart) * rootRadius, Math.sin(aFlankStart) * rootRadius)
    shape.quadraticCurveTo(
      Math.cos(aPitchStart) * pitchRadius,
      Math.sin(aPitchStart) * pitchRadius,
      Math.cos(aTipStart) * outerRadius,
      Math.sin(aTipStart) * outerRadius,
    )
    shape.lineTo(Math.cos(aTipEnd) * outerRadius, Math.sin(aTipEnd) * outerRadius)
    shape.quadraticCurveTo(
      Math.cos(aPitchEnd) * pitchRadius,
      Math.sin(aPitchEnd) * pitchRadius,
      Math.cos(aFlankEnd) * rootRadius,
      Math.sin(aFlankEnd) * rootRadius,
    )
    shape.lineTo(Math.cos(aRootEnd) * rootRadius, Math.sin(aRootEnd) * rootRadius)
  }
  shape.closePath()

  // Central bore hole (clockwise winding)
  const boreHole = new THREE.Path()
  boreHole.absarc(0, 0, Math.max(0.05, options.boreRadius), 0, Math.PI * 2, true)
  shape.holes.push(boreHole)

  // Lightening spoked windows when gear radius is large enough
  const spokeCount = options.spokeCount ?? 5
  const innerWindowR = options.boreRadius + 0.14
  const outerWindowR = rootRadius - 0.16
  if (outerWindowR - innerWindowR > 0.16 && spokeCount >= 3) {
    const windowSpan = (Math.PI * 2) / spokeCount
    const angularPadding = Math.max(0.18, windowSpan * 0.16)

    for (let s = 0; s < spokeCount; s += 1) {
      const startA = s * windowSpan + angularPadding
      const endA = (s + 1) * windowSpan - angularPadding
      if (endA <= startA + 0.08) continue

      const hole = new THREE.Path()
      hole.moveTo(Math.cos(startA) * innerWindowR, Math.sin(startA) * innerWindowR)
      hole.lineTo(Math.cos(startA) * outerWindowR, Math.sin(startA) * outerWindowR)
      hole.absarc(0, 0, outerWindowR, startA, endA, false)
      hole.lineTo(Math.cos(endA) * innerWindowR, Math.sin(endA) * innerWindowR)
      hole.absarc(0, 0, innerWindowR, endA, startA, true)
      hole.closePath()
      shape.holes.push(hole)
    }
  }

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: Math.min(0.024, thickness * 0.15),
    bevelSize: Math.min(0.018, mod * 0.18),
    bevelSegments: 2,
    curveSegments: 8,
  })

  geometry.translate(0, 0, -thickness / 2)
  geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()

  return { geometry, pitchRadius, outerRadius, rootRadius }
}

/**
 * Generates a stepped, bevelled architectural plinth using LatheGeometry.
 */
export function createLathePlinthGeometry(tiers: number, baseRadius = 2.15): THREE.LatheGeometry {
  const safeTiers = Math.max(2, Math.min(6, Math.round(tiers)))
  const baseY = -3.65
  const points: THREE.Vector2[] = [new THREE.Vector2(0, baseY)]
  const totalHeight = 0.82
  const tierHeight = totalHeight / safeTiers

  for (let i = 0; i < safeTiers; i += 1) {
    const t0 = i / safeTiers
    const t1 = (i + 1) / safeTiers
    const yBottom = baseY + i * tierHeight
    const yTop = yBottom + tierHeight
    const rOuter = baseRadius * (1 - t0 * 0.54)
    const rInset = baseRadius * (1 - t1 * 0.54)

    points.push(new THREE.Vector2(rOuter, yBottom))
    points.push(new THREE.Vector2(rOuter + 0.025, yBottom + tierHeight * 0.25))
    points.push(new THREE.Vector2(rOuter, yTop - 0.03))
    points.push(new THREE.Vector2(rInset + 0.04, yTop - 0.015))
    points.push(new THREE.Vector2(rInset, yTop))
  }

  // Upper collar lip
  const topY = baseY + totalHeight
  points.push(new THREE.Vector2(0.58, topY + 0.05))
  points.push(new THREE.Vector2(0.44, topY + 0.1))
  points.push(new THREE.Vector2(0, topY + 0.1))

  const geometry = new THREE.LatheGeometry(points, 64)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * Generates a machined rectangular-chamfered gimbal ring using LatheGeometry.
 */
export function createCalibratedRingGeometry(
  radius: number,
  radialWidth: number,
  axialDepth: number,
): THREE.LatheGeometry {
  const inner = Math.max(0.2, radius - radialWidth / 2)
  const outer = radius + radialWidth / 2
  const halfDepth = axialDepth / 2
  const chamfer = Math.min(radialWidth, axialDepth) * 0.22

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(inner + chamfer, -halfDepth),
    new THREE.Vector2(outer - chamfer, -halfDepth),
    new THREE.Vector2(outer, -halfDepth + chamfer),
    new THREE.Vector2(outer, halfDepth - chamfer),
    new THREE.Vector2(outer - chamfer, halfDepth),
    new THREE.Vector2(inner + chamfer, halfDepth),
    new THREE.Vector2(inner, halfDepth - chamfer),
    new THREE.Vector2(inner, -halfDepth + chamfer),
    new THREE.Vector2(inner + chamfer, -halfDepth),
  ]

  const geometry = new THREE.LatheGeometry(profile, 84)
  geometry.rotateX(Math.PI / 2)
  geometry.computeVertexNormals()
  return geometry
}

export interface AnimatedGearEntry {
  readonly mesh: THREE.Object3D
  readonly ratio: number
  readonly initialPhase: number
}

export interface AnimatedRingEntry {
  readonly pivot: THREE.Group
  readonly speedX: number
  readonly speedY: number
  readonly speedZ: number
}

export interface AnimatedOrbitEntry {
  readonly arm: THREE.Group
  readonly planet: THREE.Mesh
  readonly moonPivot: THREE.Group | null
  readonly angularSpeed: number
  readonly spinSpeed: number
  readonly initialAngle: number
}

export interface ExplodableEntry {
  readonly object: THREE.Object3D
  readonly basePosition: THREE.Vector3
  readonly explodeOffset: THREE.Vector3
}

export interface AstrolabeAssembly {
  readonly root: THREE.Group
  readonly gears: readonly AnimatedGearEntry[]
  readonly rings: readonly AnimatedRingEntry[]
  readonly orbits: readonly AnimatedOrbitEntry[]
  readonly explodables: readonly ExplodableEntry[]
  readonly inspectableMeshes: readonly THREE.Mesh[]
  readonly standardMaterials: readonly THREE.MeshStandardMaterial[]
  readonly physicalMaterials: readonly THREE.MeshPhysicalMaterial[]
  readonly secondaryGearTeeth: number
  readonly triangles: number
  readonly vertices: number
  dispose(): void
}

function attachPartMetadata(
  object: THREE.Object3D,
  meta: PartMetadata,
  explodeOffset: THREE.Vector3,
  explodables: ExplodableEntry[],
): void {
  const basePosition = object.position.clone()
  object.userData.partMeta = meta
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.userData.partMeta = meta
      child.castShadow = true
      child.receiveShadow = true
    }
  })
  explodables.push({
    object,
    basePosition,
    explodeOffset,
  })
}

export function buildAstrolabeAssembly(
  params: AstrolabeParams,
  textures: ProceduralTextureSet,
  coreShader: CoreShaderHandle,
): AstrolabeAssembly {
  const root = new THREE.Group()
  root.name = 'AstrolabeAssembly'

  const finish = MATERIAL_FINISHES[params.materialFinish]
  const rng = createSeededRng(params.seed)

  const geometriesToDispose: THREE.BufferGeometry[] = []
  const materialsToDispose: THREE.Material[] = []
  const standardMaterials: THREE.MeshStandardMaterial[] = []
  const physicalMaterials: THREE.MeshPhysicalMaterial[] = []
  const inspectableMeshes: THREE.Mesh[] = []
  const explodables: ExplodableEntry[] = []
  const gears: AnimatedGearEntry[] = []
  const rings: AnimatedRingEntry[] = []
  const orbits: AnimatedOrbitEntry[] = []

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometriesToDispose.push(geo)
    return geo
  }

  const primaryMat = new THREE.MeshPhysicalMaterial({
    name: 'AstrolabePrimary',
    color: finish.primaryHex,
    metalness: params.metalness,
    roughness: params.roughness,
    clearcoat: finish.clearcoat,
    clearcoatRoughness: 0.18,
    transmission: finish.transmission,
    thickness: finish.transmission > 0 ? 0.55 : 0,
    ior: 1.52,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.012,
  })
  physicalMaterials.push(primaryMat)
  materialsToDispose.push(primaryMat)

  const secondaryMat = new THREE.MeshStandardMaterial({
    name: 'AstrolabeSecondary',
    color: finish.secondaryHex,
    metalness: Math.min(1, params.metalness * 0.85 + 0.1),
    roughness: Math.min(0.95, params.roughness + 0.16),
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.016,
  })
  standardMaterials.push(secondaryMat)
  materialsToDispose.push(secondaryMat)

  const accentMat = new THREE.MeshStandardMaterial({
    name: 'AstrolabeAccent',
    color: finish.accentHex,
    metalness: Math.min(1, params.metalness + 0.08),
    roughness: Math.max(0.08, params.roughness * 0.72),
    map: textures.degreeScaleMap,
  })
  standardMaterials.push(accentMat)
  materialsToDispose.push(accentMat)

  // 1. Stepped Lathe Plinth Base
  const plinthGeo = trackGeo(createLathePlinthGeometry(params.plinthTiers))
  const plinthMesh = new THREE.Mesh(plinthGeo, secondaryMat)
  plinthMesh.name = 'LathePlinth'
  root.add(plinthMesh)
  inspectableMeshes.push(plinthMesh)
  attachPartMetadata(
    plinthMesh,
    {
      id: 'plinth',
      title: `车削阶梯底座 · ${params.plinthTiers} 阶`,
      subsystem: '基座结构 (LatheGeometry)',
      specs: `${params.plinthTiers} 层倒角阶梯 · 64 段旋转体建模`,
      explodeAxis: [0, -1.1, 0],
    },
    new THREE.Vector3(0, -1.15, 0),
    explodables,
  )

  // 2. Exposed Clockwork Gearbox Deck
  const gearY = -2.56
  const gearModule = 0.095
  const primaryTeeth = Math.max(12, Math.min(34, Math.round(params.gearTeeth)))
  const secondaryTeeth = Math.max(10, Math.round(primaryTeeth * 0.625))
  const idlerTeeth = 10

  const primaryGearBuild = createSpurGearGeometry({
    teeth: primaryTeeth,
    module: gearModule,
    thickness: params.gearThickness,
    boreRadius: 0.18,
    spokeCount: 5,
  })
  const secondaryGearBuild = createSpurGearGeometry({
    teeth: secondaryTeeth,
    module: gearModule,
    thickness: params.gearThickness * 0.9,
    boreRadius: 0.12,
    spokeCount: 4,
  })
  const idlerGearBuild = createSpurGearGeometry({
    teeth: idlerTeeth,
    module: gearModule,
    thickness: params.gearThickness * 0.85,
    boreRadius: 0.09,
    spokeCount: 0,
  })

  trackGeo(primaryGearBuild.geometry)
  trackGeo(secondaryGearBuild.geometry)
  trackGeo(idlerGearBuild.geometry)

  const primaryGearMesh = new THREE.Mesh(primaryGearBuild.geometry, primaryMat)
  primaryGearMesh.position.set(0, gearY, 0)
  primaryGearMesh.name = 'PrimaryDriveGear'
  root.add(primaryGearMesh)
  inspectableMeshes.push(primaryGearMesh)
  gears.push({ mesh: primaryGearMesh, ratio: 1, initialPhase: 0 })
  attachPartMetadata(
    primaryGearMesh,
    {
      id: 'primary-gear',
      title: `主驱动直齿轮 · ${primaryTeeth}T`,
      subsystem: '机械传动轮系 (ExtrudeGeometry)',
      specs: `模数 m=${gearModule} · 分度圆 R=${primaryGearBuild.pitchRadius.toFixed(2)} · 厚度 ${params.gearThickness.toFixed(2)}`,
      explodeAxis: [0, -0.45, 0],
    },
    new THREE.Vector3(0, -0.45, 0),
    explodables,
  )

  const secondaryDist = primaryGearBuild.pitchRadius + secondaryGearBuild.pitchRadius
  const secondaryPhi = -Math.PI * 0.44
  const secondaryPhase =
    (primaryTeeth * secondaryPhi + secondaryTeeth * (secondaryPhi + Math.PI) - Math.PI) /
    secondaryTeeth
  const secondaryX = Math.cos(secondaryPhi) * secondaryDist
  const secondaryZ = -Math.sin(secondaryPhi) * secondaryDist
  const secondaryGearMesh = new THREE.Mesh(secondaryGearBuild.geometry, accentMat)
  secondaryGearMesh.position.set(secondaryX, gearY, secondaryZ)
  secondaryGearMesh.rotation.y = secondaryPhase
  secondaryGearMesh.name = 'SecondaryMeshingGear'
  root.add(secondaryGearMesh)
  inspectableMeshes.push(secondaryGearMesh)
  gears.push({
    mesh: secondaryGearMesh,
    ratio: -(primaryTeeth / secondaryTeeth),
    initialPhase: secondaryPhase,
  })
  attachPartMetadata(
    secondaryGearMesh,
    {
      id: 'secondary-gear',
      title: `从动啮合齿轮 · ${secondaryTeeth}T`,
      subsystem: '机械传动轮系 (ExtrudeGeometry)',
      specs: `传动比 1 : ${(primaryTeeth / secondaryTeeth).toFixed(2)} · 反向精确啮合`,
      explodeAxis: [Math.cos(secondaryPhi) * 0.95, -0.45, -Math.sin(secondaryPhi) * 0.95],
    },
    new THREE.Vector3(Math.cos(secondaryPhi) * 0.95, -0.45, -Math.sin(secondaryPhi) * 0.95),
    explodables,
  )

  const secondaryShaftGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.115, 0.72, 20))
  const secondaryShaftMesh = new THREE.Mesh(secondaryShaftGeo, secondaryMat)
  secondaryShaftMesh.position.set(secondaryX, gearY - 0.16, secondaryZ)
  secondaryShaftMesh.name = 'SecondaryGearShaft'
  root.add(secondaryShaftMesh)
  inspectableMeshes.push(secondaryShaftMesh)
  attachPartMetadata(
    secondaryShaftMesh,
    {
      id: 'secondary-shaft',
      title: '从动齿轮轴承立柱',
      subsystem: '轴系支撑',
      specs: '将从动齿轮稳固锚定于车削基座',
      explodeAxis: [Math.cos(secondaryPhi) * 0.95, -0.65, -Math.sin(secondaryPhi) * 0.95],
    },
    new THREE.Vector3(Math.cos(secondaryPhi) * 0.95, -0.65, -Math.sin(secondaryPhi) * 0.95),
    explodables,
  )

  const idlerPhi = Math.PI * 0.58
  const idlerDist = primaryGearBuild.pitchRadius + idlerGearBuild.pitchRadius
  const idlerPhase =
    (primaryTeeth * idlerPhi + idlerTeeth * (idlerPhi + Math.PI) - Math.PI) / idlerTeeth
  const idlerX = Math.cos(idlerPhi) * idlerDist
  const idlerZ = -Math.sin(idlerPhi) * idlerDist
  const idlerGearMesh = new THREE.Mesh(idlerGearBuild.geometry, secondaryMat)
  idlerGearMesh.position.set(idlerX, gearY, idlerZ)
  idlerGearMesh.rotation.y = idlerPhase
  idlerGearMesh.name = 'EscapementPinion'
  root.add(idlerGearMesh)
  inspectableMeshes.push(idlerGearMesh)
  gears.push({
    mesh: idlerGearMesh,
    ratio: -(primaryTeeth / idlerTeeth),
    initialPhase: idlerPhase,
  })
  attachPartMetadata(
    idlerGearMesh,
    {
      id: 'idler-pinion',
      title: `擒纵惰轮 · ${idlerTeeth}T`,
      subsystem: '机械传动轮系 (ExtrudeGeometry)',
      specs: `高速小齿轮 · 传动倍率 ${(primaryTeeth / idlerTeeth).toFixed(2)}x`,
      explodeAxis: [Math.cos(idlerPhi) * 0.9, -0.45, -Math.sin(idlerPhi) * 0.9],
    },
    new THREE.Vector3(Math.cos(idlerPhi) * 0.9, -0.45, -Math.sin(idlerPhi) * 0.9),
    explodables,
  )

  const idlerShaftGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.09, 0.68, 18))
  const idlerShaftMesh = new THREE.Mesh(idlerShaftGeo, primaryMat)
  idlerShaftMesh.position.set(idlerX, gearY - 0.16, idlerZ)
  idlerShaftMesh.name = 'IdlerPinionShaft'
  root.add(idlerShaftMesh)
  inspectableMeshes.push(idlerShaftMesh)
  attachPartMetadata(
    idlerShaftMesh,
    {
      id: 'idler-shaft',
      title: '擒纵惰轮轴销',
      subsystem: '轴系支撑',
      specs: '支撑高速小齿轮持续运转',
      explodeAxis: [Math.cos(idlerPhi) * 0.9, -0.65, -Math.sin(idlerPhi) * 0.9],
    },
    new THREE.Vector3(Math.cos(idlerPhi) * 0.9, -0.65, -Math.sin(idlerPhi) * 0.9),
    explodables,
  )

  // Central Drive Spindle & Bearing Collar
  const spindleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 0.58, 28))
  const spindleMesh = new THREE.Mesh(spindleGeo, secondaryMat)
  spindleMesh.position.set(0, -2.56, 0)
  spindleMesh.name = 'MainDriveSpindle'
  root.add(spindleMesh)
  inspectableMeshes.push(spindleMesh)
  attachPartMetadata(
    spindleMesh,
    {
      id: 'spindle',
      title: '垂直主传动心轴',
      subsystem: '轴系支撑',
      specs: '连接阶梯底座与主驱动直齿轮轮系',
      explodeAxis: [0, -0.25, 0],
    },
    new THREE.Vector3(0, -0.25, 0),
    explodables,
  )

  // 3. Adaptive Meridian Cradle Arms (TubeGeometry sweeping from plinth to outer ring trunnions)
  const ringCount = Math.max(2, Math.min(5, Math.round(params.ringCount)))
  const baseRingRadius = 1.05
  const ringStep = 0.31
  const outermostRingRadius = baseRingRadius + (ringCount - 1) * ringStep
  const outerRingRadius = outermostRingRadius + 0.16

  const cradleGroup = new THREE.Group()
  cradleGroup.name = 'MeridianCradle'
  for (const side of [-1, 1] as const) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.44, -2.74, 0),
      new THREE.Vector3(side * (outerRingRadius * 0.92), -2.32, 0),
      new THREE.Vector3(side * (outerRingRadius + 0.16), -1.15, 0),
      new THREE.Vector3(side * (outerRingRadius + 0.16), 0, 0),
    ])
    const armGeo = trackGeo(new THREE.TubeGeometry(curve, 40, 0.048, 14, false))
    const armMesh = new THREE.Mesh(armGeo, secondaryMat)
    armMesh.name = side < 0 ? 'MeridianArmWest' : 'MeridianArmEast'
    cradleGroup.add(armMesh)
    inspectableMeshes.push(armMesh)

    const trunnionSpan = outerRingRadius + 0.18 - outermostRingRadius
    const trunnionGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.072, trunnionSpan, 20))
    trunnionGeo.rotateZ(Math.PI / 2)
    const trunnionMesh = new THREE.Mesh(trunnionGeo, primaryMat)
    trunnionMesh.position.set(side * (outermostRingRadius + trunnionSpan / 2), 0, 0)
    cradleGroup.add(trunnionMesh)
    inspectableMeshes.push(trunnionMesh)
  }
  root.add(cradleGroup)
  attachPartMetadata(
    cradleGroup,
    {
      id: 'meridian-cradle',
      title: '自适应子午线支架臂',
      subsystem: '结构框架 (TubeGeometry)',
      specs: `随外环半径 (${outerRingRadius.toFixed(2)}) 自适应放样扫描`,
      explodeAxis: [0, -0.6, 0],
    },
    new THREE.Vector3(0, -0.65, 0),
    explodables,
  )

  // 4. Nested Calibrated Gimbal Rings
  for (let i = 0; i < ringCount; i += 1) {
    const ringRadius = baseRingRadius + i * ringStep
    const ringWidth = Math.max(0.075, 0.11 - i * 0.006)
    const ringDepth = Math.max(0.06, 0.095 - i * 0.005)
    const ringGeo = trackGeo(createCalibratedRingGeometry(ringRadius, ringWidth, ringDepth))
    const ringMat = i % 2 === 0 ? primaryMat : accentMat

    const pivot = new THREE.Group()
    pivot.name = `GimbalRingPivot_${i + 1}`
    const isOutermost = i === ringCount - 1
    if (isOutermost) {
      // Outermost ring aligns directly with the East/West trunnion axis
      pivot.rotation.set(0.32, 0, 0)
    } else {
      pivot.rotation.set(
        (i % 2 === 0 ? 1 : -1) * (0.28 + i * 0.17),
        i * 0.55,
        (i % 3 === 0 ? 1 : -1) * 0.22,
      )
    }

    const ringMesh = new THREE.Mesh(ringGeo, ringMat)
    ringMesh.name = `CalibratedGimbalRing_${i + 1}`
    pivot.add(ringMesh)
    inspectableMeshes.push(ringMesh)

    // Machined pivot pins on ring poles
    const pinGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, ringWidth + 0.14, 14))
    for (const sign of [-1, 1] as const) {
      const pin = new THREE.Mesh(pinGeo, secondaryMat)
      pin.position.set(0, sign * ringRadius, 0)
      pivot.add(pin)
      inspectableMeshes.push(pin)
    }

    root.add(pivot)
    const speedFactor = (ringCount - i * 0.55) * 0.22 * (i % 2 === 0 ? 1 : -1)
    rings.push({
      pivot,
      speedX: isOutermost ? 0.22 : speedFactor * 0.65,
      speedY: isOutermost ? 0 : speedFactor * 0.9,
      speedZ: isOutermost ? 0 : speedFactor * 0.35,
    })

    const explodeScale = 0.35 + i * 0.38
    attachPartMetadata(
      pivot,
      {
        id: `gimbal-ring-${i + 1}`,
        title: `精密刻度万向环 #${i + 1}`,
        subsystem: '星象轨道环组 (Lathe + 刻度贴图)',
        specs: `半径 R=${ringRadius.toFixed(2)} · 截面 ${ringWidth.toFixed(2)}×${ringDepth.toFixed(2)}`,
        explodeAxis: [0, explodeScale, 0],
      },
      new THREE.Vector3(0, explodeScale, 0),
      explodables,
    )
  }

  // 5. Central GLSL Astrolabe Core & Optical Shell
  const coreGroup = new THREE.Group()
  coreGroup.name = 'AstrolabeCore'

  const coreGeo = trackGeo(new THREE.IcosahedronGeometry(0.4, 5))
  const coreMesh = new THREE.Mesh(coreGeo, coreShader.material)
  coreMesh.name = 'PlasmaCore'
  coreMesh.castShadow = false
  coreMesh.receiveShadow = false
  coreGroup.add(coreMesh)
  inspectableMeshes.push(coreMesh)

  const glassShellGeo = trackGeo(new THREE.IcosahedronGeometry(0.54, 2))
  const glassShellMat = new THREE.MeshPhysicalMaterial({
    name: 'AstrolabeOpticalShell',
    color: finish.accentHex,
    metalness: 0.05,
    roughness: 0.08,
    transmission: 0.78,
    ior: 1.45,
    thickness: 0.45,
    transparent: true,
    opacity: 0.9,
  })
  physicalMaterials.push(glassShellMat)
  materialsToDispose.push(glassShellMat)

  const glassShellMesh = new THREE.Mesh(glassShellGeo, glassShellMat)
  glassShellMesh.name = 'OpticalCoreShell'
  coreGroup.add(glassShellMesh)
  inspectableMeshes.push(glassShellMesh)

  const coreHaloGeo = trackGeo(new THREE.TorusGeometry(0.68, 0.022, 16, 64))
  coreHaloGeo.rotateX(Math.PI / 2)
  const coreHaloMesh = new THREE.Mesh(coreHaloGeo, primaryMat)
  coreHaloMesh.name = 'CoreEquatorialHalo'
  coreGroup.add(coreHaloMesh)
  inspectableMeshes.push(coreHaloMesh)

  root.add(coreGroup)
  attachPartMetadata(
    coreGroup,
    {
      id: 'astrolabe-core',
      title: '日冕电浆核心与光学罩',
      subsystem: 'GLSL 自定义着色器 + PBR 透射',
      specs: 'Vertex 谐波位移 + Fresnel 日冕边缘光 + IOR 1.45 光学罩',
      explodeAxis: [0, 1.85, 0],
    },
    new THREE.Vector3(0, 1.85, 0),
    explodables,
  )

  // 6. Orbiting Procedural Satellites & Orbit Hairlines
  const planetCount = Math.max(1, Math.min(6, Math.round(params.planetCount)))
  const orbitLineMat = new THREE.LineBasicMaterial({
    color: finish.accentHex,
    transparent: true,
    opacity: 0.34,
  })
  materialsToDispose.push(orbitLineMat)

  for (let p = 0; p < planetCount; p += 1) {
    const maxSafeOrbit = Math.max(1.25, outerRingRadius - 0.24)
    const orbitRadius =
      planetCount === 1
        ? (0.9 + maxSafeOrbit) * 0.5
        : 0.9 + (p / (planetCount - 1)) * (maxSafeOrbit - 0.9)
    const tiltX = (rng() - 0.5) * 0.48
    const tiltZ = (rng() - 0.5) * 0.42
    const planetRadius = 0.085 + rng() * 0.075
    const initialAngle = rng() * Math.PI * 2

    const orbitSystem = new THREE.Group()
    orbitSystem.name = `OrbitSystem_${p + 1}`
    orbitSystem.rotation.set(tiltX, 0, tiltZ)

    // Hairline orbit path
    const orbitPoints: THREE.Vector3[] = []
    const orbitSegments = 72
    for (let s = 0; s < orbitSegments; s += 1) {
      const a = (s / orbitSegments) * Math.PI * 2
      orbitPoints.push(new THREE.Vector3(Math.cos(a) * orbitRadius, 0, Math.sin(a) * orbitRadius))
    }
    const orbitLineGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(orbitPoints))
    const orbitLine = new THREE.LineLoop(orbitLineGeo, orbitLineMat)
    orbitSystem.add(orbitLine)

    const arm = new THREE.Group()
    arm.rotation.y = initialAngle

    const planetTexture = textures.planetTextures[p] ?? null
    const planetMat = new THREE.MeshStandardMaterial({
      color: planetTexture ? 0xffffff : finish.accentHex,
      map: planetTexture,
      roughness: 0.46,
      metalness: 0.22,
    })
    standardMaterials.push(planetMat)
    materialsToDispose.push(planetMat)

    const planetGeo = trackGeo(new THREE.SphereGeometry(planetRadius, 28, 20))
    const planetMesh = new THREE.Mesh(planetGeo, planetMat)
    planetMesh.position.set(orbitRadius, 0, 0)
    planetMesh.name = `ProceduralPlanet_${p + 1}`
    arm.add(planetMesh)
    inspectableMeshes.push(planetMesh)

    // Optional planetary ring on selected satellites
    if (p % 2 === 1) {
      const pRingGeo = trackGeo(new THREE.RingGeometry(planetRadius * 1.4, planetRadius * 2.1, 40))
      pRingGeo.rotateX(Math.PI / 2 - 0.35)
      const pRingMat = new THREE.MeshStandardMaterial({
        color: finish.primaryHex,
        side: THREE.DoubleSide,
        roughness: 0.35,
        metalness: 0.65,
        transparent: true,
        opacity: 0.78,
      })
      standardMaterials.push(pRingMat)
      materialsToDispose.push(pRingMat)
      const pRingMesh = new THREE.Mesh(pRingGeo, pRingMat)
      planetMesh.add(pRingMesh)
    }

    // Optional orbiting sub-moon
    let moonPivot: THREE.Group | null = null
    if (p % 3 === 0) {
      moonPivot = new THREE.Group()
      moonPivot.position.copy(planetMesh.position)
      const moonGeo = trackGeo(new THREE.SphereGeometry(planetRadius * 0.28, 16, 12))
      const moonMesh = new THREE.Mesh(moonGeo, primaryMat)
      moonMesh.position.set(planetRadius * 2.25, 0.03, 0)
      moonPivot.add(moonMesh)
      arm.add(moonPivot)
      inspectableMeshes.push(moonMesh)
    }

    orbitSystem.add(arm)
    root.add(orbitSystem)

    orbits.push({
      arm,
      planet: planetMesh,
      moonPivot,
      angularSpeed: (0.42 + (planetCount - p) * 0.14) * (p % 2 === 0 ? 1 : -0.8),
      spinSpeed: 0.8 + rng() * 1.1,
      initialAngle,
    })

    const expVec = new THREE.Vector3(
      Math.cos(initialAngle) * (0.4 + p * 0.22),
      0.5 + p * 0.28,
      Math.sin(initialAngle) * (0.4 + p * 0.22),
    )
    attachPartMetadata(
      orbitSystem,
      {
        id: `satellite-${p + 1}`,
        title: `程序化星体节点 #${p + 1}`,
        subsystem: '天体轨道系统 (Canvas 纹理)',
        specs: `轨道半径 ${orbitRadius.toFixed(2)} · 球体半径 ${planetRadius.toFixed(3)}`,
        explodeAxis: [expVec.x, expVec.y, expVec.z],
      },
      expVec,
      explodables,
    )
  }

  // Compute aggregate mesh statistics
  let totalVertices = 0
  let totalTriangles = 0
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const geo = obj.geometry
      const posAttr = geo.getAttribute('position')
      if (posAttr) {
        totalVertices += posAttr.count
      }
      if (geo.index) {
        totalTriangles += Math.round(geo.index.count / 3)
      } else if (posAttr) {
        totalTriangles += Math.round(posAttr.count / 3)
      }
    }
  })

  return {
    root,
    gears,
    rings,
    orbits,
    explodables,
    inspectableMeshes,
    standardMaterials,
    physicalMaterials,
    secondaryGearTeeth: secondaryTeeth,
    triangles: totalTriangles,
    vertices: totalVertices,
    dispose() {
      for (const geo of geometriesToDispose) {
        geo.dispose()
      }
      for (const mat of materialsToDispose) {
        mat.dispose()
      }
    },
  }
}

export function applyExplodeFactor(assembly: AstrolabeAssembly, factor: number): void {
  const clamped = Math.max(0, Math.min(1.5, factor))
  for (const entry of assembly.explodables) {
    entry.object.position.copy(entry.basePosition).addScaledVector(entry.explodeOffset, clamped)
  }
}

export function getMeshGeometryStats(mesh: THREE.Mesh): { vertices: number; triangles: number } {
  const posAttr = mesh.geometry.getAttribute('position')
  const vertices = posAttr ? posAttr.count : 0
  const triangles = mesh.geometry.index
    ? Math.round(mesh.geometry.index.count / 3)
    : Math.round(vertices / 3)
  return { vertices, triangles }
}
