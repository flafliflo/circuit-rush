import * as T from 'three'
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
    if (Math.abs(camera.fov - fov) > .05) { camera.fov = fov; camera.updateProjectionMatrix() }
  }
}
