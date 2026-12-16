import { describe, expect, it } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { RacingLine } from '../src/ai/RacingLine'
import { WeatherKind } from '../src/world/Weather'
import { Surface, Track } from '../src/world/Track'
import { Vehicle } from '../src/vehicle/Vehicle'
import { Drivetrain } from '../src/vehicle/Drivetrain'
import { longitudinalShare, counterSteer, rampSteering, sideStiffness, targetYaw } from '../src/vehicle/Handling'
import { config, degree } from '../src/vehicle/VehicleConfig'
import { dt } from '../src/core/Time'

describe('Lenkung', () => {
  it('lenkt mit eigener Rampe ein, zurück und in die Gegenrichtung', () => {
    expect(rampSteering(0, 1, .1)).toBeCloseTo(.35)
    expect(rampSteering(1, 0, .1)).toBeCloseTo(.4)
    expect(rampSteering(.5, -1, .1)).toBeCloseTo(-.3)
    expect(rampSteering(-.01, 0, dt)).toBe(0)
    expect(rampSteering(.99, 1, dt)).toBe(1)
  })

  it('lenkt erst ab 5 m/s entgegen dem Schwimmwinkel', () => {
    expect(Math.abs(counterSteer(.2, 4.99, false, 2))).toBe(0)
    expect(Math.abs(counterSteer(.2, 20, true, 0))).toBe(0)
    expect(counterSteer(.2, 5, false, 1)).toBeCloseTo(-.18)
    expect(counterSteer(-.2, 20, true, 1)).toBeCloseTo(.12)
    expect(counterSteer(.2, 20, false, 2)).toBeLessThan(-.18)
  })

  it('begrenzt die Gierrate und reduziert die Seitensteifigkeit stetig', () => {
    expect(targetYaw(1, 50)).toBeCloseTo(.9 * config.yawGrip * 9.81 / 50)
    // Normalized Magic Formula replaces the old piecewise-linear breakpoints.
    expect(sideStiffness(0)).toBeCloseTo(config.side)
    expect(sideStiffness(7 * degree)).toBeLessThan(config.side)
    expect(sideStiffness(-7 * degree)).toBe(sideStiffness(7 * degree))
    expect(sideStiffness(7 * degree)).toBeLessThan(sideStiffness(3 * degree))
    expect(sideStiffness(45 * degree)).toBeCloseTo(.9 * .65)
  })
})

it('shares the longitudinal budget symmetrically with cornering', () => {
  expect(longitudinalShare(-3, 5)).toBeCloseTo(.8)
  expect(longitudinalShare(0, 5)).toBe(1)
  expect(longitudinalShare(6, 5)).toBe(0)
  expect(longitudinalShare(0, 0)).toBe(0)
})

it('legt rückwärts erst nach 0,4 s durchgehendem Bremsen im Stand ein', () => {
  const drive = new Drivetrain()
  for (let step = 0; step < 60; step++) drive.update(1, 0, 1, dt, true)
  expect(drive.gear).toBe(1)
  drive.update(0, 0, 1, dt, true)
  drive.update(0, 0, 0, dt, true)
  for (let step = 0; step < 23; step++) drive.update(0, 0, 1, dt, true)
  expect(drive.gear).toBe(1)
  drive.update(0, 0, 1, dt, true)
  expect(drive.gear).toBe(-1)
  const reverse = drive.force
  drive.update(0, 1, 0, dt, true)
  expect(reverse).toBeCloseTo(-.3 * drive.force)
})

it.each([WeatherKind.Dry, WeatherKind.Rain, WeatherKind.Snow])('settles after a keyboard steering pulse in weather %i', async kind => {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  try {
    const track = new Track()
    new RacingLine(track, kind, 42)
    track.surfaceAt = () => Surface.Asphalt
    world.createCollider(R.ColliderDesc.cuboid(500, .2, 500).setTranslation(0, -.2, 0))
    const car = new Vehicle(world, track, 1, 0)
    car.place(0)
    for (let step = -60; step < 150; step++) {
      if (step === 0) {
        car.body.setLinvel(car.forward.clone().multiplyScalar(28), true)
        car.sync()
      }
      car.control(Number(step >= 0 && step < 22), Number(step >= 0 && step < 40), 0, false, 1, true, true)
      world.step()
      car.sync()
      if (step >= 0) expect(car.slip).toBeLessThan(7)
    }
    expect(car.signed).toBeGreaterThan(15)
    expect(Math.abs(car.body.angvel().y)).toBeLessThan(.1)
    expect(car.slip).toBeLessThan(.5)
  } finally { world.free() }
})

it('rollt ohne Eingabe aus und bleibt ohne Rückwärtsfahrt stehen', async () => {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  try {
    world.createCollider(R.ColliderDesc.cuboid(400, .2, 400).setTranslation(0, -.2, 0))
    const car = new Vehicle(world, new Track(), 1, 0)
    car.place(0)
    world.step()
    function step() {
      car.control(0, 0, 0, false, 1, true, true)
      world.step()
      car.sync()
      expect(car.drive.gear).toBeGreaterThan(0)
      expect(car.signed).toBeGreaterThan(-.01)
    }
    for (let tick = 0; tick < 90; tick++) step()
    car.body.setLinvel({ x: 0, y: 0, z: 20 }, true)
    car.sync()
    for (let tick = 0; tick < 60; tick++) step()
    expect(car.signed).toBeLessThan(18.1)
    expect(car.signed).toBeGreaterThan(16.9)
    for (let tick = 0; tick < 60 * 16; tick++) step()
    // The suspension can move vertically even when the tires are stationary.
    expect(Math.hypot(car.velocity.x, car.velocity.z)).toBeLessThan(.01)
    const stopped = car.pos.clone()
    for (let tick = 0; tick < 300; tick++) step()
    expect(car.pos.distanceTo(stopped)).toBeLessThan(.01)
  } finally {
    world.free()
  }
})
