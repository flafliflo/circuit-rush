import * as T from 'three'
import { box, paint } from '../world/TrackBuilder'
import { config } from './VehicleConfig'
import { assets } from '../render/Assets'
import { contactShadow, installSportsCar } from './SportsCar'
import { Bodywork } from './Bodywork'
const headlight = new T.MeshStandardMaterial({ emissive: 0xfff5df, emissiveIntensity: 5 })
const tyre = new T.CylinderGeometry(config.radius, config.radius, .28, 24).rotateZ(Math.PI / 2)
const rim = new T.CylinderGeometry(.215, .215, .29, 16).rotateZ(Math.PI / 2)
export class CarModel extends T.Group {
  readonly bodywork = new Bodywork()
  wheels: T.Group[] = []
  cabin = new T.Group()
  lights: T.Mesh[] = []
  private lacquer: T.MeshPhysicalMaterial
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
    this.lacquer.dispose()
    this.brake.dispose()
    this.removeFromParent()
  }

  constructor(color: number, opponent = false, night = false) {
    super()
    if (night && !opponent) {
      const beam = new T.SpotLight(0xfff6dc, 1700, 95, .47, .55)
      beam.position.set(0, .2, 2.2)
      beam.target.position.set(0, -1, 20)
      this.add(beam, beam.target)
    }
    this.lacquer = new T.MeshPhysicalMaterial({
      color, clearcoat: 1, clearcoatRoughness: .03, metalness: .75, roughness: .35
    })
    for (let index = 0; index < 4; index++) {
      const wheel = new T.Group()
      this.wheels.push(wheel)
      this.add(wheel)
    }
    if (assets.ready) {
      this.shadow = contactShadow()
      this.add(this.shadow)
      this.add(this.cabin)
      if (installSportsCar(this.cabin, this.bodywork, this.wheels, opponent, this.lacquer, this.brake)) {
        this.bodywork.install(this.cabin, this.lacquer, opponent)
        return
      }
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
    this.bodywork.install(this.cabin, this.lacquer, opponent, true)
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
