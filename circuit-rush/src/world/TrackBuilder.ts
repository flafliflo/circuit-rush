import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Track, Surface, curbWidth } from './Track'
import { surface } from '../render/Assets'
export const cube = new T.BoxGeometry()
const paints = new Map<number, T.MeshStandardMaterial>()
export function paint(color: number) {
  if (!paints.has(color)) paints.set(color, new T.MeshStandardMaterial({ color }))
  return paints.get(color)!
}
export function box(root: T.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  const m = new T.Mesh(cube, paint(color))
  m.position.set(x, y, z); m.scale.set(w, h, d); m.castShadow = m.receiveShadow = true; root.add(m)
  return m
}
// Statische Details mit gleicher Geometrie in einem Draw Call zeichnen.
export function batchBoxes(root: T.Object3D) {
  const boxes = root.children.filter((m): m is T.Mesh<T.BoxGeometry, T.MeshStandardMaterial> =>
    m instanceof T.Mesh && !(m instanceof T.InstancedMesh) && m.geometry === cube)
  if (!boxes.length) return
  const group = new T.InstancedMesh(cube, new T.MeshStandardMaterial(), boxes.length)
  boxes.forEach((m, i) => {
    m.updateMatrix()
    group.setMatrixAt(i, m.matrix)
    group.setColorAt(i, m.material.color)
    root.remove(m)
  })
  group.castShadow = group.receiveShadow = true
  root.add(group)
}
export function buildTrack(scene: T.Scene, world: R.World, tr: Track) {
  const n = Math.ceil(tr.length / .8)
  const asphalt = surface('asphalt_track', 0x383d47)
  const grass = surface('grass_ground', 0x65933d)
  const gravel = surface('gravel_floor', 0xb6a589)
  const concrete = surface('concrete_floor_02', 0xffffff)
  const { id, startT } = tr.definition
  asphalt.name = 'RaceAsphalt'
  if (id === 'street') asphalt.roughness = .28
  const ground = id === 'desert' ? paint(0xd7ae72) : id === 'street' ? concrete : grass
  const edges = Array.from({ length: n + 1 }, (_, i) => tr.width(i / n) / 2)
  function strip(left: number[], right: number[], materials: T.Material[], y = 0, shoulder = 0) {
    const vertices = new Float32Array((n + 1) * 6)
    const indices = new Uint32Array(n * 6)
    const uv = new Float32Array((n + 1) * 4)
    const geometry = new T.BufferGeometry()
    let start = 0, previous = 0
    for (let i = 0; i <= n; i++) {
      const t = i / n
      if (shoulder) {
        const surface = tr.surfaceAt(t, shoulder * (edges[i] + curbWidth + .1))
        const current = surface === Surface.Gravel ? 1 : surface === Surface.Runoff ? 2 : 0
        if (current !== previous || i === n) {
          if (i > start) geometry.addGroup(start * 6, (i - start) * 6, previous)
          previous = current
          start = i
        }
      }
      for (let j = 0; j < 2; j++) {
        const distance = j ? right[i] : left[i]
        const p = tr.offset(t, distance)
        uv[i * 4 + j * 2] = distance
        uv[i * 4 + j * 2 + 1] = tr.length * t
        p.y += y
        p.toArray(vertices, i * 6 + j * 3)
      }
      const k = 2 * i
      if (i < n) indices.set([k, k + 2, k + 1, k + 1, k + 2, k + 3], i * 6)
    }
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
    geometry.setAttribute('position', new T.BufferAttribute(vertices, 3))
    geometry.setIndex(new T.BufferAttribute(indices, 1))
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, shoulder ? materials : materials[0])
    mesh.receiveShadow = true
    scene.add(mesh)
    if (!y) world.createCollider(R.ColliderDesc.trimesh(vertices, indices).setFriction(1))
  }
  strip(edges.map(x => -x), edges, [asphalt])
  const tmp = new T.Object3D()
  for (const side of [-1, 1]) {
    const inner = edges.map(x => side * x)
    const outer = edges.map((_, i) => side * tr.barrier(i / n, side))
    const curbEdge = inner.map(x => x + side * curbWidth)
    strip(side > 0 ? inner : curbEdge, side > 0 ? curbEdge : inner, [concrete])
    strip(side > 0 ? curbEdge : outer, side > 0 ? outer : curbEdge, [ground, gravel, asphalt], 0, side)
    strip(inner.map(x => x * .965 - .09), inner.map(x => x * .965 + .09), [paint(0xfefbea)], .018)
    for (const rail of [false, true]) {
      const count = 2 * Math.ceil(tr.length / 5)
      const mesh = new T.InstancedMesh(cube, rail ? new T.MeshStandardMaterial() : concrete, count)
      const center = (i: number) => tr.offset(i / count, rail ? side * tr.barrier(i / count, side) : side * (tr.width(i / count) + curbWidth) / 2)
      const fence = new Float32Array((count + 1) * 6)
      const faces = new Uint32Array(count * 6)
      let visibleCount = 0
      for (let i = 0; i < count; i++) {
        const t = i / count
        // A zero-scale curb causes division by zero in the instanced normal shader.
        if (!rail && tr.pitRoad(t, side)) continue
        const a = center(i), b = center(i + 1)
        const wall = rail && tr.wall(t, side)
        const raised = !rail && tr.surfaceAt(t, side * (tr.width(t) / 2 + .5)) === Surface.Sausage
        const height = rail ? wall ? 2.3 : 1.04 : raised ? .08 : .025
        tmp.position.lerpVectors(a, b, .5)
        tmp.position.y += height / 2
        tmp.lookAt(b.x, b.y + height / 2, b.z)
        if (!rail) tmp.rotateZ(Math.atan(tr.slope(t)))
        tmp.scale.set(rail ? wall ? .5 : .24 : curbWidth, height, a.distanceTo(b) + .06)
        tmp.updateMatrix()
        mesh.setMatrixAt(visibleCount, tmp.matrix)
        mesh.setColorAt(visibleCount, new T.Color(rail ? (i % 10 < 2 ? 0x293542 : 0xbfcbd3) : i % 2 ? 0xef3434 : 0xffffff))
        visibleCount++
        if (rail) {
          const k = 2 * i
          fence.set([a.x, a.y - .2, a.z, a.x, a.y + height, a.z], i * 6)
          faces.set([k, k + 1, k + 2, k + 1, k + 3, k + 2], i * 6)
        }
        if (raised) world.createCollider(R.ColliderDesc.cuboid(tmp.scale.x / 2, height / 2, tmp.scale.z / 2)
          .setTranslation(tmp.position.x, tmp.position.y, tmp.position.z).setRotation(tmp.quaternion).setFriction(.1))
      }
      mesh.count = visibleCount
      if (rail) {
        fence.copyWithin(count * 6, 0, 6)
        world.createCollider(R.ColliderDesc.trimesh(fence, faces).setFriction(.1))
      }
      mesh.receiveShadow = true
      scene.add(mesh)
    }
  }
  function frame(t: number) {
    const group = new T.Group()
    scene.add(group)
    tr.pointAt(t, group.position)
    group.lookAt(tr.pointAt(t + .5 / tr.length))
    group.rotateZ(Math.atan(tr.slope(t)))
    return group
  }
  // Paint the entry and exit tapers over the existing drivable shoulder.
  const pit = tr.definition.pitLane
  const lane = new T.Group()
  const yellow = 0xffcf25
  function stripe(s: number, lateral: number, width: number, depth: number, color: number) {
    const t = pit.entryT + s / tr.length
    const d = tr.pitCenter(t) + tr.pitSide * lateral
    const mark = box(lane, color, 0, 0, 0, width, .012, depth)
    tr.offset(t, d, mark.position)
    mark.lookAt(tr.offset(t + .5 / tr.length, d))
    mark.position.y += .045
  }
  for (let s = -12; s < tr.pitLength; s++) {
    const taper = Math.max(0, -s / 12, 1 - (tr.pitLength - s) / 24)
    stripe(s, 2.8 - taper * 6, .28, 1.2, yellow)
    if (s > 6 && s < tr.pitLength - 24) stripe(s, -2.8, .16, 1.1, 0xffffff)
  }
  for (const s of [0, tr.pitLength - 24]) stripe(s, 0, 5.6, .45, 0xffffff)
  for (const sign of [-1, 1]) {
    stripe(tr.boxDistance + sign * 4, 0, 4, .4, yellow)
    stripe(tr.boxDistance, sign * 2, .28, 8, yellow)
  }
  stripe(tr.boxDistance, 0, 3.5, .8, 0xcaff28)
  batchBoxes(lane)
  scene.add(lane)
  const gate = frame(startT)
  const width = tr.width(startT)
  for (const s of [-1, 1]) {
    const margin = s === tr.pitSide ? 8 : 2
    box(gate, 0x182332, (width / 2 + margin) * s, 3, 0, .5, 6, .6)
  }
  box(gate, 0x172332, 3 * tr.pitSide, 6, 0, width + 11, 1.55, .5)
  for (let i = 0; i < Math.round(width * 2); i++) for (let j = 0; j < 2; j++) {
    const col = (i + j) % 2 ? 0xffffff : 0x111820
    const x = i * .5 - width / 2 + .25
    box(gate, col, x, .018, j * .5, .5, .02, .5)
    box(gate, col, x, 5.75 + j * .5, -.26, .5, .5, .04)
  }
  batchBoxes(gate)
  for (let i = 0; i < 8; i++) {
    const row = frame(tr.grid(i)), x = i % 2 ? -3 : 3
    box(row, 0xffffff, x, .02, 2.4, 3, .02, .13)
    for (const s of [-1, 1]) box(row, 0xffffff, x + 1.45 * s, .02, 1.9, .1, .02, 1)
    batchBoxes(row)
  }
}
