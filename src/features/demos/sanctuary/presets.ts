import type { SanctuaryBiome, SanctuaryParams, SanctuaryPreset } from './types'

export const DEFAULT_SANCTUARY_PARAMS: SanctuaryParams = {
  presetId: 'sunlit-sanctuary',
  biome: 'emerald',
  seed: 3148,
  terrainRelief: 1.05,
  floraDensity: 0.78,
  shardCount: 7,
  waterLevel: 0.08,
  timeOfDay: 10.2,
  autoTimeCycle: false,
  windStrength: 0.9,
  cloudDensity: 0.65,
  showAtmosphere: true,
}

export const SANCTUARY_PRESETS: readonly SanctuaryPreset[] = [
  {
    id: 'sunlit-sanctuary',
    name: '山涧晴岚',
    subtitle: '翠绿浮岛 · 晴午天光与飞瀑',
    tag: '10:15',
    params: {
      presetId: 'sunlit-sanctuary',
      biome: 'emerald',
      seed: 3148,
      terrainRelief: 1.05,
      floraDensity: 0.78,
      shardCount: 7,
      waterLevel: 0.08,
      timeOfDay: 10.2,
      windStrength: 0.9,
      cloudDensity: 0.65,
    },
  },
  {
    id: 'amber-dusk',
    name: '落日茶亭',
    subtitle: '红叶晚照 · 琥珀霞光与初灯',
    tag: '17:50',
    params: {
      presetId: 'amber-dusk',
      biome: 'autumn',
      seed: 5219,
      terrainRelief: 1.15,
      floraDensity: 0.84,
      shardCount: 8,
      waterLevel: 0.1,
      timeOfDay: 17.85,
      windStrength: 1.15,
      cloudDensity: 0.72,
    },
  },
  {
    id: 'firefly-night',
    name: '萤火秘境',
    subtitle: '星穹夜幕 · 幽蓝晶脉与流萤',
    tag: '22:30',
    params: {
      presetId: 'firefly-night',
      biome: 'emerald',
      seed: 7092,
      terrainRelief: 1.2,
      floraDensity: 0.82,
      shardCount: 9,
      waterLevel: 0.11,
      timeOfDay: 22.5,
      windStrength: 0.65,
      cloudDensity: 0.45,
    },
  },
  {
    id: 'alpine-frost',
    name: '雪岭寒泉',
    subtitle: '覆雪云杉 · 冰川澄潭与浮岩',
    tag: '08:30',
    params: {
      presetId: 'alpine-frost',
      biome: 'alpine',
      seed: 1944,
      terrainRelief: 1.32,
      floraDensity: 0.72,
      shardCount: 10,
      waterLevel: 0.06,
      timeOfDay: 8.5,
      windStrength: 1.3,
      cloudDensity: 0.8,
    },
  },
]

export interface BiomePalette {
  readonly label: string
  readonly grassLow: readonly [number, number, number]
  readonly grassHigh: readonly [number, number, number]
  readonly sandBank: readonly [number, number, number]
  readonly rockTop: readonly [number, number, number]
  readonly rockUnder: readonly [number, number, number]
  readonly foliagePalette: readonly number[]
  readonly trunkHex: number
  readonly flowerPalette: readonly number[]
  readonly waterShallowHex: number
  readonly waterDeepHex: number
  readonly crystalHex: number
  readonly roofHex: number
}

export const BIOME_PALETTES: Record<SanctuaryBiome, BiomePalette> = {
  emerald: {
    label: '苍翠山林',
    grassLow: [0.33, 0.56, 0.34],
    grassHigh: [0.51, 0.69, 0.38],
    sandBank: [0.76, 0.71, 0.56],
    rockTop: [0.46, 0.47, 0.43],
    rockUnder: [0.24, 0.27, 0.29],
    foliagePalette: [0x3d6e47, 0x528855, 0x2f5a3c, 0x6ea05a],
    trunkHex: 0x644a38,
    flowerPalette: [0xf7e8a4, 0xf2b591, 0xfaf7ef, 0xb8d9e8],
    waterShallowHex: 0x59b8ab,
    waterDeepHex: 0x1a5f6c,
    crystalHex: 0x59e3c7,
    roofHex: 0x354a45,
  },
  autumn: {
    label: '丹枫秋壑',
    grassLow: [0.56, 0.49, 0.28],
    grassHigh: [0.74, 0.53, 0.27],
    sandBank: [0.79, 0.68, 0.51],
    rockTop: [0.49, 0.44, 0.39],
    rockUnder: [0.28, 0.23, 0.23],
    foliagePalette: [0xc95d38, 0xdc8d3b, 0x9b3e2f, 0x6b7c46],
    trunkHex: 0x573b2d,
    flowerPalette: [0xffd88c, 0xf08c63, 0xfaf2de, 0xe8b574],
    waterShallowHex: 0x5aa6a0,
    waterDeepHex: 0x204d5c,
    crystalHex: 0xffae5c,
    roofHex: 0x453532,
  },
  alpine: {
    label: '雪松寒岭',
    grassLow: [0.78, 0.85, 0.87],
    grassHigh: [0.92, 0.95, 0.97],
    sandBank: [0.69, 0.74, 0.76],
    rockTop: [0.47, 0.52, 0.57],
    rockUnder: [0.22, 0.28, 0.35],
    foliagePalette: [0x2d5352, 0x3e6c67, 0xdde9ee, 0x557b77],
    trunkHex: 0x4e433d,
    flowerPalette: [0xd9f2ff, 0xffffff, 0x9bd1e6, 0xc3d7eb],
    waterShallowHex: 0x72cad8,
    waterDeepHex: 0x1b4d6d,
    crystalHex: 0x7ce6ff,
    roofHex: 0x3b4e5c,
  },
}

