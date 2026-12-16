import { corridor } from './Clearance'
import * as T from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { Track } from './Track'
import { landmarks, paddock } from './Scenery'
import { cube, box, batchBoxes } from './TrackBuilder'

import { WeatherEffects } from '../render/WeatherEffects'
import { WeatherKind } from './Weather'
import { graphics } from '../render/GraphicsConfig'
import { assets } from '../render/Assets'
import { landscape } from './Landscape'

export class Environment {
  readonly weatherEffects?: WeatherEffects
  sun = new T.DirectionalLight(0xffefcf, graphics.sunIntensity)
  trees: T.InstancedMesh[]
  exposure = .85
  private sky?: T.Object3D
  private lamps: T.Vector3[] = []
  private lights: T.PointLight[] = []
  private reflection?: T.WebGLRenderTarget
  direction = new T.Vector3().copy(graphics.sun).normalize()

  constructor(scene: T.Scene, renderer: T.WebGLRenderer, tr: Track, quality = 1) {
    const { id } = tr.definition
    const sunset = id === 'coast' || id === 'speed'
    const morning = id === 'country'
    if (sunset || morning) {
      this.direction.set(morning ? -.85 : .85, id === 'coast' ? .055 : .29, -.5).normalize()
      this.sun.color.setHex(morning ? 0xffe9c9 : 0xffae68)
      this.exposure = 1.05
    }
    const simpleNight = tr.weather?.night && quality === 0
    if (tr.night) {
      this.sun.color.setHex(0xabc9ff)
      this.sun.intensity = .45
      this.exposure = 1.2
      scene.background = new T.Color(0x060d22)
      scene.environment = assets.sky
      scene.environmentIntensity = .14
      if (simpleNight) this.sun.intensity = 1.1
      else this.illuminate(scene, tr)
    } else if (assets.sky && !sunset && !morning) {
      scene.background = scene.environment = assets.sky
      scene.backgroundIntensity = .8
      scene.environmentIntensity = .75
    } else {
      const sky = new Sky()
      this.sky = sky
      sky.scale.setScalar(900)
      const uniforms = sky.material.uniforms
      uniforms.sunPosition.value.copy(this.direction)
      uniforms.turbidity.value = sunset ? 8 : 4
      uniforms.rayleigh.value = 3
      uniforms.mieCoefficient.value = .025
      uniforms.mieDirectionalG.value = .7
      if (assets.ready) {
        const skyScene = new T.Scene()
        skyScene.add(sky)
        const generator = new T.PMREMGenerator(renderer)
        this.reflection = generator.fromScene(skyScene, 0, .1, 1200)
        scene.environment = this.reflection.texture
        generator.dispose()
      }
      scene.add(sky)
    }
    scene.add(this.sun, this.sun.target, new T.HemisphereLight(0xd4efff, 0xb7a784, tr.night && !simpleNight ? .35 : .75))
    scene.fog = new T.Fog(tr.night ? 0x0c1530 : sunset ? 0xffbe94 : 0xc1dbef, 125, id === 'mountain' ? 840 : 660)
    const weather = tr.weather
    if (weather && (weather.intensity || weather.kind === WeatherKind.Fog)) {
      const fog = weather.kind === WeatherKind.Fog
      const far = fog ? 205 : weather.frozen ? 300 : 550 - weather.intensity * 270
      scene.fog = new T.Fog(tr.night ? 0x202c42 : 0xb8c5d1, fog ? 24 : 65, far)
      this.sun.intensity *= fog ? .35 : .6
      if (!tr.night) {
        if (this.sky) this.sky.visible = false
        scene.background = scene.fog.color.clone()
      }
      if (weather.intensity) this.weatherEffects = new WeatherEffects(scene, weather)
    }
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
    paddock(scene, tr)
    landmarks(scene, tr, rand)
    batchBoxes(scene)
    const board = document.createElement('canvas')
    board.width = 1024; board.height = 128
    const g = board.getContext('2d')!
    g.fillStyle = '#111e2b'; g.fillRect(0, 0, 1024, 128)
    g.fillStyle = '#ceff32'; g.font = 'italic 900 92px Arial'
    g.textAlign = 'center'; g.fillText('/// CIRCUIT RUSH', 512, 98)
    const sign = new T.CanvasTexture(board); sign.colorSpace = T.SRGBColorSpace
    const banner = new T.Mesh(new T.PlaneGeometry(12, 1.5), new T.MeshBasicMaterial({ map: sign, side: T.DoubleSide }))
    for (let i = 0; i < 8; i++) {
      const t = tr.definition.startT + (i + .5) / 8
      const side = i % 2 ? -1 : 1
      const m = banner.clone()
      tr.offset(t, (tr.barrier(t, side) - .2) * side, m.position)
      m.position.y += 1.8
      const forward = tr.tangentAt(t)
      m.rotation.y = Math.atan2(forward.x, forward.z) - side * Math.PI / 2
      scene.add(m)
    }
  }
  private illuminate(scene: T.Scene, track: Track) {
    const sky = this.sky = new T.Group()
    const stars = new Float32Array(3600)
    const p = new T.Vector3()
    for (let i = 0; i < stars.length; i += 3) {
      p.randomDirection().multiplyScalar(850)
      p.y = Math.abs(p.y)
      p.toArray(stars, i)
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(stars, 3))
    sky.add(new T.Points(geometry, new T.PointsMaterial({ size: 1.8, fog: false, sizeAttenuation: false })))
    const moon = new T.Mesh(new T.SphereGeometry(16), new T.MeshBasicMaterial({ color: 0xe8f4ff, fog: false }))
    moon.position.set(500, 290, 300)
    sky.add(moon)
    scene.add(sky)
    const flood = track.definition.id === 'desert'
    const height = flood ? 17 : 7
    const count = Math.floor(track.length / (flood ? 54 : 32))
    const bulbs = new T.InstancedMesh(cube, new T.MeshStandardMaterial({
      emissive: flood ? 0xebfaff : 0xffdb9a, emissiveIntensity: 9
    }), count)
    const lamp = new T.Object3D()
    for (let i = 0; i < count; i++) {
      const t = i / count, side = i % 2 ? 1 : -1
      let distance = track.barrier(t, side)
      do {
        distance += 2
        track.offset(t, side * distance, lamp.position)
      } while (!corridor(track).clear(lamp.position, flood ? 1.2 : .5))
      const { x, y, z } = lamp.position
      box(scene, 0x383e47, x, y + height / 2 - 1, z, .28, height + 2, .28)
      lamp.position.y += height
      lamp.scale.setScalar(flood ? 2.4 : 1)
      lamp.scale.y *= .5
      lamp.updateMatrix()
      bulbs.setMatrixAt(i, lamp.matrix)
      this.lamps.push(lamp.position.clone())
    }
    scene.add(bulbs)
    for (let i = 0; i < 3; i++) {
      const light = new T.PointLight(flood ? 0xf0fcff : 0xffdcad, flood ? 2600 : 520, flood ? 85 : 48)
      this.lights.push(light)
      scene.add(light)
    }
  }
  dispose(scene: T.Scene) {
    this.weatherEffects?.dispose()
    this.reflection?.dispose()
    this.sun.dispose()
    const materials = new Set<T.Material>()
    scene.traverse(node => {
      if (!(node instanceof T.Mesh || node instanceof T.Points)) return
      if (node instanceof T.InstancedMesh) node.dispose()
      if (node.geometry !== cube) node.geometry.dispose()
      if (Array.isArray(node.material)) node.material.forEach(m => materials.add(m))
      else materials.add(node.material)
    })
    for (const material of materials) {
      if ('map' in material && material.map instanceof T.CanvasTexture) material.map.dispose()
      material.dispose()
    }
  }
  quality(renderer: T.WebGLRenderer, q: number) {
    renderer.shadowMap.enabled = q > 0
    renderer.shadowMap.type = T.PCFSoftShadowMap
    this.sun.visible = q !== 2
    this.sun.castShadow = q === 1
    this.sun.shadow.map?.dispose(); this.sun.shadow.map = null
    for (const m of this.trees) m.count = graphics.trees[q] * m.instanceMatrix.count / graphics.trees[2]
    renderer.setPixelRatio(Math.min(devicePixelRatio, graphics.pixelRatio[q]))
  }
  follow(p: T.Vector3) {
    this.sky?.position.copy(p)
    for (let i = 0; i < this.lights.length; i++) {
      let nearest = i
      for (let j = i + 1; j < this.lamps.length; j++) {
        if (this.lamps[j].distanceToSquared(p) < this.lamps[nearest].distanceToSquared(p)) nearest = j
      }
      const lamp = this.lamps[nearest]
      this.lamps[nearest] = this.lamps[i]
      this.lamps[i] = lamp
      this.lights[i].position.copy(lamp)
    }
    this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(this.direction, 85)
  }
}
