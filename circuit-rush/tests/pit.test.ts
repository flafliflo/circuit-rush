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
import { dt } from '../src/core/Time'
import { Zone } from '../src/vehicle/Damage'
import { pitLimit } from '../src/vehicle/PitStop'
it.each(tracks)('$name: Bot wechselt unter 35 Prozent Reifen und fährt ohne Reset zurück', async definition => {
  await runStop(definition, false)
}, 20000)

it('repairs severe damage even with fresh tires', async () => {
  await runStop(tracks[0], true)
})

async function runStop(definition: typeof tracks[number], damaged: boolean) {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  const track = new Track(definition), scene = new Scene()
  buildTrack(scene, world, track)
  const car = new Vehicle(world, track, 1, 0)
  const bot = new BotDriver(car, new RacingLine(track), 1)
  const crashes = new Crashes(world, scene, [car])
  bot.traits.errorChance = 0
  // Approach on the racing line before the pit strategy takes over.
  const t = definition.pitLane.entryT - 420 / track.length
  car.place(t, bot.line.offsets[bot.line.index(t)])
  car.body.setLinvel(car.forward.clone().multiplyScalar(Math.min(45, bot.line.speeds[bot.line.index(t)])), true)
  car.sync()
  if (damaged) car.damage.hit(Zone.Rear, 20, 1, -1, () => 1)
  else car.tires.remaining[2] = .34
  const resets = car.resets
  let stopped = false, exited = false, fastest = 0
  try {
    for (let i = 0; i < 60 / dt; i++) {
      bot.tick()
      crashes.step()
      car.sync()
      if (car.pit.limited) fastest = Math.max(fastest, car.speed)
      if (car.pit.remaining) stopped = true
      if (track.pitDistance(car.t) > track.pitLength + 10) {
        exited = true
        break
      }
    }
    expect(car.resets).toBe(resets)
    expect(stopped).toBe(true)
    expect(fastest).toBeLessThanOrEqual(pitLimit + 1e-6)
    expect(car.tires.remaining[2]).toBeGreaterThan(.95)
    expect(car.damage.points).toBe(0)
    expect(exited).toBe(true)
    expect(Math.abs(track.lateralOffset(car.pos, car.t))).toBeLessThan(track.width(car.t) / 2)
  } finally {
    crashes.dispose()
    world.free()
  }
}

it('slows a fast entry progressively and holds the limit', async () => {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  const track = new Track(), car = new Vehicle(world, track, 1, 0)
  car.place(0, track.pitCenter(0))
  car.velocity.copy(car.forward).multiplyScalar(55)
  car.pit.updateLimit()
  expect(car.velocity.length()).toBeGreaterThan(54)
  expect(car.velocity.length()).toBeLessThan(55)
  for (let i = 0; i < 200; i++) car.pit.updateLimit()
  expect(car.velocity.length()).toBeCloseTo(pitLimit)
  world.free()
})
