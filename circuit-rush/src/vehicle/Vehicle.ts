import type { Design } from '../garage/Design'
import { pitLimit, PitStop } from './PitStop'
import { Compound, Tires } from './Tires'
import R from '@dimforge/rapier3d-compat'
import { Vector3 as V, Quaternion } from 'three'
import { Track, clamp, Surface } from '../world/Track'
import { CarModel } from './CarModel'
import { Drivetrain } from './Drivetrain'
import { config, steeringLimit } from './VehicleConfig'
import { dt } from '../core/Time'
import { aquaplaning, surfaceGrip } from '../world/Weather'
import { longitudinalShare, counterSteer, rampSteering, sideStiffness, smootherstep, targetYaw } from './Handling'
import { Damage, DamageMode, wheelSide } from './Damage'
const up = new V(0, 1, 0), zero = new V()
// Indexed by Surface. Runoff uses the same compound as the racing surface.
const stiffnessScale = [1, .4, .35, .9, .6, 1]
const rolling = [.015, .08, .92, .02, .05, .015]
const punctureRadius = .85, punctureGrip = .5, punctureStiffness = .4
const axleRadius = .05, axleGrip = .3, scrapeResistance = .6
const wheelLoad = config.mass * 9.81 / 4
const sinkDepth = .05, sinkTime = .5, gravelDamping = .45
const gravelBrake = .46, grassBrake = .53
const escapeSpeed = 5, drivenResistance = .23
const ploughDrag = .004, ploughSpeed = 3
const ripple = .015, frequency = 20
export class Vehicle {
  body: R.RigidBody
  controller: R.DynamicRayCastVehicleController
  model: CarModel
  readonly chassis: R.Collider
  readonly damage: Damage
  readonly pit = new PitStop(this)
  readonly tires = new Tires()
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
  lastSegment = -1
  readonly loads = new Float64Array(4)
  readonly water = new Float32Array(4)
  private capacity = new Float64Array(4)
  traffic?: Vehicle[]
  constructor(public world: R.World, public track: Track, public color: number, slot: number, opponent = false, mode = DamageMode.Full,
    design?: Design, anisotropy = 1) {
    this.tires.precipitation = !!track.weather?.intensity
    this.tires.ambient = track.weather?.temperature ?? 25
    this.damage = new Damage(mode)
    this.model = new CarModel(color, opponent, track.night, design, undefined, anisotropy)
    this.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setCanSleep(false).setAngularDamping(1.4).setCcdEnabled(true))
    // Mass properties are local to the collider, which sits below the body origin.
    const colliderHeight = -.09
    const massCenter = new V(0, -config.centerDrop - colliderHeight, 0)
    const chassis = R.ColliderDesc.cuboid(.95, .25, 2.1)
      .setTranslation(0, colliderHeight, 0)
      .setMassProperties(config.mass, massCenter, config.inertia, new Quaternion())
      .setFriction(.18)
      .setCollisionGroups(0x0002ffff)
      .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(config.mass * 3 * 9.81)
    this.chassis = world.createCollider(chassis, this.body)
    const car = this.controller = world.createVehicleController(this.body)
    car.indexUpAxis = 1; car.setIndexForwardAxis = 2
    for (let i = 0; i < 4; i++) {
      car.addWheel(new V((i % 2 ? 1 : -1) * config.track / 2, 0, (i < 2 ? 1 : -1) * config.base / 2), new V(0, -1, 0), new V(-1, 0, 0), config.rest, config.radius)
      car.setWheelMaxSuspensionForce(i, config.maxSuspensionForce)
      car.setWheelSuspensionStiffness(i, config.spring)
      car.setWheelSuspensionCompression(i, config.compression)
      car.setWheelSuspensionRelaxation(i, config.relaxation)
      this.applyGrip(i, Surface.Asphalt, 1, config.side)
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
    this.lastSegment = -1
    this.loads.fill(0)
    this.water.fill(0)
    this.sink.fill(0)
    this.surface.fill(0)
    this.recovery = 1
    this.drive.gear = 1; this.t = t; this.resets++
    this.sync(); this.render(1)
  }
  private axis = 0
  private recovery = 1
  private roadDir = new V()
  private normal = new V()
  private aeroForce = new V()
  private suspension = new Float64Array(4)
  private wheelSpin = new Float64Array(4)
  readonly contacts = Array.from({ length: 4 }, () => new V())
  readonly skidding = new Float32Array(4)
  readonly surface = new Uint8Array(4)
  private sink = new Float64Array(4)
  private phase = 0
  grounded = 0
  braking = false

