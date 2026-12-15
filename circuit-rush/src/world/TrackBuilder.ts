import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Track } from './Track'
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
  function strip(left: number, right: number, color: number, y = 0, friction = 0, bank = false) {
    const v = new Float32Array((n + 1) * 6), idx = new Uint32Array(n * 6)
    const uv = new Float32Array((n + 1) * 4)
    const road = color === 0x383d47
    const runoff = color === 0x65933d && !bank
    const geometry = new T.BufferGeometry()
    let start = 0
    let previous = 0
    for (let i = 0; i <= n; i++) {
      if (runoff) {
        const current = Number(tr.gravel(i / n, left))
        if (current !== previous || i === n) {
          if (i > start) geometry.addGroup(start * 6, (i - start) * 6, previous)
          previous = current
          start = i
        }
      }
      for (let j = 0; j < 2; j++) {
        const distance = j ? right : left
        const p = tr.offset(i / n, distance)
        uv[i * 4 + j * 2] = distance
        uv[i * 4 + j * 2 + 1] = tr.length * i / n
        if (bank && Math.abs(j ? right : left) > 16) p.y = -3.7
        p.y += y; p.toArray(v, i * 6 + j * 3)
      }
      const k = 2 * i
      if (i < n) idx.set([k, k + 2, k + 1, k + 1, k + 2, k + 3], i * 6)
    }
    const g = geometry
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    g.setAttribute('position', new T.BufferAttribute(v, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); g.computeVertexNormals()
    const material = road ? asphalt : runoff ? [grass, gravel] : bank ? grass : paint(color)
    const m = new T.Mesh(g, material); m.receiveShadow = true; scene.add(m)
    if (friction) world.createCollider(R.ColliderDesc.trimesh(v, idx).setFriction(friction))
  }
  strip(-7, 7, 0x383d47, 0, 1)
  const tmp = new T.Object3D()
  for (const s of [-1, 1]) {
    const x = 7 * s
    strip(x - 4.5 + s * 4.5, x + 4.5 + s * 4.5, 0x65933d, 0, .38)
    strip(s > 0 ? 16 : -24, s > 0 ? 24 : -16, 0x65933d, 0, 0, true)
    strip(x * .965 - .09, x * .965 + .09, 0xfefbea, .018)
    const count = 2 * Math.ceil(tr.length / 5)
    for (const rail of [false, true]) {
      const curb = cube.clone()
      const uv = curb.attributes.uv
      for (let index = 0; index < uv.count; index++) uv.setY(index, uv.getY(index) * tr.length / count)
      const mesh = new T.InstancedMesh(rail ? cube : curb, rail ? new T.MeshStandardMaterial() : concrete, count)
      for (let i = 0; i < count; i++) {
        const a = tr.offset(i / count, s * (rail ? 15 : 7.5)), b = tr.offset((i + 1) / count, s * (rail ? 15 : 7.5))
        tmp.position.lerpVectors(a, b, .5); tmp.position.y += rail ? .52 : .012
        tmp.lookAt(b.x, b.y + (rail ? .52 : .012), b.z)
        if (!rail) tmp.rotateZ(Math.atan(tr.slope(i / count)))
        tmp.scale.set(rail ? .24 : 1, rail ? 1.04 : .025, a.distanceTo(b) + .06)
        tmp.updateMatrix(); mesh.setMatrixAt(i, tmp.matrix)
        mesh.setColorAt(i, new T.Color(rail ? (i % 10 < 2 ? 0x293542 : 0xbfcbd3) : i % 2 ? 0xef3434 : 0xffffff))
        if (rail) world.createCollider(R.ColliderDesc.cuboid(.12, .52, tmp.scale.z / 2).setTranslation(tmp.position.x, tmp.position.y, tmp.position.z).setRotation(tmp.quaternion).setFriction(.1))
      }
      mesh.receiveShadow = true; scene.add(mesh)
    }
  }
  const gate = new T.Group(); scene.add(gate); gate.position.copy(tr.pointAt(0))
  for (const s of [-1, 1]) box(gate, 0x182332, 9 * s, 3, 0, .5, 6, .6)
  box(gate, 0x172332, 0, 6, 0, 19, 1.55, .5)
  for (let i = 0; i < 28; i++)for (let j = 0; j < 2; j++) {
    const col = (i + j) % 2 ? 0xffffff : 0x111820
    box(gate, col, i * .5 - 6.75, .018, j * .5, .5, .02, .5)
    box(gate, col, i * .5 - 6.75, 5.75 + j * .5, -.26, .5, .5, .04)
  }
  for (let i = 0; i < 8; i++) {
    const x = i % 2 ? -3 : 3, z = grid(i)
    box(gate, 0xffffff, x, .02, z + 2.4, 3, .02, .13)
    for (const s of [-1, 1]) box(gate, 0xffffff, x + 1.45 * s, .02, z + 1.9, .1, .02, 1)
  }
  batchBoxes(gate)
}
export const grid = (i: number) => -9 - 8 * Math.floor(i / 2) - 2 * (i % 2)
