import * as THREE from 'three'
import { BIKE_PAINTS } from './presets'
import type { BikePaintId } from './types'

export interface TwoBoneIKResult {
  readonly kneeX: number
  readonly kneeY: number
  readonly thighAngle: number
  readonly shinAngle: number
}

/**
 * Analytical 2-bone inverse kinematics in the XY cycling plane.
 * Bends the knee forward (+X) so both pelican webbed feet stay locked onto rotating pedals.
 */
export function solveTwoBoneIK2D(
  hipX: number,
  hipY: number,
  targetX: number,
  targetY: number,
  thighLen: number,
  shinLen: number,
): TwoBoneIKResult {
  const dx = targetX - hipX
  const dy = targetY - hipY
  const minDist = Math.abs(thighLen - shinLen) + 0.02
  const maxDist = thighLen + shinLen - 0.01
  const dist = Math.max(minDist, Math.min(maxDist, Math.hypot(dx, dy)))

  const baseAngle = Math.atan2(dy, dx)
  const cosAlpha = Math.max(
    -1,
    Math.min(1, (thighLen * thighLen + dist * dist - shinLen * shinLen) / (2 * thighLen * dist)),
  )
  const alpha = Math.acos(cosAlpha)
  const thighAngle = baseAngle + alpha

  const kneeX = hipX + Math.cos(thighAngle) * thighLen
  const kneeY = hipY + Math.sin(thighAngle) * thighLen
  const shinAngle = Math.atan2(targetY - kneeY, targetX - kneeX)

  return { kneeX, kneeY, thighAngle, shinAngle }
}

export interface PelicanLegRig {
  readonly side: -1 | 1
  readonly hipX: number
  readonly hipY: number
  readonly z: number
  readonly thighLen: number
  readonly shinLen: number
  readonly thighPivot: THREE.Group
  readonly shinPivot: THREE.Group
  readonly footGroup: THREE.Group
}

export interface PelicanCyclistRig {
  readonly root: THREE.Group
  readonly frameMaterial: THREE.MeshStandardMaterial
  readonly fenderMaterial: THREE.MeshStandardMaterial
  readonly gripMaterial: THREE.MeshStandardMaterial
  readonly headlightLensMat: THREE.MeshStandardMaterial
  readonly headlightBeamMat: THREE.MeshBasicMaterial
  readonly headlightSpot: THREE.SpotLight
  readonly rearWheel: THREE.Group
  readonly frontWheel: THREE.Group
  readonly frontAssembly: THREE.Group
  readonly crankGroup: THREE.Group
  readonly leftPedal: THREE.Group
  readonly rightPedal: THREE.Group
  readonly bellCap: THREE.Mesh
  readonly basketFishGroup: THREE.Group
  readonly pelicanBodyGroup: THREE.Group
  readonly headGroup: THREE.Group
  readonly lowerJawGroup: THREE.Group
  readonly pouchMesh: THREE.Mesh
  readonly accessoriesGroup: THREE.Group
  readonly leftWingPivot: THREE.Group
  readonly rightWingPivot: THREE.Group
  readonly legs: readonly [PelicanLegRig, PelicanLegRig]
  readonly bbX: number
  readonly bbY: number
  readonly crankRadius: number
  readonly wheelRadius: number
  readonly triangles: number
  readonly vertices: number
  applyPaint(paintId: BikePaintId): void
  updateKinematics(
    wheelAngle: number,
    crankAngle: number,
    steerAngle: number,
    elapsedSec: number,
    breezeStrength: number,
    cheerProgress: number,
  ): void
  dispose(): void
}

function createWebbedFootGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  // Heel at (0, 0), three splayed webbed toes pointing along +X
  shape.moveTo(-0.04, -0.03)
  shape.lineTo(0.22, -0.115)
  shape.quadraticCurveTo(0.16, -0.055, 0.25, 0)
  shape.quadraticCurveTo(0.16, 0.055, 0.22, 0.115)
  shape.lineTo(-0.04, 0.03)
  shape.quadraticCurveTo(-0.07, 0, -0.04, -0.03)

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  })
  geo.rotateX(Math.PI / 2)
  geo.translate(0, 0.02, 0)
  geo.computeVertexNormals()
  return geo
}

function createWingBladeGeometry(length: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(0, 0.08)
  shape.quadraticCurveTo(length * 0.45, 0.14, length * 0.92, 0.05)
  shape.quadraticCurveTo(length * 1.04, 0.01, length * 0.96, -0.06)
  shape.quadraticCurveTo(length * 0.58, -0.18, length * 0.14, -0.15)
  shape.quadraticCurveTo(-0.04, -0.08, 0, 0.08)

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 2,
  })
  geo.translate(0, 0, -0.025)
  geo.computeVertexNormals()
  return geo
}

function createStrawHatGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.16),
    new THREE.Vector2(0.11, 0.155),
    new THREE.Vector2(0.165, 0.13),
    new THREE.Vector2(0.18, 0.04),
    new THREE.Vector2(0.24, 0.02),
    new THREE.Vector2(0.35, -0.01),
    new THREE.Vector2(0.39, 0.01),
    new THREE.Vector2(0.38, -0.02),
    new THREE.Vector2(0.23, 0.0),
    new THREE.Vector2(0.16, 0.02),
  ]
  const geo = new THREE.LatheGeometry(pts, 36)
  geo.computeVertexNormals()
  return geo
}

