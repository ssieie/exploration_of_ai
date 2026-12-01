import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { sampleIslandTopHeight } from '@/features/demos/sanctuary/noise'
import { DEFAULT_SANCTUARY_PARAMS, computeTimeAtmosphere } from '@/features/demos/sanctuary/presets'
import {
  createFireflyShaderMaterial,
  createLivingWaterMaterial,
  createMistShaderMaterial,
  createWaterfallShaderMaterial,
} from '@/features/demos/sanctuary/shaders'
import {
  buildSanctuaryWorld,
  createFloatingIslandGeometry,
  createPondSurfaceGeometry,
  createWaterfallRibbonGeometry,
} from '@/features/demos/sanctuary/worldBuilder'

describe('Sky Sanctuary procedural 3D world engine', () => {
  it('samples deterministic terrain heights with elevated pavilion hillock and carved pond basin', () => {
    const hillock = sampleIslandTopHeight(-1.55, -1.25, 3148, 1.05)
    const pondCenter = sampleIslandTopHeight(0.42, 0.58, 3148, 1.05)
    const repeat = sampleIslandTopHeight(-1.55, -1.25, 3148, 1.05)

    expect(hillock.height).toBeCloseTo(repeat.height, 6)
    expect(hillock.height).toBeGreaterThan(pondCenter.height + 0.65)
  })

  it('generates valid island top, faceted underbelly, pond, and waterfall ribbon geometries', () => {
    const pair = createFloatingIslandGeometry(3148, 1.05, 0.08, 'emerald')
    const pond = createPondSurfaceGeometry(3148, 0.08)
    const waterfall = createWaterfallRibbonGeometry(pair.waterfallLip, pair.lipDirection, 4.5)

    for (const geo of [pair.topGeometry, pair.underGeometry, pond, waterfall]) {
      const pos = geo.getAttribute('position')
      expect(pos.count).toBeGreaterThan(50)
      for (let i = 0; i < pos.count; i += 1) {
        expect(Number.isFinite(pos.getX(i))).toBe(true)
        expect(Number.isFinite(pos.getY(i))).toBe(true)
        expect(Number.isFinite(pos.getZ(i))).toBe(true)
      }
      geo.dispose()
    }
  })

  it('assembles full living sanctuary world with trees, instanced grass, landmarks, and clean disposal', () => {
    const water = createLivingWaterMaterial(0x59b8ab, 0x1a5f6c)
    const waterfall = createWaterfallShaderMaterial(0x59b8ab)
    const fireflies = createFireflyShaderMaterial()
    const mist = createMistShaderMaterial()

    const world = buildSanctuaryWorld(DEFAULT_SANCTUARY_PARAMS, water, waterfall, fireflies, mist)

    expect(world.treeCount).toBeGreaterThanOrEqual(4)
    expect(world.grassInstances).toBeGreaterThan(100)
    expect(world.shards).toHaveLength(DEFAULT_SANCTUARY_PARAMS.shardCount)
    expect(world.triangles).toBeGreaterThan(3000)
    expect(world.waterMesh).toBeInstanceOf(THREE.Mesh)
    expect(world.inspectableMeshes.length).toBeGreaterThan(10)

    world.dispose()
    water.material.dispose()
    waterfall.material.dispose()
    fireflies.material.dispose()
    mist.material.dispose()
  })

  it('computes coherent 24h atmospheric lighting phases across day, sunset, and night', () => {
    const noon = computeTimeAtmosphere(12)
    const dusk = computeTimeAtmosphere(18)
    const midnight = computeTimeAtmosphere(0)

    expect(noon.phaseLabel).toBe('晴朗白昼')
    expect(noon.nightFactor).toBe(0)
    expect(dusk.sunsetFactor).toBeGreaterThan(0.5)
    expect(midnight.phaseLabel).toBe('星穹夜幕')
    expect(midnight.nightFactor).toBeGreaterThan(0.9)
    expect(midnight.lanternIntensity).toBeGreaterThan(noon.lanternIntensity)
  })
})
