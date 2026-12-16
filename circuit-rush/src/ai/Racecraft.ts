import { clamp, inside, Surface } from '../world/Track'
import type { Vehicle } from '../vehicle/Vehicle'
import type { RacingLine } from './RacingLine'
import { config } from '../vehicle/VehicleConfig'
import { Vector3 } from 'three'

type Mode = 'Normal' | 'Follow' | 'Overtake' | 'Defend' | 'Recover' | 'Pit'
type Neighbor = { car: Vehicle, gap: number, lateral: number, closing: number }

export class Racecraft {
  mode: Mode = 'Normal'
  neighbors: Neighbor[] = []
  private dir = new Vector3()
  private nextDecision = 0
  private cooldown = 0
  offset = 0
  private rival?: Vehicle
  private defendUntil = 0
  readonly brakeScale = new Map<number, number>()
  private corner = -1
  private wide = false
  private minimum = Infinity

  constructor(private car: Vehicle, private line: RacingLine) {}

  observe(obstacle: Vehicle | null) {
    const { car, line, neighbors } = this
    let count = 0
    for (const other of line.traffic) {
      if (other === car || other === obstacle) continue
      const delta = other.t - car.t
      const gap = (delta - Math.round(delta)) * line.track.length
      if (Math.abs(gap) > 40 || other.pos.distanceToSquared(car.pos) > 1600) continue
      const n = neighbors[count++] ??= { car: other, gap, lateral: 0, closing: 0 }
      n.car = other
      n.gap = gap
      n.lateral = this.dir.copy(other.pos).sub(car.pos).dot(car.left)
      n.closing = car.speed - other.speed
    }
    neighbors.length = count
  }

  decide(clock: number, left: number, right: number, aggression: number, recovering: boolean) {
    if (clock < this.nextDecision && !recovering) return
    this.nextDecision = clock + .1
    const { car, line, neighbors } = this
    const index = line.index(car.t)
    let front: Neighbor | undefined, threat = false, overlap = false
    for (const n of neighbors) {
      if (Math.abs(n.gap) < 5) overlap = true
      if (n.gap > 0 && (!front || n.gap < front.gap)) front = n
      if (n.gap < -5 && n.gap > -20 && n.closing < -2 && Math.abs(n.lateral) > 1) threat = true
    }
    if (this.mode === 'Overtake') {
      const target = neighbors.find(n => n.car === this.rival)
      const blocked = neighbors.some(n => n !== target && Math.abs(n.gap) < 12 && n.lateral * this.offset > 0)
      if (target && target.gap > -5 && target.gap < 30 && !blocked && !recovering &&
        (overlap || line.corners[index] < 0)) return
      this.cooldown = clock + 3
    }
    if (this.mode === 'Defend' && clock < this.defendUntil && !overlap && !recovering) return
    this.offset = 0
    this.rival = undefined
    if (recovering) { this.mode = 'Recover'; return }
    const following = front && front.gap < (this.mode === 'Follow' ? 36 : 30)
    this.mode = following ? 'Follow' : 'Normal'
    if (overlap || clock < this.cooldown || line.corners[index] >= 0) return
    const ahead = line.index(car.t + 80 / line.track.length)
    const turn = line.turns[ahead]
    if (threat && !following && aggression > .6 && line.corners[ahead] >= 0 &&
      line.corners[line.index(car.t + 50 / line.track.length)] < 0) {
      this.mode = 'Defend'
      this.offset = turn * 2
      this.defendUntil = clock + 40 / Math.max(car.speed, 10)
      this.cooldown = this.defendUntil + 3
      return
    }
    if (!front || front.gap > config.passDistance || car.speed < 15) return
    const bonus = line.track.definition.overtaking.some(zone => inside(car.t, zone)) ? 1 : 0
    if (front.closing + aggression + bonus < 6 || line.speeds[index] < config.top * .68) return
    const offset = line.track.lateralOffset(front.car.pos, front.car.t)
    const margin = line.track.width(front.car.t) / 2 - 1.3
    for (const side of [turn || 1, -(turn || 1)]) {
      const lane = offset + side * config.passOffset
      if (Math.abs(lane) > margin || isFinite(side > 0 ? left : right)) continue
      if (neighbors.some(n => n !== front && n.lateral * side > 0 && n.gap > -6 && n.gap < front.gap + 5)) continue
      this.mode = 'Overtake'
      this.rival = front.car
      this.offset = lane - line.offsets[line.index(front.car.t)]
      return
    }
  }

  learn(index: number, avoidance: number) {
    const { car, line } = this
    const apex = line.corners[index]
    if (apex !== this.corner) {
      if (this.corner >= 0) {
        const factor = this.wide ? .97 : this.minimum < .92 * line.speeds[this.corner] ? 1.01 : 1
        this.brakeScale.set(this.corner, clamp((this.brakeScale.get(this.corner) ?? 1) * factor, .85, 1.05))
      }
      this.corner = apex
      this.minimum = Infinity
      this.wide = false
    }
    if (apex < 0) return
    this.minimum = Math.min(this.minimum, car.speed)
    this.wide ||= car.surface.includes(Surface.Grass) || car.surface.includes(Surface.Gravel)
      || Math.abs(line.track.lateralOffset(car.pos, car.t) - line.offsets[index] - avoidance) > 2
  }
}
