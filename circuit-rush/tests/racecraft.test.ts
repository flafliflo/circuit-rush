import { expect, it } from 'vitest'
import { Racecraft } from '../src/ai/Racecraft'
import { RacingLine } from '../src/ai/RacingLine'
import { Track, Surface } from '../src/world/Track'
import type { Vehicle } from '../src/vehicle/Vehicle'

function traffic() {
  const track = new Track()
  const line = new RacingLine(track)
  function car(distance: number, speed: number) {
    const t = distance / track.length
    return { t, speed, pos: track.offset(t, 0), left: track.left(t), surface: new Uint8Array(4) } as Vehicle
  }
  const leader = car(15, 30), driver = car(0, 40)
  line.traffic.push(leader, driver)
  const strategy = new Racecraft(driver, line)
  line.speeds[0] = 65
  line.corners[0] = -1
  function decide(clock: number, recover = false) {
    strategy.observe(null)
    strategy.decide(clock, Infinity, Infinity, .9, recover)
    return strategy.mode
  }
  return { leader, driver, line, strategy, decide }
}

it('aborts a pass before braking and respects cooldown and recovery', () => {
  const { strategy, line, decide } = traffic()
  expect(decide(0)).toBe('Overtake')
  expect(Math.abs(strategy.offset)).toBeGreaterThan(0)
  line.corners[0] = 20
  expect(decide(.2)).toBe('Follow')
  line.corners[0] = -1
  expect(decide(.4)).toBe('Follow')
  expect(decide(4)).toBe('Overtake')
  expect(decide(4.1, true)).toBe('Recover')
  expect(strategy.offset).toBe(0)
})

it('holds a single defensive move and releases it on overlap across the lap seam', () => {
  const { leader, line, strategy, decide } = traffic()
  leader.speed = 45
  leader.t = 1 - 12 / line.track.length
  leader.pos.copy(line.track.offset(leader.t, 2))
  const next = line.index(80 / line.track.length)
  line.corners[next] = 100
  line.turns[next] = 1
  line.corners[line.index(50 / line.track.length)] = -1
  expect(decide(0)).toBe('Defend')
  expect(strategy.offset).toBe(2)
  expect(decide(.2)).toBe('Defend')
  leader.t = 1 - 3 / line.track.length
  leader.pos.copy(line.track.offset(leader.t, 2))
  expect(decide(.4)).toBe('Normal')
  expect(strategy.offset).toBe(0)
})

it('learns from a wide corner without penalizing other corners', () => {
  const { driver, line, strategy } = traffic()
  line.corners[0] = 10
  line.corners[1] = -1
  driver.surface[0] = Surface.Grass
  strategy.learn(0, 0)
  strategy.learn(1, 0)
  expect(strategy.brakeScale.get(10)).toBe(.97)
  expect(strategy.brakeScale.size).toBe(1)
})
