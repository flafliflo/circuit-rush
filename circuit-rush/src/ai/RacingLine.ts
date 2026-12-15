import { Track, clamp, wrap } from '../world/Track'
import { Vector3 } from 'three'
import { config } from '../vehicle/VehicleConfig'
export function limitSpeeds(speed: Float64Array, ds: number, brake = 9, accel = 5) {
  const n = speed.length
  // Zwei Durchläufe tragen Grenzen auch über Start/Ziel hinweg.
  for (let i = 2 * n - 1; i >= 0; i--)
    speed[i % n] = Math.min(speed[i % n], Math.sqrt(speed[(i + 1) % n] ** 2 + 2 * brake * ds))
  for (let i = 0; i < 2 * n; i++)
    speed[i % n] = Math.min(speed[i % n], Math.sqrt(speed[(i + n - 1) % n] ** 2 + 2 * accel * ds))
  return speed
}
export class RacingLine {
  n = 2000
  offsets = new Float64Array(this.n)
  speeds = new Float64Array(this.n)
  constructor(public track: Track) {
    const n = this.n, ds = track.length / n
    const mid = Array.from(this.offsets, (_, i) => track.pointAt(i / n))
    const left = mid.map((_, i) => track.left(i / n))
    const line = mid.map(p => p.clone()), a = new Vector3(), b = new Vector3()
    for (let j = 0; j < 85; j++) {
      for (let i = 0; i < n; i++) {
        a.addVectors(line[(i + n - 3) % n], line[(i + 3) % n]).multiplyScalar(.5).sub(mid[i])
        const d = this.offsets[i] = clamp(.55 * a.dot(left[i]) + .45 * this.offsets[i], -5, 5)
        line[i].copy(mid[i]).addScaledVector(left[i], d)
      }
    }
    for (let i = 0; i < n; i++) {
      a.subVectors(line[i], line[(i + n - 5) % n])
      b.subVectors(line[(i + 5) % n], line[i])
      const curvature = a.angleTo(b) * 2 / (a.length() + b.length())
      this.speeds[i] = Math.min(config.top, Math.sqrt(config.lineGrip * 9.81 / curvature))
    }
    limitSpeeds(this.speeds, ds)
  }
  index(t: number) { return Math.floor(wrap(t) * this.n) % this.n }
}
