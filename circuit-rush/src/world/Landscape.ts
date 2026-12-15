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
  const plane = new T.PlaneGeometry(1600, 1600, 200, 200).rotateX(-Math.PI / 2)
  const { position, uv } = plane.attributes
  const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const earth = new T.Color(0x98785a)
  const tint = new T.Color()
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index)
    const z = position.getZ(index)
    let distance = 100 ** 2
    if (Math.abs(x) < 360 && Math.abs(z) < 360) {
      for (const sample of track.samples) {
        distance = Math.min(distance, (sample.x - x) ** 2 + (sample.z - z) ** 2)
      }
    }
    const fade = T.MathUtils.smoothstep(Math.sqrt(distance), 32, 100)
    const hill = noise.noise(x / 100, z / 100)
    position.setY(index, -3.6 + fade * (8 + hill * 17))
    uv.setXY(index, x, z)
    tint.setHex(0xe1efcc).lerp(earth, .5 + .5 * noise.noise(x / 32, z / 32))
    colors.setXYZ(index, tint.r, tint.g, tint.b)
  }
  plane.setAttribute('color', colors)
  plane.computeVertexNormals()
  const material = surface('grass_ground', 0x698c44)
  material.vertexColors = true
  const ground = new T.Mesh(plane, material)
  ground.receiveShadow = true
  scene.add(ground)

  const dummy = new T.Object3D()
  const trees: T.Matrix4[] = []
  const shades: T.Color[] = []
  const count = graphics.trees[2]
  while (trees.length < count) {
    // Anchor each tree to a terrain vertex, including on slopes.
    const index = (51 + Math.floor(random() * 99)) * 201 + 51 + Math.floor(random() * 99)
    dummy.position.fromBufferAttribute(position, index)
    if (Math.abs(track.lateralOffset(dummy.position)) < 29 ||
      (dummy.position.x < -190 && Math.abs(dummy.position.z) < 140)) continue
    dummy.rotation.y = random() * Math.PI * 2
    dummy.scale.setScalar(9 + 13 * random())
    dummy.updateMatrix()
    trees.push(dummy.matrix.clone())
    shades.push(new T.Color().setRGB(.65 + random() * .5, .8 + random() * .5, .75 + random()))
  }
  const batches = instances(scene, 'pine_trees', trees, shades)
  if (!batches.length) {
    const trunks = new T.InstancedMesh(new T.CylinderGeometry(.018, .033, .4, 7).translate(0, .2, 0), paint(0x553825), count)
    const crowns = new T.InstancedMesh(new T.ConeGeometry(.23, .76, 9).translate(0, .62, 0), paint(0x286542), count)
    trees.forEach((matrix, index) => {
      trunks.setMatrixAt(index, matrix)
      crowns.setMatrixAt(index, matrix)
    })
    crowns.castShadow = true
    batches.push(trunks, crowns)
    scene.add(trunks, crowns)
  }

  const cones: T.Matrix4[] = []
  const tires: T.Matrix4[] = []
  dummy.scale.setScalar(.85)
  for (let z = -80; z <= 80; z += 8) {
    dummy.position.set(-216, 0, z)
    dummy.updateMatrix()
    cones.push(dummy.matrix.clone())
  }
  dummy.scale.setScalar(1.15)
  for (let distance = 0; distance < track.length; distance += 4) {
    const progress = distance / track.length
    const bank = track.slope(progress)
    if (Math.abs(bank) < .048) continue
    track.offset(progress, Math.sign(bank) * 14, dummy.position)
    dummy.updateMatrix()
    tires.push(dummy.matrix.clone())
  }
  instances(scene, 'traffic_cone', cones)
  instances(scene, 'tire_stack', tires)
  return batches
}
