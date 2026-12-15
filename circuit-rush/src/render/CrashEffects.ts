import * as T from 'three'
import type { Vehicle } from '../vehicle/Vehicle'
import { Zone } from '../vehicle/Damage'
import { radialTexture } from './Assets'

const capacity = 512
const scatter = () => Math.random() * 2 - 1
const hot = new T.Color(0xff7b13).multiplyScalar(4)
const glass = new T.Color(0xbbe7ff)
const pale = new T.Color(0xb8bec4), dark = new T.Color(0x33363a)

// Fixed ring buffers, packed into one draw call per material.
class Plume {
  private cursor = 0
  private pool = Array.from({ length: capacity }, () => ({
    pos: new T.Vector3(), velocity: new T.Vector3(), color: new T.Color(), life: 0, duration: 0, size: 0
  }))
  private matrix = new T.Matrix4()
  private scale = new T.Vector3()
  private mesh: T.InstancedMesh
  constructor(scene: T.Scene, private smoke = false, private shards = false) {
    const geometry = shards ? new T.TetrahedronGeometry(1) : new T.PlaneGeometry()
    const material = new T.MeshBasicMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      map: shards ? null : radialTexture(), opacity: smoke ? .58 : 1,
      blending: smoke || shards ? T.NormalBlending : T.AdditiveBlending
    })
    this.mesh = new T.InstancedMesh(geometry, material, capacity)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(this.mesh)
  }

  emit(point: T.Vector3, velocity: T.Vector3, color: T.Color, size: number, duration: number, lift = false) {
    const p = this.pool[this.cursor++ % capacity]
    p.pos.copy(point)
    p.color.copy(color)
    p.life = p.duration = duration
    p.size = size
    const spread = lift ? .55 : 5
    p.velocity.set(scatter() * spread, lift ? 1.6 : Math.random() * 5, scatter() * spread)
      .addScaledVector(velocity, lift ? (this.smoke ? .2 : .95) : .38)
  }

  update(seconds: number, camera: T.Camera) {
    let count = 0
    const m = this.matrix
    for (let i = 0; i < capacity; i++) {
      const p = this.pool[i]
      if (p.life <= 0 || (p.life -= seconds) <= 0) continue
      const remaining = p.life / p.duration
      if (!this.smoke) p.velocity.y -= 9.81 * seconds
      p.pos.addScaledVector(p.velocity, seconds)
      const size = p.size * (this.smoke ? (.3 + 3 * (1 - remaining)) * Math.sqrt(remaining) : Math.sqrt(remaining))
      if (this.shards) m.makeRotationX(p.life * 21)
      else m.makeRotationFromQuaternion(camera.quaternion)
      m.scale(this.scale.setScalar(size)).setPosition(p.pos)
      this.mesh.setMatrixAt(count, m)
      this.mesh.setColorAt(count++, p.color)
    }
    this.mesh.count = count
    if (count) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.mesh.instanceColor!.needsUpdate = true
    }
  }

  reset() {
    for (const p of this.pool) p.life = 0
    this.mesh.count = 0
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.dispose()
    this.mesh.geometry.dispose()
    const material = this.mesh.material as T.MeshBasicMaterial
    material.map?.dispose()
    material.dispose()
  }
}

export class CrashEffects {
  private sparks: Plume
  private shards: Plume
  private smoke: Plume
  private emission = new Float32Array(8)
  private hood = new T.Vector3()
  constructor(scene: T.Scene) {
    this.sparks = new Plume(scene)
    this.shards = new Plume(scene, false, true)
    this.smoke = new Plume(scene, true)
  }

  burst(point: T.Vector3, velocity: T.Vector3, deltaV: number) {
    const count = Math.min(60, 20 + Math.floor(deltaV * 2))
    for (let i = 0; i < count; i++) {
      this.sparks.emit(point, velocity, hot, .09, .2 + Math.random() * .3)
      if (deltaV && i % 4 === 0) this.shards.emit(point, velocity, glass, .055, .6)
    }
  }

  update(cars: Vehicle[], seconds: number, camera: T.Camera) {
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i], damage = car.damage.zones[Zone.Front]
      if (damage <= 40 || !car.model.cabin.visible) continue
      this.emission[i] += seconds * (damage > 70 ? 10 : 2)
      if (this.emission[i] < 1) continue
      this.emission[i]--
      this.hood.set(.35 * scatter(), .35, 1.36).applyQuaternion(car.model.quaternion).add(car.model.position)
      this.smoke.emit(this.hood, car.velocity, damage > 70 ? dark : pale, .9, 1.6, true)
      if (damage > 90 && Math.random() < .4) {
        for (let j = 0; j < 6; j++) this.sparks.emit(this.hood, car.velocity, hot, .44, .12 + j * .025, true)
      }
    }
    this.sparks.update(seconds, camera)
    this.smoke.update(seconds, camera)
    this.shards.update(seconds, camera)
  }

  reset() {
    this.emission.fill(0)
    this.sparks.reset()
    this.smoke.reset()
    this.shards.reset()
  }

  dispose() {
    this.sparks.dispose()
    this.smoke.dispose()
    this.shards.dispose()
  }
}
