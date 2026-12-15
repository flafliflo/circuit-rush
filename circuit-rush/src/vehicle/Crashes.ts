import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { dt } from '../core/Time'
import type { CrashEffects } from '../render/CrashEffects'
import { config } from './VehicleConfig'
import { hitZone } from './Damage'
import type { Vehicle } from './Vehicle'

const debrisLimit = 20, fadeStart = 8, lifetime = 9, clearance = .3
const sceneryOnly = 0x00040001, allGroups = 0x0004ffff
const scrapeSpeed = 3, scrapeInterval = 5
type Debris = {
  model: T.Group
  body: R.RigidBody
  materials: T.Material[]
  age: number
  physical: boolean
}

export class Crashes {
  private queue = new R.EventQueue(true)
  private debris: Debris[] = []
  private inverse = new T.Quaternion()
  private normal = new T.Vector3()
  private point = new T.Vector3()
  private local = new T.Vector3()
  private delta = new T.Vector3()
  private samples = 0
  private ticks = 0
  private current!: Vehicle
  constructor(private world: R.World, private scene: T.Scene, private cars: Vehicle[],
    private effects?: CrashEffects) {}

  step() {
    for (let i = 0; i < this.cars.length; i++) this.cars[i].damage.tick()
    this.world.step(this.queue)
    this.queue.drainContactForceEvents(this.contact)
    if (this.effects && ++this.ticks % scrapeInterval === 0) {
      for (let i = 0; i < this.cars.length; i++) {
        const car = this.current = this.cars[i]
        if (car.speed <= scrapeSpeed) continue
        this.world.contactPairsWith(car.chassis, this.scrape)
        if (car.damage.full && car.damage.lost && car.grounded) {
          for (let j = 0; j < 4; j++) if (car.damage.lost & (1 << j)) {
            this.point.copy(car.model.wheels[j].position).applyQuaternion(car.rot).add(car.pos)
            this.effects.burst(this.point, car.velocity, 0)
          }
        }
      }
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const part = this.debris[i]
      const age = part.age += dt
      if (age >= lifetime) { this.remove(i); continue }
      if (part.physical && age >= clearance && age - dt < clearance) {
        part.body.collider(0).setCollisionGroups(allGroups)
      }
      if (!part.body.isSleeping()) {
        part.model.position.copy(part.body.translation())
        const q = part.body.rotation()
        part.model.quaternion.set(q.x, q.y, q.z, q.w)
      }
      if (age > fadeStart) {
        const opacity = (lifetime - age) / (lifetime - fadeStart)
        for (let j = 0; j < part.materials.length; j++) part.materials[j].opacity = opacity
      }
    }
  }

  private scrape = (other: R.Collider) => {
    if (other.parent()?.isDynamic()) return
    this.world.contactPair(this.current.chassis, other, this.wall)
  }

  private wall = (m: R.TempContactManifold) => {
    if (!m.numSolverContacts() || m.solverContactDist(0) > .002) return
    const n = m.normal(), v = this.current.velocity
    if (Math.abs(n.y) < .6 && v.lengthSq() - v.dot(n) ** 2 > scrapeSpeed ** 2) {
      this.effects!.burst(this.point.copy(m.solverContactPoint(0)), v, 0)
    }
  }

  private average = (m: R.TempContactManifold) => {
    for (let i = 0; i < m.numSolverContacts(); i++) {
      this.point.add(m.solverContactPoint(i))
      this.samples++
    }
  }

  private contact = (event: R.TempContactForceEvent) => {
    const first = event.collider1(), second = event.collider2()
    const direction = event.maxForceDirection()
    if (Math.abs(direction.y) > .8) return
    this.point.setScalar(0)
    this.samples = 0
    const a = this.world.getCollider(first), b = this.world.getCollider(second)
    if (!a || !b) return // The debris cap can retire a body during this drain.
    this.world.contactPair(a, b, this.average)
    if (this.samples) this.point.divideScalar(this.samples)
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.current = this.cars[i]
      if (car.chassis.handle !== first && car.chassis.handle !== second) continue
      this.normal.copy(direction)
      if (car.chassis.handle === second) this.normal.negate()
      // A flat strike distributes the impulse over several solver points.
      const measured = -this.delta.copy(car.body.linvel()).sub(car.velocity).dot(this.normal)
      const peak = event.maxForceMagnitude() * dt / config.mass
      const deltaV = Math.max(peak, Math.min(measured, event.totalForceMagnitude() * dt / config.mass))
      if (deltaV <= 2.5) continue
      this.inverse.copy(car.rot).invert()
      this.normal.applyQuaternion(this.inverse)
      const zone = hitZone(this.normal.x, this.normal.z)
      if (this.samples) this.local.copy(this.point).sub(car.pos).applyQuaternion(this.inverse)
      else {
        this.local.copy(this.normal).multiplyScalar(Math.min(.95 / Math.abs(this.normal.x), 2.1 / Math.abs(this.normal.z)))
        this.point.copy(this.local).applyQuaternion(car.rot).add(car.pos)
      }
      car.impact = Math.max(car.impact, deltaV)
      this.effects?.burst(this.point, car.velocity, deltaV)
      const points = car.damage.hit(zone, deltaV, this.local.x, this.local.z)
      if (!points) continue
      car.model.bodywork.dent(this.local, this.normal, points)
      car.model.bodywork.update(car.damage, car.model.wheels, this.drop)
    }
  }

  private drop = (source: T.Group) => {
    if (this.debris.length >= debrisLimit) this.remove(0)
    const car = this.current
    const piece = source.clone()
    source.visible = false
    // Detach materials too, so fading a fragment cannot fade a car or shared trim.
    const materials: T.Material[] = []
    piece.traverse(node => {
      if (!(node instanceof T.Mesh)) return
      node.material = node.material.clone()
      node.material.transparent = true
      materials.push(node.material)
    })
    piece.position.setScalar(0)
    piece.quaternion.identity()
    const bounds = new T.Box3().setFromObject(piece)
    const center = bounds.getCenter(new T.Vector3())
    const half = bounds.getSize(new T.Vector3()).multiplyScalar(.5)
    piece.position.copy(center).negate()
    const model = new T.Group()
    model.add(piece)
    model.quaternion.copy(car.rot).multiply(source.quaternion)
    model.position.copy(center).applyQuaternion(model.quaternion)
      .add(this.delta.copy(source.position).applyQuaternion(car.rot)).add(car.pos)
    this.scene.add(model)
    const v = car.velocity
    const jitter = () => Math.random() * 4 - 2
    const body = this.world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(model.position.x, model.position.y, model.position.z)
      .setRotation(model.quaternion).setLinvel(v.x + jitter(), v.y + 2, v.z + jitter())
      .setAngvel(new T.Vector3(jitter(), jitter(), jitter())).setCcdEnabled(true))
    this.world.createCollider(R.ColliderDesc.cuboid(half.x, half.y, half.z)
      .setDensity(300).setCollisionGroups(sceneryOnly), body)
    this.debris.push({ body, model, materials, age: 0, physical: car.damage.full })
  }

  private remove(index: number) {
    const part = this.debris[index]
    part.model.removeFromParent()
    for (const material of part.materials) material.dispose()
    this.world.removeRigidBody(part.body)
    this.debris.splice(index, 1)
  }

  reset() {
    while (this.debris.length) this.remove(this.debris.length - 1)
    this.queue.clear()
    this.effects?.reset()
  }

  dispose() {
    this.reset()
    this.queue.free()
    this.effects?.dispose()
  }
}
