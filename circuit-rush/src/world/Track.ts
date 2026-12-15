import { CatmullRomCurve3, Vector3 as V } from 'three'
import { graphics } from '../render/GraphicsConfig'
export const wrap = (t: number) => t - Math.floor(t)
export const clamp = (v: number, m = -1, M = 1) => Math.max(m, Math.min(M, v))
export type Point = { x: number, y: number, z: number }
const n = 1000
export class Track {
  curve = new CatmullRomCurve3([
    [-235, 0, 0], [-235, 0, 175], [-215, 1, 235], [-145, 3, 250], [-60, 5, 205],
    [40, 3, 235], [156, 1, 250], [230, 0, 215], [244, -1, 145], [202, -2, 110],
    [76, -3, 104], [38, -3, 67], [80, -2, 25], [200, 0, -18], [235, 2, -89],
    [178, 4, -205], [82, 5, -222], [10, 3, -176], [-65, 1, -213], [-161, 0, -228],
    [-222, 0, -185], [-235, 0, -118]
  ].map(p => new V(...p)), true, 'centripetal')
  length: number
  samples: V[]
  private slopes = new Float64Array(n)
  private a = new V()
  private b = new V()
  constructor() {
    this.curve.arcLengthDivisions = 8000
    this.length = this.curve.getLength()
    this.samples = Array.from({ length: n }, (_, i) => this.pointAt(i / n))
    // Average signed curvature over 24 metres to keep bank transitions smooth.
    for (let index = 0; index < n; index++) {
      const center = index / n
      const before = this.tangentAt(center - 12 / this.length)
      const after = this.tangentAt(center + 12 / this.length)
      const curvature = (before.z * after.x - before.x * after.z) / 24
      this.slopes[index] = -clamp(curvature / graphics.gravelMax) * Math.tan(graphics.bankLimit)
    }
  }
  pointAt(t: number, out = new V()) { return this.curve.getPointAt(wrap(t), out) }
  tangentAt(t: number, out = new V()) {
    this.pointAt(t - .0001, this.b)
    return this.pointAt(t + .0001, out).sub(this.b).normalize()
  }
  left(t: number, out = new V()) {
    this.tangentAt(t, out)
    return out.set(out.z, 0, -out.x).normalize()
  }
  slope(t: number) {
    const sample = wrap(t) * n
    const index = Math.floor(sample)
    const start = this.slopes[index]
    return start + (sample - index) * (this.slopes[(index + 1) % n] - start)
  }

  gravel(t: number, offset: number) {
    const curvature = this.slope(t) * graphics.gravelMax / Math.tan(graphics.bankLimit)
    return offset * curvature > 0 && Math.abs(curvature) >= graphics.gravelCurve
      && Math.abs(curvature) < graphics.gravelMax
  }

  at(t: number, d: number, out = new V()) { return this.offset(t, d, out) }
  offset(t: number, d: number, out = new V()) {
    this.pointAt(t, out).addScaledVector(this.left(t, this.a), d)
    out.y += d * this.slope(t)
    return out
  }
  curvatureAt(t: number) {
    const h = 2 / this.length
    return this.tangentAt(t + h).distanceTo(this.tangentAt(t - h)) / 4
  }
  closestT(p: Point) {
    let best = Infinity, k = 0
    for (let i = 0; i < n; i++) {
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
  grid(i: number) { return wrap(-(9 + 8 * Math.floor(i / 2) + 2 * (i % 2)) / this.length) }
}
