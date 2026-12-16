import { clamp, Surface } from './Track'
import type { RacingLine } from '../ai/RacingLine'

export enum WeatherKind { Dry, Rain, Storm, Snow, Fog, Night, Random }
export const weatherNames = ['Trocken', 'Regen', 'Starkregen', 'Schnee', 'Nebel', 'Nacht', 'Zufall']

// Independent streams for weather, drivers and visual effects.
export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Indexed by Surface, including the raised curb and paved runoff.
const dry = [1, .45, .55, 1, .6, 1]
const damp = [.88, .38, .55, .75, .48, .88]
const wet = [.75, .30, .50, .55, .35, .75]
const snow = [.45, .35, .40, .40, .30, .45]

export function surfaceGrip(surface: Surface, water: number, frozen: boolean) {
  if (frozen) return snow[surface]
  if (water <= .3) return dry[surface] + (damp[surface] - dry[surface]) * water / .3
  return damp[surface] + (wet[surface] - damp[surface]) * (water - .3) / .7
}

export function aquaplaning(speed: number, tread: boolean, depth: number) {
  const x = clamp((speed * 3.6 - (tread ? 105 : 80)) / 15, 0, 1)
  return 1 - .7 * depth * x * x * (3 - 2 * x)
}

export class Weather {
  readonly kind: WeatherKind
  readonly intensity: number
  get night() { return this.kind === WeatherKind.Night }
  readonly frozen: boolean
  readonly temperature: number
  readonly water: number
  readonly wetness: Float32Array
  readonly depth: Float32Array
  readonly center: Float32Array
  private elapsed = 0

  constructor(readonly line: RacingLine, choice: WeatherKind, readonly seed: number) {
    const random = randomStream(seed)
    const kind = this.kind = choice === WeatherKind.Random ? Math.floor(random() * WeatherKind.Random) : choice
    this.frozen = kind === WeatherKind.Snow
    this.intensity = kind === WeatherKind.Storm ? 1 : kind === WeatherKind.Rain ? .5 : this.frozen ? .8 : 0
    this.water = this.frozen ? 0 : kind === WeatherKind.Rain ? .7 : this.intensity
    this.temperature = [25, 15, 11, -3, 12, 16][kind]
    const { n, track, speeds } = line
    this.wetness = new Float32Array(n).fill(this.water)
    this.center = new Float32Array(n)
    this.depth = new Float32Array(n)
    if (!this.water) return

    // Reserve the whole patch plus a buffer before each dry-profile braking zone.
    const radius = Math.ceil(4 * n / track.length)
    const buffer = Math.ceil(40 * n / track.length)
    for (let k = 0; k < n; k += 80) {
      const start = k + Math.floor(random() * 60)
      let clear = true
      for (let j = start; j <= start + 2 * radius + buffer; j++) {
        if (speeds[(j + 1) % n] < speeds[j % n] - .001) clear = false
      }
      if (!clear) continue
      const side = line.offsets[start] > 0 ? -1 : 1
      const center = side * (track.width(start / n) / 2 - 1.8)
      const depth = this.intensity * (.6 + .4 * random())
      for (let j = 0; j <= 2 * radius; j++) {
        const i = (start + j) % n
        if (Math.abs(line.offsets[i] - center) < 3) continue
        this.center[i] = center
        this.depth[i] = depth * (1 - ((j - radius) / radius) ** 2)
      }
    }
  }

  sample(i: number, lateral: number) {
    return Math.abs(lateral - this.line.offsets[i]) <= 1.5 ? this.wetness[i] : this.water
  }

  puddle(i: number, lateral: number) {
    return this.depth[i] * Math.max(0, 1 - ((lateral - this.center[i]) / 1.4) ** 2)
  }

  // Called once per fixed step. Only new segment crossings displace water.
  step(dt: number) {
    if (!this.water) return
    const { line, wetness } = this
    this.elapsed += dt
    if (this.elapsed >= 1) {
      this.elapsed -= 1
      for (let i = 0; i < line.n; i++) wetness[i] = Math.min(this.water, wetness[i] + this.intensity * .02)
    }
    for (const car of line.traffic) {
      const i = line.index(car.t)
      const previous = car.lastSegment
      car.lastSegment = i
      const steps = (i - previous + line.n) % line.n
      if (previous < 0 || !steps || steps > 5 || !car.grounded) continue
      const lateral = line.track.lateralOffset(car.pos, car.t)
      for (let j = 1; j <= steps; j++) {
        const index = (previous + j) % line.n
        if (Math.abs(lateral - line.offsets[index]) <= 1.5)
          wetness[index] = Math.max(0, wetness[index] - .004)
      }
    }
  }
}
