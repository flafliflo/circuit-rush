import { beforeAll, afterAll, expect, it, vi } from 'vitest'
import * as T from 'three'
import { tracks } from '../src/tracks'
import { assets, modelLoader } from '../src/render/Assets'
import { RacingLine } from '../src/ai/RacingLine'
import { WeatherKind } from '../src/world/Weather'
import { Track } from '../src/world/Track'
import { biomeFiles } from '../src/world/biomes'
import { Environment } from '../src/world/Environment'
import R from '@dimforge/rapier3d-compat'
import { buildTrack } from '../src/world/TrackBuilder'
import { CameraRig } from '../src/camera/CameraRig'
import type { Vehicle } from '../src/vehicle/Vehicle'
import type { Input } from '../src/core/Input'
import { minimum, rules, Zone, seaLevel } from '../src/world/Clearance'
import type { Placement } from '../src/world/Instances'

const fs = 'node:fs/promises'

beforeAll(async () => {
  await R.init()
  const { readFile, readdir } = await import(fs)
  vi.stubGlobal('self', globalThis)
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }))
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) })
  const dir = 'public/assets/models/'
  for (const file of await readdir(dir)) {
    const model = await modelLoader().parseAsync(await readFile(dir + file, 'utf8'), '')
    assets.models.set(file.replace('.json', ''), model.scene)
  }
})
afterAll(() => vi.unstubAllGlobals())

it('ships the complete biome manifest with credits', async () => {
  const { stat, readFile } = await import(fs)
  const credits = await readFile('public/assets/CREDITS.md', 'utf8')
  for (const { id } of tracks) for (const q of [0, 1, 2]) {
    let total = 0
    for (const file of biomeFiles(id, q)) {
      const { size } = await stat('public/assets/' + file)
      expect(size).toBeGreaterThan(0)
      expect(credits).toContain(file)
      total += size
    }
    expect(total).toBeLessThan(6_000_000)
  }
})

const cases = tracks.flatMap(definition => [0, 1, 2].map(quality => ({ id: definition.id, definition, quality })))

it.each(cases)('$id preset $quality checks the actual placed instances', ({ definition, quality }) => {
  const scene = new T.Scene(), track = new Track(definition)
  const env = new Environment(scene, {} as T.WebGLRenderer, track, quality)
  const { grid } = env.objects.land
  const counts: Record<string, number> = {}
  const matrix = new T.Matrix4(), box = new T.Box3()
  scene.updateMatrixWorld()
  scene.traverse(mesh => {
    if (!(mesh instanceof T.InstancedMesh)) return
    const items: Placement[] = mesh.userData.placements
    expect(items).toHaveLength(mesh.count)
    counts[mesh.name] = (counts[mesh.name] ?? 0) + mesh.count
    mesh.geometry.computeBoundingBox()
    for (let i = 0; i < mesh.count; i++) {
      const f = items[i]
      mesh.getMatrixAt(i, matrix)
      matrix.premultiply(mesh.matrixWorld)
      if (f.kind === 'boat') {
        box.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix)
        expect(box.min.y).toBeCloseTo(seaLevel - .12, 3)
        expect(box.max.y).toBeGreaterThan(seaLevel)
        expect(grid.mask[grid.index(f.x, f.z)] & Zone.Water).toBeTruthy()
      }
      const x = matrix.elements[12], z = matrix.elements[14]
      matrix.setPosition(0, 0, 0).premultiply(new T.Matrix4().makeRotationY(-f.yaw))
      box.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix)
      if (!(Math.max(-box.min.x, box.max.x) <= f.halfWidth + .001 &&
          Math.max(-box.min.z, box.max.z) <= f.halfDepth + .001)) throw Error(mesh.name + ' exceeds checked bounds')
      const min = minimum(f.kind, Math.hypot(f.halfWidth, f.halfDepth))
      const max = rules[f.kind][1] ?? Infinity
      const gap = grid.gap({ ...f, x, z }, Number.isFinite(max) ? max + 1 : min + 1)
      const t = track.closestT({ x, y: 0, z })
      const d = track.lateralOffset({ x, y: 0, z }, t)
      if (gap < min || gap > max || Math.abs(d) < track.barrier(t, d) ||
        f.kind !== 'pit' && grid.mask[grid.index(x, z)] & Zone.Pit)
        throw Error(JSON.stringify({ name: mesh.name, x, z, gap, min, max, t, d }))
    }
  })
  let maxCalls = 0, maxTriangles = 0
  for (let i = 0; i < 100; i++) {
    env.follow(track.pointAt(i / 100))
    let calls = 0, triangles = 0
    scene.traverseVisible(m => {
      if (!(m instanceof T.Mesh)) return
      calls++
      triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m instanceof T.InstancedMesh ? m.count : 1)
    })
    maxCalls = Math.max(maxCalls, calls)
    maxTriangles = Math.max(maxTriangles, triangles)
  }
  expect(maxCalls).toBeLessThanOrEqual(150)
  expect(maxTriangles).toBeLessThanOrEqual(300000)
  if (quality && env.objects.land.biome.grass) expect(counts.tuft).toBeGreaterThan(1000)
  else expect(counts.tuft).toBeUndefined()
  expect(counts.grandstand).toBeGreaterThanOrEqual(3)
  expect(counts.catch).toEqual(counts.grandstand)
  expect(counts.marshal).toBeGreaterThan(1)
  expect(counts.sponsor).toBeGreaterThan(0)
  if (env.objects.land.biome.water) {
    expect(counts.sail_boat).toBeGreaterThan(1)
    expect(counts.dock_long).toBe(1)
  }
  if (definition.id === 'coast') {
    expect(counts.light_house).toBe(1)
    expect(counts.villa).toBeGreaterThan(1)
  }
  if (definition.id === 'desert') {
    expect(counts.oasis).toBe(1)
    expect(counts.palm_tree).toBeGreaterThan(1)
  }
  if (definition.id === 'street') expect(counts.crane).toBeGreaterThan(0)
  if (definition.id === 'country') expect(counts.barn).toBe(1)
  env.dispose(scene)
}, 30000)

