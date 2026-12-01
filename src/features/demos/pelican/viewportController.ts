import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { buildCoastalBeachEnvironment } from './beachEnvironment'
import { exportPelicanScreenshot, exportPelicanToGLB } from './exporters'
import { buildPelicanCyclist } from './pelicanBicycleBuilder'
import { computeCoastalLighting } from './presets'
import { createCoastalOceanMaterial, createCoastalSkyDome } from './shaders'
import type { PelicanCameraPreset, PelicanParams, PelicanTelemetry } from './types'

interface CameraPose {
  readonly position: THREE.Vector3
  readonly target: THREE.Vector3
}

const CAMERA_POSES: Record<PelicanCameraPreset, CameraPose> = {
  hero: {
    position: new THREE.Vector3(4.35, 2.35, 4.9),
    target: new THREE.Vector3(0.05, 1.38, 0),
  },
  profile: {
    position: new THREE.Vector3(0.1, 1.85, 6.2),
    target: new THREE.Vector3(0.05, 1.32, 0),
  },
  closeup: {
    position: new THREE.Vector3(2.35, 2.55, 2.25),
    target: new THREE.Vector3(0.32, 2.18, 0),
  },
  'surf-low': {
    position: new THREE.Vector3(4.8, 1.18, -3.55),
    target: new THREE.Vector3(0.05, 1.35, 0),
  },
}

export interface PelicanViewportCallbacks {
  readonly onTelemetry?: (telemetry: PelicanTelemetry) => void
}

export interface PelicanViewportController {
  updateParams(nextParams: PelicanParams): void
  triggerCheerAndBell(): void
  setCameraPreset(preset: PelicanCameraPreset): void
  resetCamera(): void
  exportGLB(): Promise<void>
  exportPNG(): void
  dispose(): void
}

