import type { TrackDefinition } from './types'

export const speed: TrackDefinition = {
  id: 'speed',
  name: 'Aurelia Speedbowl',
  theme: 'Pinienpark · Abendgold',
  width: 15,
  startT: 0.02,
  widthOverrides: [
    { from: 0, to: 0.08, width: 17 }
  ],
  gravel: [
    { from: 0.24, to: 0.27, side: 'right', depth: 110 },
    { from: 0.29, to: 0.32, side: 'left', depth: 70 },
    { from: 0.4, to: 0.43, side: 'left', depth: 60 },
    { from: 0.45, to: 0.5, side: 'left', depth: 65 },
    { from: 0.68, to: 0.72, side: 'left', depth: 100 },
    { from: 0.8, to: 0.98, side: 'left', depth: 100 }
  ],
  asphaltRunoff: [],
  walls: [],
  bankedCorners: [
    { from: 0.81, to: 0.96, degrees: 5 }
  ],
  chicanes: [
    { from: 0.24, to: 0.27 },
    { from: 0.4, to: 0.43 },
    { from: 0.68, to: 0.72 }
  ],
  overtaking: [
    { from: 0, to: 0.24 },
    { from: 0.49, to: 0.68 }
  ],
  pitLane: { entryT: 0.99, boxT: 0.02, exitT: 0.06, side: 'left' },
  points: [
    [-700, 0, 0],
    [100, 0, 0],
    [560, 0, 0],
    [630, 0, -4],
    [660, 0, -26],
    [700, 0, -30],
    [740, 0, -14],
    [900, 0, 60],
    [985, 1, 200],
    [1005, 2, 450],
    [1000, 2, 610],
    [1030, 2, 650],
    [1015, 2, 700],
    [985, 3, 850],
    [920, 3, 925],
    [790, 3, 955],
    [500, 2, 950],
    [100, 1, 940],
    [-150, 1, 920],
    [-250, 1, 935],
    [-300, 1, 905],
    [-360, 1, 920],
    [-650, 0, 900],
    [-850, 0, 820],
    [-950, 0, 650],
    [-980, 0, 400],
    [-930, 0, 170],
    [-840, 0, 40]
  ]
}
