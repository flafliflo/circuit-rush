import { Surface } from '../world/Track'
import * as T from 'three'
import type { Vehicle } from '../vehicle/Vehicle'
import { graphics } from './GraphicsConfig'
import { radialTexture } from './Assets'

const stoneRate = 60
const stoneLifetime = .65
const dustLifetime = 1.5
const capacity = graphics.particles[2]
const markCount = graphics.marks

function dynamic(count: number, components: number) {
  return new T.BufferAttribute(new Float32Array(count * components), components).setUsage(T.DynamicDrawUsage)
}

export class TireEffects {
  private stones = dynamic(capacity, 3)
  private velocities = new Float32Array(capacity * 3)
  private flight = new Float32Array(capacity)
  private stone = 0
  private positions = dynamic(capacity, 3)
  private colors = dynamic(capacity, 4)
  private lives = new Float32Array(capacity)
  private particle = 0
  private spray = false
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
    const spray = new T.BufferGeometry()
    spray.setAttribute('position', this.stones)
    const gravel = new T.Points(spray, new T.PointsMaterial({ size: .085, color: 0xb69c76 }))
    gravel.frustumCulled = false
    scene.add(gravel)
    const particles = new T.BufferGeometry()
    particles.setAttribute('position', this.positions)
    particles.setAttribute('color', this.colors)
    this.points = new T.Points(particles, new T.PointsMaterial({
      size: 2.8, vertexColors: true, transparent: true, depthWrite: false, map: radialTexture()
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
    this.spray = quality > 0
    this.limit = graphics.particles[quality]
    this.points.geometry.setDrawRange(0, this.limit)
    this.particle = this.segment = 0
    this.flight.fill(0)
    this.stones.array.fill(-10000)
    this.stones.needsUpdate = true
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
      if (this.flight[index] > 0) {
        const k = 3 * index
        this.flight[index] -= seconds
        this.velocities[k + 1] -= 9.81 * seconds
        for (let j = k; j < k + 3; j++) this.stones.array[j] += this.velocities[j] * seconds
        if (this.flight[index] <= 0) this.stones.setY(index, -10000)
        this.stones.needsUpdate = true
      }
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
        const surface = car.surface[wheel]
        const gravel = surface === Surface.Gravel
        const dust = gravel || surface === Surface.Grass
        const spray = this.spray && wheel >= 2 && car.water[wheel] > .3 && car.speed > 15 && !dust
        if (!car.model.wheels[wheel].visible || car.speed < 4 || !(car.grounded & (1 << wheel)) ||
          (!spray && !dust && car.skidding[wheel] < graphics.smokeThreshold)) {
          this.active[slot] = 0
          continue
        }
        const point = car.contacts[wheel]
        if (gravel && Math.random() < seconds * stoneRate / 4) {
          const index = this.stone, k = index * 3
          this.stone = (index + 1) % this.limit
          this.stones.setXYZ(index, point.x, point.y + .08, point.z)
          this.stones.needsUpdate = true
          this.flight[index] = stoneLifetime
          const back = -Math.sign(car.signed) * (2 + 5 * Math.random())
          this.velocities[k] = car.forward.x * back + Math.random() * 3 - 1.5
          this.velocities[k + 1] = 2 + 2 * Math.random()
          this.velocities[k + 2] = car.forward.z * back + Math.random() * 3 - 1.5
        }
        const previous = this.last[slot]
        const distance = point.distanceToSquared(previous)
        if (this.active[slot] && distance < .05) continue
        if (!spray && !dust && this.active[slot] && distance < 16) this.mark(point, previous, car.left)
        previous.copy(point)
        this.active[slot] = Number(!dust && !spray)
        const rate = spray ? Math.min(50, car.speed ** 2 * .025) * car.water[wheel] : 26
        if (Math.random() > seconds * rate) continue
        const index = this.particle
        this.particle = (index + 1) % this.limit
        this.positions.setXYZ(index, point.x + Math.random() * .4 - .2, point.y + .25, point.z)
        if (dust) this.colors.setXYZW(index, .58, .41, .22, .4)
        else this.colors.setXYZW(index, .78, .81, .85, .4)
        this.lives[index] = spray ? .6 : gravel ? dustLifetime : 1 + Math.random() * .7
        this.positions.needsUpdate = this.colors.needsUpdate = true
      }
    }
  }
}
