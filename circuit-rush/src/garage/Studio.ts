import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CarModel } from '../vehicle/CarModel'
import { config } from '../vehicle/VehicleConfig'
import type { Design } from './Design'
import { locate } from './Livery'

const floor = -config.rest - config.radius
const initial = new T.Vector3(5,2.3,5.8)
export class Studio {
  // The race composer can have a depthless default framebuffer.
  private renderer = new T.WebGLRenderer({ antialias: true })
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(36,1,.08,55)
  private light = new T.DirectionalLight(0xfff8e9,2.4)
  private stage = new T.Mesh(new T.CylinderGeometry(3.3,3.35,.16,96),
    new T.MeshStandardMaterial({ color: 0x424e5b, metalness: .4, roughness: .45 }))
  private ring = new T.Mesh(new T.RingGeometry(3.16,3.18,96), new T.MeshBasicMaterial({ color: 0xceff32 }))
  private env: T.WebGLRenderTarget
  private ray = new T.Raycaster()
  private car!: CarModel
  private shape = ''
  private dirty = true
  readonly canvas = this.renderer.domElement
  readonly controls = new OrbitControls(this.camera,this.canvas)
  private observer = new ResizeObserver(() => this.resize())

  constructor(private host: HTMLElement) {
    host.append(this.canvas)
    const renderer = this.renderer
    renderer.setPixelRatio(Math.min(devicePixelRatio,2))
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    const room = new RoomEnvironment()
    const generator = new T.PMREMGenerator(renderer)
    this.env = generator.fromScene(room,.04)
    generator.dispose()
    room.dispose()
    this.scene.environment = this.env.texture
    this.scene.background = new T.Color(0x111c29)
    this.light.position.set(4,7,3)
    this.light.castShadow = this.stage.receiveShadow = true
    this.light.shadow.mapSize.set(1024,1024)
    this.light.shadow.normalBias = .015
    this.stage.position.y = floor-.08
    this.ring.rotation.x = -Math.PI/2
    this.ring.position.y = floor+.002
    this.scene.add(this.light,this.stage,this.ring)
    this.camera.position.copy(initial)
    this.controls.enablePan = false
    this.controls.autoRotate = true
    this.controls.autoRotateSpeed = 1
    this.controls.minDistance = 2.6
    this.controls.maxDistance = 15
    this.controls.maxPolarAngle = Math.PI*.51
    this.controls.addEventListener('start', () => this.controls.autoRotate = false)
    this.controls.addEventListener('change', () => this.dirty = true)
    this.resize()
    this.observer.observe(host)
  }

  private resize() {
    const w = Math.max(1,this.host.clientWidth), h = Math.max(1,this.host.clientHeight)
    this.renderer.setSize(w,h,false)
    this.camera.aspect = w/h
    this.camera.fov = T.MathUtils.radToDeg(2*Math.atan(.32/Math.min(1,w/h)))
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  update(d: Design) {
    const shape = d.body + d.finish + Boolean(d.spoiler)
    if (shape === this.shape) this.car.repaint(d)
    else {
      this.shape = shape
      this.car?.dispose()
      this.car = new CarModel(parseInt(d.paint.slice(1),16),false,false,d,2048,
        this.renderer.capabilities.getMaxAnisotropy())
      this.car.wheels.forEach((w,i) => w.position.set((i%2 ? 1 : -1)*config.track/2,
        -config.rest,(i<2 ? 1 : -1)*config.base/2))
      this.car.update(false,15)
      this.scene.add(this.car)
    }
    this.dirty = true
  }

  hit(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,
      1-2*(e.clientY-rect.top)/rect.height),this.camera)
    const uv = this.ray.intersectObject(this.car)[0]?.uv1
    return uv && locate(uv)
  }

  render(seconds: number) {
    this.controls.update(seconds)
    if (this.dirty || this.car.livery?.texture.version !== this.version) {
      this.renderer.render(this.scene,this.camera)
      this.version = this.car.livery?.texture.version
      this.dirty = false
    }
  }
  private version?: number

  preview() {
    const cam = new T.PerspectiveCamera(36,16/9,.08,55)
    cam.position.copy(initial).multiplyScalar(.82)
    cam.lookAt(0,0,0)
    this.renderer.setSize(256,144,false)
    this.renderer.render(this.scene,cam)
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 144
    canvas.getContext('2d')!.drawImage(this.canvas,0,0,256,144)
    this.resize()
    return canvas.toDataURL('image/webp',.8)
  }

  dispose() {
    this.observer.disconnect()
    this.controls.dispose()
    this.car.dispose()
    for (const mesh of [this.stage,this.ring]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    this.light.dispose()
    this.env.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
