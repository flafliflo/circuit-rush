import type { TrackDefinition } from './types'

export const coast: TrackDefinition = {
  id: 'coast',
  name: 'Cala Serena',
  theme: 'Steilküste · Sonnenuntergang',
  width: 13,
  startT: 0.02,
  widthOverrides: [
    { from: 0, to: 0.1, width: 15 }
  ],
  gravel: [
    { from: 0.35, to: 0.5, side: 'left', depth: 85 },
    { from: 0.51, to: 0.55, side: 'right', depth: 40 },
    { from: 0.55, to: 0.59, side: 'left', depth: 40 },
    { from: 0.59, to: 0.62, side: 'right', depth: 40 },
    { from: 0.95, to: 1, side: 'left', depth: 60 }
  ],
  asphaltRunoff: [],
  walls: [
    { from: 0, to: 0.27, side: 'left' },
    { from: 0.35, to: 0.5, side: 'left' }
  ],
  bankedCorners: [
    { from: 0.35, to: 0.5, degrees: 8 }
  ],
  chicanes: [
    { from: 0.51, to: 0.62 }
  ],
  overtaking: [
    { from: 0, to: 0.27 }
  ],
  pitLane: { entryT: 0.99, boxT: 0.02, exitT: 0.06, side: 'right' },
  points: [
    [0, 32, 0],
    [420, 32, 0],
    [588, 30, -21],
    [756, 28, -14],
    [868, 26, 28],
    [952, 24, 112],
    [966, 22, 210],
    [924, 18, 308],
    [840, 14, 350],
    [728, 10, 322],
    [630, 8, 378],
    [532, 6, 336],
    [448, 6, 350],
    [350, 10, 364],
    [210, 16, 420],
    [70, 22, 392],
    [-70, 26, 336],
    [-140, 28, 238],
    [-126, 30, 126],
    [-84, 31, 42],
    [-42, 32, 7]
  ]
}
