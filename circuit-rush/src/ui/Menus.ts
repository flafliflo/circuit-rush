import { weatherNames } from '../world/Weather'
import { compounds, Compound, WearMode } from '../vehicle/Tires'
import { serviceTime } from '../vehicle/PitStop'
import type { Vehicle } from '../vehicle/Vehicle'
import { initialTrackIndex, tracks } from '../tracks'
import { Track } from '../world/Track'
import { MapProjection } from './MapProjection'
export const recordKey = (id: string) => 'circuit-rush.' + id + '.v1'
export function bestTime(id: string) {
  try { return Number(localStorage.getItem(recordKey(id))) || Infinity } catch { return Infinity }
}
const previews = tracks.map(definition => {
  const track = new Track(definition)
  const view = new MapProjection(track)
  const path = track.samples.filter((_, i) => i % 5 === 0)
    .map(p => Math.round(view.x(p.x)) + ',' + Math.round(view.y(p.z))).join(' ')
  const length = (track.length / 1000).toFixed(3).replace('.', ',') + ' km'
  const start = track.pointAt(definition.startT)
  const svg = `<svg viewBox="0 0 320 320" aria-hidden="true">
    <polygon points="${path}" fill="none" stroke="currentColor" stroke-width="9" stroke-linejoin="round"/>
    <circle cx="${view.x(start.x)}" cy="${view.y(start.z)}" r="14" fill="#fa5f3c"/></svg>`
  return { length, svg }
})
import { RaceManager } from '../race/RaceManager'
export const format = (s: number) => !isFinite(s) ? '–:––,––' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') + ',' + String(Math.floor(s * 100) % 100).padStart(2, '0')
export const defaults = { compound: Compound.Medium, wear: WearMode.Normal, damage: 2, laps: 3, bots: 5, difficulty: 1, quality: 1, volume: 35, color: 0xcaff28, weather: 0, rubber: 0, assist: 1 }
export type Settings = typeof defaults
const choices = {
  wear: ['Aus', 'Normal', 'Schnell (×3)'],
  damage: ['Aus', 'Nur optisch', 'Voll'],
  laps: Array.from({ length: 20 }, (_, i) => i + 1), bots: [1, 2, 3, 4, 5, 6, 7],
  difficulty: ['Leicht', 'Mittel', 'Schwer'], quality: ['Niedrig', 'Mittel', 'Hoch'], rubber: ['Aus', 'Leicht'], assist: ['Aus', 'Normal', 'Stark']
}
const labels = { wear: 'Verschleiß', damage: 'Schaden', laps: 'Runden', bots: 'Gegner', difficulty: 'Schwierigkeit', quality: 'Grafik', rubber: 'Aufholhilfe', assist: 'Lenkhilfe' }
const settingsKey = 'circuit-rush.settings.v1'
const ranges: Record<keyof Settings, [number, number]> = {
  weather: [0, weatherNames.length - 1], compound: [0, Compound.Rain], laps: [1, 20], bots: [1, 7], volume: [0, 100],
  color: [0, 0xffffff], rubber: [0, 1], wear: [0, 2], damage: [0, 2],
  difficulty: [0, 2], quality: [0, 2], assist: [0, 2]
}
export class Menus {
  selected = 0
  root = document.querySelector('main')!
  settings = { ...defaults }
  private save() {
    try {
      localStorage.setItem(settingsKey, JSON.stringify({ track: tracks[this.selected].id, settings: this.settings }))
    } catch { /* Private browsing or storage quota. Keep the current session playable. */ }
  }
  constructor(public action: (name: string) => void) {
    try {
      const saved = JSON.parse(localStorage.getItem(settingsKey) ?? '{}')
      this.selected = Math.max(0, tracks.findIndex(track => track.id === saved.track))
      for (const k of Object.keys(ranges) as (keyof Settings)[]) {
        // v1 saved the old power boost as enabled even for untouched settings.
        if (k === 'rubber' && saved.settings?.weather === undefined) continue
        const value = saved.settings?.[k], [min, max] = ranges[k]
        if (Number.isInteger(value) && value >= min && value <= max) Object.assign(this.settings, { [k]: value })
      }
    } catch { /* Use defaults if the saved data is unreadable. */ }
    this.selected = initialTrackIndex(globalThis.location?.search ?? '', this.selected)
    this.root.onclick = e => {
      const key = (e.target as HTMLElement).closest('button')?.value
      if (key === 'tracks') this.trackList()
      else if (key?.startsWith('track-')) {
        this.selected = Number(key.slice(6))
        this.save()
        this.action('home')
      }
      else if (key === 'options') this.options()
      else if (key === 'help') this.help()
      else if (key) this.action(key)
    }
  }
  hide() { this.root.hidden = true }
  show(title: string, content: string) {
    if (document.pointerLockElement) document.exitPointerLock()
    this.root.scrollTop = 0
    this.root.oninput = null
    this.root.hidden = false
    this.root.innerHTML = '<section><small>' + tracks[this.selected].name + ' &nbsp; / &nbsp; ' + previews[this.selected].length + '</small><h1>' + title + '</h1>' + content + '</section>'
  }
  home(record: number) {
    this.show('Circuit<br><em>Rush</em>', `<p>${this.settings.laps} Rd. &nbsp; / &nbsp; ${this.settings.bots + 1} Fahrzeuge &nbsp; / &nbsp; ${choices.difficulty[this.settings.difficulty]}</p>
  <label>Wetter<select id="weather">${weatherNames.map((name, i) =>
    `<option value="${i}" ${i === this.settings.weather ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
  <label>Startreifen<select id="startTires">${this.tireChoices(this.settings.compound)}</select></label>
  <button value="start">Rennen starten <span>›</span></button><button value="online">Online <span>›</span></button><button value="garage">Garage <span>›</span></button><button value="tracks">Strecke <span>›</span></button><button value="options">Einstellungen</button><button value="help">Steuerung</button>
  <footer>Streckenbestzeit &nbsp; ${format(record)}</footer>`)
    this.root.oninput = e => {
      const select = e.target as HTMLSelectElement
      if (select.id === 'weather') this.settings.weather = Number(select.value)
      else this.settings.compound = Number(select.value)
      this.save()
    }
  }
  private tireChoices(current: Compound) {
    return compounds.map(({ name }, i) =>
      `<option value="${i}" ${i === current ? 'selected' : ''}>${name}</option>`).join('')
  }
  pit(car: Vehicle) {
    const options = ['Nur Reifen', 'Reifen + Aero', 'Reifen + Komplett'].map((label, i) =>
      `<button value="service-${i}">${label}<span>${serviceTime(i, car.damage.points).toFixed(1).replace('.', ',')} s</span></button>`)
    this.show('Box', `<p>Das Rennen läuft weiter.</p>
      <label>Reifen<select id="pitTires">${this.tireChoices(car.tires.compound)}</select></label>
      ${options.join('')}<button value="leave">Ohne Service weiter</button>`)
  }
  trackList() {
    const cards = tracks.map(({ id, name, theme }, index) => {
      const { length, svg } = previews[index]
      return `<button class="course" value="track-${index}" aria-pressed="${index === this.selected}">
        ${svg}<div>${name}<br><sub>${theme} · ${length}<br>Bestzeit ${format(bestTime(id))}</sub></div>
      </button>`
    })
    this.show('Strecke', cards.join('') + '<button value="home">Zurück</button>')
  }
  options() {
    const s = this.settings
    let html = ''
    for (const k of Object.keys(choices) as Array<keyof typeof choices>) {
      html += '<label>' + labels[k] + '<select id="' + k + '">' + choices[k].map((v, i) => {
        const val = typeof v === 'number' ? v : i
        return '<option value="' + val + '" ' + (s[k] === val ? 'selected' : '') + '>' + v + '</option>'
      }).join('') + '</select></label>'
    }
    this.show('Optionen', html + `<label>Lautstärke<input id="volume" type="range" value="${s.volume}"></label>
  <label>Serienfarbe<input id="color" type="color" value="#${s.color.toString(16).padStart(6, '0')}"></label><div class="color-note">Die Serienfarbe gilt nur ohne aktives Garagendesign.</div><button value="home">Übernehmen</button>`)
    this.root.oninput = e => {
      const el = e.target as HTMLInputElement
      Object.assign(s, { [el.id]: Number(el.value.replace('#', '0x')) })
      this.save()
    }
  }
  help() {
    this.show('Tasten', `<p>Gas / Bremse im Stand 0,4 s halten für Rückwärtsgang<br><b>W / S · ↑ / ↓ · RT / LT</b></p>
  <p>Lenken · Zu Fuß bewegen<br><b>A / D · ← / → · WASD · Stick</b></p>
  <p>Handbremse / Springen &nbsp; <b>Leertaste · A</b><br>Sprinten &nbsp; <b>Shift · LB</b><br>Blick drehen &nbsp; <b>Klick + Maus</b></p>
  <p>Ein- / Aussteigen &nbsp; <b>E · Y</b><br>Kamera &nbsp; <b>C · RB</b><br>Zurücksetzen &nbsp; <b>R · Back</b><br>Pause &nbsp; <b>Esc · Start</b></p><button value="home">Zurück</button>`)
  }
  pause() {
    this.show('Pause', '<button value="resume">Weiter</button>' + this.actions)
  }
  actions = '<button value="start">Neustart</button><button value="home">Hauptmenü</button>'
  results(race: RaceManager, online = false) {
    this.show(race.player.position + '. Platz', `<p>Gesamt &nbsp; ${format(race.player.finish)} &nbsp; / &nbsp; Bestzeit &nbsp; ${format(race.player.best)}</p>
  <table><tr><th>Pl.</th><th>Fahrer</th><th>Gesamt</th><th>Beste Rd.</th></tr>${race.order.map(r => `<tr class="${r.id ? '' : 'me'}"><td>${r.position}</td><td class="driver-name">${online ? '' : r.name}</td><td>${isFinite(r.finish) ? format(r.finish) : 'im Rennen'}</td><td>${format(r.best)}</td></tr>`).join('')}</table>` + (online ? '<button value="home">Lobby verlassen</button>' : this.actions))
    if (online) this.root.querySelectorAll('.driver-name').forEach((cell, i) => {
      cell.textContent = race.order[i].name
    })
  }
}
