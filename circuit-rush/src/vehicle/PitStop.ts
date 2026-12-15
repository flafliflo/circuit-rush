import { dt } from '../core/Time'
import type { Vehicle } from './Vehicle'
import { Compound } from './Tires'

export enum Repair { None, Aero, Full }
export const pitLimit = 80 / 3.6
const limiterDeceleration = 11
const tireSeconds = 2.5, aeroSeconds = 3, maxService = 15

export function serviceTime(repair: Repair, points: number) {
  const aero = repair === Repair.None ? 0 : aeroSeconds
  const mechanical = repair === Repair.Full ? .1 * points : 0
  return Math.min(maxService, tireSeconds + aero + mechanical)
}

export class PitStop {
  limited = false
  serviced = false
  remaining = 0
  duration = 0
  private compound = Compound.Medium
  private repair = Repair.None

  constructor(private car: Vehicle) {}

  get ready() {
    const { track, t, speed, pos } = this.car
    return this.limited && !this.serviced && !this.remaining && speed < 1
      && Math.abs(track.pitDistance(t) - track.boxDistance) <= 4
      && Math.abs(track.lateralOffset(pos, t) - track.pitCenter(t)) <= 2
  }

  updateLimit() {
    const { track, t, pos, velocity, body } = this.car
    const s = track.pitDistance(t)
    this.limited = s >= 0 && s <= track.pitLength
      && track.lateralOffset(pos, t) * track.pitSide > track.width(t) / 2
    if (!this.limited) this.serviced = false
    const approach = s >= -14 && s < 0 && track.lateralOffset(pos, t) * track.pitSide > track.width(t) / 2
    if ((this.limited || approach) && velocity.lengthSq() > pitLimit ** 2) {
      velocity.setLength(Math.max(pitLimit, velocity.length() - limiterDeceleration * dt))
      body.setLinvel(velocity, true)
    }
  }

  start(compound: Compound, repair: Repair) {
    if (!this.ready) return
    this.compound = compound
    this.repair = repair
    this.duration = this.remaining = serviceTime(repair, this.car.damage.points)
  }

  advance(dt: number) {
    if (!this.remaining) return
    this.remaining -= dt
    if (this.remaining > 1e-8) return
    this.remaining = 0
    const { tires, damage, model } = this.car
    tires.fit(this.compound)
    damage.flats = 0
    for (const wheel of model.wheels) wheel.scale.setScalar(1)
    if (this.repair !== Repair.None) {
      const full = this.repair === Repair.Full
      damage.repair(full)
      model.bodywork.restore(damage)
      if (full) for (const wheel of model.wheels) wheel.visible = true
    }
    this.serviced = true
  }
}
