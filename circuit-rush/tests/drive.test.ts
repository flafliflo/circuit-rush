import { it, expect } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { Scene } from 'three'
import { Track } from '../src/world/Track'
import { buildTrack } from '../src/world/TrackBuilder'
import { Vehicle } from '../src/vehicle/Vehicle'
import { BotDriver } from '../src/ai/BotDriver'
import { RacingLine } from '../src/ai/RacingLine'
import { RaceManager } from '../src/race/RaceManager'
it('fährt mit Rapier drei Runden', async () => {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 }), tr = new Track(), line = new RacingLine(tr)
  buildTrack(new Scene(), world, tr)
  const bots = Array.from({ length: 5 }, (_, i) => new BotDriver(new Vehicle(world, tr, 1, i), line, i + 1))
  for (const bot of bots) bot.traits.errorChance = 0
  const race = new RaceManager(3, bots.map(b => b.car.t), tr.length)
  for (let i = 0; i < 60 * 260; i++) {
    for (const b of bots) b.tick(0, false, isFinite(race.drivers[b.id - 1].finish))
    world.step()
    race.time += 1 / 60
    for (const b of bots) {
      const c = b.car; c.sync()
      race.sample(b.id - 1, c.t, 1, 1 / 60)
    }
    if (race.drivers.every(r => r.laps === 3)) break
  }
  console.log('Zielzeiten', race.drivers.map(r => r.finish.toFixed(2)), 'Resets', bots.map(b => b.car.resets - 1))
  expect(bots.map(bot => bot.car.resets - 1)).toEqual([0, 0, 0, 0, 0])
  expect(Math.max(...race.drivers.map(driver => driver.finish))).toBeLessThan(185)
  world.free()
  expect(race.drivers.map(r => r.laps)).toEqual([3, 3, 3, 3, 3])
}, 60000)
