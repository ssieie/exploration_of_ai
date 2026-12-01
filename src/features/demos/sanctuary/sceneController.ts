import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { exportSanctuaryScreenshot, exportSanctuaryToGLB } from './exporters'
import { BIOME_PALETTES, computeTimeAtmosphere } from './presets'
import {
  createFireflyShaderMaterial,
  createLivingWaterMaterial,
  createMistShaderMaterial,
  createSkyDome,
  createWaterfallShaderMaterial,
} from './shaders'
import type {
  SanctuaryCameraPreset,
  SanctuaryLandmarkMeta,
  SanctuaryParams,
  SanctuaryTelemetry,
} from './types'
import { buildSanctuaryWorld, type SanctuaryWorld } from './worldBuilder'

interface CameraPose {
  readonly position: THREE.Vector3
  readonly target: THREE.Vector3
}

const CAMERA_POSES: Record<SanctuaryCameraPreset, CameraPose> = {
  vista: {
    position: new THREE.Vector3(9.2, 5.4, 10.2),
    target: new THREE.Vector3(0, -0.55, 0),
  },
  pavilion: {
    position: new THREE.Vector3(2.5, 2.85, 2.8),
    target: new THREE.Vector3(-1.35, 1.35, -1.05),
  },
  waterfall: {
    position: new THREE.Vector3(5.8, 0.95, 8.2),
    target: new THREE.Vector3(1.9, -1.35, 3.2),
  },
  underbelly: {
    position: new THREE.Vector3(-8.4, -3.2, 8.8),
    target: new THREE.Vector3(0, -1.75, 0),
  },
}

export interface SanctuaryViewportCallbacks {
  readonly onTelemetry?: (telemetry: SanctuaryTelemetry) => void
  readonly onSelectLandmark?: (meta: SanctuaryLandmarkMeta | null) => void
  readonly onHoverLandmark?: (title: string | null) => void
  readonly onWaterRipple?: () => void
  readonly onTimeTick?: (nextHours: number) => void
}

export interface SanctuaryViewportController {
  rebuildWorld(nextParams: SanctuaryParams): void
  updateAtmosphereParams(nextParams: SanctuaryParams): void
  setCameraPreset(preset: SanctuaryCameraPreset): void
  resetCamera(): void
  clearSelection(): void
  triggerCenterRipple(): void
  exportGLB(): Promise<void>
  exportPNG(): void
  dispose(): void
}

