import type { TrackDefinition } from './types'

export const street: TrackDefinition = {
  id: 'street',
  name: 'Porto Lumen',
  theme: 'Hafenstadt · Nacht',
  width: 12,
  startT: 0.02,
  widthOverrides: [
    { from: 0, to: 0.07, width: 15 }
  ],
  gravel: [],
  asphaltRunoff: [
    { from: 0.099, to: 0.115, side: 'right', depth: 30 },
    { from: 0.19, to: 0.21, side: 'left', depth: 16 },
    { from: 0.26, to: 0.28, side: 'right', depth: 16 },
    { from: 0.32, to: 0.34, side: 'left', depth: 16 },
    { from: 0.39, to: 0.41, side: 'left', depth: 16 },
    { from: 0.71, to: 0.74, side: 'right', depth: 30 },
    { from: 0.97, to: 0.99, side: 'left', depth: 24 }
  ],
  walls: [
    { from: 0, to: 1, side: 'both' }
  ],
  bankedCorners: [],
  chicanes: [
    { from: 0.1, to: 0.13 }
  ],
  overtaking: [
    { from: 0.01, to: 0.1 },
    { from: 0.85, to: 0.97 },
    { from: 0.55, to: 0.63 }
  ],
  pitLane: { entryT: 0.99, boxT: 0.02, exitT: 0.06, side: 'right' },
  points: [
    [-60, 0, 0],
    [300, 0, 0],
    [350, 0, -20],
    [400, 0, -20],
    [450, 0, 0],
    [660, 0, 0],
    [700, 0, 40],
    [700, 2, 215],
    [735, 4, 250],
    [865, 5, 250],
    [900, 5, 285],
    [900, 6, 465],
    [865, 6, 500],
    [635, 4, 500],
    [600, 4, 535],
    [600, 3, 615],
    [565, 3, 650],
    [225, 1, 650],
    [190, 1, 615],
    [192, 1, 455],
    [182, 1, 412],
    [138, 1, 412],
    [128, 1, 455],
    [128, 1, 525],
    [95, 1, 560],
    [-65, 0, 560],
    [-100, 0, 525],
    [-100, 0, 40]
  ]
}
