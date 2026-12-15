import * as T from 'three'
import { box, paint } from '../world/TrackBuilder'
import { config } from './VehicleConfig'
import { assets } from '../render/Assets'
import { contactShadow, installSportsCar } from './SportsCar'
import { Bodywork } from './Bodywork'
import { finishes, stock, type Design } from '../garage/Design'
import { Livery } from '../garage/Livery'
const headlight = new T.MeshStandardMaterial({ emissive: 0xfff5df, emissiveIntensity: 5 })
const tyre = new T.CylinderGeometry(config.radius, config.radius, .28, 24).rotateZ(Math.PI / 2)
const rim = new T.CylinderGeometry(.215, .215, .29, 16).rotateZ(Math.PI / 2)
export class CarModel extends T.Group {
  readonly bodywork = new Bodywork()
  wheels: T.Group[] = []
  cabin = new T.Group()
  lights: T.Mesh[] = []
  private owned = new Set<T.Material>()
  livery?: Livery
  private surfaces?: { solid: T.MeshPhysicalMaterial, rim: T.MeshStandardMaterial,
    glass: T.MeshStandardMaterial, trim: T.MeshStandardMaterial }

  // Editor sliders reuse the model and GPU resources while the body and finish stay fixed.
  repaint(d: Design) {
    if (!this.surfaces) return
    const { solid, rim, glass, trim } = this.surfaces
    solid.color.set(d.paint)
    rim.color.set(d.rim)
    rim.metalness = d.metal
    glass.opacity = d.tint
    trim.color.set(d.trim)
    this.cabin.position.y = -d.lower
    this.cabin.scale.x = 1 + d.wide
    this.bodywork.resizeSpoiler(d.spoiler)
    this.livery?.paint(d)
  }
  private brake = new T.MeshStandardMaterial({ color: 0x960910, emissive: 0xff0710 })
  private shadow?: T.Mesh

  update(braking: boolean, grounded: number) {
    this.brake.emissiveIntensity = braking ? 5 : .45
    if (this.shadow) {
      this.shadow.visible = grounded === 15
      this.shadow.position.y = (this.wheels[0].position.y + this.wheels[1].position.y
        + this.wheels[2].position.y + this.wheels[3].position.y) / 4 - config.radius + .025
    }
  }

  dispose() {
    this.bodywork.dispose()
    this.livery?.dispose()
    for (const material of this.owned) material.dispose()
    this.removeFromParent()
  }

  constructor(color: number, opponent = false, night = false,
    design = stock('#' + color.toString(16).padStart(6,'0')), size = opponent ? 512 : 1024, anisotropy = 1) {
    super()
    if (night && !opponent) {
      const beam = new T.SpotLight(0xfff6dc, 1700, 95, .47, .55)
      beam.position.set(0, .2, 2.2)
      beam.target.position.set(0, -1, 20)
      this.add(beam, beam.target)
    }
    for (let index = 0; index < 4; index++) {
      const wheel = new T.Group()
      this.wheels.push(wheel)
      this.add(wheel)
    }
    const white = design.body === 'Sport'
    const solid = new T.MeshPhysicalMaterial({ ...finishes[design.finish], color, attenuationDistance: 1e6 })
    this.owned.add(solid)
    this.owned.add(this.brake)
    if (assets.ready && assets.models.has(white ? 'sports_car_white' : 'sports_car')) {
      this.shadow = contactShadow()
      this.owned.add(this.shadow.material as T.Material)
      this.add(this.shadow, this.cabin)
      this.livery = new Livery(design, size, anisotropy)
      const lacquer = solid.clone()
      lacquer.color.set(0xffffff)
      lacquer.map = this.livery.texture
      const trim = new T.MeshStandardMaterial({ color: design.trim, metalness: .45, roughness: .36 })
      const materials = {
        White: lacquer, Windows: new T.MeshStandardMaterial({ color: 0x334758, transparent: true,
          opacity: design.tint, roughness: .05, metalness: .9 }),
        Grey: trim, Black: new T.MeshStandardMaterial({ color: 0x111111, roughness: .9 }),
        Rim: new T.MeshStandardMaterial({ color: design.rim, metalness: design.metal, roughness: .23 }),
        Headlights: headlight.clone(), BrakeLight: this.brake, TailLights: this.brake
      }
      for (const material of Object.values(materials)) this.owned.add(material)
      installSportsCar(this.cabin, this.bodywork, this.wheels, white, materials)
      this.bodywork.install(this.cabin, solid, white, false, design.spoiler, lacquer)
      for (const { group } of this.bodywork.parts) {
        group.traverse(node => {
          if (!(node instanceof T.Mesh) || this.owned.has(node.material)) return
          node.material = node.material === paint(0x17202b) ? trim : node.material.clone()
          this.owned.add(node.material)
        })
      }
      this.surfaces = { solid, rim: materials.Rim, glass: materials.Windows, trim }
      this.cabin.position.y = -design.lower
      this.cabin.scale.x = 1 + design.wide
      return
    }
    const dark = 0x101722, glass = 0x253a4c
    box(this, dark, 0, -.22, 0, 1.92, .14, 4.28)
    box(this, color, 0, .015, 0, 1.88, .38, 4.17)
    box(this, color, 0, .215, 1.42, 1.8, .13, 1.29).rotation.x = .08
    box(this, color, 0, .24, -1.55, 1.88, .18, 1.04)
    if (!this.cabin.parent) this.add(this.cabin)
    box(this.cabin, glass, 0, .42, -.2, 1.62, .52, 1.58)
    box(this.cabin, glass, 0, .434, .62, 1.57, .11, .81).rotation.x = .68
    box(this.cabin, glass, 0, .44, -1.05, 1.56, .11, .67).rotation.x = -.8
    box(this.cabin, color, 0, .715, -.26, 1.6, .09, 1.24)
    for (const child of this.children) if (child instanceof T.Mesh && child !== this.shadow) this.bodywork.addPanel(child)
    this.bodywork.install(this.cabin, solid, opponent, true, design.spoiler)
    box(this, dark, 0, -.01, -2.095, 1.78, .23, .04)
    for (const s of [-1, 1]) {
      const lamp = box(this, 0xd6faff, .65 * s, .12, 2.092, .46, .08, .035)
      if (night) lamp.material = headlight
      this.lights.push(box(this, 0xff202e, .59 * s, .04, -2.125, .53, .08, .04))
      box(this, 0x92949b, .66 * s, -.17, -2.13, .22, .09, .09)
      box(this, dark, .16 * s, .293, 1.4, .11, .018, 1.27).rotation.x = .08
      box(this, dark, .16 * s, .34, -1.54, .11, .018, 1)
      box(this.cabin, dark, .16 * s, .766, -.26, .11, .018, 1.24)
    }
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i]
      w.add(new T.Mesh(tyre, paint(0x101114)), new T.Mesh(rim, paint(0x475461)))
      for (let j = 0; j < 3; j++)box(w, 0xafb8c0, 0, 0, 0, .3, .36, .04).rotation.x = j * Math.PI / 3
    }
    for (const light of this.lights) light.material = this.brake
  }
}