function createPelicanBodyGeometry(): THREE.LatheGeometry {
  // Plump teardrop torso profile revolved around Y, then rotated into +X spine axis
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.52),
    new THREE.Vector2(0.13, -0.44),
    new THREE.Vector2(0.27, -0.25),
    new THREE.Vector2(0.34, -0.02),
    new THREE.Vector2(0.33, 0.22),
    new THREE.Vector2(0.25, 0.4),
    new THREE.Vector2(0.12, 0.5),
    new THREE.Vector2(0.001, 0.53),
  ]
  const geo = new THREE.LatheGeometry(pts, 32)
  geo.rotateZ(-Math.PI / 2)
  geo.scale(1.06, 0.92, 0.88)
  geo.computeVertexNormals()
  return geo
}

function createGularPouchGeometry(): THREE.BufferGeometry {
  // Sculpted plump pouch suspended below the lower pelican mandible (x: 0..0.78, y <= 0)
  const segX = 18
  const segR = 14
  const positions: number[] = []
  const indices: number[] = []

  for (let ix = 0; ix <= segX; ix += 1) {
    const t = ix / segX
    const x = t * 0.78
    // Width tapers gently toward beak tip
    const halfWidth = Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.095 + (1 - t) * 0.04
    // Deepest pouch belly hangs around t = 0.38
    const depth = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.28 + Math.sin(t * Math.PI) * 0.04

    for (let ir = 0; ir <= segR; ir += 1) {
      const a = (ir / segR) * Math.PI // 0 = right rim, pi/2 = pouch bottom, pi = left rim
      const z = Math.cos(a) * halfWidth
      const y = -Math.sin(a) * depth
      positions.push(x, y, z)
    }
  }

  const stride = segR + 1
  for (let ix = 0; ix < segX; ix += 1) {
    for (let ir = 0; ir < segR; ir += 1) {
      const a = ix * stride + ir
      const b = a + 1
      const c = (ix + 1) * stride + ir
      const d = c + 1
      indices.push(a, b, d)
      indices.push(a, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function createTubeSegment(
  points: readonly THREE.Vector3[],
  radius: number,
  tubularSegments = 20,
  radialSegments = 10,
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([...points])
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false)
}

export function buildPelicanCyclist(initialPaint: BikePaintId = 'coral'): PelicanCyclistRig {
  const root = new THREE.Group()
  root.name = 'PelicanCyclistRig'

  const paint = BIKE_PAINTS[initialPaint]
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g)
    return g
  }
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m)
    return m
  }

  // Shared Bicycle & Pelican PBR Materials
  const frameMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: paint.frameHex,
      roughness: 0.28,
      metalness: 0.52,
    }),
  )
  const fenderMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: paint.fenderHex,
      roughness: 0.34,
      metalness: 0.25,
    }),
  )
  const gripMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: paint.gripHex,
      roughness: 0.72,
      metalness: 0.08,
    }),
  )
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6ecee,
      roughness: 0.16,
      metalness: 0.92,
    }),
  )
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2f32,
      roughness: 0.86,
      metalness: 0.05,
    }),
  )
  const whitewallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4efe3,
      roughness: 0.76,
      metalness: 0.04,
    }),
  )
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdca950,
      roughness: 0.24,
      metalness: 0.86,
    }),
  )
  const wickerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc59a63,
      roughness: 0.88,
      metalness: 0.03,
    }),
  )
  const headlightLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8df,
      emissive: 0xffd27d,
      emissiveIntensity: 0.4,
      roughness: 0.15,
      metalness: 0.1,
    }),
  )

  // Pelican Materials
  const featherWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7f4ec,
      roughness: 0.76,
      metalness: 0.02,
    }),
  )
  const featherSilverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9e1e3,
      roughness: 0.78,
      metalness: 0.03,
    }),
  )
  const featherTipDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f3a40,
      roughness: 0.72,
      metalness: 0.05,
    }),
  )
  const beakUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2c874,
      roughness: 0.42,
      metalness: 0.08,
    }),
  )
  const beakHookMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc6843,
      roughness: 0.38,
      metalness: 0.08,
    }),
  )
  const pouchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf0934d,
      roughness: 0.48,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  )
  const legOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe68438,
      roughness: 0.58,
      metalness: 0.04,
    }),
  )
  const eyeDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111518,
      roughness: 0.12,
      metalness: 0.25,
    }),
  )
  const strawMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3c382,
      roughness: 0.85,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  )
  const ribbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b9b96,
      roughness: 0.6,
    }),
  )
  const sunglassesLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x163844,
      roughness: 0.08,
      metalness: 0.75,
    }),
  )

  // =========================================================================
  // 1. VINTAGE BEACH CRUISER BICYCLE
  // =========================================================================
  const wheelRadius = 0.62
  const rearHubPos = new THREE.Vector3(-0.98, wheelRadius, 0)
  const frontHubPos = new THREE.Vector3(1.02, wheelRadius, 0)
  const bbX = -0.18
  const bbY = 0.56
  const crankRadius = 0.23

  const tireGeo = trackGeo(new THREE.TorusGeometry(0.555, 0.065, 16, 48))
  const whitewallGeo = trackGeo(new THREE.TorusGeometry(0.515, 0.022, 10, 48))
  const rimGeo = trackGeo(new THREE.TorusGeometry(0.49, 0.018, 10, 48))
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.15, 16))
  hubGeo.rotateX(Math.PI / 2)
  const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.96, 5))

  function createWheel(name: string): THREE.Group {
    const wg = new THREE.Group()
    wg.name = name

    const tire = new THREE.Mesh(tireGeo, tireMat)
    tire.castShadow = true
    tire.receiveShadow = true
    wg.add(tire)

    for (const side of [-1, 1] as const) {
      const ww = new THREE.Mesh(whitewallGeo, whitewallMat)
      ww.position.z = side * 0.042
      wg.add(ww)
    }

    const rim = new THREE.Mesh(rimGeo, chromeMat)
    wg.add(rim)

    const hub = new THREE.Mesh(hubGeo, chromeMat)
    wg.add(hub)

    for (let s = 0; s < 8; s += 1) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat)
      spoke.rotation.z = (s / 8) * Math.PI
      wg.add(spoke)
    }
    return wg
  }

  const bikeGroup = new THREE.Group()
  bikeGroup.name = 'BeachCruiserBicycle'
  root.add(bikeGroup)

  const rearWheel = createWheel('RearWheel')
  rearWheel.position.copy(rearHubPos)
  bikeGroup.add(rearWheel)

  // Rear curved mudguard / fender
  const fenderGeo = trackGeo(new THREE.TorusGeometry(0.655, 0.042, 10, 28, Math.PI * 0.72))
  const rearFender = new THREE.Mesh(fenderGeo, fenderMaterial)
  rearFender.position.copy(rearHubPos)
  rearFender.rotation.z = Math.PI * 0.24
  rearFender.castShadow = true
  bikeGroup.add(rearFender)

  // Frame main tubes (Curved Beach Cruiser Silhouette!)
  const topTubeGeo = trackGeo(
    createTubeSegment(
      [
        new THREE.Vector3(-0.42, 1.28, 0),
        new THREE.Vector3(0.14, 1.38, 0),
        new THREE.Vector3(0.65, 1.46, 0),
      ],
      0.032,
      20,
      10,
    ),
  )
  const downTubeGeo = trackGeo(
    createTubeSegment(
      [
        new THREE.Vector3(bbX, bbY, 0),
        new THREE.Vector3(0.32, 0.8, 0),
        new THREE.Vector3(0.75, 1.15, 0),
      ],
      0.034,
      20,
      10,
    ),
  )
  const midCruiserArcGeo = trackGeo(
    createTubeSegment(
      [
        new THREE.Vector3(-0.37, 1.14, 0),
        new THREE.Vector3(0.18, 1.24, 0),
        new THREE.Vector3(0.69, 1.34, 0),
      ],
      0.018,
      18,
      8,
    ),
  )
  const seatTubeGeo = trackGeo(
    createTubeSegment(
      [new THREE.Vector3(bbX, bbY, 0), new THREE.Vector3(-0.44, 1.34, 0)],
      0.03,
      12,
      10,
    ),
  )
  const headTubeGeo = trackGeo(
    createTubeSegment(
      [new THREE.Vector3(0.77, 1.07, 0), new THREE.Vector3(0.62, 1.54, 0)],
      0.038,
      10,
      12,
    ),
  )

  for (const geo of [topTubeGeo, downTubeGeo, midCruiserArcGeo, seatTubeGeo, headTubeGeo]) {
    const m = new THREE.Mesh(geo, frameMaterial)
    m.castShadow = true
    m.receiveShadow = true
    bikeGroup.add(m)
  }

  // Rear stays (chainstays + seatstays)
  for (const side of [-1, 1] as const) {
    const chainstay = new THREE.Mesh(
      trackGeo(
        createTubeSegment(
          [
            new THREE.Vector3(bbX, bbY, side * 0.05),
            new THREE.Vector3(-0.58, 0.56, side * 0.085),
            new THREE.Vector3(rearHubPos.x, rearHubPos.y, side * 0.085),
          ],
          0.019,
          14,
          8,
        ),
      ),
      frameMaterial,
    )
    chainstay.castShadow = true
    bikeGroup.add(chainstay)

    const seatstay = new THREE.Mesh(
      trackGeo(
        createTubeSegment(
          [
            new THREE.Vector3(-0.42, 1.26, side * 0.03),
            new THREE.Vector3(-0.72, 0.96, side * 0.08),
            new THREE.Vector3(rearHubPos.x, rearHubPos.y, side * 0.085),
          ],
          0.018,
          14,
          8,
        ),
      ),
      frameMaterial,
    )
    seatstay.castShadow = true
    bikeGroup.add(seatstay)
  }

  // Seatpost & Broad Vintage Leather Cruiser Saddle
  const seatPost = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 10)),
    chromeMat,
  )
  seatPost.position.set(-0.45, 1.34, 0)
  seatPost.rotation.z = 0.28
  bikeGroup.add(seatPost)

  const saddleGeo = trackGeo(new THREE.SphereGeometry(0.2, 18, 12))
  saddleGeo.scale(1.38, 0.34, 1.12)
  const saddle = new THREE.Mesh(saddleGeo, gripMaterial)
  saddle.position.set(-0.48, 1.42, 0)
  saddle.castShadow = true
  bikeGroup.add(saddle)

  // Bottom Bracket Shell, Chainring, Chain, Crankset & Level Pedals
  const bbShell = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 16).rotateX(Math.PI / 2)),
    chromeMat,
  )
  bbShell.position.set(bbX, bbY, 0)
  bikeGroup.add(bbShell)

  // Stylized Chain Guard / Upper & Lower Chain Strands
  const chainMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3f474a, roughness: 0.45, metalness: 0.78 }),
  )
  const upperChain = new THREE.Mesh(
    trackGeo(
      createTubeSegment(
        [
          new THREE.Vector3(rearHubPos.x, rearHubPos.y + 0.08, 0.1),
          new THREE.Vector3(bbX, bbY + 0.15, 0.1),
        ],
        0.012,
        6,
        6,
      ),
    ),
    chainMat,
  )
  const lowerChain = new THREE.Mesh(
    trackGeo(
      createTubeSegment(
        [
          new THREE.Vector3(rearHubPos.x, rearHubPos.y - 0.08, 0.1),
          new THREE.Vector3(bbX, bbY - 0.15, 0.1),
        ],
        0.012,
        6,
        6,
      ),
    ),
    chainMat,
  )
  bikeGroup.add(upperChain, lowerChain)

  const crankGroup = new THREE.Group()
  crankGroup.name = 'Crankset'
  crankGroup.position.set(bbX, bbY, 0)
  bikeGroup.add(crankGroup)

  const sprocket = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.155, 0.155, 0.022, 24).rotateX(Math.PI / 2)),
    chromeMat,
  )
  sprocket.position.z = 0.095
  crankGroup.add(sprocket)

  const crankArmGeo = trackGeo(new THREE.BoxGeometry(crankRadius + 0.05, 0.036, 0.024))
  const pedalPlateGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.028, 0.1))

  const rightCrankArm = new THREE.Mesh(crankArmGeo, chromeMat)
  rightCrankArm.position.set(crankRadius * 0.5, 0, 0.125)
  crankGroup.add(rightCrankArm)

  const leftCrankArm = new THREE.Mesh(crankArmGeo, chromeMat)
  leftCrankArm.position.set(-crankRadius * 0.5, 0, -0.125)
  crankGroup.add(leftCrankArm)

  const rightPedal = new THREE.Group()
  rightPedal.position.set(crankRadius, 0, 0.2)
  const rightPedalMesh = new THREE.Mesh(pedalPlateGeo, tireMat)
  rightPedalMesh.castShadow = true
  rightPedal.add(rightPedalMesh)
  crankGroup.add(rightPedal)

  const leftPedal = new THREE.Group()
  leftPedal.position.set(-crankRadius, 0, -0.2)
  const leftPedalMesh = new THREE.Mesh(pedalPlateGeo, tireMat)
  leftPedalMesh.castShadow = true
  leftPedal.add(leftPedalMesh)
  crankGroup.add(leftPedal)

  // Front Steering Assembly (Fork + Front Wheel + Fender + Swept Handlebars + Basket + Bell + Headlight)
  const frontAssembly = new THREE.Group()
  frontAssembly.name = 'FrontSteeringAssembly'
  frontAssembly.position.set(0.71, 0, 0)
  bikeGroup.add(frontAssembly)

  const localFrontHub = new THREE.Vector3(frontHubPos.x - 0.71, frontHubPos.y, 0)
  const frontWheel = createWheel('FrontWheel')
  frontWheel.position.copy(localFrontHub)
  frontAssembly.add(frontWheel)

  const frontFender = new THREE.Mesh(fenderGeo, fenderMaterial)
  frontFender.position.copy(localFrontHub)
  frontFender.rotation.z = Math.PI * 0.16
  frontFender.castShadow = true
  frontAssembly.add(frontFender)

  // Front Fork Blades
  for (const side of [-1, 1] as const) {
    const forkBlade = new THREE.Mesh(
      trackGeo(
        createTubeSegment(
          [
            new THREE.Vector3(0.06, 1.09, side * 0.04),
            new THREE.Vector3(0.18, 0.85, side * 0.085),
            new THREE.Vector3(localFrontHub.x, localFrontHub.y, side * 0.085),
          ],
          0.022,
          14,
          8,
        ),
      ),
      frameMaterial,
    )
    forkBlade.castShadow = true
    frontAssembly.add(forkBlade)
  }

  // Stem & Swept-Back Beach Cruiser Handlebars
  const stem = new THREE.Mesh(
    trackGeo(
      createTubeSegment(
        [new THREE.Vector3(-0.09, 1.5, 0), new THREE.Vector3(-0.14, 1.75, 0)],
        0.024,
        8,
        10,
      ),
    ),
    chromeMat,
  )
  frontAssembly.add(stem)

  for (const side of [-1, 1] as const) {
    const barTube = new THREE.Mesh(
      trackGeo(
        createTubeSegment(
          [
            new THREE.Vector3(-0.14, 1.74, 0),
            new THREE.Vector3(-0.08, 1.78, side * 0.24),
            new THREE.Vector3(-0.22, 1.78, side * 0.42),
            new THREE.Vector3(-0.36, 1.76, side * 0.46),
          ],
          0.018,
          18,
          8,
        ),
      ),
      chromeMat,
    )
    barTube.castShadow = true
    frontAssembly.add(barTube)

    const grip = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.17, 12).rotateZ(Math.PI / 2)),
      gripMaterial,
    )
    grip.position.set(-0.32, 1.765, side * 0.45)
    grip.rotation.y = side * 0.26
    frontAssembly.add(grip)
  }

  // Brass Handlebar Bell on Right Side
  const bellBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.04, 0.044, 0.02, 16)),
    chromeMat,
  )
  bellBase.position.set(-0.13, 1.81, 0.28)
  frontAssembly.add(bellBase)

  const bellCap = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.045, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
    brassMat,
  )
  bellCap.position.set(-0.13, 1.815, 0.28)
  frontAssembly.add(bellCap)

  // Chrome Headlight + Night SpotLight
  const lampHousing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.052, 0.11, 16).rotateZ(Math.PI / 2)),
    chromeMat,
  )
  lampHousing.position.set(0.24, 1.24, 0)
  frontAssembly.add(lampHousing)

  const lampLens = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.064, 16).rotateY(Math.PI / 2)),
    headlightLensMat,
  )
  lampLens.position.set(0.296, 1.24, 0)
  frontAssembly.add(lampLens)

  const headlightSpot = new THREE.SpotLight(0xffe4a8, 0, 14, Math.PI * 0.26, 0.55, 1.4)
  headlightSpot.position.set(0.32, 1.24, 0)
  headlightSpot.target.position.set(5.5, 0.05, 0)
  frontAssembly.add(headlightSpot)
  frontAssembly.add(headlightSpot.target)

  // Soft volumetric headlight beam cone visible at dusk & night
  const headlightBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe8a8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  )
  const headlightBeamGeo = trackGeo(new THREE.ConeGeometry(0.92, 4.4, 18, 1, true))
  headlightBeamGeo.rotateZ(Math.PI / 2)
  headlightBeamGeo.translate(2.2, 0, 0)
  const headlightBeamMesh = new THREE.Mesh(headlightBeamGeo, headlightBeamMat)
  headlightBeamMesh.position.set(0.32, 1.24, 0)
  headlightBeamMesh.rotation.z = -0.22
  frontAssembly.add(headlightBeamMesh)

  // Front Wicker Basket + Rolled Towel + Cheeky Fish!
  const basketGroup = new THREE.Group()
  basketGroup.name = 'FrontWickerBasket'
  basketGroup.position.set(0.25, 1.5, 0)
  frontAssembly.add(basketGroup)

  const basketBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.26, 0.42)), wickerMat)
  basketBody.castShadow = true
  basketGroup.add(basketBody)

  const basketRim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.37, 0.038, 0.45)), gripMaterial)
  basketRim.position.y = 0.135
  basketGroup.add(basketRim)

  // Rolled striped beach towel inside basket
  const towelRoll = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 14).rotateX(Math.PI / 2)),
    ribbonMat,
  )
  towelRoll.position.set(-0.04, 0.15, 0)
  basketGroup.add(towelRoll)

  // Shiny Blue-Silver Coastal Fish peeking out of the basket
  const basketFishGroup = new THREE.Group()
  basketFishGroup.name = 'BasketFish'
  basketFishGroup.position.set(0.05, 0.21, 0.07)
  basketFishGroup.rotation.set(0.2, 0.3, -0.58)
  basketGroup.add(basketFishGroup)

  const fishMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4ca3c4, roughness: 0.22, metalness: 0.58 }),
  )
  const fishBodyGeo = trackGeo(new THREE.SphereGeometry(0.08, 16, 12))
  fishBodyGeo.scale(1.9, 0.72, 0.46)
  const fishBody = new THREE.Mesh(fishBodyGeo, fishMat)
  basketFishGroup.add(fishBody)

  const fishTail = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.07, 0.12, 4).rotateZ(Math.PI / 2)),
    fishMat,
  )
  fishTail.position.x = -0.17
  basketFishGroup.add(fishTail)

  const fishEye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.016, 8, 8)), eyeDarkMat)
  fishEye.position.set(0.09, 0.02, 0.032)
  basketFishGroup.add(fishEye)

  // =========================================================================
  // 2. HERO SCULPTED PELICAN WITH 2-BONE IK LEGS & HANDLEBAR WINGS
  // =========================================================================
  const pelicanBodyGroup = new THREE.Group()
  pelicanBodyGroup.name = 'PelicanHero'
  root.add(pelicanBodyGroup)

  // Plump Sculpted Torso sitting cleanly on the broad leather saddle
  const torso = new THREE.Mesh(trackGeo(createPelicanBodyGeometry()), featherWhiteMat)
  torso.position.set(-0.47, 1.66, 0)
  torso.rotation.z = 0.42
  torso.castShadow = true
  torso.receiveShadow = true
  pelicanBodyGroup.add(torso)

  // Soft silver folded mantle over back
  const mantleGeo = trackGeo(new THREE.SphereGeometry(0.28, 20, 14))
  mantleGeo.scale(1.45, 0.62, 0.96)
  const mantle = new THREE.Mesh(mantleGeo, featherSilverMat)
  mantle.position.set(-0.56, 1.76, 0)
  mantle.rotation.z = 0.42
  mantle.castShadow = true
  pelicanBodyGroup.add(mantle)

  // Upturned Tail Feather Plumes
  const tailPlumeGeo = trackGeo(new THREE.ConeGeometry(0.065, 0.34, 6))
  for (let t = -2; t <= 2; t += 1) {
    const plume = new THREE.Mesh(
      tailPlumeGeo,
      Math.abs(t) === 2 ? featherTipDarkMat : featherWhiteMat,
    )
    plume.position.set(-0.95, 1.6 + Math.abs(t) * 0.01, t * 0.055)
    plume.rotation.z = 1.25
    plume.rotation.y = t * 0.14
    plume.castShadow = true
    pelicanBodyGroup.add(plume)
  }

  // Graceful S-Curved Pelican Neck
  const neckGeo = trackGeo(
    createTubeSegment(
      [
        new THREE.Vector3(-0.22, 1.84, 0),
        new THREE.Vector3(-0.34, 2.16, 0),
        new THREE.Vector3(-0.18, 2.44, 0),
        new THREE.Vector3(-0.04, 2.54, 0),
      ],
      0.135,
      24,
      14,
    ),
  )
  const neckMesh = new THREE.Mesh(neckGeo, featherWhiteMat)
  neckMesh.castShadow = true
  pelicanBodyGroup.add(neckMesh)

  // Feathered Chest Collar Blending Neck to Torso
  const chestPuff = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.22, 18, 14)),
    featherWhiteMat,
  )
  chestPuff.position.set(-0.22, 1.82, 0)
  chestPuff.scale.set(1.05, 1.12, 0.94)
  pelicanBodyGroup.add(chestPuff)

  // Head Group (bobs & tilts expressively)
  const headGroup = new THREE.Group()
  headGroup.name = 'PelicanHead'
  headGroup.position.set(-0.03, 2.56, 0)
  pelicanBodyGroup.add(headGroup)

  const skullGeo = trackGeo(new THREE.SphereGeometry(0.205, 24, 18))
  skullGeo.scale(1.16, 0.96, 0.92)
  const skull = new THREE.Mesh(skullGeo, featherWhiteMat)
  skull.castShadow = true
  headGroup.add(skull)

  // Windswept Head Crest Tufts at Back of Crown
  const tuftGeo = trackGeo(new THREE.ConeGeometry(0.045, 0.22, 6))
  for (let k = 0; k < 3; k += 1) {
    const tuft = new THREE.Mesh(tuftGeo, featherWhiteMat)
    tuft.position.set(-0.17, 0.12 - k * 0.04, (k - 1) * 0.03)
    tuft.rotation.z = 1.15 + k * 0.18
    headGroup.add(tuft)
  }

  // Expressive Eyes with Warm Orbital Ring + Specular Catchlight
  const orbitalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf7d780, roughness: 0.5 }))
  const catchlightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }))
  for (const side of [-1, 1] as const) {
    const ring = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.054, 14, 10)), orbitalMat)
    ring.position.set(0.08, 0.045, side * 0.145)
    headGroup.add(ring)

    const eyeball = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.04, 14, 10)), eyeDarkMat)
    eyeball.position.set(0.095, 0.048, side * 0.165)
    headGroup.add(eyeball)

    const glint = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.013, 8, 8)), catchlightMat)
    glint.position.set(0.12, 0.064, side * 0.19)
    headGroup.add(glint)
  }

  // Iconic Long Pelican Upper Beak + Curved Coral Nail Hook
  const upperBeakGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.095, 0.86, 16))
  upperBeakGeo.rotateZ(-Math.PI / 2)
  upperBeakGeo.scale(1, 0.52, 1.08)
  const upperBeak = new THREE.Mesh(upperBeakGeo, beakUpperMat)
  upperBeak.position.set(0.56, 0.015, 0)
  upperBeak.rotation.z = -0.055
  upperBeak.castShadow = true
  headGroup.add(upperBeak)

  // Ridge highlight along top of upper beak
  const ridgeGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.03, 0.82, 10).rotateZ(-Math.PI / 2))
  const ridge = new THREE.Mesh(ridgeGeo, beakHookMat)
  ridge.position.set(0.55, 0.042, 0)
  ridge.rotation.z = -0.055
  headGroup.add(ridge)

  // Signature downward-curved coral nail hook at beak tip
  const beakHook = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.036, 0.095, 10)), beakHookMat)
  beakHook.position.set(0.99, -0.045, 0)
  beakHook.rotation.z = Math.PI + 0.25
  headGroup.add(beakHook)

  // Hinged Lower Mandible + Iconic Plump Golden-Orange Gular Throat Pouch!
  const lowerJawGroup = new THREE.Group()
  lowerJawGroup.name = 'PelicanLowerJawAndPouch'
  lowerJawGroup.position.set(0.16, -0.035, 0)
  headGroup.add(lowerJawGroup)

  const lowerRimGeo = trackGeo(
    createTubeSegment(
      [
        new THREE.Vector3(0, 0, -0.075),
        new THREE.Vector3(0.45, -0.015, -0.055),
        new THREE.Vector3(0.79, -0.02, 0),
        new THREE.Vector3(0.45, -0.015, 0.055),
        new THREE.Vector3(0, 0, 0.075),
      ],
      0.016,
      20,
      8,
    ),
  )
  const lowerRim = new THREE.Mesh(lowerRimGeo, beakHookMat)
  lowerJawGroup.add(lowerRim)

  const pouchMesh = new THREE.Mesh(trackGeo(createGularPouchGeometry()), pouchMat)
  pouchMesh.name = 'PelicanThroatPouch'
  pouchMesh.castShadow = true
  lowerJawGroup.add(pouchMesh)

  // Toggleable Coastal Accessories: Straw Hat + Retro Round Sunglasses
  const accessoriesGroup = new THREE.Group()
  accessoriesGroup.name = 'CoastalAccessories'
  headGroup.add(accessoriesGroup)

  const hatGroup = new THREE.Group()
  hatGroup.position.set(-0.04, 0.16, 0)
  hatGroup.rotation.z = 0.24
  const strawHat = new THREE.Mesh(trackGeo(createStrawHatGeometry()), strawMat)
  strawHat.castShadow = true
  hatGroup.add(strawHat)

  const hatBand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.184, 0.192, 0.045, 28)),
    ribbonMat,
  )
  hatBand.position.y = 0.052
  hatGroup.add(hatBand)
  accessoriesGroup.add(hatGroup)

  // Retro Round Coastal Sunglasses perched crisply outside the eyes with gold temples
  const shadesGroup = new THREE.Group()
  shadesGroup.position.set(0.11, 0.048, 0)
  for (const side of [-1, 1] as const) {
    const frameRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.06, 0.01, 8, 24).rotateY(Math.PI / 2)),
      brassMat,
    )
    frameRing.position.set(0.02, 0, side * 0.195)
    frameRing.rotation.y = -side * 0.58
    shadesGroup.add(frameRing)

    const lens = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.056, 20).rotateY(Math.PI / 2)),
      sunglassesLensMat,
    )
    lens.position.set(0.024, 0, side * 0.198)
    lens.rotation.y = -side * 0.58
    shadesGroup.add(lens)

    const templeArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 6).rotateZ(Math.PI / 2)),
      brassMat,
    )
    templeArm.position.set(-0.08, 0.01, side * 0.185)
    shadesGroup.add(templeArm)
  }
  const bridge = new THREE.Mesh(
    trackGeo(
      createTubeSegment(
        [
          new THREE.Vector3(0.04, 0.015, -0.15),
          new THREE.Vector3(0.12, 0.025, 0),
          new THREE.Vector3(0.04, 0.015, 0.15),
        ],
        0.008,
        10,
        6,
      ),
    ),
    brassMat,
  )
  shadesGroup.add(bridge)
  accessoriesGroup.add(shadesGroup)

  // Articulated Feathered Wings (Reach cleanly from shoulders to cruiser handlebar grips)
  const wingBladeGeo = trackGeo(createWingBladeGeometry(0.68))
  const featherBladeGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.055, 0.022))

  function createWingPivot(side: -1 | 1): THREE.Group {
    const pivot = new THREE.Group()
    pivot.name = side < 0 ? 'LeftWingPivot' : 'RightWingPivot'
    pivot.position.set(-0.26, 1.84, side * 0.25)

    const blade = new THREE.Mesh(wingBladeGeo, featherWhiteMat)
    blade.castShadow = true
    pivot.add(blade)

    // Classic White Pelican dark-charcoal primary wingtip feathers!
    for (let f = 0; f < 3; f += 1) {
      const tip = new THREE.Mesh(featherBladeGeo, featherTipDarkMat)
      tip.position.set(0.56 + f * 0.03, -0.03 - f * 0.035, side * 0.015)
      tip.rotation.z = -0.15 - f * 0.12
      tip.castShadow = true
      pivot.add(tip)
    }

    // Soft silver upper covert patch
    const covert = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.14, 14, 10)),
      featherSilverMat,
    )
    covert.scale.set(1.8, 0.72, 0.55)
    covert.position.set(0.24, 0.02, side * 0.022)
    pivot.add(covert)

    pelicanBodyGroup.add(pivot)
    return pivot
  }

  const leftWingPivot = createWingPivot(-1)
  const rightWingPivot = createWingPivot(1)

  // Articulated 2-Bone IK Pelican Legs & Webbed Feet
  const thighLen = 0.64
  const shinLen = 0.62
  const hipX = -0.46
  const hipY = 1.4
  const thighGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.044, thighLen, 10))
  thighGeo.rotateZ(-Math.PI / 2)
  thighGeo.translate(thighLen * 0.5, 0, 0)

  const shinGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.032, shinLen, 10))
  shinGeo.rotateZ(-Math.PI / 2)
  shinGeo.translate(shinLen * 0.5, 0, 0)

  const kneeJointGeo = trackGeo(new THREE.SphereGeometry(0.036, 10, 8))
  const thighFeatherGeo = trackGeo(new THREE.SphereGeometry(0.11, 14, 10))
  const webbedFootGeo = trackGeo(createWebbedFootGeometry())

  function createLegRig(side: -1 | 1): PelicanLegRig {
    const z = side * 0.2
    const thighPivot = new THREE.Group()
    thighPivot.position.set(hipX, hipY, z)

    const thighPuff = new THREE.Mesh(thighFeatherGeo, featherWhiteMat)
    thighPuff.scale.set(1.25, 0.9, 0.85)
    thighPuff.position.set(0.09, 0, 0)
    thighPivot.add(thighPuff)

    const thighMesh = new THREE.Mesh(thighGeo, legOrangeMat)
    thighMesh.castShadow = true
    thighPivot.add(thighMesh)

    const kneeBall = new THREE.Mesh(kneeJointGeo, legOrangeMat)
    kneeBall.position.set(thighLen, 0, 0)
    thighPivot.add(kneeBall)

    const shinPivot = new THREE.Group()
    shinPivot.position.set(hipX + thighLen, hipY, z)
    const shinMesh = new THREE.Mesh(shinGeo, legOrangeMat)
    shinMesh.castShadow = true
    shinPivot.add(shinMesh)

    const footGroup = new THREE.Group()
    const footMesh = new THREE.Mesh(webbedFootGeo, legOrangeMat)
    footMesh.castShadow = true
    footGroup.add(footMesh)

    root.add(thighPivot, shinPivot, footGroup)

    return {
      side,
      hipX,
      hipY,
      z,
      thighLen,
      shinLen,
      thighPivot,
      shinPivot,
      footGroup,
    }
  }

  const leftLeg = createLegRig(-1)
  const rightLeg = createLegRig(1)
  const legs: readonly [PelicanLegRig, PelicanLegRig] = [leftLeg, rightLeg]

  // Scratch vectors for zero-allocation per-frame kinematics
  const vFrom = new THREE.Vector3()
  const vTo = new THREE.Vector3()
  const vDir = new THREE.Vector3()
  const vUnitX = new THREE.Vector3(1, 0, 0)

  function aimWingAt(pivot: THREE.Group, targetWorld: THREE.Vector3, roll: number): void {
    vFrom.copy(pivot.position)
    vDir.copy(targetWorld).sub(vFrom).normalize()
    pivot.quaternion.setFromUnitVectors(vUnitX, vDir)
    pivot.rotateX(roll)
  }

  function updateKinematics(
    wheelAngle: number,
    crankAngle: number,
    steerAngle: number,
    elapsedSec: number,
    breezeStrength: number,
    cheerProgress: number,
  ): void {
    // 1. Rotate bicycle wheels & crankset
    rearWheel.rotation.z = -wheelAngle
    frontWheel.rotation.z = -wheelAngle
    frontAssembly.rotation.y = steerAngle
    crankGroup.rotation.z = -crankAngle

    // Keep pedal platforms horizontally level
    rightPedal.rotation.z = crankAngle
    leftPedal.rotation.z = crankAngle

    // 2. Gentle pedaling cadence body bob & joyful head groove
    const cadenceBob = Math.abs(Math.sin(crankAngle)) * 0.026
    pelicanBodyGroup.position.y = cadenceBob
    pelicanBodyGroup.rotation.x = Math.sin(crankAngle) * 0.025

    // Cheer / Bell Ring Animation (cheerProgress: 1 -> 0)
    const cheerEnv = cheerProgress > 0 ? Math.sin(cheerProgress * Math.PI) : 0
    headGroup.rotation.z = -0.04 + Math.sin(crankAngle * 2) * 0.03 + cheerEnv * 0.22
    headGroup.rotation.y = Math.sin(elapsedSec * 1.1) * 0.14 * (0.5 + breezeStrength * 0.3)

    // Beak opens & throat pouch bounces on squawk/cheer
    lowerJawGroup.rotation.z =
      -0.02 - cheerEnv * 0.32 - Math.abs(Math.sin(elapsedSec * 16)) * cheerEnv * 0.08
    pouchMesh.scale.y = 1 + Math.sin(crankAngle * 2) * 0.05 + cheerEnv * 0.18

    // Vibrate brass bell during cheer
    bellCap.position.y = 1.815 + Math.abs(Math.sin(elapsedSec * 42)) * cheerEnv * 0.015

    // Cheeky fish wiggles slightly in the front basket
    basketFishGroup.rotation.z = -0.58 + Math.sin(elapsedSec * 4.5) * 0.08

    // 3. Solve Exact 2-Bone IK for Left & Right Pelican Legs
    for (const leg of legs) {
      const phaseAngle = leg.side === 1 ? -crankAngle : -crankAngle + Math.PI
      const pedalWorldX = bbX + Math.cos(phaseAngle) * crankRadius
      const pedalWorldY = bbY + Math.sin(phaseAngle) * crankRadius + 0.032

      const dynHipY = leg.hipY + cadenceBob
      const ik = solveTwoBoneIK2D(
        leg.hipX,
        dynHipY,
        pedalWorldX,
        pedalWorldY,
        leg.thighLen,
        leg.shinLen,
      )

      leg.thighPivot.position.set(leg.hipX, dynHipY, leg.z)
      leg.thighPivot.rotation.z = ik.thighAngle

      leg.shinPivot.position.set(ik.kneeX, ik.kneeY, leg.z)
      leg.shinPivot.rotation.z = ik.shinAngle

      // Webbed foot rests flat on the spinning horizontal pedal!
      leg.footGroup.position.set(pedalWorldX - 0.05, pedalWorldY - 0.01, leg.z)
      leg.footGroup.rotation.z = Math.sin(phaseAngle) * 0.08
    }

    // 4. Aim Left Wing onto Left Handlebar Grip; Right Wing grips OR waves cheerfully!
    const cosS = Math.cos(steerAngle)
    const sinS = Math.sin(steerAngle)
    const gripLocalX = -0.32
    const gripLocalY = 1.765

    // Left grip world position (accounting for subtle handlebar steering)
    const leftGripZ = -0.44
    vTo.set(
      0.71 + gripLocalX * cosS + leftGripZ * sinS,
      gripLocalY - cadenceBob,
      -gripLocalX * sinS + leftGripZ * cosS,
    )
    aimWingAt(leftWingPivot, vTo, -0.35)

    // Right grip world position — smoothly lifts into a joyous sea-breeze wave on cheer!
    const rightGripZ = 0.44
    const gripTargetX = 0.71 + gripLocalX * cosS + rightGripZ * sinS
    const gripTargetZ = -gripLocalX * sinS + rightGripZ * cosS
    const waveFlap = Math.sin(elapsedSec * 14) * 0.24 * cheerEnv
    vTo.set(
      gripTargetX - cheerEnv * 0.32,
      gripLocalY - cadenceBob + cheerEnv * 0.72 + waveFlap,
      gripTargetZ + cheerEnv * 0.35,
    )
    aimWingAt(rightWingPivot, vTo, 0.35 - cheerEnv * 0.45)
  }

  // Run initial kinematic pose so model is cleanly posed even at t=0
  updateKinematics(0, 0.35, 0, 0, 1, 0)

  // Compute aggregate geometry metrics
  let vertices = 0
  let triangles = 0
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const geo = obj.geometry
      const pos = geo.getAttribute('position')
      if (pos) vertices += pos.count
      if (geo.index) triangles += Math.round(geo.index.count / 3)
      else if (pos) triangles += Math.round(pos.count / 3)
    }
  })

  return {
    root,
    frameMaterial,
    fenderMaterial,
    gripMaterial,
    headlightLensMat,
    headlightBeamMat,
    headlightSpot,
    rearWheel,
    frontWheel,
    frontAssembly,
    crankGroup,
    leftPedal,
    rightPedal,
    bellCap,
    basketFishGroup,
    pelicanBodyGroup,
    headGroup,
    lowerJawGroup,
    pouchMesh,
    accessoriesGroup,
    leftWingPivot,
    rightWingPivot,
    legs,
    bbX,
    bbY,
    crankRadius,
    wheelRadius,
    triangles,
    vertices,
    applyPaint(nextPaintId) {
      const spec = BIKE_PAINTS[nextPaintId]
      frameMaterial.color.setHex(spec.frameHex)
      fenderMaterial.color.setHex(spec.fenderHex)
      gripMaterial.color.setHex(spec.gripHex)
    },
    updateKinematics,
    dispose() {
      for (const g of geometries) g.dispose()
      for (const m of materials) m.dispose()
    },
  }
}
