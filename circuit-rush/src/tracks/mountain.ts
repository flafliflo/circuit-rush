import type { TrackDefinition } from './types'

export const mountain: TrackDefinition = {
  id: 'mountain',
  name: 'Kesselgrat Bergring',
  theme: 'Hochgebirge · Mittag',
  width: 13,
  startT: 0.02,
  widthOverrides: [
    { from: 0, to: 0.08, width: 15 }
  ],
  gravel: [
    { from: 0.18, to: 0.23, side: 'right', depth: 75 },
    { from: 0.39, to: 0.45, side: 'right', depth: 60 },
    { from: 0.81, to: 0.84, side: 'left', depth: 30 },
    { from: 0.86, to: 0.94, side: 'right', depth: 50 }
  ],
  asphaltRunoff: [],
  walls: [],
  bankedCorners: [
    { from: 0.7, to: 0.74, degrees: -7 }
  ],
  chicanes: [
    { from: 0.8, to: 0.84 }
  ],
  overtaking: [
    { from: 0, to: 0.18 }
  ],
  pitLane: { entryT: 0.99, boxT: 0.02, exitT: 0.06, side: 'left' },
  points: [
    [0, 0, 0],
    [525, 1, 0],
    [645, 3, -22],
    [675, 6, -120],
    [645, 12, -270],
    [705, 19, -390],
    [660, 26, -510],
    [675, 33, -630],
    [645, 37, -705],
    [593, 39, -705],
    [570, 41, -660],
    [495, 47, -570],
    [375, 54, -540],
    [225, 60, -570],
    [75, 63, -630],
    [-90, 64, -637],
    [-210, 62, -600],
    [-270, 58, -510],
    [-285, 50, -375],
    [-240, 42, -300],
    [-300, 32, -225],
    [-315, 22, -135],
    [-285, 12, -45],
    [-225, 5, 0],
    [-120, 1, 8]
  ]
}