export function createPelicanViewport(
  container: HTMLElement,
  initialParams: PelicanParams,
  callbacks: PelicanViewportCallbacks = {},
): PelicanViewportController {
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
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 160)
  camera.position.copy(CAMERA_POSES.hero.position)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(CAMERA_POSES.hero.target)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 2.0
  controls.maxDistance = 16
  controls.maxPolarAngle = Math.PI * 0.49
  controls.update()

  const skyDome = createCoastalSkyDome()
  scene.add(skyDome.mesh)

  const sceneFog = new THREE.FogExp2(0xbfe6f0, 0.014)
  scene.fog = sceneFog

  // Coastal Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xd9f2fa, 0xd4ba8b, 1.1)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight(0xfff6e5, 2.6)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.near = 1
  sunLight.shadow.camera.far = 36
  const sExt = 8.5
  sunLight.shadow.camera.left = -sExt
  sunLight.shadow.camera.right = sExt
  sunLight.shadow.camera.top = sExt
  sunLight.shadow.camera.bottom = -sExt
  sunLight.shadow.bias = -0.0005
  scene.add(sunLight)

  // Warm beach bounce fill light from the camera/sand side so the pelican's feathers glow cleanly
  const beachBounceLight = new THREE.DirectionalLight(0xffe9c8, 0.72)
  beachBounceLight.position.set(4, 3, 7)
  scene.add(beachBounceLight)

  // Build Hero Pelican + Vintage Cruiser Bicycle & Coastal Beach World
  const initialLighting = computeCoastalLighting(params.sunElevation)
  const oceanShader = createCoastalOceanMaterial(
    initialLighting.oceanShallowHex,
    initialLighting.oceanDeepHex,
  )
  const beachEnv = buildCoastalBeachEnvironment(oceanShader)
  scene.add(beachEnv.root)

  const pelicanRig = buildPelicanCyclist(params.bikePaint)
  pelicanRig.accessoriesGroup.visible = params.showAccessories
  pelicanRig.basketFishGroup.visible = params.showBasketFish
  scene.add(pelicanRig.root)

  // Smooth Camera Transition State
  let activeCameraTransition: {
    startPos: THREE.Vector3
    endPos: THREE.Vector3
    startTarget: THREE.Vector3
    endTarget: THREE.Vector3
    progress: number
  } | null = null

  function handlePointerDown(): void {
    activeCameraTransition = null
  }
  renderer.domElement.addEventListener('pointerdown', handlePointerDown)

  const resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0]
    if (!entry) return
    const w = Math.max(Math.floor(entry.contentRect.width), 200)
    const h = Math.max(Math.floor(entry.contentRect.height), 200)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  })
  resizeObserver.observe(container)

  // Simulation Loop State
  let rafId = 0
  let lastNow = performance.now()
  let elapsedSec = 0
  let scrollX = 0
  let wheelAngle = 0
  let crankAngle = 0.4
  let cheerTimer = 0
  let fpsAccum = 0
  let fpsFrames = 0

  function emitTelemetry(fps: number): void {
    const activeSpeed = params.isPlaying ? params.rideSpeed : 0
    const linearSpeed = activeSpeed * 3.4 // units/sec
    const speedKmh = Number((linearSpeed * 4.8).toFixed(1))
    const cadenceRpm = Math.round(
      ((linearSpeed / pelicanRig.wheelRadius) * 0.58 * 60) / (Math.PI * 2),
    )
    callbacks.onTelemetry?.({
      fps,
      speedKmh,
      cadenceRpm,
      triangles: pelicanRig.triangles,
      vertices: pelicanRig.vertices,
    })
  }

  emitTelemetry(60)

  function animate(now: number): void {
    rafId = requestAnimationFrame(animate)
    const dt = Math.min((now - lastNow) / 1000, 0.1)
    lastNow = now
    elapsedSec += dt

    fpsAccum += dt
    fpsFrames += 1
    if (fpsAccum >= 0.45) {
      const fps = Math.max(1, Math.round(fpsFrames / fpsAccum))
      fpsAccum = 0
      fpsFrames = 0
      emitTelemetry(fps)
    }

    const lighting = computeCoastalLighting(params.sunElevation)
    skyDome.update(elapsedSec, lighting)
    scene.background = new THREE.Color(lighting.skyHorizonHex)
    sceneFog.color.setHex(lighting.fogHex)

    sunLight.position.set(
      lighting.sunDir[0] * 18,
      Math.max(0.24, lighting.sunDir[1]) * 18,
      lighting.sunDir[2] * 18,
    )
    sunLight.color.setHex(lighting.sunColorHex)
    sunLight.intensity = lighting.sunIntensity
    hemiLight.color.setHex(lighting.hemiSkyHex)
    hemiLight.groundColor.setHex(lighting.hemiGroundHex)
    hemiLight.intensity = lighting.hemiIntensity
    beachBounceLight.intensity = lighting.nightFactor > 0.5 ? 0.25 : 0.72

    // Headlight beam & emissive lens automatically turn on at sunset/night
    pelicanRig.headlightSpot.intensity = lighting.headlightIntensity
    pelicanRig.headlightLensMat.emissiveIntensity =
      0.35 + lighting.nightFactor * 3.4 + lighting.sunsetFactor * 1.1
    pelicanRig.headlightBeamMat.opacity = Math.max(
      0,
      lighting.nightFactor * 0.2 + lighting.sunsetFactor * 0.06,
    )

    // Advance cycling motion & boardwalk scrolling
    const activeSpeed = params.isPlaying ? params.rideSpeed : 0
    const linearSpeed = activeSpeed * 3.4
    scrollX += linearSpeed * dt
    const wheelDelta = (linearSpeed / pelicanRig.wheelRadius) * dt
    wheelAngle += wheelDelta
    crankAngle += wheelDelta * 0.58

    if (cheerTimer > 0) {
      cheerTimer = Math.max(0, cheerTimer - dt * 0.75)
    }

    const steerAngle = Math.sin(elapsedSec * 1.45) * 0.055 * (activeSpeed > 0.05 ? 1 : 0.25)
    pelicanRig.updateKinematics(
      wheelAngle,
      crankAngle,
      steerAngle,
      elapsedSec,
      params.breezeStrength,
      cheerTimer,
    )

    oceanShader.update(elapsedSec, scrollX, params.waveIntensity, lighting)
    beachEnv.update(
      dt,
      elapsedSec,
      linearSpeed,
      params.breezeStrength,
      lighting.nightFactor,
      lighting.sunsetFactor,
    )

    if (activeCameraTransition) {
      activeCameraTransition.progress = Math.min(1, activeCameraTransition.progress + dt * 2.5)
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

  rafId = requestAnimationFrame(animate)

  return {
    updateParams(nextParams) {
      const paintChanged = nextParams.bikePaint !== params.bikePaint
      params = { ...nextParams }
      if (paintChanged) {
        pelicanRig.applyPaint(params.bikePaint)
      }
      pelicanRig.accessoriesGroup.visible = params.showAccessories
      pelicanRig.basketFishGroup.visible = params.showBasketFish
      emitTelemetry(60)
    },
    triggerCheerAndBell() {
      cheerTimer = 1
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
      const pose = CAMERA_POSES.hero
      activeCameraTransition = {
        startPos: camera.position.clone(),
        endPos: pose.position.clone(),
        startTarget: controls.target.clone(),
        endTarget: pose.target.clone(),
        progress: 0,
      }
    },
    async exportGLB() {
      await exportPelicanToGLB(pelicanRig.root, `pelican-cruiser-${params.bikePaint}.glb`)
    },
    exportPNG() {
      exportPelicanScreenshot(renderer, scene, camera, `pelican-beach-${params.presetId}.png`)
    },
    dispose() {
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown)
      controls.dispose()
      pelicanRig.dispose()
      beachEnv.dispose()
      oceanShader.material.dispose()
      skyDome.dispose()
      renderer.dispose()
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement)
      }
    },
  }
}