  private applyGrip(i: number, surface: Surface, traction: number, lateral: number) {
    const { damage, controller } = this
    const lost = damage.full && !!(damage.lost & (1 << i))
    const flat = damage.full && !!(damage.flats & (1 << i))
    const alignment = damage.full ? 1 - .003 * damage.zones[wheelSide(i)] : 1
    const load = this.loads[i]
    const sensitivity = load > 0 ? Math.pow(Math.max(.2, load / wheelLoad), config.loadExponent) : 1
    const frozen = !!this.track.weather?.frozen
    const water = this.water[i]
    const grip = (i < 2 ? config.frontGrip : config.rearGrip) * surfaceGrip(surface, water, frozen)
      * this.tires.grip(i, water, frozen) * traction * sensitivity
    const mu = lost ? axleGrip : grip * (flat ? punctureGrip : 1)
    controller.setWheelFrictionSlip(i, mu)
    this.capacity[i] = mu * load * dt
    controller.setWheelSideFrictionStiffness(i, lateral * stiffnessScale[surface] * alignment * (flat ? punctureStiffness : 1))
    const radius = lost ? axleRadius : config.radius * (flat ? punctureRadius : 1)
    controller.setWheelRadius(i, radius)
    controller.setWheelMaxSuspensionTravel(i, lost ? 0 : config.travel)
    return radius
  }

