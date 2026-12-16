import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Instances, solid } from './Instances'
import { wrap, Track } from './Track'
import type { Kind } from './Clearance'

type Block = [number, number, number, number, number, number, number]

function structure(blocks: Block[]) {
  const parts = blocks.map(([color, x, y, z, w, h, d]) => {
    const g = new T.BoxGeometry(w, h, d).translate(x, y, z)
    const c = new T.Color(color)
    const colors = new T.Float32BufferAttribute(new Float32Array(72), 3)
    for (let i = 0; i < 24; i++) colors.setXYZ(i, c.r, c.g, c.b)
    return g.setAttribute('color', colors)
  })
  const g = mergeGeometries(parts)
  g.computeBoundingBox()
  const center = g.boundingBox!.getCenter(new T.Vector3())
  g.translate(-center.x, -g.boundingBox!.min.y, -center.z)
  return solid(g, new T.MeshStandardMaterial({ vertexColors: true }))
}

function canvasMap(draw: (g: CanvasRenderingContext2D) => void, width = 256, height = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

function raceShapes(objects: Instances) {
  const { shapes } = objects
  const dark = 0x182839, white = 0xe8edf2, lime = 0xceff32
  const stand: Block[] = [[dark, 0, 11, 0, 21, .5, 12], [dark, 0, 5, -5.6, 21, 10, .4]]
  for (let j = 0; j < 9; j++) {
    const h = 2 + j * .78
    stand.push([j % 3 ? 0x2762a5 : white, 0, h / 2, 5 - j * 1.2, 21, h, 1.2])
  }
  for (const x of [-10, 10]) stand.push([dark, x, 5.5, 5, .25, 11, .25])
  shapes.set('grandstand', structure(stand))
  const fence: Block[] = []
  for (let x = -10; x <= 10; x += 4) fence.push([dark, x, 3.2, 0, .12, 6.4, .13])
  for (let y = 2; y <= 6.5; y += .45) fence.push([0x8696a5, 0, y, 0, 20, .045, .05])
  shapes.set('catch', structure(fence))
  shapes.set('garage', structure([[dark, 0, 5, 0, 10, 10, 11], [0x478497, 0, 7, 5.6, 9.6, 2.4, .3],
    [white, 0, 10, 0, 10, .6, 14], [lime, 0, 9.8, 6.9, 10, .5, .2], [0x83939a, 0, 3, 5.6, 9, 5, .6]]))
  shapes.set('marshal', structure([[0xff6b19, 0, 1.7, 0, 2.5, 3.4, 2], [dark, 0, 4, 0, 2.3, 1.3, 1.8],
    [white, 0, 4.8, 0, 3, .25, 2.5], [white, 0, 3, 1, 2.5, .35, .1]]))
  shapes.set('mast', structure([[dark, 0, 5, 0, .24, 10, .24]]))
  shapes.set('bulb', solid(new T.BoxGeometry(1.5, .45, .7).translate(0, .225, 0),
    new T.MeshBasicMaterial({ color: new T.Color(6, 4, 1.7) })))
  const sign = canvasMap(g => {
    g.fillStyle = '#112440'
    g.fillRect(0, 0, 512, 96)
    g.fillStyle = '#ceff32'
    g.font = 'italic 900 66px Arial'
    g.textAlign = 'center'
    g.fillText(objects.land.biome.horizon === 'peaks' ? 'ALPEN KLANG' : '/// VELOX', 256, 72)
  }, 512, 96)
  shapes.set('sponsor', solid(new T.PlaneGeometry(11, 2.3).translate(0, 3.95, 0),
    new T.MeshBasicMaterial({ map: sign, side: T.DoubleSide })))
}

// Score bends by change of direction and the straight leading into them.
function brakingZones(track: Track) {
  const candidates = track.samples.map((_, i) => {
    const t = i / track.samples.length
    const bend = track.tangentAt(t - 18 / track.length).distanceTo(track.tangentAt(t + 18 / track.length))
    let straight = 0
    for (let d = 55; d <= 330 && track.curvatureAt(t - d / track.length) < .004; d += 25) straight++
    return { t, score: bend * (1 + straight) }
  }).sort((a, b) => b.score - a.score)
  const zones: number[] = []
  for (const { t } of candidates) {
    if ([track.definition.startT, ...zones].every(u => Math.abs(wrap(t - u + .5) - .5) * track.length > 225)) zones.push(t)
    if (zones.length === 6) break
  }
  return zones
}

export function scenery(objects: Instances) {
  const { track, biome, random, quality, grid } = objects.land
  const { startT } = track.definition
  const { length, pitSide } = track
  const type = biome.horizon
  raceShapes(objects)
  function road(name: string, kind: Kind, t: number, side: number, gap: number, height?: number, preview = false) {
    const shape = objects.shapes.get(name)
    if (!shape) return
    const h = height ?? shape.h
    const normal = track.left(t).multiplyScalar(-side)
    const yaw = Math.atan2(normal.x, normal.z)
    const p = track.offset(t, side * (track.barrier(t, side) + gap + shape.d * h / shape.h / 2))
    return objects.place(name, kind, p, yaw, h, 0xffffff, preview)
  }
  function spectator(t: number, side: number) {
    for (const gap of [12, 18, 23]) {
      if (!road('grandstand', 'stand', t, side, gap, undefined, true)) continue
      if (!road('catch', 'fence', t, side, 1.55)) return false
      return !!road('grandstand', 'stand', t, side, gap)
    }
    return false
  }
  for (let i = -3; i <= 3; i++) {
    spectator(startT + i * 26 / length, -pitSide)
    road('garage', 'pit', startT + i * 14 / length, pitSide, 4)
  }
  const zones = brakingZones(track)
  let stands = 0
  for (const t of zones) {
    let placed = false
    for (const metres of [65, 92, 120, 42]) {
      const u = t - metres / length
      if (spectator(u, -pitSide)) {
        placed = true
        break
      }
    }
    if (placed && ++stands === (type === 'fields' ? 5 : 2)) break
  }
  const posts = Math.round(length / 320)
  for (let i = 0; i < posts; i++) {
    const t = (i + .5) / posts, side = i % 2 ? 1 : -1
    const near = zones.find(u => Math.abs((u - t) * length - 75) < 30)
    for (const delta of [0, 22, -22, 35, -35]) {
      const u = near && !delta ? near - 75 / length : t + delta / length
      if (road('marshal', 'marshal', u, side, 2.5) || road('marshal', 'marshal', u, -side, 2.5)) break
    }
  }
  if (track.night || type === 'fields') {
    const count = Math.round(length / 32)
    const pole = objects.shapes.has('street_light') ? 'street_light' : 'mast'
    const h = type === 'mesas' ? 16 : 10
    // The emitter belongs to the pole's checked footprint.
    const shape = objects.shapes.get(pole)!
    const bulb = objects.shapes.get('bulb')!
    const g = bulb.parts[0].geometry.scale(shape.h / h, shape.h / h, shape.h / h).translate(0, shape.h * .97, 0)
    shape.parts.push({ geometry: g, material: bulb.parts[0].material })
    shape.w = Math.max(shape.w, bulb.w * shape.h / h)
    shape.d = Math.max(shape.d, bulb.d * shape.h / h)
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1
      const lamp = road(pole, 'lamp', i / count, side, 5, h) ?? road(pole, 'lamp', i / count, -side, 5, h)
      if (lamp) objects.lamps.push(new T.Vector3().setFromMatrixPosition(lamp.matrix).add(new T.Vector3(0, h, 0)))
    }
  }
  for (let m = 0; m < length; m += type === 'fields' ? 38 : 79) {
    const t = m / length
    if (track.curvatureAt(t) < .005) road('sponsor', 'ad', t, random() < .5 ? 1 : -1, 1.4)
  }
  for (let m = -80; m <= 80; m += 8) road('traffic_cone', 'cone', startT + m / length, -pitSide, 2.5, .85)
  for (let m = 0; m < length; m += quality ? 17 : 55) {
    const t = m / length
    const turn = track.tangentAt(t + .002).dot(track.left(t))
    const side = turn > 0 ? -1 : 1
    if (Math.abs(turn) > .06 || track.wall(t, side)) road('tire_stack', 'tire', t, side, .75, 1.15)
  }

  function landmark(name: string, t: number, height: number, side: number) {
    if (!objects.shapes.has(name)) return
    for (let i = 0; i < 60; i++) for (const sign of [side, -side]) {
      const u = t + (i % 2 ? i : -i) * .004
      if (road(name, 'landmark', u, sign, 48 + i % 4 * 9, height)) return
    }
  }
  landmark('light_house', .27, 29, 1)
  landmark('barn', .28, 12, -1)
  landmark('windmill', .63, 23, 1)
  if (type === 'fields') {
    objects.shapes.set('flag', structure([[0xbcc5d0, 0, 6, 0, .14, 12, .14],
      [0xec4127, 1.6, 11, 0, 3.2, 2, .06], [0xffffff, 1.6, 11, 0, 1, 2, .08]]))
    for (let i = 0; i < 64; i++) road('flag', 'pasture', i / 64, 1, 13)
  }
  if (type === 'park' || type === 'peaks') {
    const hide = 0xf6eee0, brown = 0x5a3624
    const cow: Block[] = [[hide, 0, 1, 0, 1.85, .82, .78], [brown, .16, 1, 0, .61, .85, .81],
      [brown, .97, 1.34, 0, .57, .55, .55], [0xddaa91, 1.21, 1.17, 0, .33, .27, .49]]
    for (const x of [-.68, .68]) for (const z of [-.26, .26]) cow.push([brown, x, .35, z, .16, .7, .16])
    objects.shapes.set('cow', structure(cow))
    for (let i = 0; i < 90; i++) {
      const t = .24 + i * .003
      const p = track.offset(t, -track.barrier(t, -1) - 35 - (i % 4) * 6)
      if (objects.land.grassy(p.x, p.z)) objects.place('cow', 'animal', p, i * 1.35, 1.7)
    }
  }
  if (type === 'islands') {
    objects.shapes.set('villa', structure([[0xfffaf0, 0, 5, 0, 13, 10, 10],
      [0xc45c42, 0, 10, 0, 14, .9, 11], [0x40718a, 0, 7, 5, 10, 2, .3]]))
    for (let i = 0; i < 38; i++) {
      road(i % 3 ? 'villa' : 'small_building', 'house', .62 + i * .009, -1, 25 + random() * 24, 9 + random() * 4)
    }
  }
  if (biome.water) {
    const { min, max } = grid.bounds
    for (let x = min.x + 380; x < max.x - 350; x += 85) {
      objects.place('sail_boat', 'boat', new T.Vector3(x, 0, -145 - random() * 95), random() * 6, 12)
    }
    for (let z = -55; z > -140; z -= 2) {
      if (objects.place('dock_long', 'boat', new T.Vector3(280, 0, z), 0, 2)) break
    }
  }
  if (type === 'skyline') {
    objects.shapes.set('crane', structure([[0xe57833, 0, 22, 0, 2, 44, 2],
      [0xe57833, 7, 40, 0, 44, 1.6, 2], [0xd7dfe6, -9, 38, 0, 7, 3, 4],
      [0x262732, 26, 31, 0, .18, 17, .18], [0xe57833, 26, 22, 0, 2, 1, 1]]))
    for (let i = 0; i < 5; i++) objects.place('crane', 'city', new T.Vector3(45 + i * 110, 0, -34), .14, 44)
    const windows = canvasMap(g => {
      g.fillStyle = '#152036'
      g.fillRect(0, 0, 256, 256)
      for (let y = 0; y < 256; y += 16) for (let x = 0; x < 256; x += 32) {
        g.fillStyle = random() > .65 ? '#fcd792' : random() > .7 ? '#8fcaf6' : '#253455'
        g.fillRect(x + 5, y + 4, 22, 8)
      }
    })
    objects.shapes.set('block', solid(new T.BoxGeometry(.31, 1, .32).translate(0, .5, 0),
      new T.MeshStandardMaterial({ map: windows, emissive: 0xffffff, emissiveMap: windows, emissiveIntensity: .85 })))
    for (let x = -245; x < 1050; x += 36) for (let z = 18; z < 820; z += 36) {
      const p = new T.Vector3(x, 0, z)
      const near = grid.distance[grid.index(x, z)] < 41
      const name = near ? random() > .5 ? 'small_building' : 'large_building' : random() > .84 ? 'skyscraper' : 'block'
      const center = Math.max(0, 1 - Math.hypot(x - 520, z - 360) / 470)
      objects.place(name, 'city', p, 0, near ? 11 + random() * 8 : 33 + center * 32 + random() * 37,
        name === 'block' ? [0xfff5da, 0x93acff, 0xbcdae7][Math.abs(x + z) % 5 % 3] : 0xffffff)
    }
  }
  if (type === 'mesas') {
    // The shallow pool and the surrounding palms share a reserved, flat lot.
    const pool = solid(new T.CylinderGeometry(1, 1, .32, 32).scale(14, 1, 9).translate(0, .16, 0),
      new T.MeshStandardMaterial({ color: 0x3199a7, roughness: .08 }))
    objects.shapes.set('oasis', pool)
    for (let i = 0; i < 45; i++) {
      const t = .55 + i * .004
      const oasis = road('oasis', 'house', t, 1, 21)
      if (!oasis) continue
      for (let j = 0; j < 12; j++) {
        const a = j * Math.PI / 6
        const palm = new T.Vector3(oasis.x + 24 * Math.cos(a), 0, oasis.z + 24 * Math.sin(a))
        objects.place('palm_tree', 'palm', palm, a, 10)
      }
      break
    }
  }
  if (type === 'bowl') {
    objects.shapes.set('wall', solid(new T.IcosahedronGeometry(1, 0).scale(.36, .5, .28).translate(0, .5, 0),
      new T.MeshStandardMaterial({ color: 0x726d67, flatShading: true })))
    for (let i = 0; i < 44; i++) road('wall', 'cliff', .24 + i * .009, 1, 19, 22 + 17 * random())
  }
  for (let i = 0; i < 90; i++) {
    const t = i / 90
    road('fence_holz', 'pasture', t, 1, 14, 1.8)
    road('hedge', 'bush', t, -1, 9, 3)
    road('metal_fence', 'pasture', t, 1, 12, 3)
    if (i % 4 === 0) road('hay', 'house', t, -1, 35, 2)
    if (i % 6 === 0) road('tent', 'house', t, -1, 36, 4)
  }
}