export function createSanctuaryViewport(
  container: HTMLElement,
  initialParams: SanctuaryParams,
  callbacks: SanctuaryViewportCallbacks = {},
): SanctuaryViewportController {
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
  renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 140)
  camera.position.copy(CAMERA_POSES.vista.position)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(CAMERA_POSES.vista.target)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 3.2
  controls.maxDistance = 24
  controls.maxPolarAngle = Math.PI * 0.86
  controls.update()

  // Atmospheric Sky Dome & Fog
  const skyDome = createSkyDome()
  scene.add(skyDome.mesh)
  const sceneFog = new THREE.FogExp2(0xcbe3ea, 0.015)
  scene.fog = sceneFog

  // Dynamic Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xd8eef5, 0x6b7c62, 1.05)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.5)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.near = 2
  sunLight.shadow.camera.far = 36
  const shadowExtent = 9.5
  sunLight.shadow.camera.left = -shadowExtent
  sunLight.shadow.camera.right = shadowExtent
  sunLight.shadow.camera.top = shadowExtent
  sunLight.shadow.camera.bottom = -shadowExtent
  sunLight.shadow.bias = -0.0006
  scene.add(sunLight)

  // Soft bounced fill light illuminating the sculpted floating underbelly
  const underFillLight = new THREE.DirectionalLight(0x7fb4c4, 0.55)
  underFillLight.position.set(-5, -8, -4)
  scene.add(underFillLight)

  // Shared Custom Shaders
  const initialPalette = BIOME_PALETTES[params.biome]
  const waterShader = createLivingWaterMaterial(
    initialPalette.waterShallowHex,
    initialPalette.waterDeepHex,
  )
  const waterfallShader = createWaterfallShaderMaterial(initialPalette.waterShallowHex)
  const fireflyShader = createFireflyShaderMaterial()
  const mistShader = createMistShaderMaterial()

  let world: SanctuaryWorld | null = null
  let inspectableTargets: THREE.Object3D[] = []

  // Camera transition state
  let activeCameraTransition: {
    startPos: THREE.Vector3
    endPos: THREE.Vector3
    startTarget: THREE.Vector3
    endTarget: THREE.Vector3
    progress: number
  } | null = null

  function rebuildWorld(): void {
    if (world) {
      scene.remove(world.root)
      world.dispose()
    }
    world = buildSanctuaryWorld(params, waterShader, waterfallShader, fireflyShader, mistShader)
    inspectableTargets = [...world.inspectableMeshes]
    scene.add(world.root)
    callbacks.onSelectLandmark?.(null)
    emitTelemetry(60)
  }

  // Interactive Raycasting (Water Ripples + Landmark Inspection)
  const raycaster = new THREE.Raycaster()
  const pointerNdc = new THREE.Vector2()
  let pointerDownPos = { x: 0, y: 0 }
  let elapsedSec = 0

  function raycastAtClientXY(clientX: number, clientY: number): THREE.Intersection | null {
    if (!world) return null
    const rect = renderer.domElement.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointerNdc, camera)
    const hits = raycaster.intersectObjects(inspectableTargets, false)
    return hits[0] ?? null
  }

  function handlePointerDown(event: PointerEvent): void {
    pointerDownPos = { x: event.clientX, y: event.clientY }
    activeCameraTransition = null
  }

  function handlePointerMove(event: PointerEvent): void {
    const hit = raycastAtClientXY(event.clientX, event.clientY)
    renderer.domElement.style.cursor = hit ? 'pointer' : 'grab'
    const meta = hit?.object.userData.landmarkMeta as SanctuaryLandmarkMeta | undefined
    callbacks.onHoverLandmark?.(meta ? meta.title : null)
  }

  function handlePointerUp(event: PointerEvent): void {
    if (Math.hypot(event.clientX - pointerDownPos.x, event.clientY - pointerDownPos.y) > 5) {
      return
    }
    const hit = raycastAtClientXY(event.clientX, event.clientY)
    if (!hit) {
      callbacks.onSelectLandmark?.(null)
      return
    }
    if (world && hit.object === world.waterMesh) {
      waterShader.triggerRipple(hit.point.x, hit.point.z, elapsedSec)
      callbacks.onWaterRipple?.()
    }
    const meta = hit.object.userData.landmarkMeta as SanctuaryLandmarkMeta | undefined
    callbacks.onSelectLandmark?.(meta ?? null)
  }

  renderer.domElement.addEventListener('pointerdown', handlePointerDown)
  renderer.domElement.addEventListener('pointermove', handlePointerMove)
  renderer.domElement.addEventListener('pointerup', handlePointerUp)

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

  // Animation & Telemetry Loop
  let rafId = 0
  let lastNow = performance.now()
  let fpsAccum = 0
  let fpsFrames = 0
  let currentFps = 60
  let timeSyncAccum = 0

  function emitTelemetry(fps: number): void {
    if (!world) return
    const atm = computeTimeAtmosphere(params.timeOfDay)
    callbacks.onTelemetry?.({
      fps,
      triangles: world.triangles,
      vertices: world.vertices,
      treeCount: world.treeCount,
      grassInstances: world.grassInstances,
      timeLabel: atm.timeLabel,
      phaseLabel: atm.phaseLabel,
    })
  }

  function animate(now: number): void {
    rafId = requestAnimationFrame(animate)
    const dt = Math.min((now - lastNow) / 1000, 0.1)
    lastNow = now
    elapsedSec += dt

    if (params.autoTimeCycle) {
      params.timeOfDay = (params.timeOfDay + dt * 0.55) % 24
      timeSyncAccum += dt
      if (timeSyncAccum >= 0.12) {
        timeSyncAccum = 0
        callbacks.onTimeTick?.(params.timeOfDay)
      }
    }

    fpsAccum += dt
    fpsFrames += 1
    if (fpsAccum >= 0.45) {
      currentFps = Math.max(1, Math.round(fpsFrames / fpsAccum))
      fpsAccum = 0
      fpsFrames = 0
      emitTelemetry(currentFps)
    }

    const atmosphere = computeTimeAtmosphere(params.timeOfDay)
    const palette = BIOME_PALETTES[params.biome]

    // Update sky dome & fog
    skyDome.mesh.visible = params.showAtmosphere
    skyDome.update(elapsedSec, atmosphere, params.cloudDensity)
    scene.background = new THREE.Color(atmosphere.skyHorizonHex)
    sceneFog.color.setHex(atmosphere.fogHex)
    sceneFog.density = params.showAtmosphere ? 0.014 : 0

    // Update sun/moon directional light orbit
    const isNight = atmosphere.nightFactor > 0.72
    const [sx, sy, sz] = atmosphere.sunDirection
    const lightDirY = isNight ? Math.max(0.32, -sy) : Math.max(0.18, sy)
    sunLight.position.set((isNight ? -sx : sx) * 16, lightDirY * 16, (isNight ? -sz : sz) * 16)
    sunLight.color.setHex(atmosphere.sunColorHex)
    sunLight.intensity = atmosphere.sunIntensity

    hemiLight.color.setHex(atmosphere.hemiSkyHex)
    hemiLight.groundColor.setHex(atmosphere.hemiGroundHex)
    hemiLight.intensity = atmosphere.hemiIntensity

    underFillLight.color.setHex(isNight ? palette.crystalHex : atmosphere.skyHorizonHex)
    underFillLight.intensity = isNight ? 0.85 : 0.45

    // Update live shaders
    waterShader.update(
      elapsedSec,
      params.windStrength,
      palette.waterShallowHex,
      palette.waterDeepHex,
      atmosphere,
    )
    waterfallShader.update(
      elapsedSec,
      params.windStrength,
      palette.waterShallowHex,
      atmosphere.nightFactor,
    )
    const fireflyVisibility = Math.min(
      1,
      atmosphere.nightFactor * 1.15 + atmosphere.sunsetFactor * 0.4,
    )
    fireflyShader.update(elapsedSec, fireflyVisibility)
    mistShader.update(elapsedSec, atmosphere.skyHorizonHex, params.showAtmosphere ? 0.95 : 0.35)

    // Update living world animation
    if (world) {
      // Gentle buoyant breathing of the floating island
      world.root.position.y = Math.sin(elapsedSec * 0.62) * 0.11

      // Dynamic lanterns & crystal veins glow
      const flicker = 0.92 + 0.08 * Math.sin(elapsedSec * 7.5)
      world.lanternLight.intensity = atmosphere.lanternIntensity * 3.8 * flicker
      world.pierLanternLight.intensity = atmosphere.lanternIntensity * 2.2 * flicker
      for (const mat of world.lanternMaterials) {
        mat.emissiveIntensity = 0.35 + atmosphere.lanternIntensity * 2.6 * flicker
      }
      world.crystalMaterial.emissiveIntensity = 0.45 + atmosphere.nightFactor * 2.2

      // Cloud visibility & atmospheric tinting
      world.cloudMaterial.color
        .setHex(atmosphere.skyHorizonHex)
        .lerp(new THREE.Color(0xffffff), 0.52)
      world.cloudMaterial.opacity = Math.max(
        0.05,
        params.cloudDensity * (1 - atmosphere.nightFactor * 0.45),
      )

      for (const cloud of world.clouds) {
        cloud.group.visible = params.showAtmosphere && params.cloudDensity > 0.08
        const angle =
          cloud.baseAngle + elapsedSec * cloud.angularSpeed * (0.5 + params.windStrength * 0.6)
        cloud.group.position.set(
          Math.cos(angle) * cloud.orbitRadius,
          cloud.baseY + Math.sin(elapsedSec * 0.4 + cloud.baseAngle) * 0.14,
          Math.sin(angle) * cloud.orbitRadius,
        )
        cloud.group.lookAt(0, cloud.baseY, 0)
      }

      // Independent satellite shard hover
      for (const shard of world.shards) {
        shard.group.position.y =
          shard.baseY + Math.sin(elapsedSec * shard.speed + shard.phase) * shard.bobAmplitude
        shard.group.rotation.y += dt * 0.08
      }

      // Wind-driven organic swaying on trees
      const windAmp = params.windStrength
      for (const tree of world.swayingTrees) {
        const gust = Math.sin(elapsedSec * (1.6 + windAmp * 0.7) + tree.phase)
        const secondary = Math.cos(elapsedSec * 2.7 + tree.phase * 1.4) * 0.35
        tree.pivot.rotation.z = tree.baseRotZ + (gust + secondary) * tree.flexibility * windAmp
        tree.pivot.rotation.x = tree.baseRotX + gust * tree.flexibility * 0.55 * windAmp
      }
    }

    if (activeCameraTransition) {
      activeCameraTransition.progress = Math.min(1, activeCameraTransition.progress + dt * 2.4)
      const ease = 1 - Math.pow(1 - activeCameraTransition.progress, 3)
      camera.position.lerpVectors(
        activeCameraTransition.startPos,
        activeCameraTransition.endPos,
        ease,
      )
      controls.target.lerpVectors(
        activeCameraTransition.startTarget,
        activeCameraTransition.endTarget,
        ease,
      )
      if (activeCameraTransition.progress >= 1) {
        activeCameraTransition = null
      }
    }

    controls.update()
    renderer.render(scene, camera)
  }

  rebuildWorld()
  rafId = requestAnimationFrame(animate)

  return {
    rebuildWorld(nextParams) {
      params = { ...nextParams }
      rebuildWorld()
    },
    updateAtmosphereParams(nextParams) {
      params = { ...nextParams }
      emitTelemetry(currentFps)
    },
    setCameraPreset(preset) {
      const pose = CAMERA_POSES[preset]
      activeCameraTransition = {
        startPos: camera.position.clone(),
        endPos: pose.position.clone(),
        startTarget: controls.target.clone(),
        endTarget: pose.target.clone(),
        progress: 0,
      }
    },
    resetCamera() {
      const pose = CAMERA_POSES.vista
      activeCameraTransition = {
        startPos: camera.position.clone(),
        endPos: pose.position.clone(),
        startTarget: controls.target.clone(),
        endTarget: pose.target.clone(),
        progress: 0,
      }
    },
    clearSelection() {
      callbacks.onSelectLandmark?.(null)
    },
    triggerCenterRipple() {
      waterShader.triggerRipple(0.45, 0.58, elapsedSec)
    },
    async exportGLB() {
      if (!world) return
      await exportSanctuaryToGLB(
        world.root,
        params.biome,
        `sky-sanctuary-${params.biome}-${params.seed}.glb`,
      )
    },
    exportPNG() {
      exportSanctuaryScreenshot(
        renderer,
        scene,
        camera,
        `sky-sanctuary-${params.biome}-${Math.round(params.timeOfDay)}h.png`,
      )
    },
    dispose() {
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown)
      renderer.domElement.removeEventListener('pointermove', handlePointerMove)
      renderer.domElement.removeEventListener('pointerup', handlePointerUp)
      controls.dispose()
      world?.dispose()
      skyDome.dispose()
      waterShader.material.dispose()
      waterfallShader.material.dispose()
      fireflyShader.material.dispose()
      mistShader.material.dispose()
      renderer.dispose()
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement)
      }
    },
  }
}
