import * as T from 'three'
import type { Vehicle } from '../vehicle/Vehicle'
import { graphics } from './GraphicsConfig'
import { radialTexture } from './Assets'

const capacity = graphics.particles[2]
const markCount = graphics.marks

function dynamic(count: number, components: number) {
  return new T.BufferAttribute(new Float32Array(count * components), components).setUsage(T.DynamicDrawUsage)
}

export class TireEffects {
  private positions = dynamic(capacity, 3)
  private colors = dynamic(capacity, 4)
  private lives = new Float32Array(capacity)
  private particle = 0
  private limit = capacity
  private vertices = dynamic(markCount * 4, 3)
  private ink = dynamic(markCount * 4, 4)
  private remaining = new Float32Array(markCount)
  private segment = 0
  private last = Array.from({ length: 32 }, () => new T.Vector3())
  private active = new Uint8Array(32)
  private edge = new T.Vector3()
  private points: T.Points

  constructor(scene: T.Scene) {
    const particles = new T.BufferGeometry()
    particles.setAttribute('position', this.positions)
    particles.setAttribute('color', this.colors)
    this.points = new T.Points(particles, new T.PointsMaterial({
      size: 1.8, vertexColors: true, transparent: true, depthWrite: false, map: radialTexture()
    }))
    this.points.frustumCulled = false
    const marks = new T.BufferGeometry()
    marks.setAttribute('position', this.vertices)
    marks.setAttribute('color', this.ink)
    const indices = new Uint16Array(markCount * 6)
    for (let index = 0; index < markCount; index++) {
      const first = index * 4
      indices.set([first, first + 1, first + 2, first + 2, first + 1, first + 3], index * 6)
    }
    marks.setIndex(new T.BufferAttribute(indices, 1))
    const skid = new T.Mesh(marks, new T.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    }))
    skid.frustumCulled = false
    skid.material.forceSinglePass = true
    scene.add(skid, this.points)
  }

  reset(quality: number) {
    this.limit = graphics.particles[quality]
    this.points.geometry.setDrawRange(0, this.limit)
    this.particle = this.segment = 0
    this.active.fill(0)
    this.lives.fill(0)
    this.remaining.fill(0)
    this.colors.array.fill(0)
    this.ink.array.fill(0)
    this.colors.needsUpdate = this.ink.needsUpdate = true
  }

  private mark(point: T.Vector3, previous: T.Vector3, left: T.Vector3) {
    const index = this.segment
    this.segment = (index + 1) % markCount
    this.remaining[index] = graphics.markLifetime
    for (let corner = 0; corner < 4; corner++) {
      const vertex = index * 4 + corner
      this.edge.copy(corner < 2 ? previous : point).addScaledVector(left, corner % 2 ? .105 : -.105)
      this.vertices.setXYZ(vertex, this.edge.x, this.edge.y + .012, this.edge.z)
      this.ink.setXYZW(vertex, .012, .01, .01, .7)
    }
    this.vertices.needsUpdate = true
    this.ink.needsUpdate = true
  }

  update(cars: Vehicle[], seconds: number) {
    for (let index = 0; index < this.limit; index++) {
      if (this.lives[index] <= 0) continue
      const life = this.lives[index] = Math.max(0, this.lives[index] - seconds)
      this.positions.setY(index, this.positions.getY(index) + seconds * .75)
      this.colors.setW(index, life * .28)
      this.positions.needsUpdate = this.colors.needsUpdate = true
    }
    for (let index = 0; index < markCount; index++) {
      if (this.remaining[index] <= 0) continue
      const life = this.remaining[index] = Math.max(0, this.remaining[index] - seconds)
      if (life > 5) continue
      for (let corner = 0; corner < 4; corner++) this.ink.setW(index * 4 + corner, .14 * life)
      this.ink.needsUpdate = true
    }
    for (let driver = 0; driver < cars.length; driver++) {
      const car = cars[driver]
      for (let wheel = 0; wheel < 4; wheel++) {
        const slot = driver * 4 + wheel
        const dust = car.surface[wheel]
        if (car.speed < 4 || !(car.grounded & (1 << wheel)) ||
          (!dust && car.skidding[wheel] < graphics.smokeThreshold)) {
          this.active[slot] = 0
          continue
        }
        const point = car.contacts[wheel]
        const previous = this.last[slot]
        const distance = point.distanceToSquared(previous)
        if (this.active[slot] && distance < .05) continue
        if (!dust && this.active[slot] && distance < 16) this.mark(point, previous, car.left)
        previous.copy(point)
        this.active[slot] = Number(!dust)
        if (Math.random() > seconds * 26) continue
        const index = this.particle
        this.particle = (index + 1) % this.limit
        this.positions.setXYZ(index, point.x + Math.random() * .4 - .2, point.y + .25, point.z)
        if (dust) this.colors.setXYZW(index, .58, .41, .22, .4)
        else this.colors.setXYZW(index, .78, .81, .85, .4)
        this.lives[index] = 1 + Math.random() * .7
        this.positions.needsUpdate = this.colors.needsUpdate = true
      }
    }
  }
}
