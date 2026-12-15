import * as T from 'three'
import { regions, type Design, type Layer, type Region } from './Design'

// Canvas coordinates in metres. Each rectangle includes a gutter around the body.
const span = 8
export const tiles: Record<Region, [number,number,number,number]> = {
  Oben: [1.25,2.5,2.5,5], Links: [5.25,1,5,2], Rechts: [5.25,3.1,5,2],
  Front: [1.25,6.2,2.5,2], Heck: [4,6.2,2.5,2]
}
export function locate(uv: T.Vector2) {
  for (const region of regions) {
    const [cx,cy,w,h] = tiles[region]
    const x = uv.x * span - cx, y = uv.y * span - cy
    if (Math.abs(x) <= w/2 && Math.abs(y) <= h/2) return { region, x, y }
  }
}

// Non-indexed triangles let neighbours choose different tiles at a seam.
// +X is the driver's left, +Z the nose. CanvasTexture.flipY is disabled.
export function project(geometry: T.BufferGeometry) {
  if (geometry.index) geometry = geometry.toNonIndexed()
  const positions = geometry.attributes.position
  const uv = new T.BufferAttribute(new Float32Array(positions.count * 2), 2)
  const triangle = new T.Triangle(), normal = new T.Vector3()
  const vertices = [triangle.a,triangle.b,triangle.c]
  for (let i = 0; i < positions.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      vertices[j].fromBufferAttribute(positions,i+j)
    }
    triangle.getNormal(normal)
    const nx = Math.abs(normal.x), ny = Math.abs(normal.y), nz = Math.abs(normal.z)
    const region = ny >= nx && ny >= nz ? 'Oben' : nx > nz ?
      (normal.x > 0 ? 'Links' : 'Rechts') : (normal.z > 0 ? 'Front' : 'Heck')
    const [cx,cy] = tiles[region]
    for (let j = 0; j < 3; j++) {
      const { x,y,z } = vertices[j]
      const u = region === 'Links' ? -z : region === 'Rechts' ? z : region === 'Front' ? x : -x
      uv.setXY(i+j,(cx+u)/span,(cy-(region === 'Oben' ? z : y))/span)
    }
  }
  geometry.setAttribute('uv1',uv)
  return geometry
}

export function opposite(region: Region) {
  return region === 'Links' ? 'Rechts' : region === 'Rechts' ? 'Links' : region
}

function draw(ctx: CanvasRenderingContext2D, l: Layer, mirrored: boolean, image?: HTMLImageElement) {
  const sign = mirrored ? -1 : 1
  ctx.save()
  ctx.translate(sign*l.x,l.y)
  ctx.rotate(sign*l.angle*Math.PI/180)
  ctx.scale(l.width,l.height)
  ctx.fillStyle = l.color
  switch (l.type) {
    case 'Bild':
      if (image?.naturalWidth) {
        ctx.scale(sign,1)
        ctx.drawImage(image,-.5,-.5,1,1)
      }
      break
    case 'Kreis':
      ctx.beginPath()
      ctx.arc(0,0,.5,0,2*Math.PI)
      ctx.fill()
      break
    case 'Text':
    case 'Startnummer':
      if (l.type === 'Startnummer') {
        ctx.fillRect(-.5,-.5,1,1)
        ctx.fillStyle = new T.Color(l.color).getHSL({h:0,s:0,l:0}).l > .35 ? '#101724' : '#ffffff'
        ctx.scale(.85,.8)
      }
      ctx.scale(.01,.01)
      ctx.font = '900 120px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(l.text,0,4,100)
      break
    default: ctx.fillRect(-.5,-.5,1,1)
  }
  ctx.restore()
}

export class Livery {
  readonly canvas = document.createElement('canvas')
  readonly texture: T.CanvasTexture
  private images = new Map<string,HTMLImageElement>()
  private current: Design
  constructor(design: Design, size: number, anisotropy: number) {
    this.current = design
    this.canvas.width = this.canvas.height = size
    this.texture = new T.CanvasTexture(this.canvas)
    this.texture.channel = 1
    this.texture.flipY = false
    this.texture.colorSpace = T.SRGBColorSpace
    this.texture.anisotropy = anisotropy
    this.paint(design)
  }

  paint(d: Design) {
    this.current = d
    const ctx = this.canvas.getContext('2d')!, scale = this.canvas.width/span
    ctx.setTransform(scale,0,0,scale,0,0)
    ctx.fillStyle = d.paint
    ctx.fillRect(0,0,span,span)
    for (const region of regions) {
      const [cx,cy,w,h] = tiles[region]
      ctx.save()
      ctx.translate(cx,cy)
      ctx.beginPath()
      ctx.rect(-w/2,-h/2,w,h)
      ctx.clip()
      if (d.twoTone) {
        ctx.fillStyle = d.roof
        if (region === 'Oben') ctx.fillRect(-w/2,-.75,w,1.85)
        else ctx.fillRect(-w/2,-h/2,w,h/2-.35)
      }
      for (const l of d.layers) {
        const mirrored = region !== l.region
        if (mirrored && (!l.mirror || region !== opposite(l.region))) continue
        if (l.image && !this.images.has(l.image)) {
          const image = new Image()
          this.images.set(l.image,image)
          image.onload = () => this.paint(this.current)
          image.src = l.image
        }
        draw(ctx,l,mirrored,l.image ? this.images.get(l.image) : undefined)
      }
      ctx.restore()
    }
    this.texture.needsUpdate = true
  }

  dispose() {
    for (const image of this.images.values()) image.onload = null
    this.images.clear()
    this.texture.dispose()
  }
}
