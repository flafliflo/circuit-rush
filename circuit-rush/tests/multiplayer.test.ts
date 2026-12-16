import { afterEach, expect, it, vi } from 'vitest'
import { Lobby, login, shouldClaim, validName, validRoom } from '../src/net/Lobby'
import type { Room } from '../src/net/Lobby'
import { Buffer120, decodeBots, Throttle, validBoard, validCar } from '../src/net/protocol'
import migration from '../supabase/migrations/001_circuit_rush.sql?raw'

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), channel: vi.fn(), removeChannel: vi.fn(),
  auth: { getSession: vi.fn(), signInAnonymously: vi.fn() }, realtime: { setAuth: vi.fn() }
}))
vi.mock('../src/net/config', () => ({ client: mocks }))
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks() })

const car = { t: 0, s: 0, p: [0, 0, 0], v: [10, 0, 0], q: [0, 0, 0, 1], w: 0, tr: .9, f: 0 }
it('rejects malformed, nonfinite, out of range or unnormalized car and bot states', () => {
  expect(validCar(car)).toBe(true)
  for (const patch of [{ s: 1.2 }, { t: -1 }, { w: NaN }, { tr: 2 }, { q: [0,0,0,0] },
    { v: [0, Infinity, 0] }, { p: ['1',0,0] }, { f: 8 }]) expect(validCar({ ...car, ...patch })).toBe(false)
  const bot = [...car.p, ...car.q, ...car.v, 0, .9, 0]
  expect(decodeBots({ t: 0, c: [bot] }, 1)).toEqual([car])
  expect(decodeBots({ t: 0, c: [bot] }, 2)).toBeUndefined()
  bot[0] = NaN
  expect(decodeBots({ t: 0, c: [bot] }, 1)).toBeUndefined()
})
it('accepts only a complete permutation of bounded race standings', () => {
  const first = [1, 0, 1, 1, .01, 1.01, 50000, 50000, 50000, 50000, 0]
  const valid = (second: number[]) => validBoard({ t: 50100, o: [first, second] }, 2, 1)
  expect(valid([2, ...first.slice(1)])).toBe(true)
  expect(valid(first)).toBe(false)
  expect(valid([2, NaN, ...first.slice(2)])).toBe(false)
  expect(valid([2, 0, 4, ...first.slice(3)])).toBe(false)
})
it('buffers 120 ms, interpolates orientation and velocity, freezes after 250 ms', () => {
  const buffer = new Buffer120()
  expect(buffer.sample(10)).toBeUndefined()
  buffer.push(car)
  buffer.push({ ...car, t: 100, s: 1, p: [1, 0, 0], q: [0, 1, 0, 0] })
  expect(buffer.push(car)).toBe(false)
  expect(buffer.sample(170)?.p.x).toBeCloseTo(.5)
  expect(buffer.sample(170)?.q.y).toBeCloseTo(Math.SQRT1_2)
  expect(buffer.sample(320)?.p.x).toBeCloseTo(2)
  expect(buffer.sample(1000)?.p.x).toBeCloseTo(3.5)
  expect(buffer.sample(1000)?.stale).toBe(true)
})
it('caps sends at ten per second without catch-up bursts', () => {
  const gate = new Throttle(100)
  expect(Array.from({ length: 1000 }, (_, i) => i).filter(t => gate.allow(t))).toHaveLength(10)
  expect([5000, 5000, 5001, 5100].map(t => gate.allow(t))).toEqual([true,false,false,true])
})

