export type Range = { from: number, to: number }
type Side = 'left' | 'right'
type Edge = Range & { side: Side | 'both' }
export type Zone = Edge & { depth: number }

export interface TrackDefinition {
  id: string
  name: string
  theme: string
  points: [number, number, number][]
  width: number
  widthOverrides?: (Range & { width: number })[]
  startT: number
  gravel: Zone[]
  asphaltRunoff: Zone[]
  walls?: Edge[]
  bankedCorners: (Range & { degrees: number })[]
  cornerGrip?: (Range & { limit: number })[]
  chicanes: Range[]
  overtaking: Range[]
  pitLane: { entryT: number, exitT: number, side: Side, boxT: number }
}
