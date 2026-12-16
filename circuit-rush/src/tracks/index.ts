import { alpenring } from './alpenring'
import { speed } from './speed'
import { street } from './street'
import { mountain } from './mountain'
import { country } from './country'
import { desert } from './desert'
import { coast } from './coast'
export type { TrackDefinition } from './types'
export const tracks = [alpenring, speed, street, mountain, country, desert, coast]

export function initialTrackIndex(search: string, savedIndex = 0) {
  const id = new URLSearchParams(search).get('track')
  return id === null ? savedIndex : Math.max(0, tracks.findIndex(track => track.id === id))
}
