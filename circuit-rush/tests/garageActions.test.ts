import { expect, it, vi } from 'vitest'
import { Garage } from '../src/garage/Garage'
import { loadLibrary, preset, saveLibrary } from '../src/garage/Design'

vi.mock('../src/garage/Studio', () => ({
  Studio: class {
    controls = {}
    canvas = { style: {} }
    update() {}
    render() {}
    preview() { return '' }
    dispose() {}
  }
}))

it('keeps the loaded design across deletion and confirms destructive actions', () => {
  const nodes: { textContent: string, onclick?: () => void }[] = []
  const createElement = () => {
    const node = {
      textContent: '', classList: { toggle() {} },
      append() {}, replaceChildren() {}, add() {}, remove() {}
    }
    nodes.push(node)
    return node
  }
  function click(text: string) {
    const button = nodes.slice().reverse().find(n => n.textContent === text)
    expect(button?.onclick).toBeDefined()
    button!.onclick!()
  }
  const confirm = vi.fn(() => false), close = vi.fn()
  let saved = ''
  vi.stubGlobal('document', { createElement, body: createElement() })
  vi.stubGlobal('Option', class {})
  vi.stubGlobal('confirm', confirm)
  vi.stubGlobal('localStorage', { getItem: () => saved, setItem: (_: string, value: string) => { saved = value } })
  try {
    saveLibrary({ v: 1, active: 1, slots: [0, 1, 2].map(i => ({ design: preset(i), preview: '' })) })
    const garage = new Garage(preset(1), close)
    click('Sammlung')
    click('Design 1')
    click('Löschen')
    expect(loadLibrary().slots).toHaveLength(3)
    confirm.mockReturnValueOnce(true)
    click('Löschen')
    click('Speichern & aktivieren')
    expect(loadLibrary()).toMatchObject({ active: 0 })
    expect(loadLibrary().slots).toHaveLength(2)
    click('Rückgängig')
    click('Zurück')
    expect(close).not.toHaveBeenCalled()
    click('Wiederholen')
    click('Zurück')
    expect(close).toHaveBeenCalledOnce()
    garage.dispose()
  } finally { vi.unstubAllGlobals() }
})
