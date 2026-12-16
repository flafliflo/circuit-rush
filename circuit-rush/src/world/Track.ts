import { CatmullRomCurve3, Vector3 as V } from 'three'
import { tracks, type TrackDefinition } from '../tracks'
import type { Range, Zone } from '../tracks/types'

export enum Surface { Asphalt, Grass, Gravel, Curb, Sausage, Runoff }
export const curbWidth = 1
const transition = 18, bankRamp = 85
export function inside(t: number, range: Range) {
  return range.from <= range.to ? t >= range.from && t < range.to : t >= range.from || t < range.to
}
function matches(side: string, d: number) {
  return side === 'both' || side === (d > 0 ? 'left' : 'right')
}
function depthAt(zones: Zone[], t: number, d: number) {
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i]
    if (inside(t, zone) && matches(zone.side, d)) return zone.depth
  }
  return 0
}
export const wrap = (t: number) => t - Math.floor(t)
export const clamp = (v: number, m = -1, M = 1) => Math.max(m, Math.min(M, v))
export type Point = { x: number, y: number, z: number }
const n = 1000
export class Track {
  weather?: import('./Weather').Weather
  readonly pitSide: number
  readonly pitLength: number
  readonly boxDistance: number
  curve: CatmullRomCurve3
  length: number
  samples: V[]
  private a = new V()
  private b = new V()
  constructor(readonly definition: TrackDefinition = tracks[0]) {
    this.curve = new CatmullRomCurve3(definition.points.map(p => new V(...p)), true, 'centripetal')
    this.curve.arcLengthDivisions = 8000
    this.length = this.curve.getLength()
    const pit = definition.pitLane
    this.pitSide = pit.side === 'left' ? 1 : -1
    this.pitLength = wrap(pit.exitT - pit.entryT) * this.length
    this.boxDistance = wrap(pit.boxT - pit.entryT) * this.length
    this.samples = Array.from({ length: n }, (_, i) => this.pointAt(i / n))
  }
  get night() { return this.weather?.night || this.definition.id === 'street' || this.definition.id === 'desert' }
  pointAt(t: number, out = new V()) { return this.curve.getPointAt(wrap(t), out) }
  tangentAt(t: number, out = new V()) {
    this.pointAt(t - .0001, this.b)
    return this.pointAt(t + .0001, out).sub(this.b).normalize()
  }
  left(t: number, out = new V()) {
    this.tangentAt(t, out)
    return out.set(out.z, 0, -out.x).normalize()
  }
  private blend(t: number, range: Range, ramp = transition) {
    const edge = Math.min(wrap(t - range.from), wrap(range.to - t))
    const x = clamp(edge * this.length / ramp, 0, 1)
    return x * x * (3 - 2 * x)
  }
  width(t: number) {
    const { width, widthOverrides } = this.definition
    t = wrap(t)
    if (widthOverrides) for (const zone of widthOverrides) {
      if (inside(t, zone)) return width + (zone.width - width) * this.blend(t, zone)
    }
    return width
  }
  slope(t: number) {
    t = wrap(t)
    for (const zone of this.definition.bankedCorners) {
      if (!inside(t, zone)) continue
      const ramp = Math.min(bankRamp, (zone.to - zone.from) * this.length * .5)
      return Math.tan(zone.degrees * Math.PI / 180) * this.blend(t, zone, ramp)
    }
    return 0
  }
  wall(t: number, d: number) {
    const walls = this.definition.walls
    if (walls) for (const zone of walls) {
      if (inside(wrap(t), zone) && matches(zone.side, d)) return true
    }
    return false
  }
  // Signed metres from pit entry across the lap seam.
  pitDistance(t: number) {
    const delta = t - this.definition.pitLane.entryT
    return (delta - Math.round(delta)) * this.length
  }
  pitCenter(t: number) { return this.pitSide * (this.width(t) / 2 + 4) }
  pitRoad(t: number, d: number) {
    const s = this.pitDistance(t)
    return d * this.pitSide > 0 && s >= -14 && s <= this.pitLength + 8
  }
  barrier(t: number, d: number) {
    const { gravel, asphaltRunoff } = this.definition
    let shoulder = 7
    if (this.wall(t, d)) {
      const s = this.pitDistance(t)
      const ramp = Math.min(s + 30, this.pitLength + 24 - s)
      shoulder = d * this.pitSide > 0 ? 2 + 5 * clamp(ramp / 16, 0, 1) : 2
    }
    return this.width(t) / 2 + curbWidth + Math.max(shoulder, depthAt(gravel, wrap(t), d), depthAt(asphaltRunoff, wrap(t), d))
  }
  surfaceAt(t: number, d: number) {
    t = wrap(t)
    const edge = Math.abs(d) - this.width(t) / 2
    if (edge <= 0) return Surface.Asphalt
    if (edge <= 7.5 && this.pitRoad(t, d)) return Surface.Runoff
    if (edge <= curbWidth) {
      for (const zone of this.definition.chicanes) if (inside(t, zone)) return Surface.Sausage
      return Surface.Curb
    }
    if (edge <= curbWidth + depthAt(this.definition.gravel, t, d)) return Surface.Gravel
    if (edge <= curbWidth + depthAt(this.definition.asphaltRunoff, t, d)) return Surface.Runoff
    return Surface.Grass
  }
  at(t: number, d: number, out = new V()) { return this.offset(t, d, out) }
  offset(t: number, d: number, out = new V()) {
    this.pointAt(t, out).addScaledVector(this.left(t, this.a), d)
    const edge = this.width(t) / 2 + curbWidth
    out.y += clamp(d, -edge, edge) * this.slope(t)
    return out
  }
  curvatureAt(t: number) {
    const h = 2 / this.length
    return this.tangentAt(t + h).distanceTo(this.tangentAt(t - h)) / 4
  }
  closestT(p: Point, hint?: number) {
    let best = Infinity, k = 0
    // A moving vehicle advances at most a few samples between physics ticks.
    // Fall back to a full search for teleports and distant off-track positions.
    if (hint !== undefined) {
      const center = Math.round(wrap(hint) * n)
      for (let j = -6; j <= 6; j++) {
        const index = (center + j + n) % n
        const v = this.samples[index], d = (p.x - v.x) ** 2 + (p.z - v.z) ** 2
        if (d < best) { best = d; k = index }
      }
    }
    if (best > 144) for (let i = 0; i < n; i++) {
      const v = this.samples[i], d = (p.x - v.x) ** 2 + (p.z - v.z) ** 2
      if (d < best) { best = d; k = i }
    }
    let t = k / n
    for (let i = 0; i < 3; i++) {
      const q = this.pointAt(t, this.a), x = p.x - q.x, z = p.z - q.z
      this.tangentAt(t, this.a)
      t += (x * this.a.x + z * this.a.z) / this.length
    }
    return wrap(t)
  }
  lateralOffset(p: Point, t = this.closestT(p)) {
    const q = this.pointAt(t, this.a), x = p.x - q.x, z = p.z - q.z
    this.left(t, this.a)
    return x * this.a.x + z * this.a.z
  }
  grid(i: number) { return wrap(this.definition.startT - (9 + 8 * Math.floor(i / 2) + 2 * (i % 2)) / this.length) }
}
