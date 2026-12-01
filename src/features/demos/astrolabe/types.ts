export type AstrolabePresetId =
  'solar-brass' | 'cryo-glass' | 'obsidian-telemetry' | 'botanical-stone' | 'custom'

export type AstrolabeRenderMode = 'pbr' | 'wireframe' | 'clay' | 'xray'

export type AstrolabeStudioTheme = 'observatory' | 'daylight'

export type AstrolabeMaterialFinish = 'brass' | 'titanium' | 'porcelain' | 'jade-glass'

export type AstrolabeCameraPreset = 'isometric' | 'zenith' | 'gears' | 'low-angle'

export interface AstrolabeParams {
  presetId: AstrolabePresetId
  gearTeeth: number
  gearThickness: number
  ringCount: number
  planetCount: number
  plinthTiers: number
  metalness: number
  roughness: number
  explodeFactor: number
  rotationSpeed: number
  isPlaying: boolean
  renderMode: AstrolabeRenderMode
  studioTheme: AstrolabeStudioTheme
  materialFinish: AstrolabeMaterialFinish
  seed: number
}

export interface PartMetadata {
  readonly id: string
  readonly title: string
  readonly subsystem: string
  readonly specs: string
  readonly explodeAxis: readonly [number, number, number]
}

export interface SelectedPartInfo extends PartMetadata {
  readonly vertices: number
  readonly triangles: number
}

export interface MeshTelemetry {
  readonly totalTriangles: number
  readonly totalVertices: number
  readonly meshCount: number
  readonly drawCalls: number
  readonly fps: number
  readonly secondaryGearTeeth: number
  readonly gearRatioLabel: string
}

export interface AstrolabePreset {
  readonly id: Exclude<AstrolabePresetId, 'custom'>
  readonly name: string
  readonly subtitle: string
  readonly params: Partial<AstrolabeParams>
}
