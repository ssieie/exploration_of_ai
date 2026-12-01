import * as THREE from 'three'
import { createSeededRng } from './presets'

export interface ProceduralTextureSet {
  readonly brushedMetalBump: THREE.CanvasTexture | null
  readonly degreeScaleMap: THREE.CanvasTexture | null
  readonly planetTextures: readonly (THREE.CanvasTexture | null)[]
  dispose(): void
}

function createCanvas2D(
  width: number,
  height: number,
): {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
} | null {
  if (typeof document === 'undefined') {
    return null
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return null
  }
  return { canvas, ctx }
}

function createBrushedMetalTexture(): THREE.CanvasTexture | null {
  const surface = createCanvas2D(256, 256)
  if (!surface) return null
  const { canvas, ctx } = surface

  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, 256, 256)

  const rng = createSeededRng(7331)
  for (let y = 0; y < 256; y += 1) {
    const tone = Math.floor(114 + rng() * 32)
    ctx.fillStyle = `rgb(${tone}, ${tone}, ${tone})`
    ctx.fillRect(0, y, 256, 1)
  }

  for (let i = 0; i < 480; i += 1) {
    const x = rng() * 256
    const y = rng() * 256
    const w = 16 + rng() * 64
    const alpha = 0.05 + rng() * 0.08
    ctx.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`
    ctx.fillRect(x, y, w, 1)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(3, 3)
  texture.needsUpdate = true
  return texture
}

function createDegreeScaleTexture(): THREE.CanvasTexture | null {
  const surface = createCanvas2D(1024, 128)
  if (!surface) return null
  const { canvas, ctx } = surface

  ctx.fillStyle = '#d4d0c5'
  ctx.fillRect(0, 0, 1024, 128)

  ctx.strokeStyle = 'rgba(28, 36, 32, 0.45)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, 20)
  ctx.lineTo(1024, 20)
  ctx.moveTo(0, 108)
  ctx.lineTo(1024, 108)
  ctx.stroke()

  const totalTicks = 72
  for (let i = 0; i < totalTicks; i += 1) {
    const x = (i / totalTicks) * 1024
    const isMajor = i % 6 === 0
    const isMedium = i % 2 === 0
    const tickHeight = isMajor ? 28 : isMedium ? 16 : 9
    ctx.strokeStyle = isMajor ? 'rgba(24, 32, 28, 0.78)' : 'rgba(24, 32, 28, 0.42)'
    ctx.lineWidth = isMajor ? 2.5 : 1.2
    ctx.beginPath()
    ctx.moveTo(x, 22)
    ctx.lineTo(x, 22 + tickHeight)
    ctx.moveTo(x, 106)
    ctx.lineTo(x, 106 - tickHeight)
    ctx.stroke()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

const PLANET_PALETTES: readonly (readonly [string, string, string])[] = [
  ['#4e7a6b', '#87b39f', '#d5e4d8'],
  ['#c97e59', '#e2ad84', '#f4ddc3'],
  ['#4f6d82', '#82a7bc', '#c8dde6'],
  ['#8d7c58', '#bfa97d', '#ebe0c5'],
  ['#6a5f7a', '#9c8eb0', '#d8d0e2'],
  ['#5b7c54', '#94b282', '#d7e3c8'],
]

function createPlanetSurfaceTexture(
  paletteIndex: number,
  seed: number,
): THREE.CanvasTexture | null {
  const surface = createCanvas2D(512, 256)
  if (!surface) return null
  const { canvas, ctx } = surface

  const palette = PLANET_PALETTES[paletteIndex % PLANET_PALETTES.length] ?? PLANET_PALETTES[0]!
  const rng = createSeededRng(seed + paletteIndex * 197)

  const gradient = ctx.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, palette[0])
  gradient.addColorStop(0.35, palette[1])
  gradient.addColorStop(0.55, palette[2])
  gradient.addColorStop(0.8, palette[1])
  gradient.addColorStop(1, palette[0])
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 512, 256)

  for (let band = 0; band < 18; band += 1) {
    const y = rng() * 256
    const h = 4 + rng() * 18
    ctx.fillStyle = rng() > 0.45 ? 'rgba(255, 255, 255, 0.11)' : 'rgba(20, 28, 25, 0.12)'
    ctx.fillRect(0, y, 512, h)
  }

  for (let spot = 0; spot < 24; spot += 1) {
    const cx = rng() * 512
    const cy = 24 + rng() * 208
    const rx = 10 + rng() * 34
    const ry = 4 + rng() * 12
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 248, 232, 0.14)' : 'rgba(30, 38, 35, 0.12)'
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, (rng() - 0.5) * 0.4, 0, Math.PI * 2)
    ctx.fill()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

export function createProceduralTextureSet(
  planetCount: number,
  seed: number,
): ProceduralTextureSet {
  const brushedMetalBump = createBrushedMetalTexture()
  const degreeScaleMap = createDegreeScaleTexture()
  const planetTextures = Array.from({ length: planetCount }, (_, index) =>
    createPlanetSurfaceTexture(index, seed),
  )

  return {
    brushedMetalBump,
    degreeScaleMap,
    planetTextures,
    dispose() {
      brushedMetalBump?.dispose()
      degreeScaleMap?.dispose()
      for (const tex of planetTextures) {
        tex?.dispose()
      }
    },
  }
}
