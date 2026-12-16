import { randomStream } from '../world/Weather'
import { Racecraft } from './Racecraft'
import { Repair, pitLimit } from '../vehicle/PitStop'
import { Compound } from '../vehicle/Tires'
import { Vector3 } from 'three'
import R from '@dimforge/rapier3d-compat'
import { Vehicle } from '../vehicle/Vehicle'
import { config, steeringLimit } from '../vehicle/VehicleConfig'
import { clamp, Surface } from '../world/Track'
import { RacingLine } from './RacingLine'
import { personality } from './BotPersonality'
import { dt } from '../core/Time'

const followSeconds = .32
const reactionSeconds = .28
const obstacleBrake = 6, bypassSpeed = 8.5, bypassClearance = 3.6
const progressThreshold = 6
const slowVehicleSpeed = 5, bypassStart = 38, bypassEnd = 7, brakingBuffer = 18
const launchGrace = 2, launchSpeed = 9
const gravelSpeed = 8
const startingTires = [Compound.Soft, Compound.Medium, Compound.Hard]
const pitThreshold = .35, strategyDistance = 320, latestApproach = 30
const entrySpeed = 16, approachBraking = 6, stopBraking = 5
const queueSpacing = 7, hardPace = .975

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
  private progress = 0
  private obstacle: Vehicle | null = null
  private lane = 0
  private avoidStopped() {
    const { car, line } = this, track = line.track
    const horizon = bypassStart + car.speed * reactionSeconds + car.speed ** 2 / (2 * obstacleBrake)
    let nearest = horizon
    let obstacle: Vehicle | null = null
    for (const rival of line.traffic) {
      if (rival === car || rival.speed > slowVehicleSpeed || this.clock < launchGrace && car.speed < launchSpeed) continue
      const delta = rival.t - car.t
      const gap = (delta - Math.round(delta)) * track.length
      if (gap < (rival === this.obstacle ? -bypassEnd : 0) || gap >= nearest) continue
      if (Math.abs(track.lateralOffset(rival.pos, rival.t)) > track.width(rival.t) / 2 + 1) continue
      nearest = gap
      obstacle = rival
    }
    if (obstacle && obstacle !== this.obstacle) {
      const offset = track.lateralOffset(obstacle.pos, obstacle.t)
      const margin = track.width(obstacle.t) / 2 - 1.3
      let left = margin - offset, right = margin + offset
      for (const other of line.traffic) {
        if (other === car || other === obstacle || other.pos.distanceToSquared(obstacle.pos) > 144) continue
        const d = track.lateralOffset(other.pos, other.t) - offset
        if (d > 0) left = Math.min(left, d - 2.4)
        else right = Math.min(right, -d - 2.4)
      }
      this.lane = offset + (left > right ? bypassClearance : -bypassClearance)
    }
    this.obstacle = obstacle
    return obstacle ? nearest : Infinity
  }
  private avoidance = 0
  readonly strategy: Racecraft
  private random: () => number
  private clock = 0
  private lastT = 0
  private mistake = -1
  constructor(public car: Vehicle, public line: RacingLine, public id: number, difficulty = 1) {
    this.strategy = new Racecraft(car, line)
    this.random = randomStream(line.weather.seed + id * 7919)
    car.traffic = line.traffic
    if (id > 0) car.tires.fit(line.weather.intensity ? Compound.Rain : startingTires[(id - 1) % startingTires.length])
    this.traits = personality(id, difficulty)
    line.traffic.push(car)
    this.lastT = car.t
  }
  private sense(angle: number) {
    const { car, ray } = this
    this.dir.copy(car.forward).multiplyScalar(Math.cos(angle)).addScaledVector(car.left, Math.sin(angle))
    ray.origin = car.pos
    ray.dir = this.dir
    return car.world.castRay(ray, 12 + .3 * car.speed, true, R.QueryFilterFlags.ONLY_DYNAMIC, 0xffff0002, undefined, car.body)?.timeOfImpact ?? Infinity
  }
  private pitting = false
  private leaving = false
  private needsService() {
    const { tires, damage } = this.car
    if (damage.severe || (damage.full && damage.flats)) return true
    for (let i = 0; i < 4; i++) if (tires.remaining[i] < pitThreshold) return true
    return false
  }

  private drivePit(finished: boolean) {
    const { car, line } = this
    const { pit, track, speed, t } = car
    const s = track.pitDistance(t)
    if (!this.pitting) {
      if (finished || s < -strategyDistance || s > -latestApproach || !this.needsService()) return false
      this.pitting = true
    }
    if (s > track.pitLength || s < -strategyDistance - 5) {
      this.pitting = this.leaving = false
      return false
    }
    this.stuck = 0
    this.strategy.mode = 'Pit'
    if (pit.ready) pit.start(line.weather.intensity ? Compound.Rain : Compound.Medium, car.damage.severe ? Repair.Full : Repair.None)
    if (pit.remaining) {
      this.leaving = true
      this.pi.sum = 0
      car.control(0, 0, 1)
      return true
    }
    const distance = 5 + .38 * speed
    const look = t + distance / track.length
    track.offset(look, line.pitOffset(look), this.target).sub(car.pos).normalize()
    const steer = pursuit(car.left.dot(this.target), distance) / steeringLimit(speed)
    const normal = line.speeds[line.index(t + speed * reactionSeconds / track.length)] * this.traits.skill
    const approach = Math.sqrt(entrySpeed ** 2 + 2 * approachBraking * Math.max(0, -s - 50))
    let target = Math.min(normal, s < 0 ? approach : pitLimit - 1)
    if (!this.leaving) {
      let gap = track.boxDistance - s
      for (const rival of line.traffic) {
        if (rival === car || !rival.pit.limited) continue
        const ahead = track.pitDistance(rival.t) - s
        if (ahead > 0) gap = Math.min(gap, ahead - queueSpacing)
      }
      target = Math.min(target, Math.sqrt(2 * stopBraking * Math.max(0, gap - 1)))
    }
    const pedal = this.pi.update(target - speed)
    car.control(steer, Math.max(0, pedal), target === 0 ? 1 : Math.max(0, -pedal))
    return true
  }

  tick(gap = 0, rubber = false, finished = false) {
    const { car, line, traits } = this, v = car.speed, t = car.t
    this.clock += dt
    if (this.drivePit(finished)) return
    if (this.lastT - t > .5) this.mistake = this.random() < traits.errorChance ? this.random() : -1
    const delta = t - this.lastT
    const advance = (delta - Math.round(delta)) * line.track.length
    // A placement or a return from pit control starts a fresh measurement.
    if (Math.abs(advance) > progressThreshold) this.progress = this.stuck = 0
    else this.progress += advance
    this.lastT = t
    this.stuck += dt
    if (this.progress >= progressThreshold) this.progress = this.stuck = 0
    if (this.stuck > 6) { car.place(); this.progress = this.stuck = 0 }
    const obstacleGap = this.avoidStopped()
    const distance = 6 + .45 * v, look = t + distance / line.track.length
    const center = this.sense(0), left = this.sense(.262), right = this.sense(-.262)
    const free = Math.max(left, right), side = left === right ? (line.track.lateralOffset(car.pos, t) > 0 ? -1 : 1) : left > right ? 1 : -1
    const strategy = this.strategy
    strategy.observe(this.obstacle)
    strategy.decide(this.clock, left, right, traits.aggression,
      !!this.obstacle || this.stuck > 2 || car.surface.includes(Surface.Gravel))
    const pass = strategy.offset
    // Hold parallel lanes while side by side. Yield to a car already ahead
    // before the two trajectories converge at turn-in.
    let desired = pass, follow = Infinity
    let laneMin = -Infinity, laneMax = Infinity
    for (const { car: rival, gap, lateral } of strategy.neighbors) {
      if (gap < -5 || gap > 12 + v * .55) continue
      if (gap < 5 && Math.abs(lateral) < 7) {
        desired = (lateral > 0 ? -1 : 1) * 2.4
        // At turn-in neither car may cross the other car's lane.
        if (line.corners[line.index(t)] >= 0) {
          const otherLane = line.track.lateralOffset(rival.pos, rival.t)
          if (lateral > 0) laneMax = Math.min(laneMax, otherLane - 2.5)
          else laneMin = Math.max(laneMin, otherLane + 2.5)
        }
        if (gap > 0) follow = Math.min(follow, Math.max(6, rival.speed - 3))
      } else if (gap >= 5 && !pass && Math.abs(line.track.lateralOffset(rival.pos, rival.t)) < line.track.width(rival.t) / 2) {
        follow = Math.min(follow, Math.max(4, rival.speed + (gap - 8 - v * followSeconds) * 1.5))
      }
    }
    if (!desired && isFinite(center) && free > center && !isFinite(follow)) desired = side * 3.2
    this.avoidance += (desired - this.avoidance) * dt * (desired ? 5 : 1.2)
    const noise = .35 * Math.sin(this.clock * .68 + this.id * 4)
    const margin = line.track.width(look) / 2 - 1.4
    const gravel = car.surface.includes(Surface.Gravel)
    const bypass = obstacleGap < bypassStart
    const lookIndex = line.index(look)
    const puddle = line.weather.depth[lookIndex]
    const planned = line.offsets[lookIndex] + this.avoidance * (1 - puddle) + noise
    const lane = laneMin <= laneMax ? clamp(planned, laneMin, laneMax) : line.track.lateralOffset(car.pos, t)
    const offset = clamp(bypass ? this.lane : gravel ? 0 : lane, -margin, margin)
    line.track.offset(look, offset, this.target).sub(car.pos).normalize()
    const steer = pursuit(car.left.dot(this.target), distance) / steeringLimit(v)
    strategy.learn(line.index(t), this.avoidance)
    const late = Math.abs(t - this.mistake) < .006 ? 10 : 0
    const index = line.index(t + (v * reactionSeconds / traits.brakeSkill - late) / line.track.length)
    const scale = strategy.brakeScale.get(line.corners[index]) ?? 1
    const skill = traits.skill + .006 * Math.sin(this.clock * .063 + this.id)
      + (rubber ? clamp(gap / 100) * .02 : 0)
    let speed = finished ? 12 : line.speeds[index] * skill * scale
    if (line.weather.intensity) speed *= traits.wetSkill * (1 + .12 * (line.weather.water - line.weather.wetness[index]))
    if (strategy.mode === 'Defend' || strategy.mode === 'Overtake') speed *= .98
    if (!bypass && (center < 3 || isFinite(center) && free <= center)) speed = Math.min(speed, v - 5 + traits.aggression)
    if (car.tires.compound === Compound.Hard) speed *= hardPace
    if (car.damage.severe) speed *= .72
    if (this.obstacle) {
      const brakingRoom = Math.max(0, obstacleGap - brakingBuffer - v * reactionSeconds)
      follow = Math.min(follow, Math.sqrt(bypassSpeed ** 2 + 2 * obstacleBrake * brakingRoom))
    }
    speed = Math.min(speed, follow)
    if (gravel) speed = Math.min(speed, gravelSpeed)
    const pedal = this.pi.update(speed - v)
    if (this.stuck > 2 && this.stuck < 3.5) car.control(-steer, 0, 1, false, 1, true)
    else car.control(steer, Math.max(0, pedal) * traits.throttleSkill, Math.max(0, -pedal))
  }
}
