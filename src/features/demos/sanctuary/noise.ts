/**
 * Deterministic seeded PRNG + 2D smooth value fBm noise for procedural terrain,
 * shoreline carving, cliff spires, and organic flora placement.
 */
export function createSeededRandom(seed: number): () => number {
  let state = (Math.abs(Math.floor(seed)) || 1) % 2147483647
  if (state <= 0) state += 2147483646
  return () => {
    state = (state * 16807) % 2147483647
    return (state - 1) / 2147483646
  }
}

function hash2D(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041)
  n = (n ^ (n >>> 13)) >>> 0
  n = Math.imul(n, 1274126177) >>> 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t)
}

export function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = smoothstep(x - ix)
  const fz = smoothstep(z - iz)

  const v00 = hash2D(ix, iz, seed)
  const v10 = hash2D(ix + 1, iz, seed)
  const v01 = hash2D(ix, iz + 1, seed)
  const v11 = hash2D(ix + 1, iz + 1, seed)

  const nx0 = v00 + (v10 - v00) * fx
  const nx1 = v01 + (v11 - v01) * fx
  return nx0 + (nx1 - nx0) * fz
}

export function fbm2D(x: number, z: number, seed: number, octaves = 4): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0

  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise2D(x * freq, z * freq, seed + i * 97) * amp
    norm += amp
    amp *= 0.5
    freq *= 2.04
  }

  return norm > 0 ? sum / norm : 0
}

/**
 * Evaluates the floating island's organic irregular perimeter radius at polar angle theta.
 */
export function getIslandPerimeterRadius(theta: number, seed: number, baseRadius = 4.65): number {
  const n1 = Math.sin(theta * 3 + seed * 0.013) * 0.28
  const n2 = Math.cos(theta * 5 - seed * 0.029) * 0.16
  const n3 = (fbm2D(Math.cos(theta) * 1.4, Math.sin(theta) * 1.4, seed + 51, 3) - 0.5) * 0.72
  return baseRadius + n1 + n2 + n3
}

/**
 * Computes sculpted top elevation y(x, z) for the sanctuary plateau:
 * - Carved central/front-right pond basin that channels smoothly to a waterfall notch at +Z/+X
 * - Elevated back-left sanctuary hillock for the timber pavilion
 * - Smooth organic fBm micro-relief across the meadow
 */
export function sampleIslandTopHeight(
  x: number,
  z: number,
  seed: number,
  relief: number,
  baseRadius = 4.65,
): { height: number; normalizedRadius: number; basinDepth: number; channelMask: number } {
  const angle = Math.atan2(z, x)
  const maxR = getIslandPerimeterRadius(angle, seed, baseRadius)
  const r = Math.hypot(x, z)
  const normR = r / maxR

  // Broad organic hills
  const n = fbm2D(x * 0.42 + 4.1, z * 0.42 - 2.3, seed, 4) - 0.45

  // Pavilion hillock on back-left (-1.55, -1.25)
  const dPav = Math.hypot(x + 1.55, z + 1.25)
  const pavilionMound = Math.exp(-(dPav * dPav) / 4.2) * (0.92 * relief)
  // Flat crown pad on top of the hillock so pavilion pillars sit level
  const pavPadFactor = Math.exp(-(dPav * dPav) / 1.05)

  // Secondary rocky overlook on back-right (+1.75, -1.45)
  const dRidge = Math.hypot(x - 1.75, z + 1.45)
  const ridgeMound = Math.exp(-(dRidge * dRidge) / 3.4) * (0.68 * relief)

  // Carved turquoise pond basin centered near (0.42, 0.58)
  const dPond = Math.hypot((x - 0.42) * 0.92, (z - 0.58) * 1.05)
  const basinDepth = Math.exp(-(dPond * dPond) / 2.55) * 0.88

  // Waterfall outflow channel heading toward angle ~ +1.05 rad (front-right cliff lip)
  const channelAngle = 1.02
  const dirX = Math.cos(channelAngle)
  const dirZ = Math.sin(channelAngle)
  const proj = x * dirX + z * dirZ
  const perp = Math.abs(-x * dirZ + z * dirX)
  const channelMask =
    proj > 0.35 ? Math.exp(-(perp * perp) / 0.34) * Math.min(1, (proj - 0.35) / 1.4) : 0

  // Gentle plateau bevel near cliff lip
  const edgeTaper = normR > 0.82 ? Math.pow((normR - 0.82) / 0.18, 1.8) * 0.38 : 0

  let height =
    0.24 +
    n * (0.72 * relief) +
    pavilionMound +
    ridgeMound -
    basinDepth -
    channelMask * 0.44 -
    edgeTaper

  // Gently level the pavilion pad to a crisp terrace height
  const targetPavHeight = 0.24 + 0.82 * relief
  height = height * (1 - pavPadFactor * 0.72) + targetPavHeight * (pavPadFactor * 0.72)

  return {
    height,
    normalizedRadius: normR,
    basinDepth,
    channelMask,
  }
}
