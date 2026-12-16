import type { RealtimeChannel } from '@supabase/supabase-js'
import { client } from './config'
import { integer, object } from './protocol'

export interface Driver { id: string, name: string }
interface Member extends Driver { ready: boolean }
export interface Room {
  id: string
  code: string
  host_id: string
  members: Member[]
  track: number
  laps: number
  weather: number
  seed: number
  field_size: number
  start_at: string | null
  grid: Driver[] | null
}
const uuid = (s: unknown) => typeof s === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s)
export const validName = (s: string) => /^[A-Za-z0-9ÄÖÜäöüß _.-]{1,20}$/.test(s) && s === s.trim()
export const codePattern = /^[A-HJ-NP-Z2-9]{6}$/
function drivers(rows: unknown, size: number): rows is Driver[] {
  return Array.isArray(rows) && rows.length > 0 && rows.length <= Math.min(4, size)
    && rows.every(d => object(d) && uuid(d.id) && typeof d.name === 'string' && validName(d.name))
    && new Set(rows.map(d => d.id)).size === rows.length
}
export function validRoom(x: unknown): x is Room {
  return object(x) && uuid(x.id) && uuid(x.host_id) && typeof x.code === 'string' && codePattern.test(x.code)
    && integer(x.track, 0, 6) && integer(x.weather, 0, 6) && integer(x.seed, 0, 999999)
    && integer(x.field_size, 2, 8) && integer(x.laps, 1, 20)
    && drivers(x.members, x.field_size) && x.members.every(m => 'ready' in m && typeof m.ready === 'boolean')
    && (x.start_at === null ? x.grid === null :
      typeof x.start_at === 'string' && Number.isFinite(Date.parse(x.start_at)) && drivers(x.grid, x.field_size))
}

export function shouldClaim(room: Room, uid: string) {
  return room.members[0]?.id === uid && !room.members.some(m => m.id === room.host_id)
}

async function rpc(name: string, args = {}): Promise<unknown> {
  const { data, error } = await client.rpc(name, args).abortSignal(AbortSignal.timeout(10000))
  if (error) throw new Error(error.message)
  return data
}
export async function login(name: string, captchaToken?: string) {
  if (!validName(name)) throw new Error('name')
  const session = (await client.auth.getSession()).data.session
    ?? (await client.auth.signInAnonymously({ options: { captchaToken } })).data.session
  if (!session) throw new Error('offline')
  await rpc('set_name', { p_name: name })
  await client.realtime.setAuth()
  return session.user.id
}

