export const finishes = {
  Glanz: { metalness: 0, roughness: .4, clearcoat: 1, clearcoatRoughness: .03 },
  Metallic: { metalness: .8, roughness: .3, clearcoat: 1, clearcoatRoughness: .05 },
  Matt: { metalness: 0, roughness: .75 },
  Satin: { metalness: .3, roughness: .5, clearcoat: .3, clearcoatRoughness: .4, sheen: .3, sheenColor: 0xffffff },
  Perleffekt: { metalness: .3, roughness: .3, clearcoat: 1, clearcoatRoughness: .05,
    iridescence: .8, iridescenceIOR: 1.5, iridescenceThicknessRange: [100, 800] as [number, number] },
  Chrom: { metalness: 1, roughness: .05 }
}
export const types = ['Rechteck','Streifen','Kreis','Text','Startnummer','Bild'] as const
export const regions = ['Links','Rechts','Oben','Front','Heck'] as const
export type Region = typeof regions[number]
export type Layer = {
  type: typeof types[number], region: Region, x: number, y: number, angle: number,
  width: number, height: number, color: string, mirror: boolean, text: string, image?: string
}
export type Design = {
  v: 1, body: 'Sport' | 'GT', paint: string, roof: string, twoTone: boolean,
  finish: keyof typeof finishes, rim: string, metal: number, trim: string, tint: number,
  spoiler: number, lower: number, wide: number, layers: Layer[]
}
export function stock(paint = '#caff28'): Design {
  return { v: 1, body: 'Sport', paint, roof: '#172331', twoTone: false, finish: 'Metallic',
    rim: '#bac5d1', metal: .9, trim: '#17202b', tint: .68, spoiler: 1, lower: 0, wide: 0, layers: [] }
}

// Coordinates and dimensions in chassis metres, positive y points down the canvas.
export function layer(type: Layer['type']): Layer {
  const stripe = type === 'Streifen'
  return { type, region: stripe ? 'Oben' : 'Links', x: 0, y: stripe ? 0 : -.06,
    width: stripe ? .28 : type === 'Text' ? 1.4 : .5, height: stripe ? 5 : .5,
    angle: 0, color: '#ffffff', mirror: true, text: type === 'Text' ? 'RUSH' : '27' }
}
export const teams = ['Apex','Polar','Neon','Rosso']
export function preset(index: number) {
  const d = stock(['#1354b8','#f2f6ff','#222039','#cf1536'][index])
  d.roof = ['#ffffff','#1b395e','#cfef31','#171923'][index]
  d.twoTone = index !== 0
  d.finish = (['Glanz','Perleffekt','Satin','Metallic'] as const)[index]
  const stripe = layer('Streifen')
  stripe.color = d.roof
  stripe.x = index === 3 ? .48 : -.2
  d.layers.push(stripe)
  if (!index) d.layers.push({ ...stripe, x: .2 })
  if (index === 2) d.layers.push({ ...stripe, region: 'Links', angle: 35, height: 2, x: .68 })
  if (index === 1) d.layers.push({ ...stripe, region: 'Links', width: 5, height: .16, y: .18 })
  d.layers.push({ ...layer('Startnummer'), text: String(11 + index * 13) })
  return d
}
export function botDesign(seed: number, index: number) {
  let state = seed + Math.imul(index, 0x9e3779b9)
  function random() {
    let t = state = (state + 0x6d2b79f5) | 0
    t = Math.imul(t ^ t >>> 15, t | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]
  const d = preset(Math.floor(random() * teams.length))
  d.body = pick(['Sport','GT'] as Design['body'][])
  d.finish = pick(Object.keys(finishes) as Design['finish'][])
  d.paint = d.finish === 'Chrom' ? '#ebeffa' : pick(['#ed3248','#19dcb3','#ffad16','#8948fe','#2284ef','#ef5089'])
  d.layers.at(-1)!.text = String(1 + Math.floor(random() * 99))
  return d
}

const color = (c: unknown, fallback: string) => typeof c === 'string' && /^#[\da-f]{6}$/i.test(c) ? c : fallback
const range = (n: unknown, min: number, max: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(n,max)) : fallback
const raster = (s: unknown) => typeof s === 'string' && /^data:image\/(webp|png|jpeg);base64,[a-z0-9+/=]+$/i.test(s) ? s : ''

export function migrate(raw: unknown): Design | undefined {
  if (!raw || typeof raw !== 'object') return
  const r = raw as Partial<Design> & { color?: string }
  if (r.v != null && Number(r.v) !== 0 && r.v !== 1) return
  const d = stock(color(r.paint ?? r.color, stock().paint))
  if (r.body === 'GT') d.body = r.body
  if (r.finish && Object.hasOwn(finishes, r.finish)) d.finish = r.finish
  for (const key of ['roof','rim','trim'] as const) d[key] = color(r[key], d[key])
  d.twoTone = !!r.twoTone
  d.metal = range(r.metal,0,1,d.metal)
  d.tint = range(r.tint,.4,.9,d.tint)
  d.lower = range(r.lower,0,.05,0)
  d.wide = range(r.wide,0,.03,0)
  d.spoiler = r.spoiler === 0 ? 0 : range(r.spoiler,.6,1.3,1)
  if (Array.isArray(r.layers)) for (const l of r.layers) {
    if (!l || !types.includes(l.type) || !regions.includes(l.region)) continue
    const item = layer(l.type)
    item.region = l.region
    item.color = color(l.color, item.color)
    item.mirror = !!l.mirror
    item.text = typeof l.text === 'string' ? l.text.slice(0,32) : item.text
    item.angle = range(l.angle,-180,180,0)
    for (const key of ['x','y'] as const) item[key] = range(l[key],-3,3,0)
    for (const key of ['width','height'] as const) item[key] = range(l[key],.03,6,item[key])
    if (item.type === 'Bild') {
      item.image = raster(l.image)
      if (!item.image) continue
    }
    d.layers.push(item)
  }
  return d
}
export type Library = { v: 1, active: number, slots: { design: Design, preview: string }[] }
const key = 'circuit-rush.garage'
export function loadLibrary(): Library {
  const result: Library = { v: 1, active: -1, slots: [] }
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (data && (data.v ?? 0) <= 1) {
      const slots = Array.isArray(data.slots) ? data.slots : [{ design: data }]
      slots.forEach((slot: Library['slots'][number], index: number) => {
        const design = migrate(slot?.design)
        if (!design) return
        if (index === (data.active ?? 0)) result.active = result.slots.length
        result.slots.push({ design, preview: raster(slot.preview) })
      })
    }
  } catch { /* Storage may be disabled or corrupt. */ }
  return result
}
export function saveLibrary(library: Library) {
  localStorage.setItem(key, JSON.stringify(library))
}
