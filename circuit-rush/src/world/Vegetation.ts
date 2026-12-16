import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Kind } from './Clearance'
import { Instances, solid } from './Instances'

// Bridson active list with multiple independent seeds along the lap so even
// disconnected strips between hairpins get candidates.
function scatter(objects: Instances, spacing: number, count: number, accept: (p: T.Vector3) => boolean) {
  const { random, track } = objects.land
  const active: T.Vector3[] = []
  const cells = new Map<number, T.Vector3>()
  const unit = spacing / Math.SQRT2
  function insert(p: T.Vector3) {
    const x = Math.floor(p.x / unit), z = Math.floor(p.z / unit)
    for (let i = x - 2; i <= x + 2; i++) for (let j = z - 2; j <= z + 2; j++) {
      const other = cells.get(i * 65536 + j)
      if (other && (p.x - other.x) ** 2 + (p.z - other.z) ** 2 < spacing ** 2) return false
    }
    if (!accept(p)) return false
    active.push(p)
    cells.set(x * 65536 + z, p)
    return true
  }
  const grass = spacing < 1
  for (let i = 0; i < (grass ? 3600 : 165) && cells.size < count; i++) {
    const t = random(), side = random() > .5 ? 1 : -1
    insert(track.offset(t, side * (track.barrier(t, side) + (grass ? 3 + random() * 20 : 18 + random() * 114))))
  }
  while (active.length && cells.size < count) {
    const i = Math.floor(random() * active.length), p = active[i]
    let placed = false
    for (let k = 0; k < 14; k++) {
      const a = random() * 2 * Math.PI, r = spacing * Math.sqrt(1 + random() * 3)
      if (insert(new T.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r))) {
        placed = true
        break
      }
    }
    if (!placed) {
      active[i] = active[active.length - 1]
      active.pop()
    }
  }
}

export function vegetation(objects: Instances) {
  const { biome, quality, grid, track, random, grassy, noise, heightAt } = objects.land
  const kinds: Record<string, Kind> = {
    palm_tree: 'palm', palm_tree_variante: 'palm', rocks_set: 'stone', rock: 'rock', cactus: 'cactus', bushes: 'bush'
  }
  for (const layer of biome.scatter) {
    const { model, height, spacing, count } = layer
    if (!objects.shapes.has(model)) continue
    const kind = kinds[model] ?? 'tree'
    const target = Math.round(count * [.24, .71, 1][quality])
    if (kind === 'cactus') {
      scatter(objects, spacing * 5, Math.ceil(target / 3), p => {
        const group = 2 + Math.floor(random() * 4)
        let placed = 0
        for (let i = 0; i < group; i++) {
          const angle = i * 2 * Math.PI / group
          const q = new T.Vector3(p.x + spacing * Math.sin(angle), 0, p.z + spacing * Math.cos(angle))
          if (objects.place(model, kind, q, angle, height * (.65 + .6 * random()))) placed++
        }
        return placed > 0
      })
      continue
    }
    scatter(objects, spacing, target, p => {
      const distance = grid.distance[grid.index(p.x, p.z)]
      if (distance > 165 || biome.horizon === 'fields' && distance < 65) return false
      if (kind === 'tree' && noise.noise(p.x / 74, p.z / 74) < -.26) return false
      if (kind === 'palm' && biome.horizon === 'islands' && heightAt(p.x, p.z) > 20 && random() > .25) return false
      const shade = biome.horizon === 'park' && kind === 'tree' ? random() > .4 ? 0xffb35b : 0xffdd86
        : track.weather?.frozen ? 0xc8d8ed : 0xffffff
      return !!objects.place(model, kind, p, random() * 6.28, height * (.68 + .6 * random()), shade)
    })
  }
  if (!quality || !biome.grass || track.weather?.frozen) return
  const cards = mergeGeometries([0, 1, 2].map(i => new T.PlaneGeometry(.9, 1).translate(0, .5, 0).rotateY(i * Math.PI / 3)))
  const pixels = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < 32; i++) {
    const h = 10 + random() * 22, lean = random() * 8 - 4
    for (let y = 0; y < h; y++) {
      const x = Math.floor(i + lean * y / h)
      if (x >= 0 && x < 32) pixels.set([110 + y * 3, 132 + y * 3, 48 + y * 2, 255], (y * 32 + x) * 4)
    }
  }
  const map = new T.DataTexture(pixels, 32, 32)
  map.colorSpace = T.SRGBColorSpace
  map.needsUpdate = true
  objects.shapes.set('tuft', solid(cards, new T.MeshBasicMaterial({ map, alphaTest: .5, side: T.DoubleSide }), .1))
  scatter(objects, .64, quality === 2 ? 28000 : 12000, p => {
    const d = grid.distance[grid.index(p.x, p.z)]
    return d >= 6 && d <= 23 && grassy(p.x, p.z) && !!objects.place('tuft', 'grass', p, random() * 3, .2 + .32 * random())
  })
}