it.each(cases.filter(c => c.id === 'coast' || c.id === 'street'))(
  '$id preset $quality shows open water from the chase camera', ({ definition, quality }) => {
    const scene = new T.Scene(), track = new Track(definition)
    const env = new Environment(scene, {} as T.WebGLRenderer, track, quality)
    const sea = scene.getObjectByName('sea') as T.Mesh
    const world = new R.World({ x: 0, y: -9.81, z: 0 })
    const road = new T.Scene()
    buildTrack(road, world, track)
    world.step()
    expect(sea.position.y).toBe(seaLevel)
    expect(new T.Box3().setFromObject(road).min.y).toBeGreaterThan(seaLevel)
    scene.add(...road.children)
    for (const t of definition.id === 'coast' ? [.3, .6, .85] : [.14]) {
      const rig = new CameraRig(), camera = rig.camera
      camera.aspect = 16 / 9
      const velocity = track.tangentAt(t)
      const position = track.pointAt(t)
      position.y += .72
      const quaternion = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), velocity)
      const vehicle = { model: { position, quaternion, cabin: {} }, velocity, speed: 40, signed: 40,
        steer: 0, impact: 0, world } as unknown as Vehicle
      rig.update(vehicle, null, {} as Input, 1, 1, false)
      camera.updateMatrixWorld()
      env.follow(camera.position)
      scene.updateMatrixWorld()
      const obstacles: T.Mesh[] = []
      scene.traverseVisible(m => { if (m instanceof T.Mesh && m !== sea) obstacles.push(m) })
      const ray = new T.Raycaster()
      let visible = 0
      // Sample a strip of the left viewport, excluding the fully fogged horizon.
      for (let x = -95; x <= -45; x += 10) for (let y = -15; y <= 10; y++) {
        ray.setFromCamera(new T.Vector2(x / 100, y / 100), camera)
        ray.far = (scene.fog as T.Fog).far * .8
        const [hit] = ray.intersectObject(sea)
        if (!hit) continue
        ray.far = hit.distance
        if (!obstacles.some(m => ray.intersectObject(m, false).length)) visible++
      }
      expect.soft(visible, 'visible sea samples at t=' + t).toBeGreaterThanOrEqual(6)
    }
    world.free()
    env.dispose(scene)
  }, 30000)

it.each([WeatherKind.Snow, WeatherKind.Night])('adapts the landscape for weather %i', kind => {
  const track = new Track(), scene = new T.Scene()
  new RacingLine(track, kind, 42)
  const env = new Environment(scene, {} as T.WebGLRenderer, track, 1)
  if (kind === WeatherKind.Snow) {
    expect(env.objects.shapes.has('tuft')).toBe(false)
    expect(scene.fog).toBeInstanceOf(T.Fog)
    expect((scene.fog as T.Fog).far).toBe(300)
  } else {
    expect(env.objects.lamps.length).toBeGreaterThan(10)
    expect(scene.environmentIntensity).toBeLessThan(.2)
  }
  env.dispose(scene)
})
