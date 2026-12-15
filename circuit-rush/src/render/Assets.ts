import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { graphics } from './GraphicsConfig'

const models = new Map<string, T.Group>()
const textures = new Map<string, T.Texture>()
export const assets = { models, sky: null as T.DataTexture | null, ready: false }

// Only the browser entry point loads files. Missing assets fail independently.
export async function loadAssets() {
  const gltf = new GLTFLoader()
  const images = new T.TextureLoader()
  const pending: Promise<void>[] = []
  for (const name of ['sports_car', 'sports_car_white', 'pine_trees', 'traffic_cone', 'tire_stack']) {
    pending.push(gltf.loadAsync('/assets/models/' + name + '.glb').then(result => {
      models.set(name, result.scene)
    }))
  }
  for (const name of ['asphalt_track', 'grass_ground', 'concrete_floor_02', 'gravel_floor']) {
    for (const channel of ['diff', 'nor_gl', 'rough']) {
      const key = name + '_' + channel
      pending.push(images.loadAsync('/assets/textures/' + key + '_1k.jpg').then(texture => {
        if (channel === 'diff') texture.colorSpace = T.SRGBColorSpace
        texture.wrapS = texture.wrapT = T.RepeatWrapping
        texture.repeat.setScalar(1 / graphics.tileSize)
        textures.set(key, texture)
      }))
    }
  }
  pending.push(new HDRLoader().loadAsync('/assets/hdri/kloofendal_2k.hdr').then(texture => {
    texture.mapping = T.EquirectangularReflectionMapping
    assets.sky = texture
  }))
  await Promise.allSettled(pending)
  assets.ready = true
}

export function configureTextures(renderer: T.WebGLRenderer) {
  const limit = renderer.capabilities.getMaxAnisotropy()
  for (const texture of textures.values()) texture.anisotropy = limit
}

export function radialTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(.5, '#ffffffaa')
  gradient.addColorStop(1, '#ffffff00')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(canvas)
}

function noiseTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')!
  context.fillStyle = 'white'
  context.fillRect(0, 0, 256, 256)
  for (let index = 0; index < 26000; index++) {
    context.fillStyle = Math.random() > .5 ? '#0002' : '#0004'
    context.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.setScalar(1 / graphics.tileSize)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

export function surface(name: string, fallback: number) {
  const map = textures.get(name + '_diff')
  return new T.MeshStandardMaterial({
    color: map ? 0xffffff : fallback,
    map: map ?? (assets.ready ? noiseTexture() : null),
    normalMap: textures.get(name + '_nor_gl') ?? null,
    roughnessMap: textures.get(name + '_rough') ?? null
  })
}
