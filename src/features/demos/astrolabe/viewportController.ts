import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { exportAssemblyToGLB, exportAssemblyToSTL, exportViewportScreenshot } from './exporters'
import {
  applyExplodeFactor,
  buildAstrolabeAssembly,
  getMeshGeometryStats,
  type AstrolabeAssembly,
} from './geometryBuilders'
import { MATERIAL_FINISHES, STUDIO_BACKDROPS, createSeededRng } from './presets'
import { createProceduralTextureSet, type ProceduralTextureSet } from './proceduralTextures'
import {
  createCoreShaderMaterial,
  createStarfieldMaterial,
  createXRayShaderMaterial,
} from './shaders'
import type {
  AstrolabeCameraPreset,
  AstrolabeParams,
  AstrolabeRenderMode,
  MeshTelemetry,
  PartMetadata,
  SelectedPartInfo,
} from './types'

interface CameraTargetPose {
  readonly position: THREE.Vector3
  readonly target: THREE.Vector3
}

const CAMERA_POSES: Record<AstrolabeCameraPreset, CameraTargetPose> = {
  isometric: {
    position: new THREE.Vector3(5.8, 2.45, 6.85),
    target: new THREE.Vector3(0, -1.0, 0),
  },
  zenith: {
    position: new THREE.Vector3(0.01, 7.8, 1.45),
    target: new THREE.Vector3(0, -0.5, 0),
  },
  gears: {
    position: new THREE.Vector3(2.35, -1.35, 3.55),
    target: new THREE.Vector3(0.15, -2.55, 0.65),
  },
  'low-angle': {
    position: new THREE.Vector3(-4.9, -1.85, 5.4),
    target: new THREE.Vector3(0, -0.65, 0),
  },
}

export interface ViewportCallbacks {
  readonly onTelemetry?: (telemetry: MeshTelemetry) => void
  readonly onSelectPart?: (part: SelectedPartInfo | null) => void
  readonly onHoverPart?: (title: string | null) => void
}

export interface AstrolabeViewportController {
  rebuildGeometry(params: AstrolabeParams): void
  updateVisualParams(params: AstrolabeParams): void
  updatePlaybackParams(params: AstrolabeParams): void
  setCameraPreset(preset: AstrolabeCameraPreset): void
  resetCamera(): void
  clearSelection(): void
  exportGLB(): Promise<void>
  exportSTL(): Promise<void>
  exportPNG(): void
  dispose(): void
}

