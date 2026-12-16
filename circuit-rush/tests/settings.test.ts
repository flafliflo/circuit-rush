import { expect, it, vi } from 'vitest'
import { Menus, defaults } from '../src/ui/Menus'

it('restores the selected track and settings and tolerates invalid storage', () => {
  let saved = ''
  const root = { scrollTop: 500 } as HTMLElement
  vi.stubGlobal('document', { querySelector: () => root })
  vi.stubGlobal('localStorage', {
    getItem: () => saved,
    setItem: (_: string, data: string) => { saved = data }
  })
  try {
    const menus = new Menus(() => {})
    menus.options()
    expect(root.scrollTop).toBe(0)
    expect(defaults.rubber).toBe(0)
    const settings = { weather: 6, compound: 3, wear: 2, damage: 1, laps: 7, bots: 4, difficulty: 2,
      quality: 0, volume: 0, color: 123, rubber: 0, assist: 2 }
    for (const [id, value] of Object.entries(settings)) {
      if (id !== 'compound' && id !== 'weather') root.oninput!({ target: { id, value: String(value) } } as unknown as Event)
    }
    menus.home(0)
    expect(root.innerHTML).toContain('Starkregen')
    root.oninput!({ target: { id: 'weather', value: '6' } } as unknown as Event)
    root.oninput!({ target: { id: 'startTires', value: '3' } } as unknown as Event)
    root.onclick!({ target: { closest: () => ({ value: 'track-4' }) } } as unknown as PointerEvent)
    const restored = new Menus(() => {})
    expect(restored.selected).toBe(4)
    expect(restored.settings).toEqual(settings)
    saved = '{'
    expect(new Menus(() => {}).settings).toEqual(defaults)
  } finally { vi.unstubAllGlobals() }
})
