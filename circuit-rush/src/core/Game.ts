import { tracks } from '../tracks'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Time, dt } from './Time'
import { Input } from './Input'
import { WeatherKind } from '../world/Weather'
import { Track } from '../world/Track'
import { buildTrack } from '../world/TrackBuilder'
import { Environment } from '../world/Environment'
import { CameraRig } from '../camera/CameraRig'
import { Crashes } from '../vehicle/Crashes'
import { CrashEffects } from '../render/CrashEffects'
import { Vehicle } from '../vehicle/Vehicle'
import { PlayerController } from '../player/PlayerController'
import { RacingLine } from '../ai/RacingLine'
import { BotDriver } from '../ai/BotDriver'
import { RaceManager } from '../race/RaceManager'
import { Menus, bestTime, recordKey } from '../ui/Menus'
import { Hud } from '../ui/Hud'
import { EngineSound } from '../audio/EngineSound'
import '../ui/styles.css'

import { assets, loadBiome } from '../render/Assets'
import { createRenderer, Pipeline } from '../render/Pipeline'
import { TireEffects } from '../render/TireEffects'

import { Garage } from '../garage/Garage'
import { botDesign, loadLibrary, stock } from '../garage/Design'

import type { NetRace } from '../net/NetRace'

type State = 'Loading' | 'MainMenu' | 'Paddock' | 'Grid' | 'Countdown' | 'Racing' | 'Finished'

