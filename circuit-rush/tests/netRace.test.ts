import { expect, it, vi } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import type { Lobby, Room } from '../src/net/Lobby'
import { NetRace } from '../src/net/NetRace'
import { RaceManager } from '../src/race/RaceManager'
import { Track } from '../src/world/Track'
import { tracks } from '../src/tracks'
import { Vehicle } from '../src/vehicle/Vehicle'

it('maps local slot zero across two clients, restores host results and takes over kinematic bots', async () => {
  await R.init()
  const world = new R.World({ x: 0, y: -9.81, z: 0 })
  const track = new Track(tracks[0])
  const grid = [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bert' }]
  const room = { grid, field_size: 3, laps: 1 } as Room
  function client(uid: string) {
    const link = { uid, host: uid === 'a', room, time: 60000, send: vi.fn(),
      receive: (_event: string, _id: string, _payload: unknown) => {} }
    const net = new NetRace(link as unknown as Lobby)
    const cars = net.slots.map(slot => new Vehicle(world, track, 1, slot))
    const race = new RaceManager(1, cars.map(c => c.t), track.length, track.definition.startT)
    net.attach(cars, race)
    return { link, net, race, cars }
  }
  try {
    const host = client('a'), peer = client('b')
    expect(peer.net.slots).toEqual([1,0,2])
    expect(host.cars.map(c => c.body.isKinematic())).toEqual([false,true,false])
    expect(peer.cars.map(c => c.body.isKinematic())).toEqual([false,true,true])
    const winner = host.race.drivers[1]
    Object.assign(winner, { next: 1, laps: 1, lapStart: 60, times: [60], best: 60, finish: 60, distance: 1 })
    host.race.rank()
    host.cars[2].pos.x += 1
    host.cars[2].velocity.x = 5
    host.net.publish()
    host.net.publish()
    expect(host.link.send.mock.calls.map(([event]) => event)).toEqual(['car','bots','race'])
    for (const [event, payload] of host.link.send.mock.calls) peer.link.receive(event, 'a', payload)
    expect(peer.race.player.name).toBe('Bert')
    expect(peer.race.player.finish).toBe(60)
    expect(peer.race.order[0]).toBe(peer.race.player)
    expect(peer.race.player.progress).toBe(1)
    expect(peer.net.publish()).toBe(true)
    expect(peer.link.send.mock.calls.map(([event]) => event)).toEqual(['car'])
    peer.net.remote(2)
    world.step()
    expect(peer.cars[2].body.translation().x).toBeCloseTo(host.cars[2].pos.x, 1)
    peer.link.host = true
    expect(peer.net.remote(1)).toBe(true)
    expect(peer.net.remote(2)).toBe(false)
    expect(peer.cars[2].body.isDynamic()).toBe(true)
    expect(peer.cars[2].body.linvel().x).toBe(5)
  } finally { world.free() }
})
