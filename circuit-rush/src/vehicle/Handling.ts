import { clamp } from '../world/Track'
import { config, steeringLimit } from './VehicleConfig'

export function rampSteering(current: number, input: number, seconds: number) {
  const rate = !input ? config.centerRate : current * input < 0 ? config.switchRate : config.steerRate
  return current + clamp(input - current, -rate * seconds, rate * seconds)
}

export function counterSteer(beta: number, speed: number, pad: boolean, level: number) {
  if (speed < config.assistSpeed) return 0
  return -beta * (pad ? config.padGain : config.keyboardGain) * config.assist[level]
}

export function targetYaw(input: number, speed: number) {
  // Bicycle model capped by the available lateral acceleration.
  const geometric = speed * Math.tan(steeringLimit(speed)) / config.base
  return input * Math.min(geometric, .9 * config.yawGrip * 9.81 / Math.max(speed, 1))
}

export function sideStiffness(angle: number) {
  // Normalize the Magic Formula by its slope at zero. Keep a gentle
  // plateau at large angles for keyboard recovery and low-speed turns.
  const x = config.curveB * Math.abs(angle)
  if (x < 1e-5) return config.side
  const force = Math.sin(config.curveC * Math.atan(x - config.curveE * (x - Math.atan(x))))
  return config.side * Math.max(.65, force / (x * config.curveC))
}

export function longitudinalShare(sideImpulse: number, capacity: number) {
  if (capacity <= 0) return 0
  return Math.sqrt(Math.max(0, 1 - (sideImpulse / capacity) ** 2))
}

export function smootherstep(progress: number) {
  return progress ** 3 * (progress * (6 * progress - 15) + 10)
}
