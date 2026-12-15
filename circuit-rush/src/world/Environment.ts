import * as T from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { Track } from './Track'
import { box, paint, batchBoxes } from './TrackBuilder'

import { graphics } from '../render/GraphicsConfig'
import { assets } from '../render/Assets'
import { landscape } from './Landscape'

export class Environment {
  sun = new T.DirectionalLight(0xffefcf, graphics.sunIntensity)
  trees: T.InstancedMesh[]
  private direction = new T.Vector3().copy(graphics.sun).normalize()

  constructor(scene: T.Scene, renderer: T.WebGLRenderer, tr: Track) {
    if (assets.sky) {
      scene.background = scene.environment = assets.sky
      scene.backgroundIntensity = .8
      scene.environmentIntensity = .75
    } else {
      const sky = new Sky()
      sky.scale.setScalar(900)
      const uniforms = sky.material.uniforms
      uniforms.sunPosition.value.copy(this.direction)
      uniforms.turbidity.value = 4
      uniforms.rayleigh.value = 3
      uniforms.mieCoefficient.value = .025
      uniforms.mieDirectionalG.value = .7
      if (assets.ready) {
        const skyScene = new T.Scene()
        skyScene.add(sky)
        const generator = new T.PMREMGenerator(renderer)
        scene.environment = generator.fromScene(skyScene, 0, .1, 1200).texture
        generator.dispose()
      }
      scene.add(sky)
    }
    scene.add(this.sun, this.sun.target, new T.HemisphereLight(0xd4efff, 0xb7a784, .75))
    scene.fog = new T.Fog(0xc1dbef, 125, 660)
    Object.assign(this.sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 180 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.normalBias = graphics.shadowNormalBias
    this.sun.shadow.bias = graphics.shadowBias
    this.sun.shadow.mapSize.setScalar(graphics.shadowSize)
    let seed = 78
    function rand() {
      seed = seed * 16807 % 2147483647
      return seed / 2147483647
    }
    this.trees = landscape(scene, tr, rand)
    for (let i = 0; i < 35; i++) {
      const a = i * 2 * Math.PI / 35
      const peak = new T.Mesh(new T.ConeGeometry(75 + rand() * 85, 85 + rand() * 170, 7), paint(0x566c80))
      peak.position.set(Math.sin(a) * 525, -18, Math.cos(a) * 525); scene.add(peak)
    }
    const dark = 0x162637, lime = 0xceff32
    box(scene, 0x485666, -208, -2, 0, 22, 4, 185)
    box(scene, dark, -204, 4, 0, 11, 8, 166)
    box(scene, 0x478497, -210, 5.8, 0, 1, 2.7, 165)
    box(scene, 0xe6edee, -205, 8, 0, 16, .6, 170)
    box(scene, lime, -213, 7.8, 0, .2, .45, 169)
    for (let i = -8; i <= 8; i++)box(scene, 0x83939a, -209.7, 1.85, i * 9.5, .6, 3.7, 8.8)
    for (let i = 0; i < 10; i++)box(scene, i % 3 ? 0x255185 : 0xe3e8ea, -255 - i, i * .68 - 1, 0, 1.2, 6 + i * .2, 134)
    box(scene, dark, -260, 13, 0, 16, .45, 137).rotation.z = -.12
    for (let i = -6; i <= 6; i++) {
      box(scene, dark, -265, 5, 10 * i, .5, 15, .55)
      box(scene, i % 3 ? dark : lime, -251, 1, 10 * i, .3, 2, 9.9)
      for (let j = 0; j < 3; j++)box(scene, i % 3 ? lime : dark, -250.8, 1, 10 * i + j - 1, .1, 1.3, .5).rotation.x = .42
    }
    batchBoxes(scene)
    const board = document.createElement('canvas')
    board.width = 1024; board.height = 128
    const g = board.getContext('2d')!
    g.fillStyle = '#111e2b'; g.fillRect(0, 0, 1024, 128)
    g.fillStyle = '#ceff32'; g.font = 'italic 900 92px Arial'
    g.textAlign = 'center'; g.fillText('/// CIRCUIT RUSH', 512, 98)
    const sign = new T.CanvasTexture(board); sign.colorSpace = T.SRGBColorSpace
    const banner = new T.Mesh(new T.PlaneGeometry(12, 1.5), new T.MeshBasicMaterial({ map: sign, side: T.DoubleSide }))
    for (const t of [.06, .21, .33, .45, .59, .74, .88, .98]) {
      const side = t === .98 ? -1 : 1
      const m = banner.clone()
      tr.offset(t, 15.25 * side, m.position)
      m.position.y += 1.8
      const forward = tr.tangentAt(t)
      m.rotation.y = Math.atan2(forward.x, forward.z) - side * Math.PI / 2
      scene.add(m)
    }
  }
  quality(renderer: T.WebGLRenderer, q: number) {
    renderer.shadowMap.enabled = q > 0
    renderer.shadowMap.type = T.PCFSoftShadowMap
    this.sun.visible = q !== 2
    this.sun.castShadow = q === 1
    this.sun.shadow.map?.dispose(); this.sun.shadow.map = null
    for (const m of this.trees) m.count = graphics.trees[q]
    renderer.setPixelRatio(Math.min(devicePixelRatio, graphics.pixelRatio[q]))
  }
  follow(p: T.Vector3) {
    this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(this.direction, 85)
  }
}