const botLiverySeed = 4711
function playerDesign(color: number) {
  const { slots, active } = loadLibrary()
  return slots[active]?.design ?? stock('#' + color.toString(16).padStart(6,'0'))
}
export class Game {
  private net?: NetRace
  private closeOnline?: () => void
  private offlineTrack = 0
  private onlineMenu = false
  private garage?: Garage
  private state: State = 'Loading'
  private selectingService = false
  private paused = false
  private scene = new T.Scene()
  private menus: Menus
  private lowGraphics: boolean
  private renderer: T.WebGLRenderer
  private pipeline?: Pipeline
  private effects?: TireEffects
  private world = new R.World({ x: 0, y: -9.81, z: 0 })
  private time = new Time()
  private track: Track
  private line: RacingLine
  private environment: Environment
  private rig = new CameraRig()
  private input: Input
  private hud: Hud
  private audio = new EngineSound()
  private cars: Vehicle[] = []
  private crashEffects = assets.ready ? new CrashEffects(this.scene) : undefined
  private crashes = new Crashes(this.world, this.scene, this.cars, this.crashEffects)
  private bots: BotDriver[] = []
  private player!: PlayerController
  private race!: RaceManager
  private tangent = new T.Vector3()
  private record = Infinity
  private last = 0
  private uiTime = 0
  private repaint = false
  static async create() {
    const menus = new Menus(() => {})
    await loadBiome(tracks[menus.selected].id, menus.settings.quality)
    return new Game(menus)
  }
  constructor(menus = new Menus(() => {})) {
    this.menus = menus
    menus.action = action => this.action(action)
    this.lowGraphics = !menus.settings.quality
    this.renderer = createRenderer(this.lowGraphics)
    this.track = new Track(tracks[menus.selected])
    this.line = new RacingLine(this.track)
    this.input = new Input(this.renderer.domElement)
    this.hud = new Hud(this.track)

    document.body.prepend(this.renderer.domElement)
    if (assets.ready) this.effects = new TireEffects(this.scene)
    this.world.timestep = dt
    buildTrack(this.scene, this.world, this.track)
    this.environment = new Environment(this.scene, this.renderer, this.track, this.menus.settings.quality)
    this.record = bestTime(this.track.definition.id)
    this.action('home')
    window.onresize = this.resize
    window.addEventListener('blur', () => this.pause())
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause() })
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && !this.player.seated) this.pause()
    })
    this.renderer.setAnimationLoop(this.frame)
  }
  private resize = () => {
    this.renderer.setSize(innerWidth, innerHeight)
    this.rig.camera.aspect = innerWidth / innerHeight
    this.rig.camera.updateProjectionMatrix()
    this.pipeline?.resize()
  }
  private switchTrack(choice: WeatherKind, seed: number) {
    this.pipeline?.dispose()
    this.pipeline = undefined
    this.environment.dispose(this.scene)
    this.crashes.dispose()
    this.world.free()
    this.world = new R.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = dt
    this.scene = new T.Scene()
    if (assets.ready) this.crashEffects = new CrashEffects(this.scene)
    this.crashes = new Crashes(this.world, this.scene, this.cars, this.crashEffects)
    this.track = new Track(tracks[this.menus.selected])
    this.line = new RacingLine(this.track, choice, seed)
    this.hud.root.remove()
    this.hud = new Hud(this.track)
    this.record = bestTime(this.track.definition.id)
    if (assets.ready) this.effects = new TireEffects(this.scene)
    buildTrack(this.scene, this.world, this.track)
    this.environment = new Environment(this.scene, this.renderer, this.track, this.menus.settings.quality)
  }
  private action(action: string, loaded = false) {
    if (action === 'online') {
      this.offlineTrack = this.menus.selected
      this.menus.show('Online', '<p>Laden …</p>')
      void import('../net/Online').then(({ openOnline }) => {
        this.closeOnline = openOnline(this.menus, net => {
          this.net = net
          this.menus.selected = net.room.track
          this.action('start')
        })
      }).catch(() => this.action('disconnect'))
      return
    }
    if (action === 'home' || action === 'disconnect') {
      if (this.closeOnline) {
        this.closeOnline()
        this.closeOnline = undefined
        this.net = undefined
        this.onlineMenu = false
        this.menus.selected = this.offlineTrack
        this.state = 'MainMenu'
        this.hud.root.hidden = true
      }
      if (action === 'disconnect') {
        this.audio.mute()
        this.menus.show('Online', '<p>Keine Verbindung zur Lobby.</p><button value="home">Hauptmenü</button>')
        return
      }
    }
    const net = this.net
    const { selected, settings } = this.menus
    const rebuild = this.track.definition !== tracks[selected] || this.environment.preset !== settings.quality
    if (!loaded && assets.ready && rebuild && (action === 'home' || action === 'start')) {
      this.menus.show('Laden …', '')
      loadBiome(tracks[selected].id, settings.quality).then(() => {
        if (net === this.net) this.action(action, true)
      })
      return
    }
    this.paused = false; this.input.clear()
    if (action === 'garage') {
      this.menus.hide()
      this.garage = new Garage(playerDesign(this.menus.settings.color), () => {
        this.garage?.dispose()
        this.garage = undefined
        this.action('home')
      })
      return
    }
    if (action.startsWith('service-') || action === 'leave') {
      const pit = this.player.car.pit
      if (action === 'leave') pit.serviced = true
      else {
        const tires = this.menus.root.querySelector<HTMLSelectElement>('#pitTires')!
        pit.start(Number(tires.value), Number(action.slice(8)))
      }
      this.selectingService = false
      this.hud.root.hidden = false
      this.menus.hide()
      return
    }
    if (action === 'resume') this.onlineMenu = false
    if (action === 'resume' && this.selectingService) {
      this.menus.pit(this.player.car)
      this.audio.start()
      return
    }
    this.selectingService = false
    if (action === 'resume') {
      this.menus.hide(); this.hud.root.hidden = false; this.audio.start(); return
    }
    const s = this.menus.settings, home = action === 'home'
    this.crashes.reset()
    this.player?.actor.dispose()
    for (const car of this.cars) car.dispose()
    this.line.traffic.length = 0
    this.cars.length = this.bots.length = 0
    const choice = home ? WeatherKind.Dry : net?.room.weather ?? s.weather
    if (net || rebuild || choice !== WeatherKind.Dry ||
        this.line.weather.kind !== WeatherKind.Dry) {
      this.switchTrack(choice, net?.room.seed ?? Math.floor(Math.random() * 4294967296))
    }
    this.state = home ? 'MainMenu' : 'Paddock'
    if (home) { this.audio.mute(); this.menus.home(this.record) }
    else { this.audio.start(); this.menus.hide() }
    this.hud.root.hidden = home
    if (assets.ready && this.pipeline?.quality !== s.quality) {
      const previous = this.pipeline
      previous?.dispose()
      // MSAA and the default depth buffer are immutable WebGL context options.
      if (this.lowGraphics !== !s.quality) {
        this.lowGraphics = !s.quality
        const old = this.renderer
        old.setAnimationLoop(null)
        this.renderer = createRenderer(this.lowGraphics)
        old.domElement.replaceWith(this.renderer.domElement)
        this.input.bindCanvas(this.renderer.domElement)
        old.dispose()
        old.forceContextLoss()
        this.renderer.setAnimationLoop(this.frame)
      }
      this.pipeline = new Pipeline(this.scene, this.rig.camera, this.renderer, s.quality, this.environment)
    }
    this.effects?.reset(s.quality)
    this.environment.quality(this.renderer, s.quality)
    this.resize()
    const anisotropy = this.renderer.capabilities?.getMaxAnisotropy() ?? 1
    const field = net?.room.field_size ?? s.bots + 1
    for (let i = 0; i < field; i++) {
      const slot = net?.slots[i] ?? (i ? i - 1 : s.bots)
      const design = i ? botDesign(botLiverySeed + this.menus.selected, net ? slot + 1 : i) : playerDesign(s.color)
      const car = new Vehicle(this.world, this.track, parseInt(design.paint.slice(1),16),
        slot, i > 0, s.damage, design, anisotropy)
      if (!s.quality && this.line.weather.night) {
        for (const child of car.model.children) if (child instanceof T.SpotLight) child.visible = false
      }
      this.cars.push(car); this.scene.add(car.model)
      this.bots.push(new BotDriver(car, this.line, i, s.difficulty))
      car.tires.mode = s.wear
      if (!i) car.tires.fit(s.compound)
    }
    this.race = new RaceManager(net?.room.laps ?? s.laps, this.cars.map(c => c.t), this.track.length, this.track.definition.startT)
    this.player = new PlayerController(this.cars[0], this.rig, this.input)
    this.scene.add(this.player.actor.model); this.player.actor.model.visible = !home
    if (net) {
      net.attach(this.cars, this.race)
      this.player.actor.park()
      this.player.seated = true
      this.player.blend = 1
      this.rig.enter()
      this.state = 'Countdown'
    }
    this.pipeline?.refreshMaterials()
    this.environment.weatherEffects?.configure(s.quality)
    this.world.step()
    this.repaint = false; this.uiTime = 0
  }
  private pause() {
    if (this.paused || this.state === 'MainMenu' || this.state === 'Finished') return
    if (this.net) {
      this.onlineMenu = true
      this.hud.root.hidden = true
      this.menus.show('Online', '<p>Das Rennen läuft weiter.</p><button value="resume">Weiter</button><button value="home">Lobby verlassen</button>')
      return
    }
    this.paused = true; this.audio.mute(); this.hud.root.hidden = true; this.menus.pause()
  }
  private tick = () => {
    const net = this.net
    const input = this.input, r = this.race, p = this.player, s = this.menus.settings
    if (this.paused || this.state === 'MainMenu') return
    if (this.state !== 'Finished') {
      const pit = p.car.pit
      if (!this.onlineMenu && this.state === 'Racing' && p.seated && pit.ready && !this.selectingService) {
        this.selectingService = true
        this.hud.root.hidden = true
        this.menus.pit(p.car)
      }
      if (!net && !this.selectingService && !pit.remaining) p.tick()
      if (p.seated && input.pressed('KeyC') && p.blend === 1) this.rig.mode = (this.rig.mode + 1) % 4
      if (this.state !== 'Racing') {
        if (!p.seated) { this.state = 'Paddock'; r.countdown = 3 }
        else if (p.blend < 1) this.state = 'Grid'
        else {
          if (this.state === 'Grid') this.audio.beep(540)
          this.state = 'Countdown'
          const count = Math.ceil(r.countdown)
          if (net) r.countdown = Math.max(0, -net.time / 1000)
          else r.advance(dt)
          if (count !== Math.ceil(r.countdown)) this.audio.beep(r.countdown ? 540 : 1040)
          if (!r.countdown) {
            // A long stay in the paddock should not change the starting temperature.
            for (const car of this.cars) car.tires.fit(car.tires.compound)
            this.state = 'Racing'
          }
        }
      }
    }
    const running = this.state === 'Racing' || this.state === 'Finished'
    if (running) {
      if (net) r.time = Math.max(0, net.time / 1000)
      else r.advance(dt)
      this.line.weather.step(dt)
    }
    if (this.state === 'Racing' && p.seated && !this.selectingService && !p.car.pit.remaining && input.pressed('KeyR')) p.car.place()
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i], driver = r.drivers[i]
      if (net?.remote(i)) continue
      if (!running || (!i && (this.selectingService || this.onlineMenu)) || (!i && !p.seated && this.state !== 'Finished')) car.control(0, 0, 1)
      else if (i || this.state === 'Finished') this.bots[i].tick((r.player.progress - driver.progress) * this.track.length, !!s.rubber, isFinite(driver.finish))
      else car.control(input.steer, input.gas, input.brake, input.hand, 1, true, true, input.analogSteer, s.assist, input.analogGas)
    }
    this.crashes.step()
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]; c.sync()
      if (running && (!net || net.host)) {
        const d = c.speed > 1 ? c.forward.dot(this.track.tangentAt(c.t, this.tangent)) * Math.sign(c.signed) : 0
        const prev = r.drivers[i].finish
        r.sample(i, c.t, d, dt)
        if (prev !== r.drivers[i].finish) this.repaint = true
      }
    }
    input.clear()
    if (!running) return
    if (!net || net.host) r.rank()
    if (net?.publish()) this.repaint = true
    if (!net && r.player.best < this.record) {
      this.record = r.player.best
      try { localStorage.setItem(recordKey(this.track.definition.id), String(this.record)) } catch { }
    }
    if (isFinite(r.player.finish)) {
      if (this.state !== 'Finished') { this.onlineMenu = this.selectingService = false; this.state = 'Finished'; this.hud.root.hidden = true; this.audio.mute(); this.rig.mode = 1 }
      if (this.repaint) { this.menus.results(r, !!net); this.repaint = false }
    }
  }
  private frame = (now: number) => {
    const seconds = Math.min(.1, (now - this.last) * .001)
    this.last = now
    const input = this.input, p = this.player, r = this.race
    if (this.garage) {
      this.garage.render(seconds)
      input.clear()
      return
    }
    input.poll()
    if (input.pressed('KeyV')) this.environment.toggleDebug()
    if (input.pressed('Escape')) {
      if (this.paused || this.onlineMenu) this.action('resume')
      else this.pause()
    }
    const a = this.time.advance(now, this.tick)
    if (this.paused || this.state === 'MainMenu' || this.state === 'Finished') input.clear()
    if (this.paused) return
    const home = this.state === 'MainMenu', done = this.state === 'Finished'
    for (let i = 0; i < this.cars.length; i++)this.cars[i].render(a)
    const foot = p.actor.model.position.lerpVectors(p.actor.prev, p.actor.pos, a)
    this.rig.update(p.car, p.seated || done ? null : foot, input, seconds, done ? 1 : p.blend, home)
    this.environment.follow(this.rig.camera.position)
    this.environment.weatherEffects?.update(seconds)
    if (!home && !done && now >= this.uiTime) {
      this.uiTime = now + 33
      const hint = p.seated ? this.net?.hint ?? '' : p.near ? 'E  ·  Einsteigen' : 'WASD  ·  Zur Fahrertür'
      const count = this.state === 'Countdown' ? String(Math.ceil(r.countdown)) : this.state === 'Racing' && r.time < 1 ? 'LOS!' : ''
      this.hud.draw(this.cars, r, hint, count, p.seated)
      this.audio.update(this.cars, p.seated, this.menus.settings.volume)
    }
    if (!home) {
      this.effects?.update(this.cars, seconds)
      this.crashEffects?.update(this.cars, seconds, this.rig.camera)
    }
    this.pipeline?.render(seconds, p.car.speed)
  }
}
