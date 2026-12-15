import { it, expect } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { Scene } from 'three'
import { tracks } from '../src/tracks'
import { Track, wrap } from '../src/world/Track'
import { buildTrack } from '../src/world/TrackBuilder'
import { Crashes } from '../src/vehicle/Crashes'
import { Vehicle } from '../src/vehicle/Vehicle'
import { BotDriver } from '../src/ai/BotDriver'
import { RacingLine } from '../src/ai/RacingLine'

function fixture(track: Track) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 }), scene = new Scene()
  buildTrack(scene, world, track)
  const line = new RacingLine(track)
  return { world, scene, line }
}

function passParked({ world, scene, line }: ReturnType<typeof fixture>, t: number, distance = 45, speed = 25) {
  const { track } = line
  const parked = new Vehicle(world, track, 1, 7)
  const car = new Vehicle(world, track, 2, 0, true)
  const crashes = new Crashes(world, scene, [parked, car])
  try {
    const start = wrap(t - distance / track.length)
    parked.place(t, line.offsets[line.index(t)])
    car.place(start, line.offsets[line.index(start)])
    line.traffic.push(parked)
    const bot = new BotDriver(car, line, 1)
    bot.traits.errorChance = 0
    for (let k = 0; k < 60; k++) {
      parked.control(0, 0, 1)
      car.control(0, 0, 1)
      crashes.step()
      parked.sync()
      car.sync()
    }
    parked.body.lockTranslations(true, true)
    parked.body.lockRotations(true, true)
    car.body.setLinvel(car.forward.clone().multiplyScalar(Math.min(speed, line.speeds[line.index(start)])), true)
    car.sync()
    const resets = car.resets
    for (let k = 1; k <= 600; k++) {
      const before = car.speed
      bot.tick(0, false)
      crashes.step()
      car.sync()
      world.contactPair(car.chassis, parked.chassis, manifold => {
        if (manifold.numSolverContacts()) expect(before * 3.6).toBeLessThan(40)
      })
      const delta = car.t - t
      if ((delta - Math.round(delta)) * track.length >= 5) return car.resets === resets
    }
    return false
  } finally {
    crashes.dispose()
    parked.dispose()
    car.dispose()
    line.traffic.length = 0
  }
}

it('passes stationary cars on straights and bends', async () => {
  await R.init()
  let passed = 0
  for (const def of tracks) {
    await new Promise(resolve => setTimeout(resolve, 0))
    const track = new Track(def)
    const samples = Array.from({ length: 1000 }, (_, i) => i / 1000)
    const apex = samples.sort((a, b) => track.curvatureAt(b) - track.curvatureAt(a))[0]
    const score = (t: number) => [-60, -30, 0, 30].reduce((s, x) => s + track.curvatureAt(t + x / track.length), 0)
    const straight = samples.sort((a, b) => score(a) - score(b))[0]
    const cases = [straight, apex, wrap(apex + 35 / track.length)]
    if (def.id === 'alpenring') cases.push(.08)
    const test = fixture(track)
    try {
      for (const t of cases) if (passParked(test, t)) passed++
    } finally { test.world.free() }
  }
  console.log('Passed within 10s:', passed)
  expect(passed).toBeGreaterThanOrEqual(20)
}, 60000)

it('brakes for a stopped car on the Speedbowl straight from 180 km/h', async () => {
  await R.init()
  const test = fixture(new Track(tracks[1]))
  try {
    expect(passParked(test, .07, 240, 50)).toBe(true)
  } finally { test.world.free() }
})
