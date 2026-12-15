import R from '@dimforge/rapier3d-compat'
import { Scene } from 'three'
import { expect, it } from 'vitest'
import { dt } from '../src/core/Time'
import { RaceManager } from '../src/race/RaceManager'
import { tracks } from '../src/tracks'
import { Vehicle } from '../src/vehicle/Vehicle'
import { config } from '../src/vehicle/VehicleConfig'
import { Surface, Track, wrap } from '../src/world/Track'
import { buildTrack } from '../src/world/TrackBuilder'

it.each(tracks)('$name hat acht Asphaltplätze und zählt nur vollständige Runden', definition => {
  const track = new Track(definition)
  const starts = Array.from({ length: 8 }, (_, slot) => track.grid(slot))
  const race = new RaceManager(1, starts, track.length, definition.startT)
  for (const [slot, t] of starts.entries()) {
    for (const axle of [-1, 1]) for (const side of [-1, 1]) {
      const wheel = track.offset(t, (slot % 2 ? -3 : 3) + side * config.track / 2)
        .addScaledVector(track.tangentAt(t), axle * config.base / 2)
      const sample = track.closestT(wheel)
      expect(track.surfaceAt(sample, track.lateralOffset(wheel, sample))).toBe(Surface.Asphalt)
    }
    for (let i = 0; i <= 16; i++) {
      race.sample(slot, wrap(definition.startT + i / 16 + .00001), 1, dt)
      expect(race.drivers[slot].laps).toBe(i === 16 ? 1 : 0)
    }
  }
  for (const zone of definition.gravel) {
    const t = (zone.from + zone.to) / 2, side = zone.side === 'right' ? -1 : 1
    const edge = track.width(t) / 2 + 1
    expect(track.surfaceAt(t, side * (edge + zone.depth - .1))).toBe(Surface.Gravel)
    expect(track.surfaceAt(t, side * (edge + zone.depth + .1))).not.toBe(Surface.Gravel)
  }
})

it('rollt aus 100 km/h im Kies bis zum Stillstand und bremst stärker mit Pedal', async () => {
  await R.init()
  // A long, flat test bed on the Speedbowl straight isolates rolling resistance from cornering.
  const track = new Track({ ...tracks[1], gravel: [{ from: .09, to: .14, side: 'left', depth: 40 }] })
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = dt
  try {
    buildTrack(new Scene(), world, track)
    const car = new Vehicle(world, track, 1, 0)
    function step(brake: number) {
      car.control(0, 0, brake)
      world.step()
      car.sync()
    }
    function measure(brake: number) {
      car.place(.09 - 2 / track.length, 14)
      for (let i = 0; i < 90; i++) step(0)
      expect(car.surface.includes(Surface.Gravel)).toBe(false)
      const initial = 100 / 3.6
      car.body.setLinvel(car.forward.clone().multiplyScalar(initial), true)
      car.sync()
      let ticks = 0
      // Suspension travel can persist at a standstill.
      const horizontalSpeed = () => Math.hypot(car.velocity.x, car.velocity.z)
      while (horizontalSpeed() > .01 && ticks < 12 / dt) {
        step(brake)
        ticks++
      }
      expect(horizontalSpeed()).toBeLessThan(.01)
      for (let i = 0; i < 60; i++) step(brake)
      expect(horizontalSpeed()).toBeLessThan(.01)
      expect(car.surface.every(value => value === Surface.Gravel)).toBe(true)
      expect(car.controller.wheelSuspensionRestLength(0)).toBeCloseTo(config.rest - .05)
      return initial / (ticks * dt)
    }
    const coast = measure(0), braking = measure(1)
    console.log('Kies m/s²', { coast, braking })
    expect(coast).toBeGreaterThanOrEqual(7.8)
    expect(coast).toBeLessThanOrEqual(9.9)
    expect(braking).toBeGreaterThan(coast)
  } finally {
    world.free()
  }
})

it('unterscheidet Randsteine, Gras, Auslauf und Kies auf beiden Seiten', () => {
  const street = new Track(tracks[2])
  const edge = street.width(.11) / 2
  expect(street.surfaceAt(.11, -edge - .5)).toBe(Surface.Sausage)
  expect(street.surfaceAt(.11, -edge - 2)).toBe(Surface.Runoff)
  const mountain = new Track(tracks[3])
  expect(mountain.surfaceAt(.21, 7)).toBe(Surface.Curb)
  expect(mountain.surfaceAt(.21, 9)).toBe(Surface.Grass)
  expect(mountain.surfaceAt(.21, -9)).toBe(Surface.Gravel)
  expect(mountain.slope(.72)).toBeCloseTo(Math.tan(-7 * Math.PI / 180))
})

it('removes the short Alpenring gravel pocket', () => {
  const track = new Track()
  for (const t of [.242, .244, .246]) expect(track.barrier(t, -1)).toBe(15)
})

it('needs more stopping distance on grass and can drive out of gravel', async () => {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  const track = new Track(tracks[1])
  buildTrack(new Scene(), world, track)
  const car = new Vehicle(world, track, 1, 0)
  function distance(surface: Surface, gas: number) {
    track.surfaceAt = () => surface
    car.place(.1)
    const start = car.pos.clone()
    if (!gas) car.body.setLinvel(car.forward.clone().multiplyScalar(100 / 3.6), true)
    car.sync()
    for (let i = 0; i < 480; i++) {
      car.control(0, gas, 1 - gas)
      world.step()
      car.sync()
      if (!gas && car.speed < .1) break
    }
    return start.distanceTo(car.pos)
  }
  try {
    const asphalt = distance(Surface.Asphalt, 0), grass = distance(Surface.Grass, 0)
    console.log('Bremsweg', { asphalt, grass })
    expect(grass).toBeGreaterThan(asphalt)
    expect(distance(Surface.Gravel, 1)).toBeGreaterThan(10)
  } finally { world.free() }
})
