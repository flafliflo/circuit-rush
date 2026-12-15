import { dt } from '../core/Time'

export enum DamageMode { Off, Visual, Full }
export enum Zone { Front, Rear, Left, Right }
export const limits = { mirror: 25, bumper: 50, spoiler: 60, hood: 70, wheel: 90 }
const cooldownTicks = Math.ceil(.25 / dt)
const safeSpeed = 2.5, pointsPerMS = 4, punctureChance = .002
const toePerPoint = .02, maxToe = .06

export function damagePoints(deltaV: number) {
  return Math.max(0, deltaV - safeSpeed) * pointsPerMS
}

// Outward contact normal in chassis space. +X is the driver's left.
export function hitZone(x: number, z: number) {
  if (Math.abs(z) > Math.abs(x)) return z > 0 ? Zone.Front : Zone.Rear
  return x > 0 ? Zone.Left : Zone.Right
}

export function wheelSide(index: number) {
  return index % 2 ? Zone.Left : Zone.Right
}

export class Damage {
  readonly zones = new Float64Array(4)
  private strongest = new Float64Array(4)
  private cooldown = new Uint8Array(4)
  flats = 0
  lost = 0
  toe = 0
  constructor(readonly mode = DamageMode.Full) {}

  get full() { return this.mode === DamageMode.Full }
  get power() { return this.full ? 1 - .005 * this.zones[Zone.Front] : 1 }
  get spoilerGone() { return this.full && this.zones[Zone.Rear] >= limits.spoiler }
  get severe() {
    if (this.full) for (let i = 0; i < 4; i++) if (this.zones[i] >= 60) return true
    return false
  }

  get points() { return this.zones[0] + this.zones[1] + this.zones[2] + this.zones[3] }

  repair(full: boolean) {
    this.zones.fill(0, 0, full ? 4 : 2)
    this.cooldown.fill(0, 0, full ? 4 : 2)
    if (full) this.toe = this.lost = 0
  }

  tick() {
    for (let i = 0; i < 4; i++) if (this.cooldown[i]) this.cooldown[i]--
  }

  hit(zone: Zone, deltaV: number, x: number, z: number, random = Math.random) {
    if (this.mode === DamageMode.Off) return 0
    const raw = damagePoints(deltaV)
    // Keep low-speed deformation, reserve the upper half for major front impacts.
    const frontKnee = limits.bumper
    const severity = zone === Zone.Front && raw > frontKnee ? frontKnee + (raw - frontKnee) / 4 : raw
    const peak = Math.min(100, severity)
    const points = peak - (this.cooldown[zone] ? this.strongest[zone] : 0)
    if (points <= 0) return 0
    if (!this.cooldown[zone]) this.cooldown[zone] = cooldownTicks
    this.strongest[zone] = peak
    const previous = this.zones[zone]
    const total = this.zones[zone] = Math.min(100, previous + points)
    const side = zone === Zone.Left || zone === Zone.Right
    const left = side ? zone === Zone.Left : x > 0
    const rear = side ? z < 0 : zone === Zone.Rear
    const wheel = Number(left) + (rear ? 2 : 0)
    if (side) {
      if (previous <= limits.wheel && total > limits.wheel) this.lost |= 1 << wheel
      if (this.full) {
        const change = (total - previous) * toePerPoint * (left ? 1 : -1)
        this.toe = Math.max(-maxToe, Math.min(maxToe, this.toe + change))
      }
    }
    if (random() < punctureChance * points) this.flats |= 1 << wheel
    return points
  }
}
