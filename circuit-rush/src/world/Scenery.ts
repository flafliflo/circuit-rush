import { corridor } from './Clearance'
import * as T from 'three'
import { Track } from './Track'
import { box, batchBoxes, cube, paint } from './TrackBuilder'

export function paddock(scene: T.Scene, track: Track) {
  const { startT, pitLane } = track.definition
  const side = pitLane.side === 'left' ? 1 : -1
  const dark = 0x162637, lime = 0xceff32
  for (let i = -5; i <= 6; i++) {
    const t = startT + i * 9 / track.length
    const row = new T.Group()
    track.pointAt(t, row.position)
    row.lookAt(track.pointAt(t + 1 / track.length))
    row.scale.x = side
    const pit = track.barrier(t, side) + 11
    const stand = -track.barrier(t, -side) - 5
    box(row, dark, pit, 2, 0, 11, 12, 9.2)
    box(row, 0x478497, pit - 5.6, 5.8, 0, .3, 2.7, 8.8)
    box(row, 0xe6edee, pit, 8, 0, 16, .6, 9.2)
    box(row, lime, pit - 8, 7.8, 0, .2, .45, 9.2)
    box(row, 0x83939a, pit - 5.6, 1.85, 0, .6, 3.7, 8.4)
    for (let j = 0; j < 10; j++) {
      box(row, j % 3 ? 0x255185 : 0xe3e8ea, stand - j, j * .68 - 1, 0, 1.2, 6 + j * .2, 9.2)
    }
    box(row, dark, stand - 5, 13, 0, 16, .45, 9.2).rotation.z = -.12
    box(row, dark, stand - 10, 5, 0, .5, 16, .55)
    box(row, i % 3 ? dark : lime, stand + 2, 1, 0, .3, 2, 9)
    batchBoxes(row)
    scene.add(row)
  }
}

export function landmarks(scene: T.Scene, track: Track, random: () => number) {
  const { id } = track.definition
  const grid = corridor(track)
  const bounds = new T.Box3().setFromPoints(track.samples)
  const center = bounds.getCenter(new T.Vector3())
  if (id === 'street' || id === 'coast') {
    const sea = new T.Mesh(new T.PlaneGeometry(3600, 2000), new T.MeshStandardMaterial({
      color: id === 'street' ? 0x123656 : 0x287f94, metalness: .35, roughness: .15
    }))
    sea.rotation.x = -Math.PI / 2
    sea.position.set(center.x, -3, -940)
    scene.add(sea)
  }
  if (id === 'coast') {
    const tower = new T.Group()
    tower.position.copy(track.offset(.27, 65))
    for (let i = 0; i < 5; i++) {
      const ring = new T.Mesh(new T.CylinderGeometry(4 - i * .4, 4.4 - i * .4, 6, 16), paint(i % 2 ? 0xc32a22 : 0xfff5ea))
      ring.position.y = i * 6 - 5
      tower.add(ring)
    }
    const beacon = new T.Mesh(new T.SphereGeometry(2), new T.MeshBasicMaterial({ color: 0xffefad }))
    beacon.position.y = 23
    tower.add(beacon)
    scene.add(tower)
    for (let i = 0; i < 24; i++) {
      const p = track.offset(.64 + .012 * i, -45 - random() * 35)
      box(scene, 0xfff8ee, p.x, p.y, p.z, 15, 16, 12)
      box(scene, 0xb74c36, p.x, p.y + 8, p.z, 16, .7, 13)
      box(scene, 0x406477, p.x, p.y + 5, p.z - 6, 11, 2, .4)
    }
  }
  if (id === 'street') {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const g = canvas.getContext('2d')!
    g.fillStyle = '#152036'
    g.fillRect(0, 0, 256, 256)
    for (let j = 0; j < 256; j += 16) for (let i = 0; i < 256; i += 32) {
      g.fillStyle = random() > .6 ? '#fcd792' : random() > .7 ? '#8fcaf6' : '#253455'
      g.fillRect(i + 5, j + 4, 22, 8)
    }
    const windows = new T.CanvasTexture(canvas)
    windows.colorSpace = T.SRGBColorSpace
    const city = new T.InstancedMesh(cube, new T.MeshStandardMaterial({
      map: windows, emissive: 0xffffff, emissiveMap: windows, emissiveIntensity: .85
    }), 600)
    const block = new T.Object3D()
    let count = 0
    for (let x = bounds.min.x - 100; x < bounds.max.x + 120; x += 42) {
      for (let z = 42; z < bounds.max.z + 120; z += 42) {
        block.position.set(x, 0, z)
        const t = track.closestT(block.position), d = track.lateralOffset(block.position, t)
        if (Math.abs(d) < track.barrier(t, d) + 30 || t < .06 && Math.abs(d) < 60) continue
        const height = 35 + random() * 85
        block.position.y = height / 2 - 8
        block.scale.set(31, height, 32)
        block.updateMatrix()
        if (!grid.clear(block.position, 15.5, 16)) continue
        city.setMatrixAt(count++, block.matrix)
      }
    }
    city.count = count
    scene.add(city)
  }
  if (id === 'mountain' || id === 'alpenring') {
    const radius = bounds.getSize(new T.Vector3()).length() / 2 + 300
    for (let i = 0; i < 35; i++) {
      const angle = i * 2 * Math.PI / 35
      const height = 140 + random() * 200
      const peak = new T.Mesh(new T.ConeGeometry(145, height, 7), paint(0x566c80))
      peak.position.set(center.x + Math.sin(angle) * radius, height / 2 - 35, center.z + Math.cos(angle) * radius)
      const snow = new T.Mesh(new T.ConeGeometry(38, height / 4, 7), paint(0xe5efff))
      snow.position.y = height * .38
      peak.add(snow)
      scene.add(peak)
    }
    if (id === 'mountain') {
      const cliffs = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), paint(0x706962), 100)
      cliffs.count = 0
      const rock = new T.Object3D()
      for (let i = 0; i < 100; i++) {
        const t = .24 + i * .004
        const edge = track.barrier(t, 1)
        for (let setback = 26; setback <= 80; setback += 3) {
          track.offset(t, edge + setback, rock.position)
          if (grid.clear(rock.position, 23)) break
        }
        rock.rotation.y = random() * Math.PI
        rock.scale.set(15, 12 + 32 * random(), 17)
        rock.updateMatrix()
        if (grid.clear(rock.position, 23)) cliffs.setMatrixAt(cliffs.count++, rock.matrix)
      }
      scene.add(cliffs)
    }
  }
  if (id === 'country') {
    const farm = track.offset(.28, -65)
    box(scene, 0x993d28, farm.x, farm.y, farm.z, 22, 23, 40)
    box(scene, 0x393334, farm.x, farm.y + 12, farm.z, 25, 2, 42)
    for (let i = 0; i < 120; i++) {
      const t = i / 120, p = track.offset(t, -track.barrier(t, -1) - 20)
      if (!grid.clear(p, 13)) continue
      box(scene, 0x406721, p.x, p.y - 1, p.z, 3, 6, 24).lookAt(track.offset(t + .001, -track.barrier(t, -1) - 20))
    }
  }
}
