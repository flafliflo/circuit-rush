import { Box3, Vector3 } from 'three'
import type { Track } from './Track'

// Rasterize both halves of the corridor once per track. Include distant
// sections whose runoff reaches past the nearest centreline.
const cell = 2, margin = 1.5
const cache = new WeakMap<Track, Clearance>()
export function corridor(track: Track) {
  let grid = cache.get(track)
  if (!grid) cache.set(track, grid = new Clearance(track))
  return grid
}

class Clearance {
  private occupied = new Set<number>()
  constructor(track: Track) {
    const p = new Vector3(), left = new Vector3()
    const sections = Math.ceil(track.length * 3)
    for (let i = 0; i < sections; i++) {
      const t = i / sections
      track.pointAt(t, p)
      track.left(t, left)
      const a = Math.ceil(track.barrier(t, -1)), b = Math.ceil(track.barrier(t, 1))
      for (let d = -a; d <= b; d++) {
        const x = Math.floor((p.x + left.x * d) / cell)
        const z = Math.floor((p.z + left.z * d) / cell)
        this.occupied.add(x * 65536 + z)
      }
    }
  }
  clear(p: Vector3, halfX: number, halfZ = halfX) {
    const endX = Math.floor((p.x + halfX + margin) / cell)
    const endZ = Math.floor((p.z + halfZ + margin) / cell)
    for (let x = Math.floor((p.x - halfX - margin) / cell); x <= endX; x++)
      for (let z = Math.floor((p.z - halfZ - margin) / cell); z <= endZ; z++)
        if (this.occupied.has(x * 65536 + z)) return false
    return true
  }
}

export function normalizedBounds(model?: import('three').Object3D) {
  if (!model) return new Box3(new Vector3(-.45, 0, -.45), new Vector3(.45, 1, .45))
  const box = new Box3().setFromObject(model)
  const center = box.getCenter(new Vector3())
  const scale = 1 / (box.max.y - box.min.y)
  box.translate(center.setY(box.min.y).negate())
  box.min.multiplyScalar(scale)
  box.max.multiplyScalar(scale)
  return box
}
