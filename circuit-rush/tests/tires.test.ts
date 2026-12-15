import { expect, it } from 'vitest'
import { Compound, Tires, WearMode, temperatureGrip, wearGrip } from '../src/vehicle/Tires'
import { Repair, serviceTime } from '../src/vehicle/PitStop'

it('starts cold and combines compound, temperature and the wear cliff', () => {
  const tires = new Tires()
  for (const [type, peak, min, max] of [
    [Compound.Soft, 1.08, 85, 115], [Compound.Medium, 1, 95, 125],
    [Compound.Hard, .94, 110, 140], [Compound.Rain, .85, 60, 90]
  ]) {
    tires.fit(type)
    expect(tires.temperature[0]).toBe(40)
    expect(tires.grip(0)).toBeCloseTo(peak * .75)
    expect(temperatureGrip(type, min - 5)).toBeCloseTo(.9)
    expect(temperatureGrip(type, max + 5)).toBeCloseTo(.9)
    tires.temperature[0] = min
    tires.remaining[0] = .2
    expect(tires.grip(0)).toBeCloseTo(peak * .86)
  }
  expect(wearGrip(.65)).toBeCloseTo(.96)
  expect(wearGrip(.3)).toBeCloseTo(.92)
  expect(wearGrip(0)).toBeCloseTo(.74)
})

it('heats and cools each tire separately and triples wear only on Fast', () => {
  const tires = new Tires()
  tires.step(0, .5, 50, 1)
  expect(tires.temperature[0]).toBeCloseTo(40 + 20 - 1.5)
  expect(tires.remaining[0]).toBeCloseTo(1 - .0007, 8)
  expect(tires.temperature[1]).toBe(40)
  tires.mode = WearMode.Fast
  tires.temperature[1] = 135
  tires.step(1, 0, 50, 1)
  expect(tires.temperature[1]).toBe(124)
  expect(tires.remaining[1]).toBeCloseTo(1 - 3 * .0007, 8)
  tires.temperature[2] = 145
  tires.step(2, 0, 50, 1)
  expect(tires.remaining[2]).toBeCloseTo(1 - 3 * .0007 * 1.24, 8)
  tires.mode = WearMode.Off
  tires.step(3, 1, 50, 1)
  expect(tires.remaining[3]).toBe(1)
})

it('adds service times and caps the complete stop at 15 seconds', () => {
  expect(serviceTime(Repair.None, 40)).toBe(2.5)
  expect(serviceTime(Repair.Aero, 40)).toBe(5.5)
  expect(serviceTime(Repair.Full, 40)).toBe(9.5)
  expect(serviceTime(Repair.Full, 400)).toBe(15)
})
