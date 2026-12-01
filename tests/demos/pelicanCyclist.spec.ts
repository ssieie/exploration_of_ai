import { describe, expect, it } from 'vitest'
import { buildCoastalBeachEnvironment } from '@/features/demos/pelican/beachEnvironment'
import {
  buildPelicanCyclist,
  solveTwoBoneIK2D,
} from '@/features/demos/pelican/pelicanBicycleBuilder'
import { computeCoastalLighting } from '@/features/demos/pelican/presets'
import { createCoastalOceanMaterial } from '@/features/demos/pelican/shaders'

describe('Coastal Pelican Cyclist 3D rig and environment', () => {
  it('solves exact 2-bone leg IK across a full 360-degree pedal revolution', () => {
    const hipX = -0.46
    const hipY = 1.4
    const bbX = -0.18
    const bbY = 0.56
    const crankR = 0.23
    const thighLen = 0.64
    const shinLen = 0.62

    for (let deg = 0; deg < 360; deg += 15) {
      const rad = (deg * Math.PI) / 180
      const targetX = bbX + Math.cos(rad) * crankR
      const targetY = bbY + Math.sin(rad) * crankR + 0.032

      const ik = solveTwoBoneIK2D(hipX, hipY, targetX, targetY, thighLen, shinLen)
      const solvedThigh = Math.hypot(ik.kneeX - hipX, ik.kneeY - hipY)
      const solvedShin = Math.hypot(targetX - ik.kneeX, targetY - ik.kneeY)

      expect(solvedThigh).toBeCloseTo(thighLen, 4)
      expect(solvedShin).toBeCloseTo(shinLen, 4)
      // Knee bends forward (+X) relative to hip-ankle chord
      expect(ik.kneeX).toBeGreaterThan(hipX)
    }
  })

  it('builds articulated pelican + bicycle rig, supports paint switching & cheer kinematics', () => {
    const rig = buildPelicanCyclist('coral')

    expect(rig.triangles).toBeGreaterThan(2000)
    expect(rig.vertices).toBeGreaterThan(1000)
    expect(rig.legs).toHaveLength(2)

    rig.applyPaint('seafoam')
    expect(rig.frameMaterial.color.getHex()).toBe(0x5ba89b)

    rig.updateKinematics(2.4, 1.4, 0.05, 1.2, 1.0, 0.5)
    expect(Number.isFinite(rig.headGroup.rotation.z)).toBe(true)
    expect(rig.lowerJawGroup.rotation.z).toBeLessThan(-0.1)

    rig.dispose()
  })

  it('updates coastal beach environment and lighting smoothly from noon to moonlit night', () => {
    const noon = computeCoastalLighting(0.74)
    const night = computeCoastalLighting(-0.2)

    expect(noon.nightFactor).toBe(0)
    expect(night.nightFactor).toBeGreaterThan(0.8)
    expect(night.headlightIntensity).toBeGreaterThan(noon.headlightIntensity)

    const ocean = createCoastalOceanMaterial(noon.oceanShallowHex, noon.oceanDeepHex)
    const beach = buildCoastalBeachEnvironment(ocean)

    beach.update(0.016, 1.5, 3.8, 1.0, night.nightFactor, night.sunsetFactor)
    expect(beach.lighthouseBeaconMat.opacity).toBeGreaterThan(0.1)

    beach.dispose()
    ocean.material.dispose()
  })
})
