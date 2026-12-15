import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { assets } from '../src/render/Assets'
import { CarModel } from '../src/vehicle/CarModel'
import { botDesign, finishes, layer, loadLibrary, migrate, preset, saveLibrary, type Library } from '../src/garage/Design'
import { locate, project } from '../src/garage/Livery'

it('round trips multiple slots, migrates legacy colour and rejects corrupt or future records', () => {
  let json = ''
  vi.stubGlobal('localStorage',{ setItem: (_: string,s: string) => json = s, getItem: () => json })
  const library: Library = { v:1, active:1, slots:[0,1].map(i => ({ design:preset(i), preview:'data:image/webp;base64,AA==' })) }
  library.slots[0].design.layers.push({ ...layer('Bild'),image:'data:image/png;base64,AA==' })
  saveLibrary(library)
  expect(loadLibrary()).toEqual(library)
  json = '{"v":0,"color":"#abc123"}'
  expect(loadLibrary().slots[0].design).toMatchObject({ v:1, paint:'#abc123', spoiler:1 })
  json = '{'
  expect(loadLibrary().slots).toEqual([])
  expect(migrate({ v:2 })).toBeUndefined()
  expect(migrate({ wide:NaN, spoiler:-1, layers:[{}] })).toMatchObject({ wide:0, spoiler:.6, layers:[] })
})

it('seeds each bot independently', () => {
  const grid = (seed: number) => Array.from({length:7},(_,i) => botDesign(seed,i))
  expect(grid(12)).toEqual(grid(12))
  expect(grid(12)).not.toEqual(grid(13))
  expect(new Set(grid(12).map(d => JSON.stringify(d))).size).toBe(7)
})

it('splits indexed faces and maps every corner to the intended region', () => {
  const box = project(new T.BoxGeometry(2,1,4))
  const expected = ['Links','Rechts','Oben','Oben','Front','Heck']
  const uv = box.attributes.uv1
  expect(uv.count).toBe(36)
  for (let i=0; i<uv.count; i++) {
    const hit = locate(new T.Vector2().set(uv.getX(i),uv.getY(i)))
    expect(hit?.region).toBe(expected[Math.floor(i/6)])
  }
})

beforeAll(async () => {
  // Real binary geometry and materials. Only browser image decoding and drawing are stubbed.
  vi.stubGlobal('self',globalThis)
  vi.stubGlobal('createImageBitmap',async () => ({ width:1,height:1 }))
  const ctx = { createRadialGradient: () => ({ addColorStop() {} }) }
  vi.stubGlobal('document',{ createElement: () => ({
    getContext: () => new Proxy(ctx,{ get: (obj,key) => Reflect.get(obj,key) ?? (() => {}) })
  }) })
  const moduleName = 'node:fs/promises'
  const { readFile } = await import(moduleName)
  for (const name of ['sports_car_white','sports_car']) {
    const bytes: Uint8Array = await readFile('public/assets/models/'+name+'.glb')
    const gltf = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
    assets.models.set(name,gltf.scene)
  }
  assets.ready = true
})
afterAll(() => {
  assets.ready = false
  assets.models.clear()
  vi.unstubAllGlobals()
})

