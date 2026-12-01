import type {
  AstrolabeMaterialFinish,
  AstrolabeParams,
  AstrolabePreset,
  AstrolabeStudioTheme,
} from './types'

export const DEFAULT_ASTROLABE_PARAMS: AstrolabeParams = {
  presetId: 'solar-brass',
  gearTeeth: 24,
  gearThickness: 0.22,
  ringCount: 4,
  planetCount: 4,
  plinthTiers: 4,
  metalness: 0.86,
  roughness: 0.26,
  explodeFactor: 0,
  rotationSpeed: 1,
  isPlaying: true,
  renderMode: 'pbr',
  studioTheme: 'observatory',
  materialFinish: 'brass',
  seed: 1042,
}

export const ASTROLABE_PRESETS: readonly AstrolabePreset[] = [
  {
    id: 'solar-brass',
    name: '日冕黄铜浑仪',
    subtitle: '高精齿轮 · 琥珀电浆核心',
    params: {
      presetId: 'solar-brass',
      gearTeeth: 24,
      gearThickness: 0.22,
      ringCount: 4,
      planetCount: 4,
      plinthTiers: 4,
      metalness: 0.88,
      roughness: 0.24,
      materialFinish: 'brass',
      studioTheme: 'observatory',
      renderMode: 'pbr',
      seed: 1042,
    },
  },
  {
    id: 'cryo-glass',
    name: '极光光学星盘',
    subtitle: '透射翡翠玻璃 · 精密钛环',
    params: {
      presetId: 'cryo-glass',
      gearTeeth: 20,
      gearThickness: 0.18,
      ringCount: 5,
      planetCount: 5,
      plinthTiers: 3,
      metalness: 0.42,
      roughness: 0.14,
      materialFinish: 'jade-glass',
      studioTheme: 'observatory',
      renderMode: 'pbr',
      seed: 2077,
    },
  },
  {
    id: 'obsidian-telemetry',
    name: '深空全息测绘',
    subtitle: 'X-Ray 扫描着色器 · 拓扑结构',
    params: {
      presetId: 'obsidian-telemetry',
      gearTeeth: 28,
      gearThickness: 0.24,
      ringCount: 4,
      planetCount: 6,
      plinthTiers: 5,
      metalness: 0.92,
      roughness: 0.2,
      materialFinish: 'titanium',
      studioTheme: 'observatory',
      renderMode: 'xray',
      seed: 4096,
    },
  },
  {
    id: 'botanical-stone',
    name: '白昼矿物雕塑',
    subtitle: '柔光摄影棚 · 哑光陶瓷肌理',
    params: {
      presetId: 'botanical-stone',
      gearTeeth: 18,
      gearThickness: 0.28,
      ringCount: 3,
      planetCount: 3,
      plinthTiers: 4,
      metalness: 0.18,
      roughness: 0.62,
      materialFinish: 'porcelain',
      studioTheme: 'daylight',
      renderMode: 'pbr',
      seed: 808,
    },
  },
]

export interface FinishPalette {
  readonly label: string
  readonly primaryHex: number
  readonly secondaryHex: number
  readonly accentHex: number
  readonly coreHotHex: number
  readonly coreCoolHex: number
  readonly clearcoat: number
  readonly transmission: number
}

export const MATERIAL_FINISHES: Record<AstrolabeMaterialFinish, FinishPalette> = {
  brass: {
    label: '拉丝黄铜',
    primaryHex: 0xc99c58,
    secondaryHex: 0x7a6548,
    accentHex: 0xe7c485,
    coreHotHex: 0xffd78a,
    coreCoolHex: 0xd96838,
    clearcoat: 0.28,
    transmission: 0,
  },
  titanium: {
    label: '阳极钛灰',
    primaryHex: 0x8d9aa1,
    secondaryHex: 0x3b4449,
    accentHex: 0x72b69e,
    coreHotHex: 0xa4f4e0,
    coreCoolHex: 0x2c7d78,
    clearcoat: 0.42,
    transmission: 0,
  },
  porcelain: {
    label: '温润白瓷',
    primaryHex: 0xe3dfd4,
    secondaryHex: 0x67796c,
    accentHex: 0xcf8769,
    coreHotHex: 0xffc68f,
    coreCoolHex: 0xc86e4c,
    clearcoat: 0.65,
    transmission: 0,
  },
  'jade-glass': {
    label: '翡翠光学玻璃',
    primaryHex: 0x7ab8a3,
    secondaryHex: 0x45605a,
    accentHex: 0xd8ebe0,
    coreHotHex: 0xc6ffeb,
    coreCoolHex: 0x2f8e7d,
    clearcoat: 0.9,
    transmission: 0.58,
  },
}

export interface StudioBackdrop {
  readonly label: string
  readonly backgroundHex: number
  readonly fogHex: number
  readonly gridMajorHex: number
  readonly gridMinorHex: number
  readonly keyLightHex: number
  readonly keyLightIntensity: number
  readonly rimLightHex: number
  readonly rimLightIntensity: number
  readonly ambientIntensity: number
  readonly floorHex: number
}

export const STUDIO_BACKDROPS: Record<AstrolabeStudioTheme, StudioBackdrop> = {
  observatory: {
    label: '暗房观测台',
    backgroundHex: 0x111715,
    fogHex: 0x111715,
    gridMajorHex: 0x2d4037,
    gridMinorHex: 0x1b2621,
    keyLightHex: 0xfff0dc,
    keyLightIntensity: 2.6,
    rimLightHex: 0x7bc2aa,
    rimLightIntensity: 1.9,
    ambientIntensity: 0.55,
    floorHex: 0x131a17,
  },
  daylight: {
    label: '白昼摄影棚',
    backgroundHex: 0xebeae3,
    fogHex: 0xebeae3,
    gridMajorHex: 0xc4cbc2,
    gridMinorHex: 0xdadcd4,
    keyLightHex: 0xfff9f0,
    keyLightIntensity: 2.4,
    rimLightHex: 0xa6c4b8,
    rimLightIntensity: 1.25,
    ambientIntensity: 0.95,
    floorHex: 0xe5e5dd,
  },
}

export function createSeededRng(seed: number): () => number {
  let state = (Math.abs(Math.floor(seed)) || 1) % 2147483647
  if (state <= 0) state += 2147483646
  return () => {
    state = (state * 16807) % 2147483647
    return (state - 1) / 2147483646
  }
}
