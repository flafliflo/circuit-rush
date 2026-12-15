import { finishes, layer, loadLibrary, preset, regions, saveLibrary, stock, teams, types,
  type Design, type Layer, type Library } from './Design'
import { opposite } from './Livery'
import { Studio } from './Studio'
import './garage.css'

const tabs = ['Lack','Ebenen','Bodykit','Vorlagen','Sammlung']
const tools = ['Kamera','Platzieren','Drehen','Skalieren']
function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max,n)) }

function button(title: string, action: () => void, selected = false) {
  const b = document.createElement('button')
  b.textContent = title
  b.onclick = action
  b.classList.toggle('active',selected)
  return b
}

async function shrink(file: File) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1,256/Math.max(bitmap.width,bitmap.height))
  canvas.width = Math.max(1,Math.round(bitmap.width*scale))
  canvas.height = Math.max(1,Math.round(bitmap.height*scale))
  canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  return { image: canvas.toDataURL('image/webp',.88),
    width: Math.max(.03,.65*canvas.width/Math.max(canvas.width,canvas.height)),
    height: Math.max(.03,.65*canvas.height/Math.max(canvas.width,canvas.height)) }
}

export class Garage {
  private root = document.createElement('div')
  private fields = document.createElement('div')
  private status = document.createElement('output')
  private bar = document.createElement('nav')
  private studio: Studio
  private library = loadLibrary()
  private slot = this.library.active
  private d: Design
  private selected = 0
  private tab = 0
  private tool = 0
  private history: string[] = []
  private cursor = 0
  private saved: string
  private dirty = false

  constructor(base: Design, close: () => void) {
    this.d = structuredClone(base)
    this.saved = JSON.stringify(base)
    this.history.push(this.saved)
    this.root.className = 'garage'
    const panel = document.createElement('div'), view = document.createElement('div')
    panel.className = 'workbench'
    view.className = 'studio'
    const title = document.createElement('header')
    title.innerHTML = '<small>Circuit Rush / Garage</small>'
    title.append(button('Zurück',() => {
      if (JSON.stringify(this.d) === this.saved || confirm('Ungespeicherte Änderungen verwerfen?')) close()
    }))
    const actions = document.createElement('nav')
    actions.append(button('Rückgängig',() => this.undo(-1)),button('Wiederholen',() => this.undo(1)),
      button('Speichern & aktivieren',() => this.save(this.slot),true))
    this.fields.className = 'fields'
    panel.append(title,this.bar,this.fields,this.status,actions)
    this.root.append(view,panel)
    this.root.onkeydown = e => e.stopPropagation()
    document.body.append(this.root)
    this.studio = new Studio(view)
    this.studio.update(this.d)
    if (this.slot >= 0) this.status.textContent = 'Design ' + (this.slot+1) + ' aktiv'
    this.bindDrag()
    this.refresh()
  }

  render(dt: number) {
    if (this.dirty) {
      this.studio.update(this.d)
      this.dirty = false
    }
    this.studio.render(dt)
  }
  dispose() {
    this.studio.dispose()
    this.root.remove()
  }

  private commit(redraw = true) {
    const json = JSON.stringify(this.d)
    if (json !== this.history[this.cursor]) {
      this.history.splice(this.cursor+1)
      this.history.push(json)
      if (this.history.length > 40) this.history.shift()
      this.cursor = this.history.length-1
      this.status.textContent = 'Ungespeicherte Änderungen'
      this.dirty = true
    }
    if (redraw) this.refresh()
  }
  private undo(step: number) {
    if (!this.history[this.cursor+step]) return
    this.cursor += step
    this.d = JSON.parse(this.history[this.cursor])
    this.dirty = true
    this.status.textContent = 'Entwurf geändert'
    this.refresh()
  }

  private persist(next: Library, loaded = next.active) {
    try {
      saveLibrary(next)
      this.library = next
      this.slot = loaded
      if (loaded >= 0) this.saved = JSON.stringify(next.slots[loaded].design)
      this.status.textContent = next.active < 0 ? 'Serienfarbe aktiv' : 'Design ' + (next.active+1) + ' aktiv'
      this.refresh()
    } catch {
      this.status.textContent = 'Speichern fehlgeschlagen – lokalen Speicher prüfen.'
    }
  }

