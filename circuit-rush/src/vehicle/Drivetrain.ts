import { config } from './VehicleConfig'

export class Drivetrain {
  gear = 1
  rpm = 1000
  force = 0
  brake = 0
  hold = 0
  shift = 0

  update(velocity: number, gas: number, brake: number, seconds: number, allowReverse: boolean, speed = Math.abs(velocity)) {
    const waiting = allowReverse && !gas && brake > .15 && speed <= config.reverseThreshold
    this.hold = waiting ? this.hold + seconds : 0
    if (this.hold + 1e-9 >= config.reverseDelay) this.gear = -1
    if (this.gear < 0 && (!allowReverse || (velocity >= -config.reverseThreshold && (gas || !brake)))) {
      this.gear = 1
    }
    const back = this.gear < 0
    const shaft = Math.abs(velocity) * 60 * config.final / (2 * Math.PI * config.radius)
    this.shift = Math.max(0, this.shift - seconds)
    if (!back && !this.shift) {
      const previous = this.gear
      const fraction = shaft * config.ratios[previous - 1] / config.redline
      if (fraction > config.upshift && previous < config.ratios.length) this.gear++
      else if (fraction < config.downshift && previous > 1) this.gear--
      if (previous !== this.gear) this.shift = config.shiftTime
    }
    const ratio = config.ratios[back ? 0 : this.gear - 1]
    this.rpm = Math.max(1000, Math.min(config.redline, shaft * ratio))
    const sample = (this.rpm - 1000) * 8 / (config.redline - 1000)
    const index = Math.min(7, Math.floor(sample))
    const torque = config.torque[index] + (config.torque[index + 1] - config.torque[index]) * (sample - index)
    const pedal = back ? -brake * config.reversePower : gas
    this.force = this.rpm >= config.redline ? 0 : torque * ratio * config.final / config.radius
      * pedal * (this.shift ? config.shiftPower : 1)
    // Rapier expects a braking impulse, unlike the engine force.
    this.brake = (back ? gas : brake) * config.brake * seconds
  }
}
