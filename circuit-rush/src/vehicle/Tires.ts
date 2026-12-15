export enum Compound { Soft, Medium, Hard, Rain }
export enum WearMode { Off, Normal, Fast }
export const compounds = [
  { name: 'Weich', grip: 1.08, wear: .0012, min: 85, max: 115 },
  { name: 'Mittel', grip: 1, wear: .0007, min: 95, max: 125 },
  { name: 'Hart', grip: .94, wear: .0004, min: 110, max: 140 },
  { name: 'Regen', grip: .85, wear: .002, min: 60, max: 90 }
]
const ambient = 25, cold = 40
const rates = [0, 1, 3]

export function wearGrip(remaining: number) {
  return remaining > .3 ? 1 - .08 * (1 - remaining) / .7 : .92 - .6 * (.3 - remaining)
}
export function temperatureGrip(type: Compound, temperature: number) {
  const { min, max } = compounds[type]
  const distance = Math.max(min - temperature, temperature - max, 0)
  return Math.max(.75, 1 - .004 * distance ** 2)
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
    const heat = .8 * slip * speed
    const cooling = .05 * (t - ambient) * (1 + .02 * speed)
    const next = this.temperature[i] = t + (heat - cooling) * dt
    if (rolling && speed > .1) {
      const wear = compound.wear * rates[this.mode] * (1 + .03 * Math.max(0, next - compound.max))
      this.remaining[i] = Math.max(0, this.remaining[i] - wear * dt)
    }
  }
}
