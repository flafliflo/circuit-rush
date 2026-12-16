import { WeatherKind, weatherNames } from '../src/world/Weather'
import { PlayerController } from '../src/player/PlayerController'
import { CameraRig } from '../src/camera/CameraRig'
import type { Input } from '../src/core/Input'
import { tracks } from '../src/tracks'
import { it, expect } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { Scene } from 'three'
import { Track } from '../src/world/Track'
import { buildTrack } from '../src/world/TrackBuilder'
import { Crashes } from '../src/vehicle/Crashes'
import { compounds } from '../src/vehicle/Tires'
import { Vehicle } from '../src/vehicle/Vehicle'
import { BotDriver } from '../src/ai/BotDriver'
import { RacingLine } from '../src/ai/RacingLine'
import { RaceManager } from '../src/race/RaceManager'
// Three laps, mean of slots 0 and 1 on the pre-weather five-car grid.
const dryBaseline = new Map(tracks.map((track, i) =>
  [track.id, [58.606, 110.397, 105.992, 85.947, 93.528, 104.583, 64.111][i]]))

export function driveTests(indices: number[]) {
  it.each(indices.map(i => tracks[i]))('$name fährt ohne Reset', async definition => {
    const dry = await drive(definition, WeatherKind.Dry)
    expect(Math.abs(dry / dryBaseline.get(definition.id)! - 1)).toBeLessThanOrEqual(.05)
    const rain = await drive(definition, WeatherKind.Rain)
    const snow = await drive(definition, WeatherKind.Snow)
    expect(rain).toBeGreaterThan(dry)
    expect(snow).toBeGreaterThan(rain)
    if (import.meta.env.VITE_ALL_WEATHER) {
      for (const kind of [WeatherKind.Storm, WeatherKind.Fog, WeatherKind.Night]) await drive(definition, kind)
    }
  }, 240000)
}

async function drive(definition: typeof tracks[number], kind: WeatherKind) {
  const laps = 3
  const count = kind === WeatherKind.Dry ? 5 : 2
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 }), tr = new Track(definition), line = new RacingLine(tr, kind, 42)
  const scene = new Scene()
  buildTrack(scene, world, tr)
  const bots = Array.from({ length: count }, (_, i) => new BotDriver(new Vehicle(world, tr, 1, i), line, i + 1))
  if (definition.id === 'coast' && count === 5) {
    const player = new PlayerController(bots[4].car, new CameraRig(), { pressed: () => true } as unknown as Input)
    world.step()
    player.tick()
    expect(player.seated).toBe(true)
  }
  for (const bot of bots) {
    bot.traits.errorChance = 0
    for (let wheel = 0; wheel < 4; wheel++) expect(bot.car.controller.wheelMaxSuspensionForce(wheel)).toBe(15000)
  }
  const crashes = new Crashes(world, scene, bots.map(bot => bot.car))
  try {
    const race = new RaceManager(laps, bots.map(b => b.car.t), tr.length, definition.startT)
    for (let i = 0; i < 60 * 600; i++) {
      if (i % 600 === 0) await new Promise(resolve => setTimeout(resolve, 0))
      line.weather.step(1 / 60)
      for (const b of bots) b.tick(0, false, isFinite(race.drivers[b.id - 1].finish))
      crashes.step()
      race.time += 1 / 60
      for (const b of bots) {
        const c = b.car; c.sync()
        const driver = race.drivers[b.id - 1]
        const previous = driver.laps
        race.sample(b.id - 1, c.t, 1, 1 / 60)
        if (driver.laps > previous) {
          const { min, max } = compounds[c.tires.compound]
          for (const temperature of c.tires.temperature) {
            expect(temperature).toBeGreaterThanOrEqual(min)
            expect(temperature).toBeLessThanOrEqual(max)
          }
        }
      }
      if (race.drivers.every(r => r.laps === laps)) break
    }
    // Compare the same two grid positions in all conditions. Keep the five-car
    // dry regression, including all three slick compounds and the original deadline.
    const mean = (race.drivers[0].finish + race.drivers[1].finish) / (2 * laps)
    console.log(definition.id, weatherNames[kind], mean.toFixed(2),
      'Runden', race.drivers.map(r => r.times.map(t => t.toFixed(2))),
      'Zielzeiten', race.drivers.map(r => r.finish.toFixed(2)), 'Resets', bots.map(b => b.car.resets - 1))
    expect(bots.map(bot => bot.car.resets - 1)).toEqual(Array(count).fill(0))
    expect(Math.max(...race.drivers.map(driver => driver.finish))).toBeLessThan(definition.id === 'alpenring' && !kind ? 185 : 600)
    expect(race.drivers.map(r => r.laps)).toEqual(Array(count).fill(laps))
    return mean
  } finally {
    crashes.dispose()
    world.free()
  }
}