function finite(data: ArrayLike<number>, label: string) {
  for (let i=0; i<data.length; i++) {
    if (!Number.isFinite(data[i])) throw Error(label+'['+i+'] = '+data[i])
  }
}
function scan(car: CarModel) {
  car.updateMatrixWorld(true)
  const painted: T.BufferGeometry[] = []
  car.traverse(node => {
    finite(node.matrixWorld.elements,'transform')
    expect(node.matrixWorld.determinant()).not.toBe(0)
    if (!(node instanceof T.Mesh)) return
    const geometry: T.BufferGeometry = node.geometry
    for (const [name,attr] of Object.entries(geometry.attributes)) finite(attr.array,name)
    for (const [key,value] of Object.entries(node.material)) {
      if (typeof value === 'number') finite([value],key)
      if (value instanceof T.Color || value instanceof T.Vector2 || value instanceof T.Vector3) finite(value.toArray(),key)
      if (Array.isArray(value) && value.every(n => typeof n === 'number')) finite(value,key)
    }
    const position = geometry.attributes.position
    const triangle = new T.Triangle()
    for (let i=0; i<(geometry.index?.count ?? position.count); i+=3) {
      triangle.setFromAttributeAndIndices(position,geometry.index?.getX(i) ?? i,
        geometry.index?.getX(i+1) ?? i+1,geometry.index?.getX(i+2) ?? i+2)
      if (!triangle.getArea()) throw Error('Degenerate triangle '+i+' in '+node.parent?.name+' '+position.count)
    }
    if (node.material.map === car.livery!.texture) {
      const uv = geometry.attributes.uv1
      expect(uv.count).toBe(geometry.attributes.position.count)
      const point = new T.Vector2()
      for (let i=0; i<uv.count; i++) {
        if (!locate(point.set(uv.getX(i),uv.getY(i)))) throw Error('UV outside tiles '+point.toArray())
      }
      painted.push(geometry)
    }
  })
  expect(painted.length).toBeGreaterThanOrEqual(2)
  return painted[0]
}

it('picks both painted doors from the studio and repaints without replacing the mesh', () => {
  for (const body of ['Sport','GT'] as const) {
    const design = { ...preset(0),body }
    const car = new CarModel(0xffffff,false,false,design,2048)
    car.wheels.forEach((wheel,i) => wheel.position.set(i%2 ? .82 : -.82,-.36,i<2 ? 1.35 : -1.35))
    const panel = scan(car)
    for (const sign of [-1,1]) {
      const ray = new T.Raycaster(new T.Vector3(sign*5,.05,0),new T.Vector3(-sign,0,0))
      const hit = ray.intersectObject(car)[0]
      expect(hit.uv1).toBeDefined()
      expect(locate(hit.uv1!)?.region).toBe(sign > 0 ? 'Links' : 'Rechts')
    }
    expect(car.livery!.canvas.width).toBe(2048)
    car.repaint({ ...design, spoiler:.6, wide:.02, lower:.01 })
    expect(scan(car)).toBe(panel)
    car.dispose()
  }
})

it.each(['Sport','GT'] as const)('%s keeps finite per-car materials and UVs on dented panels', body => {
  for (const finish of Object.keys(finishes) as (keyof typeof finishes)[]) {
    const d = { ...preset(2),body,finish,wide:.03,lower:.05,spoiler:finish === 'Matt' ? 0 : 1.3 }
    const car = new CarModel(0xffffff,false,false,d)
    const other = new CarModel(0xffffff,true,false,d)
    expect(car.livery!.canvas.width).toBe(1024)
    expect(other.livery!.canvas.width).toBe(512)
    expect(car.livery!.texture.channel).toBe(1)
    expect(!!car.getObjectByName('Spoiler')).toBe(!!d.spoiler)
    const materials = new Set<T.Material>()
    car.traverse(n => { if (n instanceof T.Mesh) materials.add(n.material) })
    other.traverse(n => { if (n instanceof T.Mesh && materials.has(n.material)) throw Error('Shared material') })
    const g = scan(car)
    const p = g.attributes.position, uv = g.attributes.uv1
    const x = p.getX(0)
    car.bodywork.dent(new T.Vector3().fromBufferAttribute(p,0),new T.Vector3(1,0,0),50)
    expect(p.getX(0)).toBeLessThan(x)
    expect(scan(car).attributes.uv1).toBe(uv)
    const disposed = vi.fn()
    car.livery!.texture.addEventListener('dispose',disposed)
    car.dispose()
    other.dispose()
    expect(disposed).toHaveBeenCalledOnce()
  }
})
