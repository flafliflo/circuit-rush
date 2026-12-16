import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { RaceManager } from '../race/RaceManager'
import type { Vehicle } from '../vehicle/Vehicle'
import type { Lobby } from './Lobby'
import { Buffer120, decodeBots, encode, Throttle, validBoard, validCar } from './protocol'
import type { Snapshot, Standing } from './protocol'

const ms = (s: number) => Number.isFinite(s) ? Math.round(s * 1000) : 0

export class NetRace {
  readonly room
  readonly slots: number[]
  readonly humans: number
  private buffers: Buffer120[]
  private cars!: Vehicle[]
  private race!: RaceManager
  private carRate = new Throttle(100)
  private boardRate = new Throttle(500)
  private seq = 0
  private boardTime = -1
  private finished = 0
  private receiveRates = new Map<string, Throttle>()
  constructor(readonly lobby: Lobby) {
    this.room = lobby.room
    const grid = this.room.grid!
    this.humans = grid.length
    const own = grid.findIndex(d => d.id === lobby.uid)
    this.slots = Array.from({ length: this.room.field_size }, (_, i) => i)
    this.slots.unshift(...this.slots.splice(own, 1))
    this.buffers = this.slots.map(() => new Buffer120())
  }
  get host() { return this.lobby.host }
  get time() { return this.lobby.time }
  get hint() {
    return this.lobby.warning || (!this.host && this.time - this.boardTime > 3000 ? 'Host weg – warte auf Rennstand …' : '')
  }
  attach(cars: Vehicle[], race: RaceManager) {
    this.cars = cars
    this.race = race
    this.slots.forEach((slot, i) => {
      if (slot < this.humans) race.drivers[i].name = this.room.grid![slot].name
      this.remote(i)
    })
    this.lobby.receive = (event, id, payload) => this.receive(event, id, payload)
  }
  private accept(index: number, frame: Snapshot) {
    const car = this.cars[index], buffer = this.buffers[index], last = buffer.latest
    if (Math.abs(this.time - frame.t) > 2000) return
    const point = new Vector3().fromArray(frame.p)
    if (car.track.pointAt(frame.tr).distanceTo(point) > 80) return
    const elapsed = frame.t - (last?.t ?? 0)
    const previous = last ? new Vector3().fromArray(last.p) : car.pos
    if (point.distanceTo(previous) > 10 + .13 * elapsed) return
    buffer.push(frame)
  }
  private receive(event: string, id: string, payload: unknown) {
    const key = event + id
    if (!this.receiveRates.has(key)) this.receiveRates.set(key, new Throttle(25))
    if (!this.receiveRates.get(key)!.allow(performance.now())) return
    if (event === 'car') {
      const index = this.slots.indexOf(this.room.grid!.findIndex(d => d.id === id))
      if (index > 0 && validCar(payload)) this.accept(index, payload)
    } else if (!this.host && event === 'bots') {
      decodeBots(payload, this.slots.length - this.humans)?.forEach((frame, i) => this.accept(i + this.humans, frame))
    } else if (!this.host && event === 'race' && validBoard(payload, this.slots.length, this.race.laps)
      && payload.t > this.boardTime && Math.abs(this.time - payload.t) < 3000) {
      this.boardTime = payload.t
      this.slots.forEach((slot, i) => {
        const driver = this.race.drivers[i]
        const [position, gap, laps, next, t, distance, start, last, best, finish, wrongTime] = payload.o[slot]
        Object.assign(driver, { position, gap, laps, next, t, distance, wrongTime,
          lapStart: start / 1000, best: best ? best / 1000 : Infinity, finish: finish ? finish / 1000 : Infinity })
        if (laps) driver.times[laps - 1] = last / 1000
        this.race.order[position - 1] = driver
      })
    }
  }
  // Called before Rapier steps. Only the owner ever runs the vehicle controller.
  remote(i: number) {
    const car = this.cars[i], body = car.body
    if (!i || (i >= this.humans && this.host)) {
      if (body.isKinematic()) {
        body.setBodyType(R.RigidBodyType.Dynamic, true)
        body.setLinvel(new Vector3().fromArray(this.buffers[i].latest?.v ?? [0, 0, 0]), true)
        car.chassis.setSensor(false)
      }
      return false
    }
    if (!body.isKinematic()) {
      body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
      car.chassis.setSensor(true)
    }
    const pose = this.buffers[i].sample(this.time)
    if (pose) {
      const jump = pose.p.distanceToSquared(car.pos) > 25
      car.chassis.setSensor(jump || pose.stale || this.time < 3000)
      if (jump) body.setTranslation(pose.p, true)
      body.setNextKinematicTranslation(pose.p)
      body.setNextKinematicRotation(pose.q)
      car.braking = !!(pose.flags & 1)
      car.grounded = pose.flags & 2 ? 15 : 0
      car.steer = pose.steer
      for (const wheel of car.model.wheels.slice(0, 2)) wheel.rotation.y = pose.steer
    }
    return true
  }
  publish() {
    const t = this.time
    if (t < 0) return false
    const { race, cars, lobby } = this
    const count = race.drivers.filter(d => isFinite(d.finish)).length
    const changed = count !== this.finished
    this.finished = count
    if (this.carRate.allow(t)) {
      lobby.send('car', encode(cars[0], t, this.seq++))
      if (this.host && cars.length > this.humans) {
        const c = cars.slice(this.humans).map(car => {
          const { p, q, v, w, tr, f } = encode(car, t, 0)
          return [...p, ...q, ...v, w, tr, f]
        })
        lobby.send('bots', { t, c })
      }
    }
    if (this.host && (this.boardRate.allow(t) || changed)) {
      const o: Standing[] = []
      race.drivers.forEach((d, i) => {
        o[this.slots[i]] = [d.position, Math.round(d.gap), d.laps, d.next, d.t, d.distance,
          ms(d.lapStart), ms(d.times.at(-1) ?? 0), ms(d.best), ms(d.finish), d.wrongTime]
      })
      lobby.send('race', { t, o })
    }
    return changed
  }
}
