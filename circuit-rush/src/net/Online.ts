import { tracks } from '../tracks'
import { weatherNames } from '../world/Weather'
import type { Menus } from '../ui/Menus'
import { Lobby, login } from './Lobby'
import { NetRace } from './NetRace'

const errors: Record<string, string> = {
  name: 'Bitte 1–20 Zeichen verwenden. Erlaubt sind Buchstaben, Zahlen, Leerzeichen, Punkt, Bindestrich und Unterstrich.',
  'invalid code': 'Code ungültig oder Rennen bereits gestartet.',
  full: 'Lobby voll.',
  'not ready': 'Noch nicht alle sind bereit.',
  'not host': 'Host gewechselt. Bitte erneut versuchen.',
  expired: 'Lobby abgelaufen.',
  limit: 'Zu viele offene Lobbys. Bitte später erneut versuchen.'
}

export function openOnline(menus: Menus, start: (race: NetRace) => void) {
  let lobby: Lobby | undefined
  let uid = ''
  let closed = false
  let busy = false
  let started = false
  const section = () => menus.root.querySelector('section')!
  function message(text: string) {
    const status = section().querySelector('output')
    if (status) status.textContent = text
  }
  function screen(title: string) {
    menus.show(title, '<output role="status"></output>')
    const root = section()
    root.querySelector('small')!.textContent = 'Circuit Rush  /  Online'
    root.onkeydown = e => e.stopPropagation()
  }
  function button(label: string, action: () => void | Promise<void>, disabled = false) {
    const node = document.createElement('button')
    node.textContent = label
    node.disabled = disabled
    node.onclick = async () => {
      if (busy) return
      busy = true
      node.disabled = true
      try { await action() }
      catch (e) {
        if (!closed) message(e instanceof Error && Object.hasOwn(errors, e.message) ? errors[e.message] : 'Keine Verbindung. Bitte erneut versuchen.')
      } finally {
        busy = false
        node.disabled = false
      }
    }
    section().append(node)
    return node
  }
  function back() {
    const node = document.createElement('button')
    node.value = 'home'
    node.textContent = lobby ? 'Lobby verlassen' : 'Hauptmenü'
    section().append(node)
  }
  function field(title: string, control: HTMLElement) {
    const label = document.createElement('label')
    label.textContent = title
    label.append(control)
    section().append(label)
  }
  function input(title: string, length: number) {
    const node = document.createElement('input')
    node.maxLength = length
    node.autocomplete = 'off'
    field(title, node)
    return node
  }
  function select(title: string, labels: string[], selected: number, min = 0) {
    const node = document.createElement('select')
    labels.forEach((text, i) => node.add(new Option(text, String(i + min))))
    node.value = String(selected)
    node.disabled = !lobby!.host
    field(title, node)
    return node
  }
  function render() {
    if (closed || started || !lobby) return
    const session = lobby, room = session.room
    if (room.start_at) {
      started = true
      start(new NetRace(session))
      return
    }
    screen('Lobby')
    const code = document.createElement('b')
    code.className = 'lobby-code'
    code.textContent = room.code
    section().append(code)
    button('Code kopieren', async () => {
      try { await navigator.clipboard.writeText(room.code); message('Code kopiert.') }
      catch { message('Bitte den Code oben markieren und kopieren.') }
    })
    for (const member of room.members) {
      const line = document.createElement('div')
      line.textContent = member.name + (member.id === uid ? ' (du)' : '') + (member.id === room.host_id ? ' · Host' : '')
        + ' · ' + (!session.online.has(member.id) ? 'Verbindung fehlt' : member.ready ? 'Bereit' : 'Wartet')
      section().append(line)
    }
    const numbers = (n: number, first = 1) => Array.from({ length: n - first + 1 }, (_, i) => String(i + first))
    const track = select('Strecke', tracks.map(t => t.name), room.track)
    const laps = select('Runden', numbers(20), room.laps, 1)
    const size = select('Feld inkl. Bots', numbers(8, 2), room.field_size, 2)
    const weather = select('Wetter', weatherNames, room.weather)
    const seed = input('Wetter-Seed', 6)
    seed.value = String(room.seed)
    seed.disabled = !session.host
    if (session.host) {
      const save = button('Einstellungen übernehmen', async () => {
        if (!/^\d{1,6}$/.test(seed.value)) return message('Wetter-Seed von 0 bis 999999 eingeben.')
        await session.change('update_lobby', { p_track: +track.value, p_laps: +laps.value,
          p_size: +size.value, p_weather: +weather.value, p_seed: +seed.value })
        render()
      })
      save.hidden = true
      section().oninput = () => {
        save.hidden = false
        for (const node of section().querySelectorAll<HTMLButtonElement>('button[data-race]')) node.disabled = true
      }
    }
    const ready = room.members.find(m => m.id === uid)!.ready
    button(ready ? 'Bereit zurücknehmen' : 'Bereit', () => session.change('set_ready', { p_ready: !ready })).dataset.race = ''
    if (session.host) button('Rennen starten', () => session.change('start_lobby'), !session.canStart).dataset.race = ''
    message(session.warning)
    back()
  }
  function fail() {
    if (closed) return
    if (started) {
      menus.action('disconnect')
      return
    }
    lobby?.leave()
    lobby = undefined
    choose()
    message('Keine Verbindung zur Lobby.')
  }
  async function join(code?: string) {
    lobby = new Lobby(uid, render, fail)
    try { await lobby.enter(code) }
    catch (error) {
      lobby?.leave()
      lobby = undefined
      if (!closed) choose()
      throw error
    }
  }
  function choose() {
    screen('Online')
    button('Lobby erstellen', () => join())
    const code = input('Lobby-Code', 6)
    button('Mit Code beitreten', () => join(code.value.trim().toUpperCase()))
    back()
  }
  screen('Online')
  const name = input('Anzeigename', 20)
  button('Weiter', async () => {
    message('Verbinde …')
    uid = await login(name.value.trim())
    if (!closed) choose()
  })
  back()
  return () => { closed = true; lobby?.leave() }
}
