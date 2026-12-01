import type { BikePaintId, PelicanParams, PelicanPreset } from './types'

export const DEFAULT_PELICAN_PARAMS: PelicanParams = {
  presetId: 'tropical-noon',
  bikePaint: 'coral',
  rideSpeed: 1.15,
  isPlaying: true,
  waveIntensity: 1.0,
  breezeStrength: 0.95,
  showAccessories: true,
  showBasketFish: true,
  sunElevation: 0.72,
}

export const PELICAN_PRESETS: readonly PelicanPreset[] = [
  {
    id: 'tropical-noon',
    name: '盛夏蔚蓝海滩',
    subtitle: '珊瑚复古单车 · 碧海白浪正午风',
    badge: 'NOON',
    params: {
      presetId: 'tropical-noon',
      bikePaint: 'coral',
      rideSpeed: 1.15,
      waveIntensity: 1.0,
      breezeStrength: 0.95,
      sunElevation: 0.74,
      showAccessories: true,
      showBasketFish: true,
    },
  },
  {
    id: 'golden-sunset',
    name: '加州橘子落日',
    subtitle: '薄荷单车 · 晚霞碎金与长影',
    badge: 'SUNSET',
    params: {
      presetId: 'golden-sunset',
      bikePaint: 'seafoam',
      rideSpeed: 0.95,
      waveIntensity: 0.85,
      breezeStrength: 0.8,
      sunElevation: 0.14,
      showAccessories: true,
      showBasketFish: true,
    },
  },
  {
    id: 'pastel-dawn',
    name: '晨曦微风栈道',
    subtitle: '柠檬黄单车 · 粉蓝海雾清晨骑行',
    badge: 'DAWN',
    params: {
      presetId: 'pastel-dawn',
      bikePaint: 'lemon',
      rideSpeed: 1.35,
      waveIntensity: 0.65,
      breezeStrength: 1.15,
      sunElevation: 0.34,
      showAccessories: true,
      showBasketFish: true,
    },
  },
  {
    id: 'moonlit-coast',
    name: '星夜灯塔海滨',
    subtitle: '午夜蓝单车 · 车灯照路与灯塔光束',
    badge: 'NIGHT',
    params: {
      presetId: 'moonlit-coast',
      bikePaint: 'navy',
      rideSpeed: 0.9,
      waveIntensity: 1.15,
      breezeStrength: 0.7,
      sunElevation: -0.2,
      showAccessories: false,
      showBasketFish: true,
    },
  },
]

export interface BikePaintSpec {
  readonly label: string
  readonly frameHex: number
  readonly fenderHex: number
  readonly gripHex: number
  readonly swatch: string
}

export const BIKE_PAINTS: Record<BikePaintId, BikePaintSpec> = {
  coral: {
    label: '珊瑚红',
    frameHex: 0xd95f4a,
    fenderHex: 0xf4ece0,
    gripHex: 0x6b3e26,
    swatch: '#d95f4a',
  },
  seafoam: {
    label: '海盐薄荷',
    frameHex: 0x5ba89b,
    fenderHex: 0xf5f1e6,
    gripHex: 0x7c4e32,
    swatch: '#5ba89b',
  },
  lemon: {
    label: '柠檬黄',
    frameHex: 0xe6b647,
    fenderHex: 0xfaf7ee,
    gripHex: 0x5c3d28,
    swatch: '#e6b647',
  },
  navy: {
    label: '午夜蓝',
    frameHex: 0x2e4e6e,
    fenderHex: 0xebe6da,
    gripHex: 0x875637,
    swatch: '#2e4e6e',
  },
}

export interface CoastalLighting {
  readonly sunDir: readonly [number, number, number]
  readonly nightFactor: number
  readonly sunsetFactor: number
  readonly skyZenithHex: number
  readonly skyHorizonHex: number
  readonly fogHex: number
  readonly sunColorHex: number
  readonly sunIntensity: number
  readonly hemiSkyHex: number
  readonly hemiGroundHex: number
  readonly hemiIntensity: number
  readonly oceanShallowHex: number
  readonly oceanDeepHex: number
  readonly headlightIntensity: number
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpHex(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t))
  const r = Math.round(lerpNum((a >> 16) & 255, (b >> 16) & 255, c))
  const g = Math.round(lerpNum((a >> 8) & 255, (b >> 8) & 255, c))
  const bl = Math.round(lerpNum(a & 255, b & 255, c))
  return (r << 16) | (g << 8) | bl
}

export function computeCoastalLighting(sunElevation: number): CoastalLighting {
  const elev = Math.max(-0.25, Math.min(0.95, sunElevation))
  const dayFactor = Math.max(0, Math.min(1, (elev + 0.05) / 0.65))
  const nightFactor = Math.max(0, Math.min(1, (-elev + 0.04) / 0.24))
  const sunsetFactor = Math.max(0, 1 - Math.abs(elev - 0.14) / 0.28)

  // Sun sits slightly over the ocean (-Z) and ahead (+X) to cast crisp rim light & ocean glitter!
  const sx = 0.52
  const sy = Math.max(0.08, elev)
  const sz = -0.82
  const len = Math.hypot(sx, sy, sz) || 1

  let zenith = lerpHex(0x0d1b33, 0x2c86cb, dayFactor)
  zenith = lerpHex(zenith, 0x4b4278, sunsetFactor * 0.6)

  let horizon = lerpHex(0x1a2c48, 0xbfe6f0, dayFactor)
  horizon = lerpHex(horizon, 0xf79b65, sunsetFactor * 0.88)

  let sunColor = lerpHex(0x88b4e8, 0xfff6e5, dayFactor)
  sunColor = lerpHex(sunColor, 0xff924c, sunsetFactor * 0.85)

  const oceanShallow = lerpHex(0x163d54, 0x35c2be, dayFactor)
  const oceanDeep = lerpHex(0x0b1f38, 0x126699, dayFactor)

  return {
    sunDir: [sx / len, sy / len, sz / len],
    nightFactor,
    sunsetFactor,
    skyZenithHex: zenith,
    skyHorizonHex: horizon,
    fogHex: horizon,
    sunColorHex: sunColor,
    sunIntensity: nightFactor > 0.6 ? 0.9 : lerpNum(1.4, 2.75, dayFactor) + sunsetFactor * 0.4,
    hemiSkyHex: lerpHex(0x2d4870, 0xd9f2fa, dayFactor),
    hemiGroundHex: lerpHex(0x1b2029, 0xd4ba8b, dayFactor),
    hemiIntensity: lerpNum(0.45, 1.15, dayFactor),
    oceanShallowHex: lerpHex(oceanShallow, 0x7c8f88, sunsetFactor * 0.25),
    oceanDeepHex: lerpHex(oceanDeep, 0x3d4869, sunsetFactor * 0.3),
    headlightIntensity: Math.max(0, nightFactor * 5.2 + sunsetFactor * 1.4),
  }
}
