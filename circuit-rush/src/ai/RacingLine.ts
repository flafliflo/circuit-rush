import { Weather, WeatherKind, surfaceGrip } from '../world/Weather'
import type { Vehicle } from '../vehicle/Vehicle'
import { Track, clamp, wrap, inside, Surface } from '../world/Track'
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
  traffic: Vehicle[] = []
  n = 2000
  offsets = new Float64Array(this.n)
  speeds = new Float64Array(this.n)
  readonly weather: Weather
  readonly corners = new Int32Array(this.n).fill(-1)
  readonly turns = new Int8Array(this.n)
  constructor(public track: Track, choice = WeatherKind.Dry, seed = 1) {
    const n = this.n, ds = track.length / n
    const alpine = track.definition.id === 'alpenring'
    const lateralGrip = alpine ? config.lineGrip : 1.28
    const mid = Array.from(this.offsets, (_, i) => track.pointAt(i / n))
    const left = mid.map((_, i) => track.left(i / n))
    const limits = mid.map((_, i) => Math.min(5, track.width(i / n) / 2 - 2))
    const line = mid.map(p => p.clone()), a = new Vector3(), b = new Vector3()
    for (let j = 0; j < 85; j++) {
      for (let i = 0; i < n; i++) {
        a.addVectors(line[(i + n - 3) % n], line[(i + 3) % n]).multiplyScalar(.5).sub(mid[i])
        const d = this.offsets[i] = clamp(.55 * a.dot(left[i]) + .45 * this.offsets[i], -limits[i], limits[i])
        line[i].copy(mid[i]).addScaledVector(left[i], d)
      }
    }
    for (let i = 0; i < n; i++) {
      a.subVectors(line[i], line[(i + n - 5) % n])
      b.subVectors(line[(i + 5) % n], line[i])
      this.turns[i] = Math.sign(a.z * b.x - a.x * b.z)
      const curvature = a.angleTo(b) * 2 / (a.length() + b.length())
      const grip = track.definition.cornerGrip?.find(zone => inside(i / n, zone))?.limit ?? lateralGrip
      this.speeds[i] = Math.min(config.top, Math.sqrt(grip * 9.81 / curvature))
    }
    // Leave extra braking distance for the downhill approaches and tight chicanes.
    const brake = alpine ? 9 : 7.5
    const raw = this.speeds.slice()
    limitSpeeds(this.speeds, ds, brake)
    const weather = this.weather = track.weather = new Weather(this, choice, seed)
    if (weather.intensity) {
      const grip = surfaceGrip(Surface.Asphalt, weather.water, weather.frozen) * (weather.frozen ? .9 : 1)
      for (let i = 0; i < n; i++) this.speeds[i] = raw[i] * Math.sqrt(grip)
      limitSpeeds(this.speeds, ds, brake * grip, 4.5)
    }
    // Exclude additional braking zones introduced by the weather profile.
    for (let i = 0; i < n; i++) {
      if (this.speeds[i] > this.speeds[(i + 1) % n]) weather.depth[i] = 0
    }
    // Identify each sustained deceleration by its apex index, including the seam.
    let apex = -1
    for (let j = 2 * n - 1; j >= 0; j--) {
      const i = j % n
      if (this.speeds[i] > this.speeds[(i + 1) % n] + .001) {
        if (apex < 0) apex = (i + 1) % n
        this.corners[i] = apex
      } else apex = -1
    }
  }
  pitOffset(t: number) {
    const s = this.track.pitDistance(t)
    const blend = clamp(Math.min((s + 50) / 52, (this.track.pitLength - s) / 36), 0, 1)
    const normal = this.offsets[this.index(t)]
    return normal + (this.track.pitCenter(t) - normal) * blend
  }
  index(t: number) { return Math.floor(wrap(t) * this.n) % this.n }
}
