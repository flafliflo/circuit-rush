export const graphics = {
  pixelRatio: [1, 1.25, 2],
  trees: [100, 230, 320],
  precipitation: [0, 8000, 18000],
  particles: [40, 120, 200],
  marks: 2000,
  markLifetime: 18,
  smokeThreshold: .16,
  shadowSize: 2048,
  shadowBias: -.0005,
  shadowNormalBias: .02,
  cascades: 3,
  shadowDistance: 300,
  // Brightest texel in the 2048 × 1024 equirectangular sky is (1218, 239).
  sun: { x: .5542, y: .743, z: .3752 },
  sunIntensity: 2.6,
  bloom: .6,
  aberration: .0014,
  tileSize: 5
}
