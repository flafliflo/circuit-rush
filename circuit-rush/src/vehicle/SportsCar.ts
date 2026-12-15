import * as T from 'three'
import { assets, radialTexture } from '../render/Assets'
import { project } from '../garage/Livery'
import { config } from './VehicleConfig'

import { subdivide, type Bodywork } from './Bodywork'
type Part = { geometry: T.BufferGeometry, finish: string, wheel: number }
const templates = new Map<string, Part[]>()
let shadow: T.Mesh | undefined

export function contactShadow() {
  if (!shadow) {
    shadow = new T.Mesh(new T.PlaneGeometry(3.2, 6.5), new T.MeshBasicMaterial({
      map: radialTexture(), transparent: true, color: 0x000000, opacity: .82, depthWrite: false
    }))
    shadow.rotation.x = -Math.PI / 2
  }
  const mesh = shadow.clone()
  mesh.material = (shadow.material as T.MeshBasicMaterial).clone()
  return mesh
}

// Bake and subdivide each GLB template once. Only wheels share live buffers.
function parts(name: string) {
  const cached = templates.get(name)
  if (cached) return cached
  const source = assets.models.get(name)
  if (!source) return []
  const white = name === 'sports_car_white'
  const front = white ? 1.186 : 1.76254
  const rear = white ? -1.3205 : -1.58345
  const hub = white ? .2645 : .43657
  const radius = white ? .2805 : .44833
  const halfTrack = white ? .725 : .98455
  const result: Part[] = []
  source.updateMatrixWorld(true)
  source.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    const label = node.name + '/' + node.parent?.name
    const wheels = label.includes('Wheel')
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld) as T.BufferGeometry
    const { position, uv } = geometry.attributes
    const groups = new Map<string, number[]>()
    const indices = geometry.index
    for (let index = 0; index < (indices?.count ?? position.count); index += 3) {
      const first = indices ? indices.getX(index) : index
      const wheel = wheels ? (label.includes('Back') ? 2 : 0) + Number(position.getX(first) > 0) : -1
      let finish = node.material.name
      if (finish === 'Atlas') {
        // The GT atlas uses four constant U coordinates for paint, glass, trim and metal.
        const column = uv.getX(first)
        finish = column < .035 ? 'White' : column < .065 ? 'Windows' : column < .095 ? 'Black' : 'Grey'
      }
      const key = wheel + ':' + finish
      if (!groups.has(key)) groups.set(key, [])
      const triangles = groups.get(key)!
      for (let corner = 0; corner < 3; corner++) {
        triangles.push(indices ? indices.getX(index + corner) : index + corner)
      }
    }
    for (const [key, triangles] of groups) {
      const [slot, finish] = key.split(':')
      const wheel = Number(slot)
      const part = geometry.clone()
      part.setIndex(triangles)
      if (wheel >= 0) {
        const center = white && wheel >= 2 ? .701 : halfTrack
        part.translate(wheel % 2 ? -center : center, -hub, wheel < 2 ? -front : -rear)
        part.scale(config.track / (2 * halfTrack), config.radius / radius, config.radius / radius)
      } else {
        part.translate(0, -hub, -(front + rear) / 2)
        part.scale(config.track / (2 * halfTrack), config.radius / radius, config.base / (front - rear))
        part.translate(0, -.29, 0)
      }
      let baked = wheel < 0 ? subdivide.modify(part) : part
      if (finish === 'White') baked = project(baked)
      result.push({ geometry: baked, finish, wheel })
    }
  })
  templates.set(name, result)
  return result
}

export function installSportsCar(body: T.Group, bodywork: Bodywork, wheels: T.Group[], white: boolean,
  materials: Record<string,T.Material>) {
  const template = parts(white ? 'sports_car_white' : 'sports_car')
  if (!template.length) return false
  for (const part of template) {
    const finish = part.wheel >= 0 && part.finish === 'Grey' ? 'Rim' : part.finish
    const material = part.wheel < 0 && finish === 'Black' ? materials.Grey : materials[finish]
    const mesh = new T.Mesh(part.geometry, material)
    mesh.receiveShadow = mesh.castShadow = true
    const parent = part.wheel < 0 ? body : wheels[part.wheel]
    if (part.wheel < 0) bodywork.addPanel(mesh, true)
    parent.add(mesh)
  }
  return true
}