  private save(index: number) {
    this.render(0)
    const slots = this.library.slots.slice()
    const active = index < 0 ? slots.length : index
    slots[active] = { design: structuredClone(this.d), preview: this.studio.preview() }
    this.persist({ v:1, active, slots })
  }

  private field(name: string, control: HTMLElement) {
    const label = document.createElement('label')
    label.append(name,control)
    this.fields.append(label)
  }
  private choose<T extends string>(name: string, items: readonly T[], current: T, change: (v:T) => void) {
    const select = document.createElement('select')
    for (const item of items) select.add(new Option(item,item,false,item === current))
    select.onchange = () => { change(select.value as T); this.commit() }
    this.field(name,select)
  }
  private input(name: string, target: Design | Layer, key: string, min?: number, max?: number, step = .01) {
    const el = document.createElement('input')
    const value = Reflect.get(target,key)
    if (typeof value === 'boolean') {
      el.type = 'checkbox'
      el.checked = value
    } else {
      el.type = min != null ? 'range' : key === 'text' ? 'text' : 'color'
      if (min != null) {
        el.min = String(min)
        el.max = String(max)
        el.step = String(step)
      }
      el.maxLength = 32
      el.value = String(value)
    }
    el.oninput = () => {
      Reflect.set(target,key,el.type === 'checkbox' ? el.checked : min != null ? el.valueAsNumber : el.value)
      this.dirty = true
    }
    el.onchange = () => this.commit(false)
    this.field(name,el)
  }
  private row(...buttons: HTMLElement[]) {
    const row = document.createElement('nav')
    row.append(...buttons)
    this.fields.append(row)
  }

  private refresh() {
    this.bar.replaceChildren(...tabs.map((name,i) => button(name,() => {
      this.tab = i
      this.tool = 0
      this.fields.scrollTop = 0
      this.refresh()
    },i === this.tab)))
    this.fields.replaceChildren()
    const d = this.d
    this.selected = clamp(this.selected,0,Math.max(0,d.layers.length-1))
    if (!d.layers.length) this.tool = 0
    if (this.tool) this.studio.controls.autoRotate = false
    this.studio.controls.enabled = !this.tool
    this.studio.canvas.style.cursor = this.tool ? 'crosshair' : 'grab'
    if (this.tab === 0) {
      this.choose('Karosserie',['Sport','GT'] as const,d.body,v => d.body = v)
      this.choose('Lackart',Object.keys(finishes) as Design['finish'][],d.finish,v => d.finish = v)
      this.input('Grundfarbe',d,'paint')
      this.input('Zweifarbig',d,'twoTone')
      this.input('Dach',d,'roof')
      this.input('Felgen',d,'rim')
      this.input('Felgen-Metallic',d,'metal',0,1)
      this.input('Zierteile',d,'trim')
      this.input('Scheibentönung',d,'tint',.4,.9)
      this.row(button('Drehteller an / aus',() => {
        const controls = this.studio.controls
        controls.autoRotate = !controls.autoRotate
      }))
      this.fields.append('Ziehen für Rundumsicht · Mausrad zum Zoomen')
    } else if (this.tab === 1) this.layers()
    else if (this.tab === 2) {
      this.row(button(d.spoiler ? 'Spoiler entfernen' : 'Spoiler montieren',() => {
        d.spoiler = d.spoiler ? 0 : 1
        this.commit()
      }))
      if (d.spoiler) this.input('Spoilergröße',d,'spoiler',.6,1.3)
      this.input('Tieferlegung',d,'lower',0,.05,.001)
      this.input('Verbreiterung',d,'wide',0,.03,.001)
      this.fields.append('Nur Optik · Fahrverhalten bleibt gleich')
    } else if (this.tab === 3) {
      this.row(button('Rennstreifen',() => {
        d.layers.push(...preset(0).layers.slice(0,2))
        this.commit()
      }),button('Seitennummer',() => this.add(layer('Startnummer'))),
      button('Zweifarbig',() => { d.twoTone = true; this.commit() }))
      this.fields.append('Komplettdesigns')
      this.row(...teams.map((name,i) => button(name,() => {
        this.d = { ...preset(i), body: d.body }
        this.commit()
      })),button('Serie',() => { this.d = stock(); this.commit() }))
    } else {
      this.row(button('Als neues Design speichern',() => this.save(-1)))
      this.library.slots.forEach(({ design,preview },i) => {
        const b = button('Design ' + (i+1) + (this.library.active === i ? ' · aktiv' : ''),() => {
          this.saved = JSON.stringify(design)
          this.slot = i
          this.d = structuredClone(design)
          this.commit()
          this.status.textContent = 'Design ' + (i+1) + ' geladen'
        },this.slot === i)
        const image = document.createElement('img')
        if (preview) { image.src = preview; b.prepend(image) }
        this.row(b,button('Löschen',() => {
          if (!confirm('Design ' + (i+1) + ' löschen?')) return
          const loaded = this.slot === i ? -1 : this.slot > i ? this.slot - 1 : this.slot
          const { active, slots } = this.library
          this.persist({ v:1, active: active === i ? -1 : active > i ? active-1 : active,
            slots: slots.filter((_,n) => i !== n) }, loaded)
        }))
      })
      this.fields.append('Vorschau anklicken zum Laden. Speichern überschreibt den geladenen Platz.')
    }
  }

