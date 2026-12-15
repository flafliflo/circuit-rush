import type { TrackDefinition } from './types'

export const desert: TrackDefinition = {
  id: 'desert',
  name: 'Mirage Flats',
  theme: 'Wüste · Flutlicht',
  width: 16,
  startT: 0.03,
  widthOverrides: [
    { from: 0.21, to: 0.28, width: 18 },
    { from: 0.56, to: 0.71, width: 13 }
  ],
  gravel: [
    { from: 0.22, to: 0.28, side: 'left', depth: 100 },
    { from: 0.5, to: 0.55, side: 'left', depth: 80 },
    { from: 0.89, to: 0.93, side: 'right', depth: 65 },
    { from: 0.93, to: 0.99, side: 'left', depth: 60 }
  ],
  asphaltRunoff: [
    { from: 0.56, to: 0.71, side: 'both', depth: 18 }
  ],
  walls: [],
  bankedCorners: [],
  chicanes: [
    { from: 0.6, to: 0.63 }
  ],
  overtaking: [
    { from: 0, to: 0.22 },
    { from: 0.32, to: 0.5 },
    { from: 0.72, to: 0.88 }
  ],
  pitLane: { entryT: 0.99, boxT: 0.03, exitT: 0.06, side: 'left' },
  points: [
    [60, 0, 0],
    [600, 0, 0],
    [950, 0, 0],
    [995, 0, 20],
    [1010, 0, 55],
    [990, 0, 88],
    [940, 0, 95],
    [860, 0, 100],
    [815, 0, 130],
    [800, 0, 200],
    [800, 0, 600],
    [800, 0, 900],
    [790, 0, 960],
    [740, 0, 990],
    [650, 0, 990],
    [550, 0, 960],
    [480, 0, 1010],
    [400, 0, 960],
    [320, 0, 1000],
    [250, 0, 1050],
    [180, 0, 1040],
    [150, 0, 980],
    [140, 0, 800],
    [130, 0, 600],
    [140, 0, 400],
    [130, 0, 250],
    [100, 0, 185],
    [40, 0, 170],
    [-20, 0, 140],
    [-40, 0, 80],
    [-25, 0, 20]
  ]
}
