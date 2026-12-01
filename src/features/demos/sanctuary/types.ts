export type SanctuaryPresetId =
  'sunlit-sanctuary' | 'amber-dusk' | 'firefly-night' | 'alpine-frost' | 'custom'

export type SanctuaryBiome = 'emerald' | 'autumn' | 'alpine'

export type SanctuaryCameraPreset = 'vista' | 'pavilion' | 'waterfall' | 'underbelly'

export interface SanctuaryParams {
  presetId: SanctuaryPresetId
  biome: SanctuaryBiome
  seed: number
  terrainRelief: number
  floraDensity: number
  shardCount: number
  waterLevel: number
  timeOfDay: number // 0..24 hours
  autoTimeCycle: boolean
  windStrength: number // 0..2
  cloudDensity: number // 0..1
  showAtmosphere: boolean
}

export interface SanctuaryPreset {
  readonly id: Exclude<SanctuaryPresetId, 'custom'>
  readonly name: string
  readonly subtitle: string
  readonly tag: string
  readonly params: Partial<SanctuaryParams>
}

export interface SanctuaryLandmarkMeta {
  readonly id: string
  readonly title: string
  readonly category: string
  readonly description: string
}

export interface SanctuaryTelemetry {
  readonly fps: number
  readonly triangles: number
  readonly vertices: number
  readonly treeCount: number
  readonly grassInstances: number
  readonly timeLabel: string
  readonly phaseLabel: string
}
