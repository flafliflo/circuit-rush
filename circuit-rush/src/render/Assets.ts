import { biomeFiles, commonGround } from '../world/biomes'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { graphics } from './GraphicsConfig'

const models = new Map<string, T.Group>()
export const textures = new Map<string, T.Texture>()
export const assets = { models, skies: new Map<string, T.DataTexture>(), ready: false }

// Three normally fetches data URIs. Decode them locally under connect-src 'self'.
function embeddedBytes(uri: string) {
  const data = atob(uri.split(',')[1])
  const bytes = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i)
  return bytes
}

export function modelLoader() {
  return new GLTFLoader().register(parser => {
    parser.loadBuffer = async index => embeddedBytes(parser.json.buffers[index].uri).buffer
    return {
      name: 'EmbeddedAssets',
      loadTexture(index) {
        const source = parser.json.textures[index].source
        const loader = new T.ImageBitmapLoader()
        loader.load = (uri, done, _, fail) => {
          const blob = new Blob([embeddedBytes(uri)], { type: parser.json.images[source].mimeType })
          createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(done, fail)
        }
        return parser.loadTextureImage(index, source, loader)
      }
    }
  })
}

// convert-sky.mjs writes a single unfiltered RGBA8 IDAT. Inflate it directly
// because canvas premultiplication would round RGB using the exponent as alpha.
export async function decodeSky(png: ArrayBuffer) {
  const header = new DataView(png)
  const width = header.getUint32(16), height = header.getUint32(20)
  if (header.getUint16(24) !== 0x0806 || header.getUint32(37) !== 0x49444154) {
    throw Error('Expected RGBE PNG from convert-sky.mjs')
  }
  const compressed = new Uint8Array(png, 41, header.getUint32(33))
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'))
  const rows = new Uint8Array(await new Response(stream).arrayBuffer())
  if (rows.length !== height * (width * 4 + 1)) throw Error('Invalid RGBE dimensions')
  const data = new Uint16Array(width * height * 4)
  const one = T.DataUtils.toHalfFloat(1)
  let offset = 0, dest = 0
  for (let y = 0; y < height; y++) {
    if (rows[offset++] !== 0) throw Error('Expected unfiltered RGBE scanlines')
    for (let x = 0; x < width; x++) {
      const scale = 2 ** (rows[offset + 3] - 128) / 255
      for (let c = 0; c < 3; c++) {
        data[dest++] = T.DataUtils.toHalfFloat(Math.min(rows[offset++] * scale, 65504))
      }
      offset++
      data[dest++] = one
    }
  }
  const texture = new T.DataTexture(data, width, height, T.RGBAFormat, T.HalfFloatType)
  texture.mapping = T.EquirectangularReflectionMapping
  texture.colorSpace = T.LinearSRGBColorSpace
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.generateMipmaps = false
  texture.flipY = true
  texture.needsUpdate = true
  return texture
}

const requests = new Map<string, Promise<void>>()

async function load(file: string) {
  const url = new URL('../assets/' + file, document.baseURI).href
  const name = file.split('/')[1].split('.')[0]
  if (file.startsWith('models/')) {
    models.set(name, (await modelLoader().loadAsync(url)).scene)
  } else if (file.startsWith('hdri/')) {
    const response = await fetch(url)
    if (!response.ok) throw Error(response.statusText)
    assets.skies.set(name.replace('_rgbe', ''), await decodeSky(await response.arrayBuffer()))
  } else {
    const texture = await new T.TextureLoader().loadAsync(url)
    const key = name.replace('_1k', '')
    if (key.endsWith('_diff')) texture.colorSpace = T.SRGBColorSpace
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.repeat.setScalar(1 / graphics.tileSize)
    textures.set(key, texture)
  }
}

async function loadFiles(files: string[]) {
  await Promise.allSettled(files.map(file => {
    if (!requests.has(file)) requests.set(file, load(file))
    return requests.get(file)
  }))
}

export function loadBiome(id: string, quality: number) {
  return loadFiles(biomeFiles(id, quality))
}

export async function loadAssets() {
  const files = ['sports_car', 'sports_car_white', 'traffic_cone', 'tire_stack'].map(n => 'models/' + n + '.json')
  for (const name of commonGround) for (const channel of ['diff', 'nor_gl', 'rough'])
    files.push('textures/' + name + '_' + channel + '_1k.jpg')
  await loadFiles(files)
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
