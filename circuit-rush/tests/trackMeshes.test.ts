import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { beforeAll, expect, it } from 'vitest'
import { tracks } from '../src/tracks'
import { Track } from '../src/world/Track'
import { buildTrack } from '../src/world/TrackBuilder'

beforeAll(async () => { await R.init() })

function checkFinite(values: ArrayLike<number>, label: string) {
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) throw new Error(`${label}[${i}] = ${values[i]}`)
  }
}

it.each(tracks)('$name has finite track meshes and invertible instance transforms', definition => {
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  const scene = new T.Scene()
  try {
    buildTrack(scene, world, new Track(definition))
    scene.updateMatrixWorld()
    const matrix = new T.Matrix4()
    let instances = 0
    scene.traverse(mesh => {
      if (!(mesh instanceof T.Mesh)) return
      const label = `${mesh.type} #${mesh.id}`
      checkFinite(mesh.matrixWorld.elements, label)
      for (const [name, attribute] of Object.entries((mesh.geometry as T.BufferGeometry).attributes)) {
        checkFinite(attribute.array, `${label}.${name}`)
      }
      const materials: T.Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const material of materials) {
        for (const [name, value] of Object.entries(material)) {
          if (typeof value === 'number') checkFinite([value], `${label}.${name}`)
          if (value instanceof T.Color || value instanceof T.Vector2 || value instanceof T.Vector3) {
            checkFinite(value.toArray(), `${label}.${name}`)
          }
        }
      }
      if (!(mesh instanceof T.InstancedMesh)) return
      if (mesh.instanceColor) checkFinite(mesh.instanceColor.array, `${label}.instanceColor`)
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix)
        checkFinite(matrix.elements, `${label}.instanceMatrix[${i}]`)
        // Three's instancing shader divides normals by each axis's squared length.
        if (matrix.determinant() === 0) throw new Error(`${label} instance ${i} has a singular transform`)
        instances++
      }
    })
    expect(instances).toBeGreaterThan(0)
  } finally {
    world.free()
  }
})
