export enum Compound { Soft, Medium, Hard, Rain }
export enum WearMode { Off, Normal, Fast }
export const compounds = [
  { name: 'Weich', grip: 1.08, wear: .0012, min: 85, max: 115 },
  { name: 'Mittel', grip: 1, wear: .0007, min: 95, max: 125 },
  { name: 'Hart', grip: .94, wear: .0004, min: 110, max: 140 },
  { name: 'Regen', grip: .85, wear: .002, min: 60, max: 90 }
]
const ambient = 25, cold = 40
const warmupSeconds = 16, rollingSpeed = 22, maxColdLoss = .08
const rates = [0, 1, 3]

export function wearGrip(remaining: number) {
  return remaining > .3 ? 1 - .08 * (1 - remaining) / .7 : .92 - .6 * (.3 - remaining)
}
export function temperatureGrip(type: Compound, temperature: number) {
  const { min, max } = compounds[type]
  const distance = Math.max(min - temperature, temperature - max, 0)
  return 1 - Math.min(temperature < min ? maxColdLoss : .25, .002 * distance ** 2)
}

export class Tires {
  compound = Compound.Medium
  mode = WearMode.Normal
  readonly temperature = new Float64Array(4).fill(cold)
  readonly remaining = new Float64Array(4).fill(1)

  fit(type: Compound) {
    this.compound = type
    this.temperature.fill(cold)
    this.remaining.fill(1)
  }
  grip(i: number) {
    return compounds[this.compound].grip * temperatureGrip(this.compound, this.temperature[i]) * wearGrip(this.remaining[i])
  }
  step(i: number, slip: number, speed: number, dt: number, rolling = true) {
    const compound = compounds[this.compound]
    const t = this.temperature[i]
    // Rolling flex heats the carcass even when Rapier reports near-zero wheel slip.
    const load = rolling ? Math.min(1, speed / rollingSpeed) : 0
    const operating = (compound.min + compound.max) / 2
    const equilibrium = ambient + load * (operating - ambient)
    const scrub = .16 * slip * speed
    const next = this.temperature[i] = t + ((equilibrium - t) / warmupSeconds + scrub) * dt
    if (rolling && speed > .1) {
      const wear = compound.wear * rates[this.mode] * (1 + .03 * Math.max(0, next - compound.max))
      this.remaining[i] = Math.max(0, this.remaining[i] - wear * dt)
    }
  }
}
