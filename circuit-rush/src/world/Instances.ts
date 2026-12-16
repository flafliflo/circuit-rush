import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { assets } from '../render/Assets'
import { type Footprint, type Kind, seaLevel } from './Clearance'
import { effect, type Land } from './Landscape'

export type Part = { geometry: T.BufferGeometry, material: T.Material }
export type Shape = { parts: Part[], w: number, h: number, d: number, wind: number }
export type Placement = Footprint & { matrix: T.Matrix4, name: string, color: T.Color }
const chunked = new Set<Kind>(['grass', 'tree', 'rock', 'stone', 'bush', 'palm', 'cactus', 'pasture', 'house', 'city', 'lamp', 'tire', 'cliff'])
type Batch = { shape: Shape, items: Placement[] }

export function solid(geometry: T.BufferGeometry, material: T.Material, wind = 0): Shape {
  geometry.computeBoundingBox()
  const size = geometry.boundingBox!.getSize(new T.Vector3())
  return { parts: [{ geometry, material }], w: size.x, h: size.y, d: size.z, wind }
}

// Bake static model nodes into a common unit-height frame. Merge palette-only
// primitives using vertex colours, retaining separate batches for image atlases.
function modelShape(root: T.Group, wind: number): Shape {
  root.updateMatrixWorld(true)
  const bounds = new T.Box3().setFromObject(root)
  const size = bounds.getSize(new T.Vector3()), center = bounds.getCenter(new T.Vector3())
  const scale = 1 / size.y
  const palettes = new Map<T.Texture | null, T.BufferGeometry[]>()
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    const material = node.material as T.MeshStandardMaterial
    const g: T.BufferGeometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone()
    g.applyMatrix4(node.matrixWorld).translate(-center.x, -bounds.min.y, -center.z).scale(scale, scale, scale)
    if (!g.attributes.normal) g.computeVertexNormals()
    for (const attr of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'color'].includes(attr) && !(material.map && attr === 'uv')) g.deleteAttribute(attr)
    }
    const colors = new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    const c = new T.Color()
    for (let i = 0; i < colors.count; i++) {
      c.setHex(0xffffff)
      if (g.attributes.color) c.fromBufferAttribute(g.attributes.color, i)
      c.multiply(material.color)
      colors.setXYZ(i, c.r, c.g, c.b)
    }
    g.setAttribute('color', colors)
    const map = material.map ?? null
    if (!palettes.has(map)) palettes.set(map, [])
    palettes.get(map)!.push(g)
  })
  const parts = Array.from(palettes, ([map, pieces]) => ({
    geometry: mergeGeometries(pieces),
    material: new T.MeshStandardMaterial({ map, vertexColors: true, side: T.DoubleSide, alphaTest: map ? .45 : 0 })
  }))
  return { w: size.x * scale, h: 1, d: size.z * scale, wind, parts }
}

export class Instances {
  readonly shapes = new Map<string, Shape>()
  readonly batches = new Map<string, Batch>()
  readonly clock = new T.Uniform(0)
  readonly lamps: T.Vector3[] = []
  private chunks: { mesh: T.InstancedMesh, distance: number }[] = []
  constructor(readonly land: Land) {
    const { biome, quality } = land
    for (const name of [...biome.props, ...biome.scatter.map(l => l.model), 'traffic_cone', 'tire_stack']) {
      const root = assets.models.get(name)
      if (root) this.shapes.set(name, modelShape(root, quality ? biome.scatter.find(l => l.model === name)?.wind ?? 0 : 0))
    }
  }

  place(name: string, kind: Kind, p: T.Vector3, yaw: number, height: number, color = 0xffffff, preview = false) {
    const shape = this.shapes.get(name)
    if (!shape) return
    const { grid, heightAt } = this.land
    const scale = height / shape.h, { x, z } = p
    const w = shape.w * scale / 2, d = shape.d * scale / 2
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const rotation = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw)
    let y = heightAt(x, z), top = y
    if (kind !== 'grass') {
      for (const u of [-w, w]) for (const v of [-d, d]) {
        const h = heightAt(x + c * u + s * v, z - s * u + c * v)
        y = Math.min(y, h)
        top = Math.max(top, h)
      }
    }
    if (!Number.isFinite(y)) return
    let pad = height * shape.wind
    if (kind === 'tree' || kind === 'palm' || kind === 'animal' || kind === 'house' || kind === 'landmark' || kind === 'rock') {
      const normal = new T.Vector3(heightAt(x - 1, z) - heightAt(x + 1, z), 2,
        heightAt(x, z - 1) - heightAt(x, z + 1)).normalize()
      if (kind === 'rock') {
        rotation.premultiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), normal))
        pad += Math.hypot(w, d, height) * Math.sqrt(2 - 2 * normal.y)
      } else {
        const flat = kind === 'animal' || kind === 'house' || kind === 'landmark'
        if (normal.y < Math.cos((flat ? 10 : 30) * Math.PI / 180) || flat && top - y > .36 * Math.hypot(w, d)) return
      }
    }
    const footprint = { kind, x, z, yaw, halfWidth: w + pad, halfDepth: d + pad }
    if (!grid.place(footprint, !preview)) return
    const base = kind === 'boat' ? seaLevel - .12 : y - Math.min(.14, height * .07)
    const matrix = new T.Matrix4().compose(new T.Vector3(x, base, z), rotation, new T.Vector3().setScalar(scale))
    const item = { ...footprint, matrix, name, color: new T.Color(color) }
    if (!preview) {
      const local = chunked.has(kind)
      const size = kind === 'grass' ? 80 : 160
      const key = local ? name + ':' + Math.floor(x / size) + ':' + Math.floor(z / size) : name
      if (!this.batches.has(key)) this.batches.set(key, { shape, items: [] })
      this.batches.get(key)!.items.push(item)
    }
    return item
  }

  render(scene: T.Scene) {
    const { quality } = this.land
    for (const { shape, items } of this.batches.values()) for (const { geometry, material } of shape.parts) {
      const { kind, name } = items[0]
      if (shape.wind) effect(material, 'sway-' + shape.wind, shader => {
        shader.uniforms.elapsed = this.clock
        shader.vertexShader = 'uniform float elapsed;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          float sway = sin(elapsed*1.7 + dot(instanceMatrix[3].xz,vec2(.13,.11)));
          transformed.x += sway * ${shape.wind} * position.y * position.y;
          ${kind === 'grass' ? 'transformed.y *= 1. - smoothstep(32., 61., distance(cameraPosition, instanceMatrix[3].xyz));' : ''}
        `)
      })
      const mesh = new T.InstancedMesh(geometry, material, items.length)
      mesh.name = name
      mesh.userData.placements = items
      items.forEach((item, i) => {
        mesh.setMatrixAt(i, item.matrix)
        mesh.setColorAt(i, item.color)
      })
      mesh.receiveShadow = !!quality
      mesh.castShadow = !!quality && kind !== 'grass' && kind !== 'stone'
      mesh.computeBoundingSphere()
      const distance = kind === 'grass' ? 62 : name === 'block' || name === 'skyscraper' || name === 'crane' ? [235, 335, 410][quality]
        : kind === 'lamp' ? 330 : [90, 145, 185][quality]
      if (chunked.has(kind)) this.chunks.push({ mesh, distance })
      scene.add(mesh)
    }
  }

  follow(p: T.Vector3) {
    this.clock.value = performance.now() / 1000
    for (const { mesh, distance } of this.chunks) {
      mesh.visible = mesh.boundingSphere!.distanceToPoint(p) <= distance
    }
  }
}
