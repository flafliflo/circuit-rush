import { Vector3 } from 'three'
import R from '@dimforge/rapier3d-compat'
import { Vehicle } from '../vehicle/Vehicle'
import { config, steeringLimit } from '../vehicle/VehicleConfig'
import { clamp } from '../world/Track'
import { RacingLine } from './RacingLine'
import { personality } from './BotPersonality'
import { dt } from '../core/Time'

export function pursuit(sin: number, distance: number) {
  return Math.atan(2 * config.base * sin / distance)
}
export class SpeedPI {
  sum = 0
  update(error: number) {
    this.sum = clamp(this.sum + error * dt, -2, 3)
    return error < -3 ? clamp(error * .22) : clamp(error * .35 + .09 * this.sum, 0, 1)
  }
}
export class BotDriver {
  pi = new SpeedPI()
  traits: ReturnType<typeof personality>
  private target = new Vector3()
  private dir = new Vector3()
  private ray = new R.Ray(new Vector3(), this.dir)
  private stuck = 0
  private avoidance = 0
  private passing: R.RigidBody | null = null
  private passOffset = 0
  private planPass(left: number, right: number) {
    const { car, line } = this
    if (this.passing) {
      const ahead = this.target.copy(this.passing.translation()).sub(car.pos).dot(car.forward)
      if (ahead < -5 || ahead > config.passDistance + 5) this.passing = null
      else return this.passOffset
    }
    if (line.speeds[line.index(car.t)] < config.top * config.straightRatio) return 0
    this.ray.dir = car.forward
    const hit = car.world.castRay(this.ray, config.passDistance, true,
      R.QueryFilterFlags.ONLY_DYNAMIC, 0xffff0002, undefined, car.body)
    const rival = hit?.collider.parent()
    if (!rival || car.signed <= car.forward.dot(rival.linvel())) return 0
    const lane = line.track.lateralOffset(rival.translation(), car.t)
    const freeLeft = !isFinite(left) && lane + config.passOffset < 6
    const freeRight = !isFinite(right) && lane - config.passOffset > -6
    if (!freeLeft && !freeRight) return 0
    this.passing = rival
    this.passOffset = freeLeft && (!freeRight || lane < 0) ? config.passOffset : -config.passOffset
    return this.passOffset
  }
  private clock = 0
  private lastT = 0
  private mistake = -1
  constructor(public car: Vehicle, public line: RacingLine, public id: number, difficulty = 1) {
    this.traits = personality(id, difficulty)
    this.lastT = car.t
  }
  private sense(angle: number) {
    const { car, ray } = this
    this.dir.copy(car.forward).multiplyScalar(Math.cos(angle)).addScaledVector(car.left, Math.sin(angle))
    ray.origin = car.pos
    ray.dir = this.dir
    return car.world.castRay(ray, 12 + .3 * car.speed, true, R.QueryFilterFlags.ONLY_DYNAMIC, 0xffff0002, undefined, car.body)?.timeOfImpact ?? Infinity
  }
  tick(gap = 0, rubber = true, finished = false) {
    const { car, line, traits } = this, v = car.speed, t = car.t
    this.clock += dt
    if (this.lastT - t > .5) this.mistake = Math.random() < traits.errorChance ? Math.random() : -1
    this.lastT = t
    if (this.stuck >= 2 && this.stuck <= 3.5 || car.signed < 1 || car.forward.dot(line.track.tangentAt(t, this.target)) < -.15) this.stuck += dt
    else if (this.stuck < 2 || this.stuck > 3.5) this.stuck = 0
    if (this.stuck > 6) { car.place(); this.stuck = 0 }
    const distance = 6 + .45 * v, look = t + distance / line.track.length
    const center = this.sense(0), left = this.sense(.262), right = this.sense(-.262)
    const free = Math.max(left, right), side = left === right ? (line.track.lateralOffset(car.pos, t) > 0 ? -1 : 1) : left > right ? 1 : -1
    const pass = this.planPass(left, right)
    const desired = pass || (isFinite(center) && free > center ? side * 3.8 : 0)
    this.avoidance += (desired - this.avoidance) * dt * (desired ? 5 : 1.2)
    const noise = .8 * Math.sin(this.clock * .68 + this.id * 4)
    const offset = clamp(line.offsets[line.index(look)] + this.avoidance + noise, -5.6, 5.6)
    line.track.offset(look, offset, this.target).sub(car.pos).normalize()
    const steer = pursuit(car.left.dot(this.target), distance) / steeringLimit(v)
    let speed = finished ? 12 : line.speeds[line.index(t + v * .22 / line.track.length)] * traits.skill
    if (Math.abs(t - this.mistake) < .006) speed += 4
    if (center < 6 || isFinite(center) && free <= center) speed = Math.min(speed, v - 5 + traits.aggression)
    const pedal = this.pi.update(speed - v)
    if (this.stuck > 2 && this.stuck < 3.5) car.control(-steer, 0, 1, false, 1, true)
    else car.control(steer, Math.max(0, pedal), Math.max(0, -pedal), false, traits.power * (rubber ? 1 + clamp(gap / 100) * .03 : 1))
  }
}