  private dragFactor() {
    if (!this.traffic || this.speed < 10) return 1
    let nearest = 25
    for (const other of this.traffic) {
      if (other === this || other.speed < 10 || this.forward.dot(other.forward) < .85) continue
      const delta = this.temp.copy(other.pos).sub(this.pos)
      const ahead = delta.dot(this.forward)
      if (ahead > 0 && ahead < nearest && Math.abs(delta.dot(this.left)) < 3 && Math.abs(delta.y) < 4)
        nearest = ahead
    }
    return 1 - .3 * (1 - nearest / 25)
  }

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
    if (this.pit.remaining) {
      steer = gas = 0
      hand = reverse = false
      brake = 1
    }
    if (this.pit.limited && speed >= pitLimit - .2) gas = 0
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
    // Ease into and out of power slides on digital inputs, retaining the yaw assist.
    const blend = player && slide ? smootherstep(clamp(Math.min(angle - config.driftMin,
      config.driftMax - angle) / .15, 0, 1)) * this.gas : Number(slide)
    const slideSide = 1 - blend * (1 - config.slideSide)
    const limit = steeringLimit(speed)
    if (player) {
      this.axis = pad ? this.axis + (steer - this.axis) * dt * config.padRate : rampSteering(this.axis, steer, dt)
      const weather = this.track.weather
      const grip = weather?.frozen ? .4 : 1 - .32 * (weather?.water ?? 0)
      const desired = targetYaw(this.axis, speed) * grip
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

    this.phase = (this.phase + dt * frequency) % 1
    const spoilerGone = this.damage.spoilerGone
    power *= this.damage.power
    let resistance = config.drag * speed * this.dragFactor() * (spoilerGone ? 1.02 : 1)
    const down = this.grounded ? config.mass * config.downforce * Math.min(1, speed / config.aeroSpeed) ** 2 : 0
    const holding = !this.drive.force && speed < config.holdSpeed
    const maxBrake = config.brake * dt
    this.track.tangentAt(this.t, this.roadDir)
    for (let index = 0; index < 4; index++) {
      const rear = index >= 2
      const wheel = this.model.wheels[index]
      const turn = rear ? 0 : this.steer + this.damage.toe
      const lost = this.damage.full && !!(this.damage.lost & (1 << index))
      if (lost && this.grounded) resistance += scrapeResistance * wheelLoad / Math.max(1, speed)
      const grounded = this.grounded & (1 << index)
      const contact = this.contacts[index]
      // Project from the chassis sample, accounting for wheelbase and yaw.
      const t = this.t + this.temp.copy(contact).sub(this.pos).dot(this.roadDir) / this.track.length
      const offset = grounded ? this.track.lateralOffset(contact, t) : 0
      const weather = this.track.weather
      let aqua = 1
      if (weather?.water) {
        const i = weather.line.index(t)
        this.water[index] = weather.sample(i, offset)
        if (weather.depth[i]) aqua = aquaplaning(speed, this.tires.compound === Compound.Rain, weather.puddle(i, offset))
      }
      const surface = this.surface[index] = grounded ? this.track.surfaceAt(t, offset) : Surface.Asphalt
      const gravel = surface === Surface.Gravel
      const curb = surface === Surface.Curb || surface === Surface.Sausage
      const sink = this.sink[index] = clamp(this.sink[index] + (gravel ? dt : -dt) / sinkTime, 0, 1)
      const vibration = curb ? ripple * Math.sin(this.phase * Math.PI * 2) * Math.min(1, speed / 3) : 0
      controller.setWheelSuspensionRestLength(index, config.rest - sink * sinkDepth + vibration)
      controller.setWheelSuspensionCompression(index, config.compression * (1 + sink * gravelDamping))
      controller.setWheelSuspensionRelaxation(index, config.relaxation * (1 + sink * gravelDamping))
      // Convert rolling force to a coefficient against velocity, finite at rest.
      // Let driven wheels climb out at walking pace without losing high-speed drag.
      const drag = gravel && this.drive.force && speed < escapeSpeed
        ? drivenResistance + (rolling[surface] - drivenResistance) * (speed / escapeSpeed) ** 2
        : rolling[surface]
      if (grounded) resistance += wheelLoad * drag / Math.max(speed, gravel ? ploughSpeed : 1)
        + (gravel ? ploughDrag * speed : 0)
      // Resolve velocity at the wheel (v + yaw × offset) in its steered frame.
      const across = lateral + yaw * wheel.position.z
      const along = this.signed - yaw * wheel.position.x
      const longitudinal = along * Math.cos(turn) + across * Math.sin(turn)
      const transverse = across * Math.cos(turn) - along * Math.sin(turn)
      const alpha = Math.atan2(transverse, Math.max(3, Math.abs(longitudinal)))
      const side = rear ? Math.min(slideSide, 1 - drift * (1 - config.driftSide)) : 1
      const tractionScale = rear ? 1 - drift * (1 - config.driftGrip) : 1
      const radius = this.applyGrip(index, surface, tractionScale * aqua, sideStiffness(alpha) * side)
      const rotation = controller.wheelRotation(index) ?? 0
      const tread = (rotation - this.wheelSpin[index]) * radius / dt
      this.wheelSpin[index] = rotation
      // Rapier derives spin from road speed. Include transverse scrub in combined slip.
      const slip = Math.hypot(Math.abs(tread) - Math.abs(longitudinal), transverse) / Math.max(5, speed)
      const traction = grounded ? longitudinalShare(controller.wheelSideImpulse(index) ?? 0, this.capacity[index]) : 1
      const engine = rear && !hand && !lost ? this.drive.force * power * (gravel ? config.gravel : surface === Surface.Grass ? config.grass : 1) * traction / 2 : 0
      let impulse = this.drive.brake * (rear ? 1 - config.bias : config.bias) / 2
      // Each rear tire contributes its own engine-braking impulse.
      if (rear && !this.drive.force && !gravel) impulse = Math.max(impulse, maxBrake * config.engineBrake)
      if (rear && hand) impulse = Math.max(impulse, maxBrake * config.handBrake / 2)
      if (gravel) impulse *= gravelBrake
      if (surface === Surface.Grass) impulse *= grassBrake
      impulse *= traction
      if (holding) impulse = maxBrake / 4
      controller.setWheelSteering(index, turn)
      controller.setWheelEngineForce(index, engine)
      controller.setWheelBrake(index, impulse)
      this.skidding[index] = rear && hand ? 1 : slip
      if (grounded || speed > .1) this.tires.step(index, grounded ? this.skidding[index] : 0, speed, dt, !!grounded && !lost)
      wheel.rotation.set(rotation, turn, 0, 'YXZ')
    }
    body.addForce(this.temp.copy(this.velocity).multiplyScalar(-resistance), true)
    if (down) {
      this.temp.copy(this.pos).addScaledVector(this.forward, config.base / 2)
      body.addForceAtPoint(this.aeroForce.set(0, -down * config.aeroFront, 0), this.temp, true)
      if (!spoilerGone) {
        this.temp.copy(this.pos).addScaledVector(this.forward, -config.base / 2)
        body.addForceAtPoint(this.aeroForce.set(0, -down * (1 - config.aeroFront), 0), this.temp, true)
      }
    }
    controller.updateVehicle(dt, R.QueryFilterFlags.ONLY_FIXED)
    this.grounded = 0
    for (let index = 0; index < 4; index++) {
      this.loads[index] = controller.wheelSuspensionForce(index) ?? 0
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
    if (this.pit.remaining) this.pit.advance(dt)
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
    this.t = this.track.closestT(this.pos, this.t)
    this.pit.updateLimit()
    this.signed = this.velocity.dot(this.forward)
    this.slip = Math.abs(this.velocity.dot(this.left))
    const speed = this.velocity.length()
    this.impact = this.impact > .01 ? this.impact * .84 : 0
    this.speed = speed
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