const id = '00000000-0000-4000-8000-000000000001'
const uid = id.slice(0, -1) + '2', peer = id.slice(0, -1) + '3'
function initial(): Room {
  return { id, code: 'ABCD23', host_id: uid, members: [{ id: uid, name: 'Ada', ready: false },
    { id: peer, name: 'Leo', ready: true }], track: 1, weather: 6, laps: 3, seed: 42,
    field_size: 4, start_at: null, grid: null }
}
function setup(room: Room) {
  vi.useFakeTimers()
  mocks.rpc.mockImplementation((name, args) => ({ abortSignal: async () => {
    let data: unknown = id
    if (name === 'server_time') data = new Date().toISOString()
    if (name === 'set_ready') room.members[0].ready = args.p_ready
    if (name === 'lobby_state') data = structuredClone(room)
    if (name === 'start_lobby') {
      room.start_at = new Date(Date.now() + 6000).toISOString()
      room.grid = room.members.slice()
    }
    if (name === 'claim_host') room.host_id = uid
    return { data }
  } }))
  mocks.channel.mockImplementation(() => {
    const callbacks = new Map()
    return {
      state: 'joined', send: vi.fn().mockResolvedValue('ok'),
      on: (_: string, { event }: { event: string }, fn: () => void) => callbacks.set(event, fn),
      subscribe: (fn: (s: string) => void) => fn('SUBSCRIBED'),
      track: () => { callbacks.get('sync')(); return 'ok' },
      presenceState: () => ({ [uid]: [{ v: 4, ready: true }], [peer]: [{ v: 4, ready: true }] })
    }
  })
  return new Lobby(uid, vi.fn(), vi.fn())
}
it('validates names, signs in anonymously with optional captcha, and checks lobby data', async () => {
  setup(initial())
  mocks.auth.getSession.mockResolvedValue({ data: {} })
  mocks.auth.signInAnonymously.mockResolvedValue({ data: { session: { user: { id: uid } } } })
  expect(await login('Änne', 'token')).toBe(uid)
  expect(mocks.auth.signInAnonymously).toHaveBeenCalledWith({ options: { captchaToken: 'token' } })
  expect(validName('a'.repeat(21))).toBe(false)
  expect(validRoom({ ...initial(), seed: Infinity })).toBe(false)
  expect(validRoom({ ...initial(), members: [{ id, name: '<svg>', ready: true }] })).toBe(false)
})
it('creates, readies, starts on server time and leaves only private channels', async () => {
  const lobby = setup(initial())
  await lobby.enter()
  expect(lobby.canStart).toBe(false)
  await lobby.change('set_ready', { p_ready: true })
  expect(lobby.canStart).toBe(true)
  await lobby.change('start_lobby')
  expect(lobby.canStart).toBe(false)
  expect(lobby.time).toBe(-6000)
  expect(mocks.channel.mock.calls.map(([topic]) => topic)).toEqual(['', ':host', ':p:' + uid, ':p:' + peer]
    .map(s => 'circuit-rush:lobby:' + id + s))
  for (const [, options] of mocks.channel.mock.calls) expect(options.config.private).toBe(true)
  lobby.leave()
  expect(mocks.removeChannel).toHaveBeenCalledTimes(4)
  expect(mocks.rpc).toHaveBeenCalledWith('leave_lobby', { p_lobby: id })
})
it('elects only the oldest live member and rejoins the cached host channel', async () => {
  const room = initial()
  room.host_id = peer
  const lobby = setup(room)
  await expect(lobby.enter('bad')).rejects.toThrow('invalid code')
  await lobby.enter(room.code)
  expect(shouldClaim(room, uid)).toBe(false)
  room.grid = room.members.slice()
  room.start_at = new Date().toISOString()
  await vi.advanceTimersByTimeAsync(1500)
  room.members.pop()
  expect(shouldClaim(room, uid)).toBe(true)
  expect(shouldClaim(room, peer)).toBe(false)
  await vi.advanceTimersByTimeAsync(1500)
  expect(lobby.host).toBe(true)
  expect(mocks.rpc).toHaveBeenCalledWith('claim_host', { p_lobby: id })
  expect(mocks.channel.mock.calls.filter(([topic]) => topic.endsWith(':host'))).toHaveLength(2)
  lobby.leave()
})
it('isolates DDL and writes, and limits all Realtime policies to the game prefix', () => {
  const sql = migration.toLowerCase().replace(/--.*/g, '')
  expect(sql).not.toMatch(/\bpublic\.|\bauth\.(?!uid\()|create extension/)
  const statements = sql.match(/\b(?:create|drop|alter)\s+[^;]+/g)!
  expect(statements.length).toBeGreaterThan(20)
  for (const statement of statements) {
    if (/^(create|drop) policy/.test(statement)) {
      expect(statement).toMatch(/policy (if exists )?circuit_rush_\w+ on (circuit_rush\.\w+|realtime\.messages)\b/)
      if (statement.startsWith('create') && statement.includes('realtime.messages'))
        expect(statement).toContain("like 'circuit-rush:%'")
    } else expect(statement).toMatch(/^(create|alter) (or replace )?(schema|table|function) (if not exists )?circuit_rush(\.|$)/)
  }
  for (const [, target] of sql.matchAll(/\b(?:insert into|delete from|update(?! set))\s+([\w.]+)/g))
    expect(target).toMatch(/^circuit_rush\./)
  expect(sql).toContain("cron.schedule('circuit_rush_")
  expect(sql).toContain("now()+interval '6 seconds'")
})