  private add(item: Layer) {
    this.selected = this.d.layers.push(item)-1
    this.tab = 1
    this.tool = 1
    this.studio.controls.autoRotate = false
    this.commit()
  }

  private layers() {
    const file = document.createElement('input')
    file.type = 'file'
    file.accept = 'image/png,image/jpeg,image/webp'
    file.onchange = async () => {
      if (!file.files?.length) return
      try {
        const photo = await shrink(file.files[0])
        if (this.root.isConnected) this.add({ ...layer('Bild'), ...photo })
      } catch { this.status.textContent = 'Bild konnte nicht geladen werden.' }
    }
    this.row(...types.map(type => button('+ '+type,() => type === 'Bild' ? file.click() : this.add(layer(type)))))
    const layers = this.d.layers, i = this.selected, item = layers[i]
    if (!item) return
    this.row(...tools.map((name,n) => button(name,() => {
      this.studio.controls.autoRotate = false
      this.tool = n
      this.refresh()
    },n === this.tool)))
    this.fields.append('Auf Lack ziehen · Drehen horizontal · Größe vertikal')
    this.row(...layers.map((l,n) => button((n+1)+' '+l.type,() => {
      this.selected = n
      this.refresh()
    },i === n)).reverse())
    const move = (to: number) => {
      if (!layers[to]) return
      layers.splice(i,1)
      layers.splice(to,0,item)
      this.selected = to
      this.commit()
    }
    this.row(button('↑',() => move(i+1)),button('↓',() => move(i-1)),
      button('Duplizieren',() => this.add({ ...item, x: Math.min(2,item.x+.1) })),
      button('Löschen',() => { layers.splice(i,1); this.commit() }))
    this.choose('Fläche',regions,item.region,v => { item.region = v; item.x = item.y = 0 })
    if (opposite(item.region) !== item.region) this.input('Spiegeln',item,'mirror')
    if (item.type === 'Text' || item.type === 'Startnummer') this.input(item.type,item,'text')
    if (item.type !== 'Bild') this.input('Farbe',item,'color')
    this.input('Winkel',item,'angle',-180,180,1)
    this.input('Breite',item,'width',.03,6)
    this.input('Höhe',item,'height',.03,6)
    this.input('Horizontal',item,'x',-2.5,2.5)
    this.input('Vertikal',item,'y',-2.5,2.5)
  }

  private bindDrag() {
    const canvas = this.studio.canvas
    canvas.onpointerdown = e => {
      if (!this.tool || !this.studio.hit(e)) return
      const item = this.d.layers[this.selected]
      const { angle,width,height } = item
      canvas.setPointerCapture(e.pointerId)
      const drag = (p: PointerEvent) => {
        if (p.pointerId !== e.pointerId) return
        if (this.tool === 1) {
          const hit = this.studio.hit(p)
          if (hit) Object.assign(item,hit)
        } else if (this.tool === 2) {
          item.angle = clamp(angle+p.clientX-e.clientX,-180,180)
        } else {
          const scale = Math.exp((e.clientY-p.clientY)/120)
          item.width = clamp(width*scale,.03,6)
          item.height = clamp(height*scale,.03,6)
        }
        this.dirty = true
      }
      drag(e)
      canvas.onpointermove = drag
      canvas.onlostpointercapture = () => {
        canvas.onpointermove = canvas.onlostpointercapture = null
        this.commit()
      }
    }
  }
}
