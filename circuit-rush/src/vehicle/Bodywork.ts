import * as T from 'three'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { project } from '../garage/Livery'
import { box } from '../world/TrackBuilder'
import { Damage, limits, Zone } from './Damage'

const maxDent = .12, minRadius = .4, maxRadius = .8, depthPerPoint = .002
export const subdivide = new TessellateModifier(.24, 7)
const trim = 0x17202b
type Panel = { geometry: T.BufferGeometry, original: Float32Array }
type Attachment = { group: T.Group, zone: Zone, threshold: number, tilt: number }

export class Bodywork {
  private panels: Panel[] = []
  readonly parts: Attachment[] = []

  addPanel(mesh: T.Mesh, baked = false) {
    // GLB templates are already subdivided and in chassis coordinates.
    let geometry: T.BufferGeometry
    if (baked) geometry = mesh.geometry.clone()
    else {
      mesh.updateMatrix()
      geometry = subdivide.modify(mesh.geometry.clone().applyMatrix4(mesh.matrix))
      mesh.position.setScalar(0)
      mesh.rotation.set(0, 0, 0)
      mesh.scale.setScalar(1)
    }
    mesh.geometry = geometry
    this.panels.push({ geometry, original: new Float32Array(geometry.attributes.position.array) })
  }

  dent(point: T.Vector3, outward: T.Vector3, points: number) {
    const radius = Math.min(maxRadius, minRadius + points * .008)
    const depth = Math.min(maxDent, points * depthPerPoint)
    const offset = new T.Vector3()
    for (const { geometry, original } of this.panels) {
      const position = geometry.attributes.position
      let changed = false
      for (let i = 0; i < position.count; i++) {
        const x = original[3*i], y = original[3*i+1], z = original[3*i+2]
        const distance = Math.hypot(x - point.x, y - point.y, z - point.z)
        if (distance >= radius) continue
        offset.set(position.getX(i) - x, position.getY(i) - y, position.getZ(i) - z)
        offset.addScaledVector(outward, -depth * (1 - distance / radius) ** 3).clampLength(0, maxDent)
        position.setXYZ(i, x + offset.x, y + offset.y, z + offset.z)
        changed = true
      }
      if (changed) {
        position.needsUpdate = true
        geometry.computeVertexNormals()
        geometry.computeBoundingSphere()
      }
    }
  }

  install(root: T.Group, paint: T.MeshStandardMaterial, whiteBody: boolean, fallback = false, spoiler = 1, lacquer?: T.MeshPhysicalMaterial) {
    const mount = (name: string, zone: Zone, threshold: number, x: number, y: number, z: number, tilt = .18) => {
      const group = new T.Group()
      group.name = name
      group.position.set(x, y, z)
      root.add(group)
      this.parts.push({ group, zone, threshold, tilt })
      return group
    }
    const nose = fallback ? 2.1 : whiteBody ? 2.05 : 2.24
    const tail = fallback ? -2.1 : whiteBody ? -2.03 : -2.17
    const splitter = mount('Splitter', Zone.Front, limits.bumper, -.72, whiteBody ? -.32 : -.24, nose)
    box(splitter, trim, .72, 0, 0, 1.92, .09, .28)
    const diffuser = mount('Diffuser', Zone.Rear, limits.bumper, .72, -.23, tail, -.18)
    box(diffuser, trim, -.72, 0, 0, 1.82, .13, .28)
    for (let i = -2; i <= 2; i++) box(diffuser, trim, -.72 + i * .28, -.07, 0, .035, .11, .32)
    if (spoiler) {
      const wing = mount('Spoiler', Zone.Rear, limits.spoiler, -.61, whiteBody && !fallback ? .43 : .29, tail + .27)
      this.resizeSpoiler(spoiler)
      const blade = box(wing, trim, .61, .29, 0, 1.98, .065, .26)
      blade.rotation.x = -.1
      blade.material = paint
      for (const sign of [-1, 1]) {
        box(wing, trim, .61 + sign * .61, .135, 0, .055, .31, .16)
        box(wing, trim, .61 + sign * .98, .29, 0, .035, .14, .29)
      }
    }
    for (const sign of [-1, 1]) {
      const mirror = mount('Mirror', sign > 0 ? Zone.Left : Zone.Right, limits.mirror,
        sign * .9, .4, .61, -sign * .24)
      box(mirror, trim, sign * .12, 0, 0, .3, .13, .17).material = paint
      box(mirror, 0x93b0bb, sign * .15, 0, -.086, .21, .09, .012)
    }
    const hood = mount('Hood', Zone.Front, limits.hood, 0, fallback ? .324 : .398, .94, -.15)
    const plate = box(hood, trim, 0, 0, .51, 1.22, .024, 1.02)
    plate.material = paint
    hood.rotation.x = fallback ? .08 : whiteBody ? .18 : .13
    if (lacquer) {
      // Bake the plate into chassis space for both projection and dents.
      // An inverse parent keeps the original detachable hinge and tilt.
      hood.updateMatrix()
      plate.updateMatrix()
      const transform = new T.Matrix4().multiplyMatrices(hood.matrix, plate.matrix)
      const geometry = project(subdivide.modify(plate.geometry.clone().applyMatrix4(transform)))
      const panel = new T.Mesh(geometry, lacquer)
      panel.castShadow = panel.receiveShadow = true
      panel.applyMatrix4(hood.matrix.clone().invert())
      plate.removeFromParent()
      hood.add(panel)
      this.panels.push({ geometry, original: new Float32Array(geometry.attributes.position.array) })
    }
  }

  resizeSpoiler(size: number) {
    const wing = this.parts.find(part => part.group.name === 'Spoiler')?.group
    if (!wing || size <= 0) return
    wing.scale.set(size, size, 1)
    wing.position.x = -.61 * size
  }

  update(damage: Damage, wheels: T.Group[], drop: (object: T.Group) => void) {
    for (const { group, zone, threshold, tilt } of this.parts) {
      if (!group.visible) continue
      const fraction = damage.zones[zone] / threshold
      if (fraction >= 1) drop(group)
      else if (fraction >= .5) group.rotation.z = tilt
    }
    for (let i = 0; i < 4; i++) {
      const wheel = wheels[i]
      if (wheel.visible && (damage.lost & (1 << i))) drop(wheel)
      else if (damage.flats & (1 << i)) wheel.scale.set(1, .85, .85)
    }
  }

  restore(damage: Damage) {
    for (const { geometry, original } of this.panels) {
      const position = geometry.attributes.position
      position.array.set(original)
      position.needsUpdate = true
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
    }
    for (const { group, zone } of this.parts) {
      if (damage.zones[zone]) continue
      group.rotation.z = 0
      group.visible = true
    }
  }

  dispose() {
    for (const panel of this.panels) panel.geometry.dispose()
  }
}
