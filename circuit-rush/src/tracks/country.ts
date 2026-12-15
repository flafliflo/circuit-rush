import type { TrackDefinition } from './types'

export const country: TrackDefinition = {
  id: 'country',
  name: 'Hollowmere Park',
  theme: 'Hügelland · Morgen',
  width: 14,
  startT: 0.02,
  widthOverrides: [
    { from: 0, to: 0.06, width: 15 }
  ],
  gravel: [
    { from: 0.1, to: 0.15, side: 'left', depth: 70 },
    { from: 0.37, to: 0.43, side: 'left', depth: 60 },
    { from: 0.81, to: 0.88, side: 'left', depth: 75 },
    { from: 0.61, to: 0.63, side: 'right', depth: 40 }
  ],
  asphaltRunoff: [],
  walls: [],
  bankedCorners: [],
  chicanes: [],
  overtaking: [
    { from: 0, to: 0.1 },
    { from: 0.7, to: 0.81 }
  ],
  pitLane: { entryT: 0.99, boxT: 0.02, exitT: 0.06, side: 'left' },
  points: [
    [0, 10, 0],
    [300, 10, 0],
    [410, 9, 15],
    [450, 8, 60],
    [465, 8, 110],
    [500, 8, 170],
    [560, 9, 200],
    [650, 14, 180],
    [720, 18, 220],
    [790, 22, 190],
    [860, 25, 230],
    [1000, 24, 250],
    [1150, 20, 240],
    [1230, 18, 270],
    [1250, 17, 320],
    [1220, 16, 350],
    [1170, 16, 345],
    [1050, 14, 380],
    [900, 10, 450],
    [780, 8, 520],
    [650, 6, 520],
    [520, 5, 470],
    [400, 4, 480],
    [300, 4, 520],
    [100, 5, 520],
    [-100, 6, 500],
    [-180, 7, 470],
    [-210, 8, 400],
    [-200, 9, 300],
    [-160, 10, 220],
    [-190, 10, 140],
    [-170, 10, 60],
    [-100, 10, 10]
  ]
}
