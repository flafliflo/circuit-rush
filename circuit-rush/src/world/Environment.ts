import { Zone } from './Clearance'
import { biomes } from './biomes'
import { Instances } from './Instances'
import { horizon } from './Horizon'
import { vegetation } from './Vegetation'
import * as T from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { Track } from './Track'
import { scenery } from './Scenery'
import { cube } from './TrackBuilder'

import { WeatherEffects } from '../render/WeatherEffects'
import { WeatherKind } from './Weather'
import { graphics } from '../render/GraphicsConfig'
import { assets } from '../render/Assets'
import { landscape } from './Landscape'

export class Environment {
  readonly weatherEffects?: WeatherEffects
  sun = new T.DirectionalLight(0xffefcf, graphics.sunIntensity)
  readonly objects: Instances
  private overlay?: HTMLCanvasElement
  exposure = .85
  private sky?: T.Object3D
  private lamps: T.Vector3[] = []
  private lights: T.PointLight[] = []
  direction = new T.Vector3().copy(graphics.sun).normalize()

  constructor(scene: T.Scene, _renderer: T.WebGLRenderer, tr: Track, readonly preset = 1) {
    const { id } = tr.definition
    const quality = preset
    const biome = biomes[id]
    scene.environment = assets.skies.get(biome.sky) ?? null
    scene.environmentIntensity = .75
    const sunset = id === 'coast' || id === 'speed'
    const morning = id === 'country'
    if (sunset || morning) {
      this.direction.set(morning ? -.85 : .85, id === 'coast' ? .055 : .29, -.5).normalize()
      this.sun.color.setHex(morning ? 0xffe9c9 : 0xffae68)
      this.exposure = 1.05
    }
    const simpleNight = tr.night && quality === 0
    if (tr.night) {
      this.sun.color.setHex(0xabc9ff)
      this.sun.intensity = .45
      this.exposure = 1.2
      scene.background = new T.Color(0x060d22)
      scene.environmentIntensity = .14
      if (simpleNight) this.sun.intensity = 1.1
    } else if (!quality) {
      scene.background = new T.Color(biome.fog)
    } else {
      const sky = new Sky()
      this.sky = sky
      sky.scale.setScalar(1450)
      const uniforms = sky.material.uniforms
      uniforms.sunPosition.value.copy(this.direction)
      uniforms.turbidity.value = sunset ? 8 : 4
      uniforms.rayleigh.value = 3
      uniforms.mieCoefficient.value = .025
      uniforms.mieDirectionalG.value = .7
      scene.add(sky)
    }
    scene.add(this.sun, this.sun.target, new T.HemisphereLight(0xd4efff, 0xb7a784, tr.night && !simpleNight ? .35 : .75))
    scene.fog = new T.Fog(tr.night && !['skyline', 'mesas'].includes(biome.horizon) ? 0x0c1530 : biome.fog, 125, biome.far)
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
    const land = landscape(scene, tr, rand, quality)
    this.objects = new Instances(land)
    scenery(this.objects)
    vegetation(this.objects)
    this.objects.render(scene)
    this.lamps = this.objects.lamps
    const backdrop = new T.Group()
    scene.add(backdrop)
    if (this.sky) backdrop.add(this.sky)
    this.sky = backdrop
    horizon(scene, backdrop, land, this.objects.clock)
    if (tr.night && quality) this.illuminate(scene, tr, backdrop)
  }
  private illuminate(scene: T.Scene, track: Track, sky: T.Group) {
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
    const flood = track.definition.id === 'desert'
    for (let i = 0; i < Math.min(3, this.lamps.length); i++) {
      const light = new T.PointLight(flood ? 0xf0fcff : 0xffdcad, flood ? 2600 : 520, flood ? 85 : 48)
      this.lights.push(light)
      scene.add(light)
    }
  }
  dispose(scene: T.Scene) {
    this.weatherEffects?.dispose()
    this.overlay?.remove()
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
      if ('map' in material && (material.map instanceof T.CanvasTexture || material.map instanceof T.DataTexture)) material.map.dispose()
      material.dispose()
    }
  }
  quality(renderer: T.WebGLRenderer, q: number) {
    renderer.shadowMap.enabled = q > 0
    renderer.shadowMap.type = T.PCFSoftShadowMap
    this.sun.visible = q !== 2
    this.sun.castShadow = q === 1
    this.sun.shadow.map?.dispose(); this.sun.shadow.map = null
    renderer.setPixelRatio(Math.min(devicePixelRatio, graphics.pixelRatio[q]))
  }
  toggleDebug() {
    if (this.overlay) {
      this.overlay.remove()
      this.overlay = undefined
      return
    }
    const { grid } = this.objects.land
    const canvas = this.overlay = document.createElement('canvas')
    canvas.width = grid.width
    canvas.height = grid.rows
    canvas.style.cssText = 'position:fixed;top:10%;left:12%;width:76%;max-height:80vh;z-index:100;pointer-events:none'
    const ctx = canvas.getContext('2d')!
    const image = ctx.createImageData(grid.width, grid.rows)
    grid.mask.forEach((mask, i) => {
      const d = Math.min(200, grid.distance[i] * 4)
      const rgb = mask & Zone.Reserved ? [255, 220, 40] : mask & Zone.Pit ? [245, 70, 35]
        : mask & Zone.Start ? [240, 130, 190] : mask & Zone.Sight ? [180, 90, 230]
        : mask & Zone.Water ? [30, 100, 220] : [20, d, d * .7]
      image.data.set([...rgb, 225], i * 4)
    })
    ctx.putImageData(image, 0, 0)
    document.body.append(canvas)
  }
  follow(p: T.Vector3) {
    this.objects.follow(p)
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
