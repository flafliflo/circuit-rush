import { expect, test } from 'vitest'
import { initialTrackIndex, tracks } from '../src/tracks'

test('a track link overrides the saved selection, even for invalid IDs', () => {
  tracks.forEach(({ id }, i) => expect(initialTrackIndex('?a=1&track=' + id, 1)).toBe(i))
  expect(initialTrackIndex('?track=unknown', 1)).toBe(0)
  expect(initialTrackIndex('?track=', 1)).toBe(0)
  expect(initialTrackIndex('?a=1', 1)).toBe(1)
})
