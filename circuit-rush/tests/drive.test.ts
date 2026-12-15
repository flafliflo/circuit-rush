import { tracks } from '../src/tracks'
import { it, expect } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { Scene } from 'three'
import { Track } from '../src/world/Track'
import { buildTrack } from '../src/world/TrackBuilder'
import { Crashes } from '../src/vehicle/Crashes'
import { Vehicle } from '../src/vehicle/Vehicle'
import { BotDriver } from '../src/ai/BotDriver'
import { RacingLine } from '../src/ai/RacingLine'
import { RaceManager } from '../src/race/RaceManager'
it.each(tracks)('$name fährt ohne Reset', async definition => {
  const laps = definition.id === 'alpenring' ? 3 : 1
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 }), tr = new Track(definition), line = new RacingLine(tr)
  const scene = new Scene()
  buildTrack(scene, world, tr)
  const bots = Array.from({ length: 5 }, (_, i) => new BotDriver(new Vehicle(world, tr, 1, i), line, i + 1))
  for (const bot of bots) bot.traits.errorChance = 0
  const crashes = new Crashes(world, scene, bots.map(bot => bot.car))
  const race = new RaceManager(laps, bots.map(b => b.car.t), tr.length, definition.startT)
  for (let i = 0; i < 60 * 260; i++) {
    for (const b of bots) b.tick(0, false, isFinite(race.drivers[b.id - 1].finish))
    crashes.step()
    race.time += 1 / 60
    for (const b of bots) {
      const c = b.car; c.sync()
      race.sample(b.id - 1, c.t, 1, 1 / 60)
    }
    if (race.drivers.every(r => r.laps === laps)) break
  }
  console.log(definition.id, 'Runden', race.drivers.map(r => r.times.map(t => t.toFixed(2))), 'Zielzeiten', race.drivers.map(r => r.finish.toFixed(2)), 'Resets', bots.map(b => b.car.resets - 1))
  crashes.dispose()
  world.free()
  expect(bots.map(bot => bot.car.resets - 1)).toEqual([0, 0, 0, 0, 0])
  expect(Math.max(...race.drivers.map(driver => driver.finish))).toBeLessThan(laps === 3 ? 185 : 260)
  expect(race.drivers.map(r => r.laps)).toEqual(Array(5).fill(laps))
}, 60000)
