import { Quaternion, Vector3 } from 'three'
import type { Vehicle } from '../vehicle/Vehicle'

export function numberIn(x: unknown, min: number, max: number): x is number {
  return typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max
}
export function integer(x: unknown, min: number, max: number): x is number {
  return numberIn(x, min, max) && Number.isInteger(x)
}
export function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x)
}
function vector(x: unknown, length: number, limit: number): x is number[] {
  return Array.isArray(x) && x.length === length && Array.from(x).every(n => numberIn(n, -limit, limit))
}
export class Throttle {
  private last = -Infinity
  constructor(private interval: number) {}
  allow(now: number) {
    if (now - this.last < this.interval) return false
    this.last = now
    return true
  }
}

export interface Snapshot {
  t: number
  s: number
  p: number[]
  q: number[]
  v: number[]
  w: number
  tr: number
  f: number
}
const maxTime = 86400000
export function validCar(x: unknown): x is Snapshot {
  return object(x) && integer(x.t, 0, maxTime) && integer(x.s, 0, maxTime)
    && vector(x.p, 3, 10000) && vector(x.q, 4, 1) && numberIn(Math.hypot(...x.q), .995, 1.005)
    && vector(x.v, 3, 130) && Math.hypot(...x.v) <= 130 && numberIn(x.w, -1, 1)
    && numberIn(x.tr, 0, 1) && integer(x.f, 0, 3)
}
const cm = (v: number) => Math.round(v * 100) / 100
export function encode(car: Vehicle, t: number, s: number): Snapshot {
  return { t, s, p: car.pos.toArray().map(cm), q: car.rot.toArray().map(n => Math.round(n * 1000) / 1000),
    v: car.velocity.toArray().map(cm), w: cm(car.steer), tr: Math.round(car.t * 100000) / 100000,
    f: Number(car.braking) + (car.grounded ? 2 : 0) }
}

export function decodeBots(x: unknown, count: number) {
  if (!object(x) || !Array.isArray(x.c) || x.c.length !== count || count > 7) return
  const result: Snapshot[] = []
  for (const row of x.c) {
    if (!Array.isArray(row) || row.length !== 13) return
    const car = { t: x.t, s: x.t, p: row.slice(0, 3), q: row.slice(3, 7), v: row.slice(7, 10),
      w: row[10], tr: row[11], f: row[12] }
    if (!validCar(car)) return
    result.push(car)
  }
  return result
}

// Ordered by immutable starting slot. Include checkpoint state for host migration.
export type Standing = [position: number, gap: number, laps: number, next: number, t: number,
  distance: number, lapStart: number, last: number, best: number, finish: number, wrong: number]
export interface Board { t: number, o: Standing[] }
export function validBoard(x: unknown, size: number, laps: number): x is Board {
  if (!object(x) || !integer(x.t, 0, maxTime) || !Array.isArray(x.o) || x.o.length !== size) return false
  const seen = new Set<number>()
  for (const row of x.o) {
    if (!Array.isArray(row) || row.length !== 11) return false
    const [pos, gap, lap, next, t, dist, start, last, best, finish, wrong] = row
    if (!integer(pos, 1, size) || seen.has(pos) || !numberIn(gap, 0, 1e7)
      || !integer(lap, 0, laps) || !integer(next, 0, 8) || !numberIn(t, 0, 1)
      || !numberIn(dist, -1000, 1000) || !numberIn(wrong, 0, 86400)
      || ![start, last, best, finish].every(n => integer(n, 0, Number(x.t)))
      || (finish > 0) !== (lap === laps) || (lap > 0) !== (best > 0)) return false
    seen.add(pos)
  }
  return true
}

export class Buffer120 {
  private frames: Snapshot[] = []
  get latest() { return this.frames.at(-1) }
  push(frame: Snapshot) {
    const last = this.latest
    if (last && (frame.s <= last.s || frame.t <= last.t)) return false
    this.frames.push(frame)
    if (this.frames.length > 10) this.frames.shift()
    return true
  }
  sample(now: number) {
    const time = now - 120
    if (!this.frames.length) return
    let a = this.frames[0]
    for (const frame of this.frames) {
      if (frame.t > time) break
      a = frame
    }
    const b = this.frames.find(frame => frame.t > time)
    const p = new Vector3().fromArray(a.p), q = new Quaternion().fromArray(a.q).normalize()
    let steer = a.w
    if (!b || b.t - a.t > 500) {
      p.addScaledVector(new Vector3().fromArray(a.v), Math.min(250, time - a.t) / 1000)
    } else if (b !== a) {
      const u = (time - a.t) / (b.t - a.t), seconds = (b.t - a.t) / 1000
      p.lerp(new Vector3().fromArray(b.p), u * u * (3 - 2 * u))
        .addScaledVector(new Vector3().fromArray(a.v), seconds * u * (1 - u) ** 2)
        .addScaledVector(new Vector3().fromArray(b.v), seconds * u * u * (u - 1))
      q.slerp(new Quaternion().fromArray(b.q).normalize(), u)
      steer += (b.w - steer) * u
    }
    return { p, q, steer, flags: a.f, stale: time - a.t > 250 }
  }
}
