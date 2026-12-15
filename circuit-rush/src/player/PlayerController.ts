import { Vector3 } from 'three'
import { Character } from './Character'
import type { Vehicle } from '../vehicle/Vehicle'
import type { CameraRig } from '../camera/CameraRig'
import type { Input } from '../core/Input'
import { dt } from '../core/Time'
export class PlayerController {
  actor: Character
  seated = false
  blend = 0
  door = new Vector3()
  constructor(public car: Vehicle, public rig: CameraRig, public input: Input) {
    this.actor = new Character(car.world, car.color)
    this.exit()
  }
  locate() {
    this.door.copy(this.car.pos).addScaledVector(this.car.left, 1.64)
    const { track, t } = this.car
    let offset = track.lateralOffset(this.door, t)
    if (Math.abs(offset) > track.barrier(t, offset) - .65) {
      this.door.addScaledVector(this.car.left, -3.28)
      offset = track.lateralOffset(this.door, t)
    }
    this.door.y = track.offset(t, offset, this.actor.move).y + .96
  }
  get near() { return this.actor.pos.distanceToSquared(this.door) < 6.25 }
  exit() {
    this.seated = false; this.locate()
    this.actor.show(this.door)
    this.input.yaw = Math.atan2(this.car.forward.x, this.car.forward.z) - .44
    this.input.pitch = .25
  }
  tick() {
    this.locate()
    if (this.input.pressed('KeyE')) {
      if (this.seated && this.car.speed < 5 / 3.6) this.exit()
      else if (!this.seated && this.near) {
        this.actor.body.setEnabled(false); this.actor.model.visible = false
        this.seated = true; this.blend = 0; this.rig.enter()
      }
    }
    if (this.seated) this.blend = Math.min(1, this.blend + dt / .8)
    else if (this.actor.pos.y < -10) this.exit()
    else this.actor.walk(this.input)
  }
}