export class Lobby {
  room!: Room
  private id = ''
  private offset = 0
  private presence?: RealtimeChannel
  private timer?: ReturnType<typeof setInterval>
  private heartbeat = 0
  private refreshing = false
  private closed = false
  private channels = new Set<RealtimeChannel>()
  private hostChannel?: RealtimeChannel
  private mine?: RealtimeChannel
  private racing = false
  private lastReady?: boolean
  private announced = ''
  private errors = 0
  online = new Set<string>()
  warning = ''
  receive = (_event: string, _id: string, _payload: unknown) => {}
  constructor(readonly uid: string, private changed: () => void, private failed: () => void) {}
  get host() { return this.room.host_id === this.uid }
  get time() { return Math.round(performance.now() + this.offset - Date.parse(this.room.start_at!)) }
  get canStart() {
    return this.host && !this.room.start_at && this.room.members.every(m => m.ready && this.online.has(m.id))
  }
  private async syncClock() {
    let best = Infinity
    for (let i = 0; i < 5; i++) {
      const before = performance.now(), stamp = await rpc('server_time')
      const rtt = performance.now() - before
      if (typeof stamp !== 'string' || !Number.isFinite(Date.parse(stamp))) throw new Error('offline')
      if (rtt < best) {
        best = rtt
        this.offset = Date.parse(stamp) - before - rtt / 2
      }
    }
  }
  private channel(suffix: string) {
    const channel = client.channel('circuit-rush:lobby:' + this.id + suffix, {
      config: { private: true, ...(suffix ? {} : { presence: { key: this.uid } }) }
    })
    this.channels.add(channel)
    return channel
  }
  private subscribe(channel: RealtimeChannel) {
    return new Promise<void>((resolve, reject) => {
      let joined = false
      channel.subscribe(status => {
        if (this.closed || !this.channels.has(channel)) return reject(new Error('closed'))
        if (status === 'SUBSCRIBED') {
          if (joined && channel === this.presence) this.lastReady = undefined
          joined = true
          resolve()
        } else if (!joined) reject(new Error('offline'))
        else this.warning = 'Keine Verbindung – erneuter Versuch …'
      })
    })
  }
  async enter(code?: string) {
    if (code !== undefined && !codePattern.test(code)) throw new Error('invalid code')
    await this.syncClock()
    if (this.closed) return
    const id = code === undefined ? await rpc('create_lobby') : await rpc('join_lobby', { p_code: code })
    if (typeof id !== 'string' || !uuid(id)) throw new Error('offline')
    this.id = id
    if (this.closed) return this.leave()
    const channel = this.presence = this.channel('')
    channel.on('presence', { event: 'sync' }, () => {
      if (this.closed) return
      this.online.clear()
      for (const [key, entries] of Object.entries(channel.presenceState<Record<string, unknown>>())) {
        if (uuid(key) && entries.some(e => object(e) && e.v === 4 && typeof e.ready === 'boolean')) this.online.add(key)
      }
      if (this.room && !this.room.start_at) this.changed()
    })
    await this.subscribe(channel)
    await this.refresh()
    if (!this.closed) this.timer = setInterval(() => {
      void this.refresh().catch(() => {
        this.warning = 'Keine Verbindung'
        if (!this.closed && !this.racing) this.changed()
        if (++this.errors >= 3 && !this.closed) this.failed()
      })
    }, 1500)
  }
  async change(name: 'set_ready' | 'update_lobby' | 'start_lobby', args = {}) {
    await rpc(name, { p_lobby: this.id, ...args })
    await this.refresh()
  }
  private async state() {
    const room = await rpc('lobby_state', { p_lobby: this.id })
    if (!validRoom(room) || room.id !== this.id || !room.members.some(m => m.id === this.uid)) throw new Error('expired')
    return room
  }
  private async refresh() {
    if (this.closed || this.refreshing) return
    this.refreshing = true
    try {
      const args = { p_lobby: this.id }
      if (performance.now() >= this.heartbeat) {
        await rpc('heartbeat', args)
        this.heartbeat = performance.now() + 9000
      }
      let next = await this.state()
      if (!this.closed && shouldClaim(next, this.uid) && await rpc('claim_host', args)) next = await this.state()
      if (this.closed) return
      const changedHost = this.room && next.host_id !== this.room.host_id
      this.room = next
      const ready = next.members.find(m => m.id === this.uid)!.ready
      if (this.lastReady !== ready) {
        if (await this.presence!.track({ v: 4, ready }) !== 'ok') throw new Error('offline')
        this.lastReady = ready
      }
      if (this.closed) return
      this.warning = this.online.has(next.host_id) ? '' : 'Host weg – warte auf Hostwechsel …'
      this.errors = 0
      if (next.start_at && !this.racing) {
        this.racing = true
        try { await this.openRace() }
        catch { if (!this.closed) this.failed(); return }
        if (!this.closed) this.changed()
      } else if (this.racing && changedHost && this.host) {
        // Supabase caches write permission at join. Rejoin before publishing as successor.
        const previous = this.hostChannel!
        this.channels.delete(previous)
        await client.removeChannel(previous)
        if (!this.closed) await this.openHost().catch(() => this.failed())
      } else if (!this.racing) {
        const key = JSON.stringify([next.members, next.host_id, next.track, next.weather, next.seed,
          next.field_size, next.laps, this.warning])
        if (key !== this.announced) {
          this.announced = key
          this.changed()
        }
      }
    } finally { this.refreshing = false }
  }
  private openHost() {
    const channel = this.hostChannel = this.channel(':host')
    for (const event of ['bots', 'race']) channel.on('broadcast', { event }, ({ payload }) => {
      if (!this.host && this.channels.has(channel)) this.receive(event, this.room.host_id, payload)
    })
    return this.subscribe(channel)
  }
  private async openRace() {
    await Promise.all([this.openHost(), ...this.room.members.map(({ id }) => {
      const channel = this.channel(':p:' + id)
      if (id === this.uid) this.mine = channel
      else channel.on('broadcast', { event: 'car' }, ({ payload }) => {
        if (this.room.members.some(m => m.id === id)) this.receive('car', id, payload)
      })
      return this.subscribe(channel)
    })])
  }
  send(event: 'car' | 'bots' | 'race', payload: object) {
    const channel = event === 'car' ? this.mine : this.hostChannel
    if (!channel || this.closed || !this.channels.has(channel) || channel.state !== 'joined') return
    void channel.send({ type: 'broadcast', event, payload }).catch(() => { this.warning = 'Keine Verbindung' })
  }
  leave() {
    this.closed = true
    clearInterval(this.timer)
    for (const channel of this.channels) void client.removeChannel(channel)
    this.channels.clear()
    if (this.id) void rpc('leave_lobby', { p_lobby: this.id }).catch(() => {})
  }
}
