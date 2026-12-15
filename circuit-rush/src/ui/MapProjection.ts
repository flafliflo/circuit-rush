import { Box3, Vector3 } from 'three'
import type { Track } from '../world/Track'

export class MapProjection {
  private center = new Vector3()
  private scale: number
  constructor(track: Track) {
    const bounds = new Box3().setFromPoints(track.samples)
    bounds.getCenter(this.center)
    const size = bounds.getSize(new Vector3())
    this.scale = 268 / Math.max(size.x, size.z)
  }
  x(value: number) { return 160 - (value - this.center.x) * this.scale }
  y(value: number) { return 160 - (value - this.center.z) * this.scale }
}
