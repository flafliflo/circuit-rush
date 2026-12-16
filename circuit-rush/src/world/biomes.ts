export interface Layer {
  model: string
  count: number
  spacing: number
  height: number
  wind: number
}

function layer(model: string, count: number, spacing: number, height: number, wind = 0): Layer {
  return { model, count, spacing, height, wind }
}

export interface Biome {
  sky: string
  fog: number
  far: number
  horizon: 'peaks' | 'bowl' | 'fields' | 'park' | 'mesas' | 'islands' | 'skyline'
  ground: string[]
  tint: number
  snowLine?: number
  grass?: boolean
  water?: boolean
  scatter: Layer[]
  props: string[]
}

const rock = 'rocky_terrain_02', snow = 'snow_02', forest = 'forrest_ground_01'
const grass = 'grass_ground', dry = 'dry_ground_rocks'
const birch = layer('birch_tree', 120, 12, 12, .009)
const bush = layer('bushes', 45, 9, 1.6, .02)
const pine = layer('pine_trees', 135, 16, 15, .005)
const stones = layer('rocks_set', 80, 7, .75)
const boulders = layer('rock', 55, 16, 5)
const palm = layer('palm_tree_variante', 42, 14, 11, .014)
const farm = ['fence_holz', 'hay', 'barn']
const port = ['dock_long', 'sail_boat', 'small_building']

export const biomes: Record<string, Biome> = {
  alpenring: {
    sky: 'alps_field_1k', fog: 0xb4d4f5, far: 690, horizon: 'peaks',
    ground: [grass, forest, rock, snow], tint: 0xdcebb7, snowLine: 48, grass: true,
    scatter: [pine, { ...birch, count: 66 }, bush, stones, boulders], props: farm
  },
  speed: {
    sky: 'kloofendal_2k', fog: 0xffc794, far: 890, horizon: 'fields',
    ground: [grass, 'gravel_floor', 'asphalt_track'], tint: 0xebde93, grass: true,
    scatter: [layer('birch_tree', 55, 34, 19, .008)], props: ['windmill', 'tent']
  },
  mountain: {
    sky: 'snowy_hillside_1k', fog: 0xc4d2e1, far: 475, horizon: 'bowl',
    ground: [dry, rock, snow], tint: 0xe4e8ee, snowLine: 32,
    scatter: [layer('pine_tree_with_snow', 145, 13, 13, .005),
      layer('dead_tree_with_snow', 68, 10, 9, .004), boulders, stones], props: ['metal_fence']
  },
  country: {
    sky: 'autumn_field_puresky_1k', fog: 0xe8debd, far: 620, horizon: 'park',
    ground: [grass, forest, 'gravel_floor'], tint: 0xded087, grass: true,
    scatter: [birch, bush, { ...pine, count: 45 }], props: [...farm, 'windmill', 'hedge']
  },
  desert: {
    sky: 'rogland_clear_night_1k', fog: 0x171831, far: 1080, horizon: 'mesas',
    ground: ['sand_01', dry, 'gravel_floor'], tint: 0xffda99,
    scatter: [layer('cactus', 120, 5, 3.5), stones, boulders],
    props: ['palm_tree', 'street_light', 'tent']
  },
  coast: {
    sky: 'spiaggia_di_mondello_1k', fog: 0xaacdda, far: 795, horizon: 'islands',
    ground: [grass, 'aerial_beach_01', rock], tint: 0xd6f1bd, water: true, grass: true,
    scatter: [{ ...palm, count: 26 }, layer('palm_tree', 32, 13, 12, .014),
      { ...pine, count: 58 }, { ...bush, count: 64 }, { ...boulders, count: 18 }],
    props: [...port, 'light_house']
  },
  street: {
    sky: 'neuer_zollhof_1k', fog: 0x142039, far: 610, horizon: 'skyline',
    ground: ['concrete_floor_02', 'cobblestone_floor_04', 'asphalt_track'], tint: 0x97a1b1, water: true,
    scatter: [{ ...palm, count: 18 }], props: [...port, 'large_building', 'skyscraper', 'metal_fence', 'street_light']
  }
}

export const commonGround = ['asphalt_track', grass, 'concrete_floor_02', 'gravel_floor']

export function biomeFiles(id: string, quality: number) {
  const biome = biomes[id]
  const files = ['hdri/' + biome.sky + '_rgbe.png']
  for (const name of [...biome.props, ...biome.scatter.map(l => l.model)]) files.push('models/' + name + '.json')
  for (const name of quality ? biome.ground : biome.ground.slice(0, 1)) {
    if (commonGround.includes(name)) continue
    files.push('textures/' + name + '_diff_1k.jpg')
    if (quality) files.push('textures/' + name + '_nor_gl_1k.jpg')
  }
  return files
}
