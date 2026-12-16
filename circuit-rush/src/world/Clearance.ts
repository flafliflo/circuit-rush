import { Box3, Vector3 } from 'three'
import { Track, wrap } from './Track'

export const rules = {
  tire: [0, 1], ad: [.5, 2], fence: [.5, 2], marshal: [1, 4], lamp: [3, 8],
  stand: [8, 25], camera: [6, 15], grass: [1, 25], bush: [4], stone: [3],
  rock: [10], cliff: [15], cactus: [6], palm: [8], tree: [12], house: [20],
  city: [6], pasture: [10], animal: [30], boat: [20], landmark: [40], pit: [2],
  cone: [1, 4]
} satisfies Record<string, number[]>

export type Kind = keyof typeof rules
export interface Footprint {
  kind: Kind
  x: number
  z: number
  yaw: number
  halfWidth: number
  halfDepth: number
}

export const enum Zone { Pit = 1, Start = 2, Sight = 4, Water = 8, Reserved = 16 }
const cell = 2
const bucket = 16
const key = (x: number, z: number) => x * 65536 + z
const startAllowed = new Set<Kind>(['pit', 'stand', 'fence', 'lamp', 'cone', 'grass'])
export const seaLevel = -3

export function minimum(kind: Kind, radius: number) {
  // Reserve the outside-turn tree margin on both sides, including adjacent bends.
  if (kind === 'tree') return Math.max(20, 12 + radius)
  return rules[kind][0] + (kind === 'rock' || kind === 'palm' ? radius : 0)
}

export class Clearance {
  readonly bounds: Box3
  readonly width: number
  readonly rows: number
  readonly distance: Float32Array
  readonly mask: Uint8Array
  private edges = new Map<number, number[]>()

  constructor(readonly track: Track) {
    this.bounds = new Box3().setFromPoints(track.samples).expandByScalar(340)
    const size = this.bounds.getSize(new Vector3())
    this.width = Math.ceil(size.x / cell)
    this.rows = Math.ceil(size.z / cell)
    this.distance = new Float32Array(this.width * this.rows).fill(1000)
    this.mask = new Uint8Array(this.distance.length)
    const p = new Vector3(), left = new Vector3()
    const n = Math.ceil(track.length * 2)
    for (let i = 0; i < n; i++) {
      const t = i / n
      track.pointAt(t, p)
      track.left(t, left)
      const s = track.pitDistance(t)
      const pit = s >= -20 && s <= track.pitLength + 20
      const start = Math.abs(wrap(t - track.definition.startT + .5) - .5) * track.length <= 85
      for (const side of [-1, 1]) {
        const edge = track.barrier(t, side)
        const lane = pit && side === track.pitSide
        const limit = start || lane ? 320 : edge
        for (let d = 0; d <= limit; d++) {
          const j = this.index(p.x + side * left.x * d, p.z + side * left.z * d)
          if (d <= edge) this.distance[j] = 0
          if (start) this.mask[j] |= Zone.Start
          if (lane) this.mask[j] |= Zone.Pit
        }
      }
      if (i % 6 === 0 && track.curvatureAt(t) > .004) {
        const a = track.pointAt(t - .02), b = track.pointAt(t + .02)
        const steps = Math.ceil(a.distanceTo(b))
        for (let k = 0; k <= steps; k++) {
          p.lerpVectors(a, b, k / steps)
          this.mask[this.index(p.x, p.z)] |= Zone.Sight
        }
      }
    }
    // Sample the continuous barrier and both mesh resolutions. Connect depth
    // jumps too, otherwise the end face of a gravel bed can be missed.
    for (const count of [n, Math.ceil(track.length / .8), 2 * Math.ceil(track.length / 5)]) {
      for (const side of [-1, 1]) {
        let a = track.offset(0, side * track.barrier(0, side))
        for (let i = 1; i <= count; i++) {
          const t = i / count
          const b = track.offset(t, side * track.barrier(t, side))
          const steps = Math.max(1, Math.ceil(a.distanceTo(b) * 4))
          for (let k = 0; k < steps; k++) {
            p.lerpVectors(a, b, k / steps)
            const id = key(Math.floor(p.x / bucket), Math.floor(p.z / bucket))
            let points = this.edges.get(id)
            if (!points) this.edges.set(id, points = [])
            points.push(p.x, p.z)
            this.distance[this.index(p.x, p.z)] = 0
          }
          a = b
        }
      }
    }
    // Two chamfer sweeps. The diagonal metric overestimates by at most 8.24%.
    const w = this.width, field = this.distance
    for (const sign of [1, -1]) {
      for (let row = 1; row < this.rows - 1; row++) for (let col = 1; col < w - 1; col++) {
        const j = sign > 0 ? row * w + col : field.length - 1 - row * w - col
        const prev = j - sign * w
        field[j] = Math.min(field[j], field[j - sign] + cell, field[prev] + cell,
          field[prev - 1] + 2.828, field[prev + 1] + 2.828)
      }
    }

  }

