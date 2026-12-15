import { beforeAll, expect, it, onTestFinished } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { Mesh, Quaternion, Scene, Vector3 } from 'three'
import { Track } from '../src/world/Track'
import { Damage, DamageMode, damagePoints, hitZone, Zone } from '../src/vehicle/Damage'
import { Vehicle } from '../src/vehicle/Vehicle'
import { Crashes } from '../src/vehicle/Crashes'
import { config } from '../src/vehicle/VehicleConfig'
import { Repair } from '../src/vehicle/PitStop'
import { Compound } from '../src/vehicle/Tires'
import { dt } from '../src/core/Time'

beforeAll(async () => { await R.init() })
const track = new Track()

function collision(speed: number, mode = DamageMode.Full, traffic = false, side = false) {
  const scene = new Scene()
  const world = new R.World(new Vector3())
  world.timestep = dt
  const cars: Vehicle[] = []
  for (let i = 0; i < (traffic ? 2 : 1); i++) {
    const car = new Vehicle(world, track, 1, i, !!i, mode)
    car.body.setTranslation(new Vector3(0, 0, i * 5), true)
    car.body.setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), side ? -Math.PI / 2 : 0), true)
    car.body.setLinvel(new Vector3(0, 0, i ? 0 : speed / 3.6), true)
    car.sync()
    cars.push(car)
  }
  if (!traffic) world.createCollider(R.ColliderDesc.cuboid(5, 5, .5).setTranslation(0, 0, 3.5))
  const crashes = new Crashes(world, scene, cars)
  onTestFinished(() => {
    crashes.dispose()
    world.free()
  })
  for (let i = 0; i < 10; i++) {
    crashes.step()
    for (const car of cars) car.sync()
  }
  return { car: cars[0], other: cars[1], scene, world, crashes }
}

it('maps outward normals in driver coordinates and ignores parking bumps', () => {
  expect(damagePoints(2.5)).toBe(0)
  expect(damagePoints(12.5)).toBe(40)
  expect(hitZone(-.4, 1)).toBe(Zone.Front)
  expect(hitZone(.1, -1)).toBe(Zone.Rear)
  expect(hitZone(1, .3)).toBe(Zone.Left)
  expect(hitZone(-1, .3)).toBe(Zone.Right)
})

it('tracks the strongest impact per zone separately for 250 ms and caps cumulative damage', () => {
  const d = new Damage()
  expect(d.hit(Zone.Left, 15, 1, 1)).toBe(50)
  expect(d.hit(Zone.Right, 10, -1, 1)).toBe(30)
  for (let i = 0; i < 14; i++) d.tick()
  expect(d.hit(Zone.Left, 20, 1, 1)).toBe(20)
  d.tick()
  d.hit(Zone.Left, 20, 1, 1)
  expect(d.zones[Zone.Left]).toBe(100)
  expect(d.lost).toBe(2)
  expect(d.toe).toBe(.06)
})

it('counts only the peak of a double strike and scales frontal damage', () => {
  const damage = new Damage()
  damage.hit(Zone.Left, 8, 1, 1)
  damage.tick()
  damage.tick()
  damage.hit(Zone.Left, 22, 1, 1)
  expect(damage.points).toBe(damagePoints(22))
  const front = [75, 100, 130].map(speed => collision(speed).car.damage.zones[Zone.Front])
  expect(front[2]).toBeGreaterThan(front[1])
  expect(front[1]).toBeGreaterThan(front[0])
})

it('50 km/h wall strike dents only the front and bends the splitter', () => {
  const { car } = collision(50)
  expect(car.damage.zones[Zone.Front]).toBeGreaterThan(35)
  expect(car.damage.zones[Zone.Front]).toBeLessThan(50)
  expect([...car.damage.zones.slice(1)]).toEqual([0, 0, 0])
  expect(car.damage.power).toBeLessThan(.83)
  const splitter = car.model.cabin.getObjectByName('Splitter')!
  expect(splitter.visible).toBe(true)
  expect(splitter.rotation.z).toBeGreaterThan(.08)
})

it('detaches the splitter past 50 points and retires its Rapier body', () => {
  const { car, scene, world, crashes } = collision(61)
  expect(car.model.cabin.getObjectByName('Splitter')!.visible).toBe(false)
  expect(car.model.cabin.getObjectByName('Hood')!.visible).toBe(true)
  expect(scene.children).toHaveLength(1)
  expect(world.bodies.len()).toBe(2)
  for (let i = 0; i < 550; i++) crashes.step()
  expect(scene.children).toHaveLength(0)
  expect(world.bodies.len()).toBe(1)
})

