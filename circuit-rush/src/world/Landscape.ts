import * as T from 'three'
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { assets, surface } from '../render/Assets'
import { graphics } from '../render/GraphicsConfig'
import { Track } from './Track'
import { paint } from './TrackBuilder'

function instances(scene: T.Scene, name: string, transforms: T.Matrix4[], colors?: T.Color[]) {
  const batches: T.InstancedMesh[] = []
  const model = assets.models.get(name)
  if (!model || !transforms.length) return batches
  const bounds = new T.Box3().setFromObject(model)
  const center = bounds.getCenter(new T.Vector3())
  const scale = 1 / (bounds.max.y - bounds.min.y)
  model.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld)
    geometry.translate(-center.x, -bounds.min.y, -center.z).scale(scale, scale, scale)
    const batch = new T.InstancedMesh(geometry, node.material, transforms.length)
    batch.castShadow = batch.receiveShadow = true
    transforms.forEach((matrix, index) => {
      batch.setMatrixAt(index, matrix)
      if (colors) batch.setColorAt(index, colors[index])
    })
    scene.add(batch)
    batches.push(batch)
  })
  return batches
}

export function landscape(scene: T.Scene, track: Track, random: () => number) {
  const noise = new SimplexNoise({ random })
  const { id, startT, pitLane } = track.definition
  const dunes = id === 'desert', water = id === 'street' || id === 'coast'
  const bounds = new T.Box3().setFromPoints(track.samples).expandByScalar(480)
  const size = bounds.getSize(new T.Vector3()), center = bounds.getCenter(new T.Vector3())
  const plane = new T.PlaneGeometry(size.x, size.z, Math.ceil(size.x / 8), Math.ceil(size.z / 8))
    .rotateX(-Math.PI / 2).translate(center.x, 0, center.z)
  const point = new T.Vector3()
  const { position, uv } = plane.attributes
  const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const earth = new T.Color(0x98785a)
  const tint = new T.Color()
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index)
    const z = position.getZ(index)
    point.set(x, 0, z)
    const t = track.closestT(point)
    const lateral = track.lateralOffset(point, t)
    const road = track.pointAt(t, point)
    const clearance = Math.hypot(x - road.x, z - road.z) - track.barrier(t, lateral)
    const fade = T.MathUtils.smoothstep(clearance, 8, 110)
    const hill = noise.noise(x / 100, z / 100)
    const relief = dunes ? 12 + 12 * Math.sin(x / 37 + hill * 2) : id === 'street' ? 0 : 8 + hill * 17
    const land = road.y - 1.8 + fade * relief
    const shore = water && z < 0 ? T.MathUtils.smoothstep(clearance, 2, 32) : 0
    position.setY(index, T.MathUtils.lerp(land, -9, shore))
    uv.setXY(index, x, z)
    tint.setHex(0xe1efcc).lerp(earth, .5 + .5 * noise.noise(x / 32, z / 32))
    colors.setXYZ(index, tint.r, tint.g, tint.b)
  }
  plane.setAttribute('color', colors)
  plane.computeVertexNormals()
  const material = surface(dunes || id === 'street' ? 'gravel_floor' : 'grass_ground', 0x698c44)
  if (dunes) material.color.setHex(0xffce83)
  if (id === 'street') material.color.setHex(0x596374)
  material.vertexColors = true
  const ground = new T.Mesh(plane, material)
  ground.receiveShadow = true
  scene.add(ground)

  const dummy = new T.Object3D()
  const trees: T.Matrix4[] = []
  const shades: T.Color[] = []
  const count = id === 'street' ? 0 : graphics.trees[2]
  while (trees.length < count) {
    // Anchor each tree to a terrain vertex, including on slopes.
    const index = Math.floor(random() * position.count)
    dummy.position.fromBufferAttribute(position, index)
    const t = track.closestT(dummy.position)
    const offset = track.lateralOffset(dummy.position, t)
    const nearStart = Math.abs(t - startT - Math.round(t - startT)) * track.length < 85
    if (Math.abs(offset) < track.barrier(t, offset) + (nearStart ? 30 : 10) ||
      Math.abs(offset) > 155 || water && dummy.position.z < 0) continue
    dummy.rotation.y = random() * Math.PI * 2
    dummy.scale.setScalar((id === 'speed' ? 16 : 9) + 13 * random())
    dummy.updateMatrix()
    trees.push(dummy.matrix.clone())
    shades.push(id === 'country' ? new T.Color(1.5, 1.35, .45) : new T.Color().setRGB(.65 + random() * .5, .8 + random() * .5, .75 + random()))
  }
  const batches = dunes ? [] : instances(scene, 'pine_trees', trees, shades)
  if (!batches.length && count) {
    const trunks = new T.InstancedMesh(new T.CylinderGeometry(.018, .033, dunes ? .9 : .4, 7).translate(0, dunes ? .45 : .2, 0), paint(0x553825), count)
    const foliage = dunes ? new T.SphereGeometry(1, 6, 4).scale(.105, .05, .23).translate(0, .9, .16)
      : new T.ConeGeometry(.23, .76, 9).translate(0, .62, 0)
    const leaves = dunes ? 7 : 1
    const crowns = new T.InstancedMesh(foliage, paint(0x286542), count * leaves)
    trees.forEach((matrix, index) => {
      trunks.setMatrixAt(index, matrix)
      for (let j = 0; j < leaves; j++) {
        const turn = new T.Matrix4().makeRotationY(j * Math.PI * 2 / leaves)
        crowns.setMatrixAt(index * leaves + j, turn.premultiply(matrix))
        crowns.setColorAt(index * leaves + j, shades[index])
      }
    })
    crowns.castShadow = true
    batches.push(trunks, crowns)
    scene.add(trunks, crowns)
  }

  const cones: T.Matrix4[] = []
  const tires: T.Matrix4[] = []
  dummy.scale.setScalar(.85)
  for (let z = -80; z <= 80; z += 8) {
    const t = startT + z / track.length, side = pitLane.side === 'left' ? 1 : -1
    track.offset(t, side * (track.barrier(t, side) + 1), dummy.position)
    dummy.updateMatrix()
    cones.push(dummy.matrix.clone())
  }
  dummy.scale.setScalar(1.15)
  for (let distance = 0; distance < track.length; distance += 4) {
    const progress = distance / track.length
    const bank = track.slope(progress)
    if (Math.abs(bank) < .048) continue
    track.offset(progress, Math.sign(bank) * (track.barrier(progress, bank) + .3), dummy.position)
    dummy.updateMatrix()
    tires.push(dummy.matrix.clone())
  }
  instances(scene, 'traffic_cone', cones)
  instances(scene, 'tire_stack', tires)
  return batches
}