  index(x: number, z: number) {
    return Math.floor((x - this.bounds.min.x) / cell) + this.width * Math.floor((z - this.bounds.min.z) / cell)
  }

  // Refine the raster against the rotated footprint in the narrow bands.
  gap(f: Footprint, range: number) {
    const { x, z, yaw, halfWidth: w, halfDepth: d } = f
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const r = range + Math.hypot(w, d)
    let best = Infinity
    for (let i = Math.floor((x - r) / bucket); i <= (x + r) / bucket; i++) {
      for (let j = Math.floor((z - r) / bucket); j <= (z + r) / bucket; j++) {
        const points = this.edges.get(key(i, j))
        if (!points) continue
        for (let k = 0; k < points.length; k += 2) {
          const dx = points[k] - x, dz = points[k + 1] - z
          const u = Math.max(0, Math.abs(dx * c - dz * s) - w)
          const v = Math.max(0, Math.abs(dx * s + dz * c) - d)
          best = Math.min(best, u * u + v * v)
        }
      }
    }
    return Math.sqrt(best)
  }

  place(f: Footprint, reserve = true) {
    const { x, z, kind, halfWidth: w, halfDepth: d, yaw } = f
    const r = Math.hypot(w, d)
    const { min, max } = this.bounds
    if (x - r < min.x + 4 || z - r < min.z + 4 || x + r > max.x - 4 || z + r > max.z - 4) return false
    const i = this.index(x, z)
    const distance = this.distance[i]
    // Match the simulation's own nearest-section classification as well.
    const p = { x: Math.fround(x), y: 0, z: Math.fround(z) }
    const t = this.track.closestT(p), offset = this.track.lateralOffset(p, t)
    if (Math.abs(offset) <= this.track.barrier(t, offset)) return false
    // A deep cell in another approach's runoff must remain blocked even
    // when the nearest centreline belongs to a different track section.
    if (!distance && this.gap(f, 4) > 3) return false
    const low = minimum(kind, r), high = rules[kind][1] ?? Infinity
    if (distance * .92 - 3 - r < low || distance + 3 > high) {
      const gap = this.gap(f, (isFinite(high) ? high : low) + 1)
      if (gap < low + .18 || gap > high) return false
    }
    let forbidden = Zone.Reserved
    if (kind !== 'pit') forbidden |= Zone.Pit
    if (!startAllowed.has(kind)) forbidden |= Zone.Start
    if (kind !== 'grass' && kind !== 'stone') forbidden |= Zone.Sight
    if (kind !== 'boat') forbidden |= Zone.Water
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const cells: number[] = []
    const span = Math.ceil((r + 1.42) / cell)
    for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++) {
      const j = i + a + this.width * b
      const dx = min.x + (j % this.width + .5) * cell - x
      const dz = min.z + (Math.floor(j / this.width) + .5) * cell - z
      if (Math.abs(dx * c - dz * s) > w + 1.42 || Math.abs(dx * s + dz * c) > d + 1.42) continue
      const flags = this.mask[j]
      if (flags & forbidden || kind === 'boat' && !(flags & Zone.Water)) return false
      if (reserve && kind !== 'grass') cells.push(j)
    }
    for (const j of cells) this.mask[j] |= Zone.Reserved
    return true
  }
}
