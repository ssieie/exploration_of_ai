export type PelicanPresetId =
  'tropical-noon' | 'golden-sunset' | 'pastel-dawn' | 'moonlit-coast' | 'custom'

export type BikePaintId = 'coral' | 'seafoam' | 'lemon' | 'navy'

export type PelicanCameraPreset = 'hero' | 'profile' | 'closeup' | 'surf-low'

export interface PelicanParams {
  presetId: PelicanPresetId
  bikePaint: BikePaintId
  rideSpeed: number // 0..2.5
  isPlaying: boolean
  waveIntensity: number // 0.2..1.8
  breezeStrength: number // 0..2
  showAccessories: boolean // straw hat + sunglasses
  showBasketFish: boolean
  sunElevation: number // -0.25..0.95
}

export interface PelicanPreset {
  readonly id: Exclude<PelicanPresetId, 'custom'>
  readonly name: string
  readonly subtitle: string
  readonly badge: string
  readonly params: Partial<PelicanParams>
}

export interface PelicanTelemetry {
  readonly fps: number
  readonly speedKmh: number
  readonly cadenceRpm: number
  readonly triangles: number
  readonly vertices: number
}
