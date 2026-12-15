import { it, expect } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { Track } from '../src/world/Track'
import { Vehicle } from '../src/vehicle/Vehicle'
import { CameraRig } from '../src/camera/CameraRig'
import { PlayerController } from '../src/player/PlayerController'
import type { Input } from '../src/core/Input'

it('steht auf dem Boden, steigt ein und steigt nur unter 5 km/h wieder aus', async () => {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  world.createCollider(R.ColliderDesc.cuboid(400, .2, 400).setTranslation(0, -.2, 0))
  const car = new Vehicle(world, new Track(), 1, 5)
  let key = ''
  const input = { walk: 0, steer: 0, pressed: (code: string) => code === key } as Input
  const p = new PlayerController(car, new CameraRig(), input)
  world.step()
  for (let i = 0; i < 90; i++) {
    p.tick(); car.control(0, 0, 1); world.step(); car.sync()
  }
  expect(p.actor.pos.y).toBeCloseTo(.915, 1)
  expect(p.near).toBe(true)
  key = 'KeyE'
  p.tick()
  expect(p.seated).toBe(true)
  world.step()
  const ray = new R.Ray(p.actor.pos.clone().addScaledVector(car.forward, -3), car.forward)
  expect(world.castRay(ray, 6, true, undefined, undefined, undefined, car.body)).toBeNull()
  car.speed = 5 / 3.6
  p.tick()
  expect(p.seated).toBe(true)
  car.speed = 1
  p.tick()
  expect(p.seated).toBe(false)
  expect(p.actor.body.isEnabled()).toBe(true)
  world.step()
  expect(world.castRay(ray, 6, true)?.collider).toBe(p.actor.collider)
  world.free()
})

it('pulls both chase cameras in front of a static wall', async () => {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  const car = new Vehicle(world, new Track(), 1, 0)
  const wall = car.pos.clone().addScaledVector(car.forward, -3)
  world.createCollider(R.ColliderDesc.cuboid(10, 6, .15).setTranslation(wall.x, wall.y, wall.z).setRotation(car.rot))
  world.step()
  const rig = new CameraRig()
  for (const mode of [0, 1]) {
    rig.mode = mode
    rig.update(car, null, {} as Input, 1 / 60, 1, false)
    const distance = car.pos.clone().sub(rig.camera.position).dot(car.forward)
    expect(distance).toBeGreaterThan(2)
    expect(distance).toBeLessThan(2.85)
  }
  world.free()
})
