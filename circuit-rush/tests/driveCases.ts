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
export function driveTests(indices: number[]) {
  it.each(indices.map(i => tracks[i]))('$name fährt ohne Reset', async definition => {
    const laps = definition.id === 'alpenring' ? 3 : definition.id === 'coast' ? 2 : 1
    await R.init()
    const world = new R.World({ x: 0, y: -9.81, z: 0 }), tr = new Track(definition), line = new RacingLine(tr)
    const scene = new Scene()
    buildTrack(scene, world, tr)
    const bots = Array.from({ length: 5 }, (_, i) => new BotDriver(new Vehicle(world, tr, 1, i), line, i + 1))
    if (definition.id === 'coast') {
      const player = new PlayerController(bots[4].car, new CameraRig(), { pressed: () => true } as unknown as Input)
      world.step()
      player.tick()
      expect(player.seated).toBe(true)
    }
    for (const bot of bots) bot.traits.errorChance = 0
    const crashes = new Crashes(world, scene, bots.map(bot => bot.car))
    const race = new RaceManager(laps, bots.map(b => b.car.t), tr.length, definition.startT)
    for (let i = 0; i < 60 * 260; i++) {
      if (i % 600 === 0) await new Promise(resolve => setTimeout(resolve, 0))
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
    console.log(definition.id, 'Runden', race.drivers.map(r => r.times.map(t => t.toFixed(2))), 'Zielzeiten', race.drivers.map(r => r.finish.toFixed(2)), 'Resets', bots.map(b => b.car.resets - 1))
    crashes.dispose()
    world.free()
    expect(bots.map(bot => bot.car.resets - 1)).toEqual([0, 0, 0, 0, 0])
    expect(Math.max(...race.drivers.map(driver => driver.finish))).toBeLessThan(laps === 3 ? 185 : 260)
    expect(race.drivers.map(r => r.laps)).toEqual(Array(5).fill(laps))
  }, 60000)
}
