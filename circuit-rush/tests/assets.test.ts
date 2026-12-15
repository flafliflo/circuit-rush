import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { decodeSky, modelLoader } from '../src/render/Assets'

const fsModule = 'node:fs/promises'

it('reproduces every half-float channel of the original sky', async () => {
  const { readFile } = await import(fsModule)
  const bytes = async (file: string) => new Uint8Array(await readFile(file)).buffer
  const sky = await decodeSky(await bytes('public/assets/hdri/kloofendal_2k_rgbe.png'))
  const original = new HDRLoader().parse(await bytes('assets-src/hdri/kloofendal_2k.hdr'))
  expect([sky.image.width, sky.image.height]).toEqual([original.width, original.height])
  expect(sky.type).toBe(original.type)
  expect(sky.mapping).toBe(T.EquirectangularReflectionMapping)
  expect(sky.colorSpace).toBe(T.LinearSRGBColorSpace)
  expect(sky.flipY).toBe(true)
  expect([sky.minFilter, sky.magFilter, sky.generateMipmaps]).toEqual([T.LinearFilter, T.LinearFilter, false])
  const pixels = sky.image.data as Uint16Array
  expect(pixels.length).toBe(original.data.length)
  expect(pixels.findIndex((value, i) => value !== original.data[i])).toBe(-1)
})

it('parses all five embedded models and the car atlas without secondary fetches', async () => {
  const { readFile } = await import(fsModule)
  const bitmap = vi.fn(async () => ({ width: 1, height: 1 }))
  const request = vi.fn()
  vi.stubGlobal('self', globalThis)
  vi.stubGlobal('createImageBitmap', bitmap)
  vi.stubGlobal('fetch', request)
  try {
    for (const name of ['sports_car', 'sports_car_white', 'pine_trees', 'traffic_cone', 'tire_stack']) {
      const json = await readFile('public/assets/models/' + name + '.json', 'utf8')
      const { scene } = await modelLoader().parseAsync(json, '')
      expect(scene.getObjectByProperty('isMesh', true)).toBeDefined()
    }
    expect(bitmap).toHaveBeenCalledOnce()
    expect(request).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})
