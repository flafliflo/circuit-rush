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
  const excess = Math.max(0, Math.abs(angle) - config.peak)
  return config.side * clamp(1 - .35 * excess / config.fall, .65, 1)
}

export function smootherstep(progress: number) {
  return progress ** 3 * (progress * (6 * progress - 15) + 10)
}
