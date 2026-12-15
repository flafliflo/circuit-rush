import R from '@dimforge/rapier3d-compat'
import { Vector3 as V, Quaternion } from 'three'
import { Track, clamp } from '../world/Track'
import { CarModel } from './CarModel'
import { Drivetrain } from './Drivetrain'
import { config, steeringLimit } from './VehicleConfig'
import { dt } from '../core/Time'
import { counterSteer, rampSteering, sideStiffness, smootherstep, targetYaw } from './Handling'
const up = new V(0, 1, 0), zero = new V()
export class Vehicle {
  body: R.RigidBody
  controller: R.DynamicRayCastVehicleController
  model: CarModel
  drive = new Drivetrain()
  pos = new V()
  prev = new V()
  rot = new Quaternion()
  oldRot = new Quaternion()
  forward = new V()
  left = new V()
  private temp = new V()
  readonly velocity = new V()
  private roof = 0
  private stuck = 0
  t = 0
  speed = 0
  signed = 0
  slip = 0
  impact = 0
  steer = 0
  gas = 0
  resets = 0
  constructor(public world: R.World, public track: Track, public color: number, slot: number, opponent = false) {
    this.model = new CarModel(color, opponent)
    this.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setCanSleep(false).setAngularDamping(1.4).setCcdEnabled(true))
    // Mass properties are local to the collider, which sits below the body origin.
    const colliderHeight = -.09
    const massCenter = new V(0, -config.centerDrop - colliderHeight, 0)
    const chassis = R.ColliderDesc.cuboid(.95, .25, 2.1)
      .setTranslation(0, colliderHeight, 0)
      .setMassProperties(config.mass, massCenter, config.inertia, new Quaternion())
      .setFriction(.18)
      .setCollisionGroups(0x0002ffff)
    world.createCollider(chassis, this.body)
    const car = this.controller = world.createVehicleController(this.body)
    car.indexUpAxis = 1; car.setIndexForwardAxis = 2
    for (let i = 0; i < 4; i++) {
      car.addWheel(new V((i % 2 ? 1 : -1) * config.track / 2, 0, (i < 2 ? 1 : -1) * config.base / 2), new V(0, -1, 0), new V(-1, 0, 0), config.rest, config.radius)
      car.setWheelSuspensionStiffness(i, config.spring)
      car.setWheelSuspensionCompression(i, config.compression)
      car.setWheelSuspensionRelaxation(i, config.relaxation)
      car.setWheelMaxSuspensionTravel(i, config.travel)
      car.setWheelFrictionSlip(i, i < 2 ? config.frontGrip : config.rearGrip)
      car.setWheelSideFrictionStiffness(i, config.side)
      const p = car.wheelChassisConnectionPointCs(i)!
      this.model.wheels[i].position.set(p.x, p.y - config.rest, p.z)
    }
    this.place(track.grid(slot), slot % 2 ? -3 : 3)
  }
  place(t = this.t, offset = 0) {
    this.track.offset(t, offset, this.pos); this.pos.y += .72
    this.track.tangentAt(t, this.forward)
    this.rot.setFromAxisAngle(up, Math.atan2(this.forward.x, this.forward.z))
    this.body.setTranslation(this.pos, true); this.body.setRotation(this.rot, true)
    this.body.setLinvel(zero, true); this.body.setAngvel(zero, true)
    this.body.resetForces(true); this.body.resetTorques(true)
    this.speed = this.signed = this.roof = this.stuck = this.steer = this.drive.hold = 0
    this.axis = this.gas = this.drive.shift = this.grounded = 0
    this.recovery = 1
    this.drive.gear = 1; this.t = t; this.resets++
    this.sync(); this.render(1)
  }
  private axis = 0
  private recovery = 1
  private normal = new V()
  private suspension = new Float64Array(4)
  private wheelSpin = new Float64Array(4)
  readonly contacts = Array.from({ length: 4 }, () => new V())
  readonly skidding = new Float32Array(4)
  readonly surface = new Uint8Array(4)
  grounded = 0
  braking = false

  private stabilize(first: number, stiffness: number) {
    const second = first + 1
    if (!(this.grounded & (1 << first)) || !(this.grounded & (1 << second))) return
    // Push the more compressed side up, with equal and opposite force across the axle.
    const force = (this.suspension[second] - this.suspension[first]) * stiffness
    this.temp.copy(this.normal).multiplyScalar(force)
    this.body.addForceAtPoint(this.temp, this.contacts[first], true)
    this.body.addForceAtPoint(this.temp.negate(), this.contacts[second], true)
  }

  control(steer: number, gas: number, brake: number, hand = false, power = 1,
    reverse = false, player = false, pad = false, assist = 1, analogGas = false) {
    const { body, controller, speed } = this
    this.gas = player && !analogGas ? Math.min(gas, this.gas + dt * config.gasRate) : gas
    this.drive.update(this.signed, this.gas, brake, dt, reverse, speed)
    this.braking = hand || this.drive.brake > 0
    body.resetForces(true)
    body.resetTorques(true)
    this.normal.copy(up).applyQuaternion(this.rot)
    const yaw = this.normal.dot(body.angvel())
    const lateral = this.velocity.dot(this.left)
    // Positive beta means the nose points left of the direction of travel.
    const beta = Math.atan2(-lateral, Math.abs(this.signed))
    const angle = Math.abs(beta)
    const slide = speed >= config.assistSpeed && gas > 0 && angle >= config.driftMin && angle <= config.driftMax
    this.recovery = hand ? 0 : Math.min(1, this.recovery + dt / config.recovery)
    const drift = 1 - smootherstep(this.recovery)
    const limit = steeringLimit(speed)
    if (player) {
      this.axis = pad ? this.axis + (steer - this.axis) * dt * config.padRate : rampSteering(this.axis, steer, dt)
      const desired = targetYaw(this.axis, speed)
      this.steer = this.axis * limit
      if (this.signed >= config.assistSpeed) {
        this.steer = clamp(Math.atan(desired * config.base / speed) + config.yawGain * (desired - yaw)
          + counterSteer(beta, speed, pad, assist), -limit, limit)
        if (this.grounded && (Math.abs(yaw) > Math.abs(desired) || yaw * desired < 0)) {
          const recovery = smootherstep(clamp((angle - config.driftMax) / (config.recoverAngle - config.driftMax), 0, 1))
          const drifting = slide || drift > 0 || (gas > 0 && angle > config.driftMax)
          const damping = drifting ? config.driftStability + (1 - config.driftStability) * recovery : 1
          const gain = config.assist[assist] * damping
          const torque = -config.yawDamping * config.inertia.y * (yaw - desired) * gain
          body.addTorque(this.temp.copy(this.normal).multiplyScalar(torque), true)
        }
      }
    } else {
      // Pure pursuit already supplies a geometric steering angle.
      this.steer += (clamp(steer) * limit - this.steer) * dt * config.botSteerRate
    }

    const offRoad = Math.abs(this.track.lateralOffset(this.pos, this.t)) > 7
    const resistance = config.drag * speed + (this.grounded ? config.rolling + (offRoad ? config.offDrag : 0) : 0)
    const down = this.grounded ? config.mass * config.downforce * Math.min(1, speed / config.aeroSpeed) ** 2 : 0
    body.addForce(this.temp.copy(this.velocity).multiplyScalar(-resistance).addScaledVector(up, -down), true)
    const holding = !this.drive.force && speed < config.holdSpeed
    const maxBrake = config.brake * dt
    for (let index = 0; index < 4; index++) {
      const rear = index >= 2
      const wheel = this.model.wheels[index]
      const turn = rear ? 0 : this.steer
      const offset = this.grounded & (1 << index) ? this.track.lateralOffset(this.contacts[index], this.t) : 0
      const off = Math.abs(offset) > 7
      const gravel = off && this.track.gravel(this.t, offset)
      this.surface[index] = gravel ? 2 : Number(off)
      // Resolve velocity at the wheel (v + yaw × offset) in its steered frame.
      const across = lateral + yaw * wheel.position.z
      const along = this.signed - yaw * wheel.position.x
      const longitudinal = along * Math.cos(turn) + across * Math.sin(turn)
      const transverse = across * Math.cos(turn) - along * Math.sin(turn)
      const alpha = Math.atan2(transverse, Math.abs(longitudinal))
      const rotation = controller.wheelRotation(index) ?? 0
      const tread = (rotation - this.wheelSpin[index]) * config.radius / dt
      this.wheelSpin[index] = rotation
      // Rapier derives spin from road speed. Include transverse scrub in combined slip.
      const slip = Math.hypot(Math.abs(tread) - Math.abs(longitudinal), transverse) / Math.max(5, speed)
      const traction = 1 - clamp((slip - config.tractionLimit) / config.tractionRange, 0, .7)
      const engine = rear && !hand ? this.drive.force * power * (gravel ? config.gravel : off ? config.grass : 1) * traction / 2 : 0
      let impulse = this.drive.brake * (rear ? 1 - config.bias : config.bias) / 2
      if (slip > config.absLimit) impulse *= config.absPower
      // Each rear tire contributes its own engine-braking impulse.
      if (rear && !this.drive.force) impulse = Math.max(impulse, maxBrake * config.engineBrake)
      if (rear && hand) impulse = Math.max(impulse, maxBrake * config.handBrake / 2)
      if (holding) impulse = maxBrake / 4
      const grip = gravel ? .8 : off ? 1.1 : rear ? config.rearGrip : config.frontGrip
      const side = rear ? Math.min(slide ? config.slideSide : 1, 1 - drift * (1 - config.driftSide)) : 1
      controller.setWheelSteering(index, turn)
      controller.setWheelEngineForce(index, engine)
      controller.setWheelBrake(index, impulse)
      controller.setWheelFrictionSlip(index, rear ? grip * (1 - drift * (1 - config.driftGrip)) : grip)
      controller.setWheelSideFrictionStiffness(index, sideStiffness(alpha) * side)
      this.skidding[index] = rear && hand ? 1 : slip
      wheel.rotation.set(rotation, turn, 0, 'YXZ')
    }
    controller.updateVehicle(dt, R.QueryFilterFlags.ONLY_FIXED)
    this.grounded = 0
    for (let index = 0; index < 4; index++) {
      this.suspension[index] = controller.wheelSuspensionLength(index) ?? config.rest
      this.model.wheels[index].position.y = -this.suspension[index]
      if (controller.wheelIsInContact(index)) {
        this.grounded |= 1 << index
        this.contacts[index].copy(controller.wheelContactPoint(index)!)
      }
    }
    this.stabilize(0, config.frontBar)
    this.stabilize(2, config.rearBar)
    if (holding && this.grounded === 15) {
      this.temp.copy(body.linvel())
      body.setLinvel(this.temp.set(0, this.temp.y, 0), true)
    }
    this.roof = this.normal.y < 0 ? this.roof + dt : 0
    this.stuck = player && gas > .6 && speed < .55 ? this.stuck + dt : 0
    if (this.roof > 3 || this.stuck > 4 || this.pos.y < -10) this.place()
  }
  sync() {
    this.prev.copy(this.pos); this.oldRot.copy(this.rot)
    this.pos.copy(this.body.translation())
    const q = this.body.rotation(); this.rot.set(q.x, q.y, q.z, q.w)
    this.forward.set(0, 0, 1).applyQuaternion(this.rot)
    this.left.set(1, 0, 0).applyQuaternion(this.rot)
    this.velocity.copy(this.body.linvel())
    this.signed = this.velocity.dot(this.forward)
    this.slip = Math.abs(this.velocity.dot(this.left))
    const speed = this.velocity.length()
    this.impact = Math.max(0, this.speed - speed - 1)
    this.speed = speed; this.t = this.track.closestT(this.pos)
  }
  render(alpha: number) {
    this.model.update(this.braking, this.grounded)
    this.model.position.lerpVectors(this.prev, this.pos, alpha)
    this.model.quaternion.slerpQuaternions(this.oldRot, this.rot, alpha)
  }
  dispose() {
    this.model.dispose()
    this.world.removeVehicleController(this.controller); this.world.removeRigidBody(this.body)
  }
}
