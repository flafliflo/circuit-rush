import * as T from 'three'
import { box } from '../world/TrackBuilder'
import R from '@dimforge/rapier3d-compat'
import type { Input } from '../core/Input'
import type { Vehicle } from '../vehicle/Vehicle'
const chase = {
  longitudinal: 7, lateral: 4, distance: 5.5, height: 2, travelWeight: .6,
  lookAhead: .3, steeringOffset: .5, minFov: 60, maxFov: 75, fovRate: 6
}

export class CameraRig {
  camera = new T.PerspectiveCamera(65, 1, .06, 1650)
  mode = 0
  shake = 0
  private eye = new T.Vector3()
  private target = new T.Vector3()
  private dir = new T.Vector3()
  private offset = new T.Vector3()
  private springVelocity = new T.Vector3()
  private lateral = new T.Vector3()
  private travel = new T.Vector3()
  private cockpit = new T.Group()
  private wheel = new T.Group()
  private anchor = new T.Vector3()
  constructor() {
    const dash = this.cockpit
    box(dash, 0x253446, 0, .24, .99, 1.75, .23, .38)
    box(dash, 0x141922, .35, .36, .88, .46, .12, .15)
    for (let i = 0; i < 9; i++) {
      const led = box(dash, i < 6 ? 0xcaff28 : 0xff6538, .19 + .04 * i, .39, .8, .029, .012, .01)
      led.material = led.material.clone()
      led.material.emissive.setHex(i < 6 ? 0xcaff28 : 0xff6538)
    }
    this.wheel.add(new T.Mesh(new T.TorusGeometry(.16, .019, 8, 40), new T.MeshStandardMaterial({ color: 0x373e45 })))
    box(this.wheel, 0x485261, 0, 0, 0, .3, .038, .025)
    box(this.wheel, 0x182233, 0, 0, -.015, .105, .08, .04)
    box(this.wheel, 0xcaff28, 0, .16, 0, .02, .04, .04)
    this.wheel.position.set(.35, .31, .71)
    dash.add(this.wheel)
  }
  private previousMode = -1

  // Exact critical damping in the moving car frame avoids speed-dependent camera lag.
  private spring(axis: T.Vector3, frequency: number, seconds: number) {
    const error = this.offset.dot(axis) - this.eye.dot(axis)
    const velocity = this.springVelocity.dot(axis)
    const decay = Math.exp(-frequency * seconds)
    const change = (velocity + frequency * error) * seconds
    this.offset.addScaledVector(axis, (error + change) * decay - error)
    this.springVelocity.addScaledVector(axis, (velocity - frequency * change) * decay - velocity)
  }
  private start = new T.Vector3()
  private startQ = new T.Quaternion()
  private ray = new R.Ray(new T.Vector3(), new T.Vector3())
  enter() { this.mode = 0; this.start.copy(this.camera.position); this.startQ.copy(this.camera.quaternion) }
  update(vehicle: Vehicle, foot: T.Vector3 | null, input: Input, elapsed: number, blend: number, menu: boolean) {
    const camera = this.camera, position = vehicle.model.position, rotation = vehicle.model.quaternion, eye = this.eye, target = this.target, direction = this.dir
    vehicle.model.cabin.visible = !!foot || menu || this.mode !== 2
    if (!vehicle.model.cabin.visible) {
      if (this.cockpit.parent !== vehicle.model) vehicle.model.add(this.cockpit)
      this.wheel.rotation.z = -vehicle.steer * 4
    }
    this.cockpit.visible = !vehicle.model.cabin.visible
    let fov = 65
    if (menu) {
      eye.set(4.75, 1.55, -6.4).applyQuaternion(rotation).add(position)
      target.set(1.75, .28, .2).applyQuaternion(rotation).add(position)
      fov = 38
    } else if (foot) {
      target.copy(foot); target.y += .67
      const yaw = input.yaw, pitch = input.pitch
      direction.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
      Object.assign(this.ray.origin, target); Object.assign(this.ray.dir, direction)
      const hit = vehicle.world.castRay(this.ray, 5, true, R.QueryFilterFlags.EXCLUDE_KINEMATIC)
      eye.copy(target).addScaledVector(direction, hit ? Math.max(.3, hit.timeOfImpact - .2) : 5)
    } else {
      fov = chase.minFov + Math.min(chase.maxFov - chase.minFov, vehicle.speed * .27)
      direction.set(0, 0, 1).applyQuaternion(rotation)
      if (this.mode < 2) {
        const far = this.mode === 1
        if (vehicle.signed > 0) direction.lerp(this.travel.copy(vehicle.velocity).normalize(), chase.travelWeight * Math.min(1, vehicle.signed / 5))
        direction.setY(0).normalize()
        this.lateral.set(direction.z, 0, -direction.x)
        eye.copy(direction).multiplyScalar(far ? -10 : -chase.distance)
        eye.y = far ? 4.3 : chase.height
        if (blend < 1 || this.previousMode !== this.mode) {
          this.offset.copy(eye)
          this.springVelocity.setScalar(0)
        }
        this.spring(direction, chase.longitudinal, elapsed)
        this.spring(this.lateral, chase.lateral, elapsed)
        eye.copy(this.offset).add(position)
        target.copy(position).addScaledVector(direction, 2 + chase.lookAhead * vehicle.speed).addScaledVector(this.lateral, chase.steeringOffset * vehicle.steer)
        target.y += .4
      } else {
        eye.set(this.mode === 2 ? .35 : 0, this.mode === 2 ? .61 : .48, this.mode === 2 ? .24 : 1.65).applyQuaternion(rotation).add(position)
        target.copy(eye).addScaledVector(direction, 25); target.y -= 1
      }
      this.shake = Math.max(this.shake * Math.exp(-elapsed * 10), Math.min(.24, vehicle.impact * .035))
      eye.y += (Math.random() - .5) * (this.shake + Math.max(0, vehicle.speed - 42) * .0018)
    }
    this.previousMode = foot || menu ? -1 : this.mode
    fov = T.MathUtils.damp(camera.fov, fov, chase.fovRate, elapsed)
    camera.position.copy(eye); camera.lookAt(target)
    if (blend < 1 && !foot && !menu) {
      const transition = blend * blend * (3 - 2 * blend)
      camera.position.lerp(this.start, 1 - transition); camera.quaternion.slerp(this.startQ, 1 - transition)
    }
    if (!menu && !foot && this.mode < 2) {
      this.anchor.copy(position)
      this.anchor.y += .3
      direction.subVectors(camera.position, this.anchor)
      const distance = direction.length()
      this.ray.origin = this.anchor
      this.ray.dir = direction.normalize()
      const hit = vehicle.world.castRay(this.ray, distance, true, R.QueryFilterFlags.ONLY_FIXED)
      if (hit) {
        camera.position.copy(this.anchor).addScaledVector(direction, Math.max(0, hit.timeOfImpact - .25))
        if (blend === 1) camera.lookAt(target)
      }
    }
    if (Math.abs(camera.fov - fov) > .05) { camera.fov = fov; camera.updateProjectionMatrix() }
  }
}