export interface TimeAtmosphereState {
  readonly sunDirection: readonly [number, number, number]
  readonly sunElevation: number // -1..1
  readonly nightFactor: number // 0 = day, 1 = deep night
  readonly sunsetFactor: number // 0..1 golden hour peak
  readonly skyZenithHex: number
  readonly skyHorizonHex: number
  readonly skyGroundHex: number
  readonly fogHex: number
  readonly sunColorHex: number
  readonly sunIntensity: number
  readonly hemiSkyHex: number
  readonly hemiGroundHex: number
  readonly hemiIntensity: number
  readonly lanternIntensity: number
  readonly phaseLabel: string
  readonly timeLabel: string
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  const rA = (hexA >> 16) & 255
  const gA = (hexA >> 8) & 255
  const bA = hexA & 255
  const rB = (hexB >> 16) & 255
  const gB = (hexB >> 8) & 255
  const bB = hexB & 255
  const r = Math.round(lerpNum(rA, rB, clamped))
  const g = Math.round(lerpNum(gA, gB, clamped))
  const b = Math.round(lerpNum(bA, bB, clamped))
  return (r << 16) | (g << 8) | b
}

export function formatTimeOfDay(hours: number): string {
  const wrapped = ((hours % 24) + 24) % 24
  const h = Math.floor(wrapped)
  const m = Math.floor((wrapped - h) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function computeTimeAtmosphere(hours: number): TimeAtmosphereState {
  const wrapped = ((hours % 24) + 24) % 24
  // Sun rises at 06:00, peaks at 12:00, sets at 18:00
  const solarAngle = ((wrapped - 6) / 24) * Math.PI * 2
  const sunY = Math.sin(solarAngle)
  const sunX = Math.cos(solarAngle) * 0.92
  const sunZ = 0.42 + Math.cos(solarAngle * 0.5) * 0.18
  const len = Math.hypot(sunX, sunY, sunZ) || 1

  const dayFactor = Math.max(0, Math.min(1, (sunY + 0.12) / 0.65))
  const nightFactor = Math.max(0, Math.min(1, (-sunY + 0.08) / 0.42))
  const sunsetFactor = Math.max(0, 1 - Math.abs(sunY - 0.04) / 0.34)

  // Sky zenith / horizon / ground colors blended smoothly across day -> sunset -> night
  let zenith = lerpHex(0x0f1f38, 0x2f75b5, dayFactor)
  zenith = lerpHex(zenith, 0x453b6e, sunsetFactor * 0.62)

  let horizon = lerpHex(0x1d314a, 0xc9e4ec, dayFactor)
  horizon = lerpHex(horizon, 0xf2945f, sunsetFactor * 0.88)

  let ground = lerpHex(0x101c2d, 0x9fc2c4, dayFactor)
  ground = lerpHex(ground, 0x7c4c4a, sunsetFactor * 0.62)

  let sunColor = lerpHex(0x7ca7db, 0xfff5e0, dayFactor)
  sunColor = lerpHex(sunColor, 0xff9452, sunsetFactor * 0.85)

  const fogHex = lerpHex(horizon, ground, 0.25)
  const sunIntensity =
    nightFactor > 0.75
      ? 0.95 // cool moonlight shadows at night
      : lerpNum(1.2, 2.75, dayFactor) + sunsetFactor * 0.35

  const hemiSkyHex = lerpHex(0x284369, 0xd8eef5, dayFactor)
  const hemiGroundHex = lerpHex(0x151e24, 0x6b7c62, dayFactor)
  const hemiIntensity = lerpNum(0.45, 1.15, dayFactor)
  const lanternIntensity = Math.max(0, Math.min(1, nightFactor * 1.15 + sunsetFactor * 0.55))

  let phaseLabel = '晴朗白昼'
  if (wrapped < 5 || wrapped >= 20.5) {
    phaseLabel = '星穹夜幕'
  } else if (wrapped < 7.5) {
    phaseLabel = '微曦晨雾'
  } else if (wrapped < 16.2) {
    phaseLabel = '晴朗白昼'
  } else if (wrapped < 19.2) {
    phaseLabel = '琥珀落日'
  } else {
    phaseLabel = '暮色蓝调'
  }

  return {
    sunDirection: [sunX / len, sunY / len, sunZ / len],
    sunElevation: sunY,
    nightFactor,
    sunsetFactor,
    skyZenithHex: zenith,
    skyHorizonHex: horizon,
    skyGroundHex: ground,
    fogHex,
    sunColorHex: sunColor,
    sunIntensity,
    hemiSkyHex,
    hemiGroundHex,
    hemiIntensity,
    lanternIntensity,
    phaseLabel,
    timeLabel: formatTimeOfDay(wrapped),
  }
}