it('damages both cars in a rear-end collision', () => {
  const { car, other } = collision(50, DamageMode.Full, true)
  expect(car.damage.zones[Zone.Front]).toBeGreaterThan(0)
  expect(other.damage.zones[Zone.Rear]).toBeGreaterThan(0)
})

it('Aus leaves no damage after a real impact', () => {
  const { car, scene } = collision(95, DamageMode.Off)
  expect(car.impact).toBeGreaterThan(0)
  expect([...car.damage.zones]).toEqual([0, 0, 0, 0])
  expect(car.damage.flats | car.damage.lost).toBe(0)
  expect(scene.children).toHaveLength(0)
})

it('Nur optisch keeps power, steering and wheel physics intact', () => {
  const { car } = collision(80, DamageMode.Visual)
  car.damage.hit(Zone.Left, 30, 1, 1, () => 0)
  car.control(0, 0, 0)
  expect(car.damage.flats & 2).toBe(2)
  expect(car.controller.wheelRadius(1)).toBeCloseTo(config.radius)
  expect(car.damage.power).toBe(1)
  expect(car.damage.toe).toBe(0)
})

it('loses a wheel on the struck side of a rotated car and disables its suspension', () => {
  const { car } = collision(110, DamageMode.Full, false, true)
  expect(car.damage.zones[Zone.Left]).toBeGreaterThan(90)
  expect(car.damage.zones[Zone.Right]).toBe(0)
  const i = car.model.wheels.findIndex(wheel => !wheel.visible)
  expect([1, 3]).toContain(i)
  car.control(0, 0, 0)
  expect(car.controller.wheelRadius(i)).toBeCloseTo(.05)
  expect(car.controller.wheelMaxSuspensionTravel(i)).toBe(0)
  expect(car.controller.wheelFrictionSlip(i)).toBeCloseTo(.3)
})

it('combines puncture and alignment damage on the affected wheel', () => {
  const { car } = collision(0)
  car.tires.temperature.fill(105)
  car.damage.hit(Zone.Right, 15, -1, 1, () => 0)
  car.control(0, 0, 0)
  expect(car.controller.wheelSteering(0)).toBeCloseTo(-.06)
  expect(car.controller.wheelRadius(0)).toBeCloseTo(config.radius * .85)
  expect(car.controller.wheelFrictionSlip(0)).toBeCloseTo(config.frontGrip * .5)
  expect(car.controller.wheelSideFrictionStiffness(0)).toBeCloseTo(config.side * .85 * .4)
  expect(car.controller.wheelSideFrictionStiffness(1)).toBeCloseTo(config.side)
})

it('limits repeated dents to 12 cm without changing another car', () => {
  const { car, other } = collision(0, DamageMode.Full, true)
  const panel = (c: Vehicle) => (c.model.children.find(child => child instanceof Mesh) as Mesh).geometry.attributes.position
  const a = panel(car), b = panel(other)
  const point = new Vector3().fromBufferAttribute(b, 0)
  const normal = new Vector3(0, 0, 1)
  car.model.bodywork.dent(point, normal, 100)
  car.model.bodywork.dent(point, normal, 100)
  expect(b.getZ(0) - a.getZ(0)).toBeCloseTo(.12)
})

it('restores dents, attachments, wheels and alignment only after full service', () => {
  const { car } = collision(0)
  const { model, damage, pit } = car
  const t = track.definition.pitLane.boxT
  car.place(t, track.pitCenter(t))
  const panel = (model.children.find(child => child instanceof Mesh) as Mesh).geometry.attributes.position
  const point = new Vector3().fromBufferAttribute(panel, 0)
  model.bodywork.dent(point, new Vector3(0, 0, 1), 60)
  damage.hit(Zone.Left, 30, 1, 1, () => 0)
  damage.hit(Zone.Rear, 25, 1, -1, () => 0)
  model.bodywork.update(damage, model.wheels, group => { group.visible = false })
  pit.start(Compound.Hard, Repair.Full)
  pit.advance(14)
  expect(model.wheels[1].visible).toBe(false)
  expect(panel.getZ(0)).toBeLessThan(point.z)
  expect(model.bodywork.parts.some(part => !part.group.visible)).toBe(true)
  pit.advance(1)
  expect(panel.getZ(0)).toBeCloseTo(point.z)
  expect(model.bodywork.parts.every(part => part.group.visible)).toBe(true)
  expect(model.wheels.every(wheel => wheel.visible)).toBe(true)
  expect(damage.points + damage.flats + damage.lost).toBe(0)
  expect(damage.toe).toBe(0)
  expect(car.tires.compound).toBe(Compound.Hard)
})