export function createAstrolabeViewport(
  container: HTMLElement,
  initialParams: AstrolabeParams,
  callbacks: ViewportCallbacks = {},
): AstrolabeViewportController {
  let params = { ...initialParams }
  const width = Math.max(container.clientWidth, 320)
  const height = Math.max(container.clientHeight, 320)

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(width, height)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100)
  camera.position.copy(CAMERA_POSES.isometric.position)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(CAMERA_POSES.isometric.target)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 2.1
  controls.maxDistance = 16
  controls.maxPolarAngle = Math.PI * 0.57
  controls.update()

  const pmremGenerator = new THREE.PMREMGenerator(renderer)
  const roomEnvironment = new RoomEnvironment()
  const envRenderTarget = pmremGenerator.fromScene(roomEnvironment, 0.04)
  scene.environment = envRenderTarget.texture
  scene.environmentIntensity = 0.85

  // Studio Lights
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.55)
  scene.add(ambientLight)

  const keyLight = new THREE.DirectionalLight(0xfff0dc, 2.6)
  keyLight.position.set(5.5, 8.5, 6.2)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(2048, 2048)
  keyLight.shadow.camera.near = 1
  keyLight.shadow.camera.far = 26
  const shadowExtent = 5.5
  keyLight.shadow.camera.left = -shadowExtent
  keyLight.shadow.camera.right = shadowExtent
  keyLight.shadow.camera.top = shadowExtent
  keyLight.shadow.camera.bottom = -shadowExtent
  keyLight.shadow.bias = -0.0005
  scene.add(keyLight)

  const rimLight = new THREE.DirectionalLight(0x7bc2aa, 1.9)
  rimLight.position.set(-6.0, 3.2, -5.0)
  scene.add(rimLight)

  const corePointLight = new THREE.PointLight(0xffb46b, 3.4, 9, 1.6)
  corePointLight.position.set(0, 0, 0)
  scene.add(corePointLight)

  // Floor Stage & Polar Telemetry Grid
  const floorGeo = new THREE.CircleGeometry(14, 64)
  floorGeo.rotateX(-Math.PI / 2)
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x131a17,
    roughness: 0.88,
    metalness: 0.08,
  })
  const floorMesh = new THREE.Mesh(floorGeo, floorMat)
  floorMesh.position.y = -3.655
  floorMesh.receiveShadow = true
  scene.add(floorMesh)

  let polarGrid = new THREE.PolarGridHelper(6.5, 16, 8, 96, 0x2d4037, 0x1b2621)
  polarGrid.position.y = -3.645
  scene.add(polarGrid)

  // Floating Ambient Dust / Star Particles
  const starCount = 260
  const starPositions = new Float32Array(starCount * 3)
  const starScales = new Float32Array(starCount)
  const starPhases = new Float32Array(starCount)
  const starRng = createSeededRng(9001)
  for (let i = 0; i < starCount; i += 1) {
    const r = 3.2 + starRng() * 6.5
    const theta = starRng() * Math.PI * 2
    const y = -2.8 + starRng() * 6.8
    starPositions[i * 3] = Math.cos(theta) * r
    starPositions[i * 3 + 1] = y
    starPositions[i * 3 + 2] = Math.sin(theta) * r
    starScales[i] = 0.8 + starRng() * 2.1
    starPhases[i] = starRng() * Math.PI * 2
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3))
  starGeo.setAttribute('aScale', new THREE.BufferAttribute(starScales, 1))
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1))
  const starMat = createStarfieldMaterial(0xc8e4d4)
  const starPoints = new THREE.Points(starGeo, starMat)
  scene.add(starPoints)

  // Shared Inspection & Render Mode Materials
  const initialFinish = MATERIAL_FINISHES[params.materialFinish]
  const coreShader = createCoreShaderMaterial(initialFinish.coreHotHex, initialFinish.coreCoolHex)
  const xrayShader = createXRayShaderMaterial(initialFinish.accentHex)
  const clayMat = new THREE.MeshStandardMaterial({
    color: 0xe6e3da,
    roughness: 0.86,
    metalness: 0.04,
  })
  const wireframeMat = new THREE.MeshBasicMaterial({
    color: initialFinish.accentHex,
    wireframe: true,
    transparent: true,
    opacity: 0.72,
  })

  const originalMeshMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  let textures: ProceduralTextureSet | null = null
  let assembly: AstrolabeAssembly | null = null
  let inspectableTargets: THREE.Object3D[] = []
  let selectedMesh: THREE.Mesh | null = null

  // Camera transition state
  let activeCameraTransition: {
    startPos: THREE.Vector3
    endPos: THREE.Vector3
    startTarget: THREE.Vector3
    endTarget: THREE.Vector3
    progress: number
  } | null = null

  function applyStudioTheme(): void {
    const backdrop = STUDIO_BACKDROPS[params.studioTheme]
    scene.background = new THREE.Color(backdrop.backgroundHex)
    scene.fog = new THREE.FogExp2(backdrop.fogHex, 0.042)
    floorMat.color.setHex(backdrop.floorHex)
    keyLight.color.setHex(backdrop.keyLightHex)
    keyLight.intensity = backdrop.keyLightIntensity
    rimLight.color.setHex(backdrop.rimLightHex)
    rimLight.intensity = backdrop.rimLightIntensity
    ambientLight.intensity = backdrop.ambientIntensity
    scene.environmentIntensity = params.studioTheme === 'observatory' ? 0.88 : 0.72

    starPoints.visible = params.studioTheme === 'observatory'

    scene.remove(polarGrid)
    polarGrid.dispose()
    polarGrid = new THREE.PolarGridHelper(
      6.5,
      16,
      8,
      96,
      backdrop.gridMajorHex,
      backdrop.gridMinorHex,
    )
    polarGrid.position.y = -3.645
    scene.add(polarGrid)
  }

  function applyRenderMode(mode: AstrolabeRenderMode): void {
    if (!assembly) return
    const finish = MATERIAL_FINISHES[params.materialFinish]
    wireframeMat.color.setHex(
      params.studioTheme === 'daylight' && mode === 'wireframe' ? 0x355342 : finish.accentHex,
    )

    for (const [mesh, original] of originalMeshMaterials.entries()) {
      if (mode === 'pbr') {
        mesh.material = original
      } else if (mode === 'clay') {
        mesh.material = clayMat
      } else if (mode === 'wireframe') {
        mesh.material = wireframeMat
      } else {
        mesh.material = xrayShader.material
      }
    }
  }

  function applyMaterialSurfaceUpdates(): void {
    if (!assembly) return
    const finish = MATERIAL_FINISHES[params.materialFinish]
    corePointLight.color.setHex(finish.coreHotHex)

    for (const mat of assembly.physicalMaterials) {
      if (mat.name === 'AstrolabePrimary') {
        mat.color.setHex(finish.primaryHex)
        mat.metalness = params.metalness
        mat.roughness = params.roughness
        mat.clearcoat = finish.clearcoat
        mat.transmission = finish.transmission
        mat.thickness = finish.transmission > 0 ? 0.55 : 0
      } else {
        mat.color.setHex(finish.accentHex)
      }
      mat.needsUpdate = true
    }

    for (const mat of assembly.standardMaterials) {
      if (mat.name === 'AstrolabeAccent') {
        mat.color.setHex(finish.accentHex)
        mat.metalness = Math.min(1, params.metalness + 0.08)
        mat.roughness = Math.max(0.08, params.roughness * 0.72)
      } else if (mat.name === 'AstrolabeSecondary') {
        mat.color.setHex(finish.secondaryHex)
        mat.metalness = Math.min(1, params.metalness * 0.85 + 0.1)
        mat.roughness = Math.min(0.95, params.roughness + 0.16)
      }
      mat.needsUpdate = true
    }
  }

  function rebuildAssembly(): void {
    if (assembly) {
      scene.remove(assembly.root)
      assembly.dispose()
    }
    if (textures) {
      textures.dispose()
    }
    originalMeshMaterials.clear()
    selectedMesh = null
    callbacks.onSelectPart?.(null)

    textures = createProceduralTextureSet(params.planetCount, params.seed)
    assembly = buildAstrolabeAssembly(params, textures, coreShader)
    inspectableTargets = [...assembly.inspectableMeshes]
    assembly.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        originalMeshMaterials.set(obj, obj.material)
      }
    })
    applyExplodeFactor(assembly, params.explodeFactor)
    applyRenderMode(params.renderMode)
    scene.add(assembly.root)
    emitTelemetry(60)
  }

  // Raycasting for Part Inspection
  const raycaster = new THREE.Raycaster()
  const pointerNdc = new THREE.Vector2()
  let pointerDownPos = { x: 0, y: 0 }

  function pickMeshAtClientXY(clientX: number, clientY: number): THREE.Mesh | null {
    if (!assembly) return null
    const rect = renderer.domElement.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointerNdc, camera)
    const hits = raycaster.intersectObjects(inspectableTargets, false)
    const hitObj = hits[0]?.object
    return hitObj instanceof THREE.Mesh ? hitObj : null
  }

  function handlePointerDown(event: PointerEvent): void {
    pointerDownPos = { x: event.clientX, y: event.clientY }
    activeCameraTransition = null
  }

  function handlePointerMove(event: PointerEvent): void {
    const hit = pickMeshAtClientXY(event.clientX, event.clientY)
    renderer.domElement.style.cursor = hit ? 'pointer' : 'grab'
    const meta = hit?.userData.partMeta as PartMetadata | undefined
    callbacks.onHoverPart?.(meta ? meta.title : null)
  }

  function handlePointerUp(event: PointerEvent): void {
    const dx = event.clientX - pointerDownPos.x
    const dy = event.clientY - pointerDownPos.y
    if (Math.hypot(dx, dy) > 5) {
      return
    }
    const hit = pickMeshAtClientXY(event.clientX, event.clientY)
    selectedMesh = hit
    if (!hit) {
      callbacks.onSelectPart?.(null)
      return
    }
    const meta = hit.userData.partMeta as PartMetadata | undefined
    const stats = getMeshGeometryStats(hit)
    if (meta) {
      callbacks.onSelectPart?.({
        ...meta,
        vertices: stats.vertices,
        triangles: stats.triangles,
      })
    }
  }

  renderer.domElement.addEventListener('pointerdown', handlePointerDown)
  renderer.domElement.addEventListener('pointermove', handlePointerMove)
  renderer.domElement.addEventListener('pointerup', handlePointerUp)

  // ResizeObserver
  const resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0]
    if (!entry) return
    const nextW = Math.max(Math.floor(entry.contentRect.width), 200)
    const nextH = Math.max(Math.floor(entry.contentRect.height), 200)
    camera.aspect = nextW / nextH
    camera.updateProjectionMatrix()
    renderer.setSize(nextW, nextH)
  })
  resizeObserver.observe(container)

  // Telemetry & Animation Loop
  let rafId = 0
  let lastFrameTime = performance.now()
  let simTime = 0
  let fpsAccumulator = 0
  let fpsFrames = 0
  let currentFps = 60

  function emitTelemetry(fps: number): void {
    if (!assembly) return
    const ratio = (params.gearTeeth / assembly.secondaryGearTeeth).toFixed(2)
    callbacks.onTelemetry?.({
      totalTriangles: assembly.triangles,
      totalVertices: assembly.vertices,
      meshCount: assembly.inspectableMeshes.length,
      drawCalls: renderer.info.render.calls,
      fps,
      secondaryGearTeeth: assembly.secondaryGearTeeth,
      gearRatioLabel: `1 : ${ratio}`,
    })
  }

  function animate(now: number): void {
    rafId = requestAnimationFrame(animate)
    const rawDt = Math.min((now - lastFrameTime) / 1000, 0.1)
    lastFrameTime = now

    fpsAccumulator += rawDt
    fpsFrames += 1
    if (fpsAccumulator >= 0.45) {
      currentFps = Math.max(1, Math.round(fpsFrames / fpsAccumulator))
      fpsAccumulator = 0
      fpsFrames = 0
      emitTelemetry(currentFps)
    }

    if (params.isPlaying) {
      simTime += rawDt * params.rotationSpeed
    }

    const finish = MATERIAL_FINISHES[params.materialFinish]
    coreShader.update(simTime + now * 0.00025, finish.coreHotHex, finish.coreCoolHex)
    xrayShader.update(now * 0.001, finish.accentHex)
    const starTimeUniform = starMat.uniforms.uTime
    if (starTimeUniform) {
      starTimeUniform.value = now * 0.001
    }

    if (assembly) {
      const baseAngle = simTime * 0.55
      for (const gear of assembly.gears) {
        gear.mesh.rotation.y = gear.initialPhase + baseAngle * gear.ratio
      }
      for (const ring of assembly.rings) {
        ring.pivot.rotation.x += rawDt * (params.isPlaying ? ring.speedX * params.rotationSpeed : 0)
        ring.pivot.rotation.y += rawDt * (params.isPlaying ? ring.speedY * params.rotationSpeed : 0)
        ring.pivot.rotation.z += rawDt * (params.isPlaying ? ring.speedZ * params.rotationSpeed : 0)
      }
      for (const orbit of assembly.orbits) {
        orbit.arm.rotation.y = orbit.initialAngle + simTime * orbit.angularSpeed
        orbit.planet.rotation.y = simTime * orbit.spinSpeed
        if (orbit.moonPivot) {
          orbit.moonPivot.rotation.y = simTime * 2.4
        }
      }
      if (selectedMesh) {
        corePointLight.intensity = 3.2 + Math.sin(now * 0.006) * 0.45
      } else {
        corePointLight.intensity = 3.4 + Math.sin(now * 0.003) * 0.35
      }
    }

    if (activeCameraTransition) {
      activeCameraTransition.progress = Math.min(1, activeCameraTransition.progress + rawDt * 2.6)
      const t = 1 - Math.pow(1 - activeCameraTransition.progress, 3)
      camera.position.lerpVectors(activeCameraTransition.startPos, activeCameraTransition.endPos, t)
      controls.target.lerpVectors(
        activeCameraTransition.startTarget,
        activeCameraTransition.endTarget,
        t,
      )
      if (activeCameraTransition.progress >= 1) {
        activeCameraTransition = null
      }
    }

    controls.update()
    renderer.render(scene, camera)
  }

  applyStudioTheme()
  rebuildAssembly()
  rafId = requestAnimationFrame(animate)

  return {
    rebuildGeometry(nextParams) {
      params = { ...nextParams }
      applyStudioTheme()
      rebuildAssembly()
    },
    updateVisualParams(nextParams) {
      const finishChanged = nextParams.materialFinish !== params.materialFinish
      const themeChanged = nextParams.studioTheme !== params.studioTheme
      const modeChanged = nextParams.renderMode !== params.renderMode
      const explodeChanged = nextParams.explodeFactor !== params.explodeFactor
      params = { ...nextParams }

      if (themeChanged) {
        applyStudioTheme()
      }
      if (finishChanged) {
        // Rebuild cleanly so physical transmission and texture tint align
        rebuildAssembly()
        return
      }
      applyMaterialSurfaceUpdates()
      if (explodeChanged && assembly) {
        applyExplodeFactor(assembly, params.explodeFactor)
      }
      if (modeChanged || themeChanged) {
        applyRenderMode(params.renderMode)
      }
    },
    updatePlaybackParams(nextParams) {
      params = {
        ...params,
        rotationSpeed: nextParams.rotationSpeed,
        isPlaying: nextParams.isPlaying,
      }
    },
    setCameraPreset(preset) {
      const targetPose = CAMERA_POSES[preset]
      activeCameraTransition = {
        startPos: camera.position.clone(),
        endPos: targetPose.position.clone(),
        startTarget: controls.target.clone(),
        endTarget: targetPose.target.clone(),
        progress: 0,
      }
    },
    resetCamera() {
      const targetPose = CAMERA_POSES.isometric
      activeCameraTransition = {
        startPos: camera.position.clone(),
        endPos: targetPose.position.clone(),
        startTarget: controls.target.clone(),
        endTarget: targetPose.target.clone(),
        progress: 0,
      }
    },
    clearSelection() {
      selectedMesh = null
      callbacks.onSelectPart?.(null)
    },
    async exportGLB() {
      if (!assembly) return
      const previousMode = params.renderMode
      if (previousMode !== 'pbr') {
        applyRenderMode('pbr')
      }
      try {
        await exportAssemblyToGLB(
          assembly.root,
          params.materialFinish,
          `astrolabe-${params.seed}-${params.gearTeeth}t.glb`,
        )
      } finally {
        if (previousMode !== 'pbr') {
          applyRenderMode(previousMode)
        }
      }
    },
    async exportSTL() {
      if (!assembly) return
      await exportAssemblyToSTL(assembly.root, `astrolabe-${params.seed}-${params.gearTeeth}t.stl`)
    },
    exportPNG() {
      exportViewportScreenshot(
        renderer,
        scene,
        camera,
        `astrolabe-${params.seed}-${params.renderMode}.png`,
      )
    },
    dispose() {
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown)
      renderer.domElement.removeEventListener('pointermove', handlePointerMove)
      renderer.domElement.removeEventListener('pointerup', handlePointerUp)
      controls.dispose()
      if (assembly) {
        assembly.dispose()
      }
      textures?.dispose()
      floorGeo.dispose()
      floorMat.dispose()
      polarGrid.dispose()
      starGeo.dispose()
      starMat.dispose()
      coreShader.material.dispose()
      xrayShader.material.dispose()
      clayMat.dispose()
      wireframeMat.dispose()
      envRenderTarget.dispose()
      roomEnvironment.dispose()
      pmremGenerator.dispose()
      renderer.dispose()
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement)
      }
    },
  }
}
