import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import {
  applyExplodeFactor,
  buildAstrolabeAssembly,
  createCalibratedRingGeometry,
  createLathePlinthGeometry,
  createSpurGearGeometry,
} from '@/features/demos/astrolabe/geometryBuilders'
import { DEFAULT_ASTROLABE_PARAMS } from '@/features/demos/astrolabe/presets'
import { createProceduralTextureSet } from '@/features/demos/astrolabe/proceduralTextures'
import { createCoreShaderMaterial } from '@/features/demos/astrolabe/shaders'

describe('Astrolabe procedural 3D geometry engine', () => {
  it('generates valid spur gear geometry with accurate pitch radius and finite vertices', () => {
    const gear = createSpurGearGeometry({
      teeth: 24,
      module: 0.1,
      thickness: 0.22,
      boreRadius: 0.16,
      spokeCount: 5,
    })

    expect(gear.pitchRadius).toBeCloseTo(1.2, 5)
    expect(gear.outerRadius).toBeGreaterThan(gear.pitchRadius)
    expect(gear.rootRadius).toBeLessThan(gear.pitchRadius)

    const position = gear.geometry.getAttribute('position')
    expect(position.count).toBeGreaterThan(100)
    for (let i = 0; i < position.count; i += 1) {
      expect(Number.isFinite(position.getX(i))).toBe(true)
      expect(Number.isFinite(position.getY(i))).toBe(true)
      expect(Number.isFinite(position.getZ(i))).toBe(true)
    }

    gear.geometry.dispose()
  })

  it('generates lathe plinth and calibrated ring geometries with valid normals', () => {
    const plinth = createLathePlinthGeometry(4)
    const ring = createCalibratedRingGeometry(1.4, 0.1, 0.08)

    expect(plinth.getAttribute('position').count).toBeGreaterThan(0)
    expect(plinth.getAttribute('normal').count).toBe(plinth.getAttribute('position').count)
    expect(ring.getAttribute('position').count).toBeGreaterThan(0)
    expect(ring.getAttribute('normal').count).toBe(ring.getAttribute('position').count)

    plinth.dispose()
    ring.dispose()
  })

  it('assembles parameterized astrolabe with synchronized gear ratios and exploded view offsets', () => {
    const params = {
      ...DEFAULT_ASTROLABE_PARAMS,
      gearTeeth: 24,
      ringCount: 4,
      planetCount: 5,
      plinthTiers: 4,
    }
    const textures = createProceduralTextureSet(params.planetCount, params.seed)
    const coreShader = createCoreShaderMaterial(0xffd78a, 0xd96838)
    const assembly = buildAstrolabeAssembly(params, textures, coreShader)

    expect(assembly.gears).toHaveLength(3)
    expect(assembly.rings).toHaveLength(4)
    expect(assembly.orbits).toHaveLength(5)
    expect(assembly.triangles).toBeGreaterThan(2000)
    expect(assembly.vertices).toBeGreaterThan(1000)

    // Verify primary vs secondary gear meshing ratio sign & exact ratio
    const [primary, secondary] = assembly.gears
    expect(primary?.ratio).toBe(1)
    expect(secondary?.ratio).toBeCloseTo(-(24 / assembly.secondaryGearTeeth), 5)

    // Verify exploded view translates sub-assemblies away from base positions
    const coreEntry = assembly.explodables.find(
      (entry) =>
        (entry.object.userData.partMeta as { id?: string } | undefined)?.id === 'astrolabe-core',
    )
    expect(coreEntry).toBeDefined()
    const baseY = coreEntry!.basePosition.y
    applyExplodeFactor(assembly, 1)
    expect(coreEntry!.object.position.y).toBeGreaterThan(baseY)
    applyExplodeFactor(assembly, 0)
    expect(coreEntry!.object.position.y).toBeCloseTo(baseY, 5)

    // Verify every inspectable mesh has valid metadata
    for (const mesh of assembly.inspectableMeshes) {
      expect(mesh).toBeInstanceOf(THREE.Mesh)
      expect(mesh.userData.partMeta).toBeDefined()
    }

    assembly.dispose()
    textures.dispose()
    coreShader.material.dispose()
  })
})
