import * as THREE from 'three'
import type { CoastalOceanHandle } from './shaders'

export interface ScrollingPropEntry {
  readonly object: THREE.Object3D
  baseX: number
  readonly speedScale: number
  readonly wrapHalfSpan: number
  readonly swayPhase?: number
}

export interface SeagullEntry {
  readonly root: THREE.Group
  readonly leftWing: THREE.Mesh
  readonly rightWing: THREE.Mesh
  readonly orbitCenterX: number
  readonly orbitCenterZ: number
  readonly radius: number
  readonly baseY: number
  readonly speed: number
  readonly phase: number
}

export interface CoastalBeachEnvironment {
  readonly root: THREE.Group
  readonly oceanMesh: THREE.Mesh
  readonly lighthouseBeacon: THREE.Group
  readonly lighthouseBeaconMat: THREE.MeshBasicMaterial
  readonly lighthouseLampMat: THREE.MeshStandardMaterial
  readonly update: (
    dt: number,
    elapsedSec: number,
    linearSpeed: number,
    breezeStrength: number,
    nightFactor: number,
    sunsetFactor: number,
  ) => void
  readonly dispose: () => void
}

function createPalmFrondGeometry(): THREE.BufferGeometry {
  // Gently arching tapered tropical palm leaf blade along +X
  const segX = 10
  const positions: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= segX; i += 1) {
    const t = i / segX
    const x = t * 1.95
    const y = Math.sin(t * Math.PI * 0.78) * 0.34 - Math.pow(t, 2.2) * 0.56
    const halfWidth = Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.24 + (1 - t) * 0.03
    const droop = halfWidth * 0.22

    // Left edge, center spine ridge, right edge
    positions.push(x, y - droop, -halfWidth)
    positions.push(x, y + 0.03, 0)
    positions.push(x, y - droop, halfWidth)
  }

  for (let i = 0; i < segX; i += 1) {
    const a = i * 3
    const b = (i + 1) * 3
    // Left half
    indices.push(a, b, a + 1)
    indices.push(a + 1, b, b + 1)
    // Right half
    indices.push(a + 1, b + 1, a + 2)
    indices.push(a + 2, b + 1, b + 2)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function buildCoastalBeachEnvironment(
  oceanShader: CoastalOceanHandle,
): CoastalBeachEnvironment {
  const root = new THREE.Group()
  root.name = 'CoastalBeachEnvironment'

  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const scrollingProps: ScrollingPropEntry[] = []
  const swayingPalms: Array<{ crown: THREE.Group; phase: number }> = []
  const seagulls: SeagullEntry[] = []

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g)
    return g
  }
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m)
    return m
  }

  // =========================================================================
  // 1. GOLDEN SAND BEACH SLOPE & OCEAN FLOOR
  // =========================================================================
  const sandGeo = trackGeo(new THREE.PlaneGeometry(110, 44, 60, 28))
  sandGeo.rotateX(-Math.PI / 2)
  const sandPos = sandGeo.getAttribute('position')
  const sandColors = new Float32Array(sandPos.count * 3)
  const colorTmp = new THREE.Color()

  for (let i = 0; i < sandPos.count; i += 1) {
    const x = sandPos.getX(i)
    const z = sandPos.getZ(i)
    let y = -0.05

    if (z < -1.1) {
      // Slope down into the turquoise ocean surf
      const t = Math.min(1, (-1.1 - z) / 8.5)
      y = -0.05 - t * 1.15 + Math.sin(x * 0.25) * 0.04
    } else if (z > 1.3) {
      // Gentle rolling coastal sand dunes inland
      const d = (z - 1.3) / 14
      y = -0.03 + Math.pow(d, 1.35) * 1.65 + Math.sin(x * 0.22 + z * 0.3) * 0.14
    }

    sandPos.setY(i, y)

    // Wet sand tint near surf line vs bright warm dry sand on dunes
    const wetFactor = Math.max(0, Math.min(1, (-1.5 - z) / 3.4))
    colorTmp.setHex(0xebd5a7).lerp(new THREE.Color(0xc4a472), wetFactor * 0.85)
    sandColors[i * 3] = colorTmp.r
    sandColors[i * 3 + 1] = colorTmp.g
    sandColors[i * 3 + 2] = colorTmp.b
  }
  sandGeo.setAttribute('color', new THREE.BufferAttribute(sandColors, 3))
  sandGeo.computeVertexNormals()

  const sandMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    }),
  )
  const sandMesh = new THREE.Mesh(sandGeo, sandMat)
  sandMesh.position.set(0, 0, 5.5)
  sandMesh.receiveShadow = true
  root.add(sandMesh)

  // =========================================================================
  // 2. ANIMATED GLSL TURQUOISE COASTAL OCEAN
  // =========================================================================
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(130, 58, 96, 48))
  oceanGeo.rotateX(-Math.PI / 2)
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanShader.material)
  oceanMesh.name = 'CoastalOcean'
  oceanMesh.position.set(0, -0.34, -31.8)
  root.add(oceanMesh)

  // =========================================================================
  // 3. SCROLLING WEATHERED TIMBER COASTAL BOARDWALK (y = 0 exact surface!)
  // =========================================================================
  const boardwalkBaseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb79670, roughness: 0.88, metalness: 0.03 }),
  )
  const boardwalkRailMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b7a56, roughness: 0.86, metalness: 0.04 }),
  )

  // Continuous boardwalk runner rails underneath planks
  for (const rz of [-1.05, 1.05] as const) {
    const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(58, 0.07, 0.14)), boardwalkRailMat)
    curb.position.set(0, -0.02, rz)
    curb.receiveShadow = true
    root.add(curb)
  }

  // Scrolling individual timber boardwalk planks
  const plankCount = 96
  const plankSpacing = 0.54
  const plankSpan = plankCount * plankSpacing
  const plankGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.05, 2.15))
  const plankInstanced = new THREE.InstancedMesh(plankGeo, boardwalkBaseMat, plankCount)
  plankInstanced.receiveShadow = true
  const plankDummy = new THREE.Object3D()
  const plankTone = new THREE.Color()

  for (let i = 0; i < plankCount; i += 1) {
    const shade = 0.9 + ((i * 37) % 11) * 0.018
    plankTone.setRGB(0.75 * shade, 0.62 * shade, 0.47 * shade, THREE.SRGBColorSpace)
    plankInstanced.setColorAt(i, plankTone)
  }
  if (plankInstanced.instanceColor) plankInstanced.instanceColor.needsUpdate = true
  root.add(plankInstanced)

  // Wooden coastal bollards lining the boardwalk ocean edge
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.075, 0.56, 10))
  const bollardCapGeo = trackGeo(new THREE.SphereGeometry(0.068, 10, 8))
  const bollardCount = 12
  for (let b = 0; b < bollardCount; b += 1) {
    const post = new THREE.Group()
    const shaft = new THREE.Mesh(bollardGeo, boardwalkRailMat)
    shaft.position.y = 0.24
    shaft.castShadow = true
    post.add(shaft)

    const cap = new THREE.Mesh(bollardCapGeo, boardwalkBaseMat)
    cap.position.y = 0.52
    post.add(cap)

    const bx = -24 + b * 4.4
    post.position.set(bx, 0, -1.12)
    root.add(post)
    scrollingProps.push({
      object: post,
      baseX: bx,
      speedScale: 1,
      wrapHalfSpan: 26.4,
    })
  }

  // =========================================================================
  // 4. SCROLLING SWAYING COCONUT PALM TREES
  // =========================================================================
  const palmTrunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f6b4a, roughness: 0.9, metalness: 0.02 }),
  )
  const palmLeafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x458b4e,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  )
  const palmLeafLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5ca658,
      roughness: 0.7,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  )
  const coconutMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5d3d26, roughness: 0.85 }))

  const frondGeo = trackGeo(createPalmFrondGeometry())
  const coconutGeo = trackGeo(new THREE.SphereGeometry(0.11, 10, 8))

  const palmSpecs: readonly { x: number; z: number; h: number; lean: number; rot: number }[] = [
    // Seaside leaning palms framing the ocean backdrop (never blocking the +Z hero camera)
    { x: -19.5, z: -2.6, h: 4.9, lean: 1.15, rot: 0.35 },
    { x: -11.2, z: -2.85, h: 4.4, lean: 0.95, rot: -0.45 },
    { x: -3.6, z: -2.75, h: 5.1, lean: 1.25, rot: 0.28 },
    { x: 5.4, z: -2.9, h: 4.7, lean: 1.1, rot: -0.32 },
    { x: 13.8, z: -2.65, h: 5.2, lean: 1.2, rot: 0.42 },
    { x: 21.5, z: -2.8, h: 4.5, lean: 1.0, rot: -0.5 },
    // Far inland dune palms safely behind the +Z camera orbit
    { x: -14.0, z: 8.8, h: 5.4, lean: 1.1, rot: 1.1 },
    { x: 1.5, z: 9.2, h: 5.7, lean: 1.25, rot: -0.9 },
    { x: 15.5, z: 8.6, h: 5.3, lean: 1.05, rot: 0.8 },
  ]

  for (let p = 0; p < palmSpecs.length; p += 1) {
    const spec = palmSpecs[p]!
    const palmGroup = new THREE.Group()
    palmGroup.position.set(spec.x, spec.z < 0 ? -0.22 : 0.35, spec.z)
    palmGroup.rotation.y = spec.rot

    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(spec.lean * 0.28, spec.h * 0.36, 0),
      new THREE.Vector3(spec.lean * 0.72, spec.h * 0.72, 0),
      new THREE.Vector3(spec.lean, spec.h, 0),
    ])
    const trunkMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(trunkCurve, 14, 0.14, 8, false)),
      palmTrunkMat,
    )
    trunkMesh.castShadow = true
    palmGroup.add(trunkMesh)

    const crown = new THREE.Group()
    crown.position.set(spec.lean, spec.h, 0)
    for (let f = 0; f < 7; f += 1) {
      const frond = new THREE.Mesh(frondGeo, f % 2 === 0 ? palmLeafMat : palmLeafLightMat)
      frond.rotation.y = (f / 7) * Math.PI * 2
      frond.rotation.z = 0.12 + (f % 2) * 0.14
      frond.castShadow = true
      crown.add(frond)
    }

    for (let c = 0; c < 3; c += 1) {
      const a = (c / 3) * Math.PI * 2
      const coco = new THREE.Mesh(coconutGeo, coconutMat)
      coco.position.set(Math.cos(a) * 0.16, -0.14, Math.sin(a) * 0.16)
      crown.add(coco)
    }

    palmGroup.add(crown)
    root.add(palmGroup)
    swayingPalms.push({ crown, phase: p * 1.15 })
    scrollingProps.push({
      object: palmGroup,
      baseX: spec.x,
      speedScale: 1,
      wrapHalfSpan: 26,
    })
  }

  // =========================================================================
  // 5. VINTAGE STRIPED BEACH UMBRELLAS & COASTAL DETAILS
  // =========================================================================
  const umbrellaPoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4eee1, roughness: 0.5 }),
  )
  const umbrellaColors = [0xe46f56, 0x4ba8a3, 0xe9bc52, 0x5282b8]
  const umbrellaPoleGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.95, 8))
  const umbrellaCanopyGeo = trackGeo(new THREE.ConeGeometry(1.15, 0.44, 12, 1, true))

  const umbrellaPlacements: readonly { x: number; z: number; tilt: number; colorIdx: number }[] = [
    { x: -16, z: -2.4, tilt: 0.16, colorIdx: 0 },
    { x: -3.2, z: -2.6, tilt: -0.14, colorIdx: 1 },
    { x: 9.5, z: -2.35, tilt: 0.18, colorIdx: 2 },
    { x: 21, z: -2.5, tilt: -0.15, colorIdx: 3 },
    { x: -11, z: 2.35, tilt: 0.12, colorIdx: 2 },
  ]

  for (const up of umbrellaPlacements) {
    const uGroup = new THREE.Group()
    uGroup.position.set(up.x, up.z < 0 ? -0.18 : 0.02, up.z)
    uGroup.rotation.z = up.tilt

    const pole = new THREE.Mesh(umbrellaPoleGeo, umbrellaPoleMat)
    pole.position.y = 0.92
    pole.castShadow = true
    uGroup.add(pole)

    const canopyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: umbrellaColors[up.colorIdx % umbrellaColors.length]!,
        roughness: 0.65,
        side: THREE.DoubleSide,
      }),
    )
    const canopy = new THREE.Mesh(umbrellaCanopyGeo, canopyMat)
    canopy.position.y = 1.78
    canopy.castShadow = true
    uGroup.add(canopy)

    // Matching beach towel underneath
    const towel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.25, 0.02, 0.72)), canopyMat)
    towel.position.set(0.1, 0.02, 0)
    towel.receiveShadow = true
    uGroup.add(towel)

    root.add(uGroup)
    scrollingProps.push({
      object: uGroup,
      baseX: up.x,
      speedScale: 1,
      wrapHalfSpan: 26,
    })
  }

  // =========================================================================
  // 6. DISTANT COASTAL LIGHTHOUSE ON ROCKY HEADLAND & GLIDING SAILBOAT
  // =========================================================================
  const lighthouseGroup = new THREE.Group()
  lighthouseGroup.name = 'CoastalLighthouse'
  lighthouseGroup.position.set(16, -0.4, -18)
  root.add(lighthouseGroup)

  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x62676b, roughness: 0.94, flatShading: true }),
  )
  const lhWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.7 }))
  const lhRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd44b3e, roughness: 0.65 }))
  const lighthouseLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xffc864,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    }),
  )

  const headlandRock = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(2.8, 1)), rockMat)
  headlandRock.scale.set(1.6, 0.55, 1.3)
  headlandRock.position.y = 0.2
  lighthouseGroup.add(headlandRock)

  // Striped Lighthouse Tower
  const towerStripes: readonly [number, number, number, number, boolean][] = [
    [0.95, 0.85, 1.5, 1.4, false],
    [0.85, 0.75, 1.4, 2.85, true],
    [0.75, 0.65, 1.4, 4.25, false],
    [0.65, 0.56, 1.3, 5.6, true],
  ]
  for (const [rBot, rTop, h, yPos, isRed] of towerStripes) {
    const seg = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, 16)),
      isRed ? lhRedMat : lhWhiteMat,
    )
    seg.position.y = yPos
    lighthouseGroup.add(seg)
  }

  const lampRoom = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.72, 14)),
    lighthouseLampMat,
  )
  lampRoom.position.y = 6.6
  lighthouseGroup.add(lampRoom)

  const lhDome = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.58, 0.7, 14)), lhRedMat)
  lhDome.position.y = 7.3
  lighthouseGroup.add(lhDome)

  // Rotating Volumetric Light Beam Cone (visible at sunset & night)
  const lighthouseBeacon = new THREE.Group()
  lighthouseBeacon.position.y = 6.65
  const lighthouseBeaconMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe69c,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  )
  const beamGeo = trackGeo(new THREE.ConeGeometry(1.75, 13, 18, 1, true))
  beamGeo.rotateZ(-Math.PI / 2)
  beamGeo.translate(6.5, 0, 0)
  const beamA = new THREE.Mesh(beamGeo, lighthouseBeaconMat)
  const beamB = new THREE.Mesh(beamGeo, lighthouseBeaconMat)
  beamB.rotation.y = Math.PI
  lighthouseBeacon.add(beamA, beamB)
  lighthouseGroup.add(lighthouseBeacon)

  scrollingProps.push({
    object: lighthouseGroup,
    baseX: 16,
    speedScale: 0.22,
    wrapHalfSpan: 38,
  })

  // Bobbing Coastal Sailboat
  const boatGroup = new THREE.Group()
  boatGroup.name = 'CoastalSailboat'
  boatGroup.position.set(-10, -0.22, -12.5)
  root.add(boatGroup)

  const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.42, 0.76)), lhWhiteMat)
  hull.position.y = 0.16
  boatGroup.add(hull)

  const hullStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.14, 0.12, 0.78)), lhRedMat)
  hullStripe.position.y = 0.26
  boatGroup.add(hullStripe)

  const mast = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.03, 0.04, 2.55, 8)),
    boardwalkRailMat,
  )
  mast.position.set(0.05, 1.55, 0)
  boatGroup.add(mast)

  const sailGeo = trackGeo(new THREE.ConeGeometry(0.85, 2.15, 3))
  sailGeo.scale(1.1, 1, 0.06)
  const sail = new THREE.Mesh(sailGeo, lhWhiteMat)
  sail.position.set(-0.22, 1.62, 0)
  boatGroup.add(sail)

  scrollingProps.push({
    object: boatGroup,
    baseX: -10,
    speedScale: 0.35,
    wrapHalfSpan: 34,
  })

  // =========================================================================
  // 7. SOARING ARTICULATED SEAGULLS OVER THE OCEAN
  // =========================================================================
  const gullMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.7, side: THREE.DoubleSide }),
  )
  const gullBodyGeo = trackGeo(new THREE.SphereGeometry(0.08, 10, 8))
  gullBodyGeo.scale(2.2, 0.75, 0.75)
  const gullWingGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.02, 0.48))
  gullWingGeo.translate(0, 0, 0.24)

  for (let g = 0; g < 3; g += 1) {
    const gullRoot = new THREE.Group()
    const body = new THREE.Mesh(gullBodyGeo, gullMat)
    gullRoot.add(body)

    const leftWing = new THREE.Mesh(gullWingGeo, gullMat)
    const rightWing = new THREE.Mesh(gullWingGeo, gullMat)
    rightWing.scale.z = -1
    gullRoot.add(leftWing, rightWing)
    root.add(gullRoot)

    seagulls.push({
      root: gullRoot,
      leftWing,
      rightWing,
      orbitCenterX: (g - 1) * 5.5,
      orbitCenterZ: -9.5 - g * 3.2,
      radius: 4.2 + g * 1.4,
      baseY: 4.5 + g * 0.85,
      speed: 0.42 + g * 0.12,
      phase: g * 2.1,
    })
  }

  let plankScrollOffset = 0

  function updatePlanks(): void {
    const offset = ((plankScrollOffset % plankSpacing) + plankSpacing) % plankSpacing
    for (let i = 0; i < plankCount; i += 1) {
      const x = -plankSpan * 0.5 + i * plankSpacing - offset
      plankDummy.position.set(x, -0.025, 0)
      plankDummy.rotation.set(0, 0, 0)
      plankDummy.updateMatrix()
      plankInstanced.setMatrixAt(i, plankDummy.matrix)
    }
    plankInstanced.instanceMatrix.needsUpdate = true
  }

  updatePlanks()

  return {
    root,
    oceanMesh,
    lighthouseBeacon,
    lighthouseBeaconMat,
    lighthouseLampMat,
    update(dt, elapsedSec, linearSpeed, breezeStrength, nightFactor, sunsetFactor) {
      // Scroll boardwalk planks seamlessly underneath rolling wheels
      plankScrollOffset += linearSpeed * dt
      updatePlanks()

      // Scroll coastal props with seamless horizon wrap
      for (const prop of scrollingProps) {
        prop.baseX -= linearSpeed * prop.speedScale * dt
        if (prop.baseX < -prop.wrapHalfSpan) {
          prop.baseX += prop.wrapHalfSpan * 2
        } else if (prop.baseX > prop.wrapHalfSpan) {
          prop.baseX -= prop.wrapHalfSpan * 2
        }
        prop.object.position.x = prop.baseX
      }

      // Gentle ocean wave bob on sailboat
      boatGroup.position.y = -0.22 + Math.sin(elapsedSec * 1.65) * 0.1
      boatGroup.rotation.z = Math.sin(elapsedSec * 1.35) * 0.055
      boatGroup.rotation.x = Math.cos(elapsedSec * 1.1) * 0.04

      // Lighthouse rotating beacon intensifies at sunset & night
      lighthouseBeacon.rotation.y = elapsedSec * 0.75
      const beaconPower = Math.max(0, nightFactor * 0.34 + sunsetFactor * 0.14)
      lighthouseBeaconMat.opacity = beaconPower
      lighthouseLampMat.emissiveIntensity = 0.35 + nightFactor * 3.2 + sunsetFactor * 1.2

      // Breeze sway on coconut palm crowns
      for (const palm of swayingPalms) {
        const gust = Math.sin(elapsedSec * (1.8 + breezeStrength * 0.65) + palm.phase)
        palm.crown.rotation.z = gust * 0.09 * breezeStrength
        palm.crown.rotation.x = Math.cos(elapsedSec * 1.4 + palm.phase) * 0.05 * breezeStrength
      }

      // Soaring flapping seagulls
      for (const gull of seagulls) {
        const a = elapsedSec * gull.speed + gull.phase
        const gx = gull.orbitCenterX + Math.cos(a) * gull.radius
        const gz = gull.orbitCenterZ + Math.sin(a) * (gull.radius * 0.65)
        const gy = gull.baseY + Math.sin(elapsedSec * 1.2 + gull.phase) * 0.32
        gull.root.position.set(gx, gy, gz)
        gull.root.rotation.y = -a - Math.PI * 0.5

        const flap = Math.sin(elapsedSec * 5.8 + gull.phase * 2) * 0.42
        gull.leftWing.rotation.x = flap
        gull.rightWing.rotation.x = -flap
      }
    },
    dispose() {
      for (const g of geometries) g.dispose()
      for (const m of materials) m.dispose()
    },
  }
}
