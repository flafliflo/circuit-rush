import { expect, it } from 'vitest'
import { Mesh, MeshStandardMaterial, PlaneGeometry, Scene } from 'three'
import { RacingLine } from '../src/ai/RacingLine'
import { Track, Surface } from '../src/world/Track'
import { WeatherKind, aquaplaning, surfaceGrip } from '../src/world/Weather'
import { WeatherEffects } from '../src/render/WeatherEffects'
import { Compound, Tires } from '../src/vehicle/Tires'
import type { Vehicle } from '../src/vehicle/Vehicle'
import { tracks } from '../src/tracks'

it('replays the selected weather and patches from a seed', () => {
  const a = new RacingLine(new Track(), WeatherKind.Random, 42).weather
  const b = new RacingLine(new Track(), WeatherKind.Random, 42).weather
  expect(a.kind).toBe(WeatherKind.Rain)
  expect(a.kind).toBe(b.kind)
  expect(a.depth).toEqual(b.depth)
  expect(a.wetness).toEqual(b.wetness)
  expect(a.depth).not.toEqual(new RacingLine(new Track(), WeatherKind.Rain, 17).weather.depth)
  expect(new RacingLine(new Track(), WeatherKind.Night).track.night).toBe(true)
})

it.each(tracks)('$name keeps pools clear of braking points and the racing line', definition => {
  const line = new RacingLine(new Track(definition), WeatherKind.Storm, 42)
  const { center, depth } = line.weather
  expect(Math.max(...depth)).toBeGreaterThan(0)
  depth.forEach((value, i) => {
    if (!value) return
    expect(line.corners[i]).toBe(-1)
    expect(Math.abs(center[i] - line.offsets[i])).toBeGreaterThanOrEqual(3)
  })
})

it('displaces water once per crossing and replenishes it with rain', () => {
  const line = new RacingLine(new Track(), WeatherKind.Rain)
  const car = { lastSegment: 0, t: 1.1 / line.n, grounded: 15,
    pos: line.track.offset(1.1 / line.n, line.offsets[1]) } as Vehicle
  line.traffic.push(car)
  const w = line.weather
  w.step(1 / 60)
  w.step(1 / 60)
  expect(w.sample(1, line.offsets[1])).toBeCloseTo(.696, 4)
  expect(w.sample(1, line.offsets[1] + 2)).toBe(.7)
  w.step(1)
  expect(w.wetness[1]).toBeCloseTo(.7)
})

it('models compound crossover, surface grip and progressive aquaplaning', () => {
  const tires = new Tires()
  const slick = tires.grip(0, 1)
  tires.fit(Compound.Rain)
  expect(tires.grip(0, 1)).toBeGreaterThan(slick)
  expect(surfaceGrip(Surface.Asphalt, .3, false)).toBeCloseTo(.88)
  expect(surfaceGrip(Surface.Curb, 1, false)).toBeCloseTo(.55)
  expect(surfaceGrip(Surface.Asphalt, 0, true)).toBe(.45)
  expect(aquaplaning(25, false, 1)).toBeLessThan(aquaplaning(25, true, 1))
  expect(aquaplaning(50, true, 1)).toBeCloseTo(.3)
})

it.each([0, 1, 2])('scales precipitation on quality %i', quality => {
  const scene = new Scene()
  const material = new MeshStandardMaterial()
  material.name = 'RaceAsphalt'
  scene.add(new Mesh(new PlaneGeometry(), material))
  const effects = new WeatherEffects(scene, new RacingLine(new Track(), WeatherKind.Rain).weather)
  effects.configure(quality)
  expect(scene.children.length).toBe(quality ? 2 : 1)
  if (quality) expect(scene.children[1]).toHaveProperty('count', quality === 1 ? 8000 : 18000)
  else expect(material.roughness).toBeLessThan(1)
  effects.dispose()
})
