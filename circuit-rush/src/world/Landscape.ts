import * as T from 'three'
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { surface, textures } from '../render/Assets'
import { Clearance, seaLevel, Zone } from './Clearance'
import { biomes, type Biome } from './biomes'
import type { Track } from './Track'

export function effect(material: T.Material, key: string, compile: T.Material['onBeforeCompile']) {
  material.customProgramCacheKey = () => key
  material.userData.effect = material.onBeforeCompile = compile
}

function terrainMaterial(biome: Biome, quality: number, frozen: boolean) {
  const material = surface(biome.ground[0], biome.tint)
  material.vertexColors = true
  if (frozen) {
    material.map = material.normalMap = material.roughnessMap = null
    material.color.setHex(0xe4efff)
    return material
  }
  if (!quality || !material.map) return material
  const layers = biome.ground
  material.roughnessMap = null
  material.normalMap = textures.get(layers[0] + '_nor_gl') ?? null
  effect(material, 'terrain-' + biome.horizon, shader => {
    const shared = 'varying vec4 weights; varying vec3 landPos; varying vec3 landNormal;\n'
    shader.vertexShader = shared + 'attribute vec4 blend;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      weights = blend;
      landPos = position;
      landNormal = normal;
    `)
    let uniforms = shared
    let color = 'vec3 splat = vec3(0.); vec3 axis = pow(abs(landNormal), vec3(4.)); axis /= max(.001, dot(axis,vec3(1.)));\n'
    let normals = 'vec3 terrainNormal = vec3(0.);\n'
    layers.forEach((name, i) => {
      uniforms += 'uniform sampler2D tile' + i + ', bump' + i + ';\n'
      shader.uniforms['tile' + i] = { value: textures.get(name + '_diff') ?? material.map }
      shader.uniforms['bump' + i] = { value: textures.get(name + '_nor_gl') ?? material.normalMap }
      const detail = name === 'rocky_terrain_02'
        ? `(texture2D(tile${i},landPos.zy/5.).rgb*axis.x + texture2D(tile${i},landPos.xz/5.).rgb*axis.y + texture2D(tile${i},landPos.xy/5.).rgb*axis.z)`
        : `texture2D(tile${i},landPos.xz/5.).rgb`
      color += `splat += weights[${i}] * mix(${detail},texture2D(tile${i},landPos.xz/37.).rgb,.26);\n`
      normals += `terrainNormal += weights[${i}] * texture2D(bump${i},landPos.xz/5.).rgb;\n`
    })
    const normalChunk = T.ShaderChunk.normal_fragment_maps.replace(/texture2D\( normalMap, vNormalMapUv \)\.xyz/g, 'terrainNormal')
    shader.fragmentShader = uniforms + shader.fragmentShader
      .replace('#include <map_fragment>', color + 'diffuseColor.rgb *= splat;')
      .replace('#include <normal_fragment_maps>', normals + normalChunk)
  })
  return material
}

export function landscape(scene: T.Scene, track: Track, random: () => number, quality: number) {
  const biome = biomes[track.definition.id]
  const grid = new Clearance(track)
  const noise = new SimplexNoise({ random })
  const { min, max } = grid.bounds
  const step = quality ? 9 : 14
  const nx = Math.ceil((max.x - min.x) / step), nz = Math.ceil((max.z - min.z) / step)
  const plane = new T.PlaneGeometry(nx * step, nz * step, nx, nz)
    .rotateX(-Math.PI / 2).translate(min.x + nx * step / 2, 0, min.z + nz * step / 2)
  const { position, uv } = plane.attributes
  const color = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const blend = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
  const tint = new T.Color(biome.tint), p = new T.Vector3()
  const smooth = T.MathUtils.smoothstep
  const frozen = !!track.weather?.frozen
  const type = biome.horizon
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i)
    p.set(x, 0, z)
    const t = track.closestT(p)
    const d = track.lateralOffset(p, t)
    const edge = track.offset(t, Math.sign(d) * track.barrier(t, d))
    const clearance = Math.abs(d) - track.barrier(t, d)
    const hill = noise.noise(x / 107, z / 107)
    const relief = type === 'mesas' ? 12 + 12 * Math.sin(x / 37 + hill * 2)
      : type === 'skyline' ? 0 : type === 'fields' ? hill * 3
      : type === 'bowl' || type === 'peaks' ? 28 + hill * 60 : 9 + hill * 16
    const gap = Math.min(clearance, grid.distance[grid.index(x, z)] ?? 1000)
    const fade = smooth(gap, 18, 135)
    // Positive offsets face out to sea around Cala Serena. Leave room for
    // runoff and the starting grandstands before descending to the beach.
    const island = type === 'islands'
    const shore = island ? (d > 0 ? smooth(gap, 22, 62) : 0)
      : biome.water ? smooth(-z, 32, 65) * smooth(gap, 16, 44) : 0
    const land = edge.y - 1.65 + fade * (island ? 5 + hill * 7 : relief)
    position.setY(i, T.MathUtils.lerp(land, -10, shore))
    uv.setXY(i, x, z)
  }
  plane.computeVertexNormals()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i), y = position.getY(i)
    const slope = 1 - plane.attributes.normal.getY(i)
    const macro = noise.noise(x / 52, z / 52)
    const steep = smooth(slope, .1, .28)
    const snow = biome.snowLine === undefined ? 0 : smooth(y + macro * 6, biome.snowLine - 8, biome.snowLine + 8) * (1 - steep * .7)
    const wear = 1 - smooth(grid.distance[grid.index(x, z)] ?? 100, 3, 22)
    let second = smooth(macro + wear * .35, -.35, .8)
    let third = steep
    if (type === 'bowl') second = .57 + steep * .43
    if (type === 'islands') second = 1 - smooth(y + macro, seaLevel + 1, seaLevel + 6)
    if (type === 'fields' || type === 'skyline') third = wear * .8
    if (type === 'park' || type === 'mesas') third = .28 * wear + .3 * steep
    const base = (1 - third) * (1 - snow)
    blend.setXYZW(i, (1 - second) * base, second * base, third * (1 - snow) + (type === 'bowl' ? snow : 0),
      type === 'peaks' ? snow : 0)
    const stripe = type === 'park' ? .13 * Math.sin(x / 6 + z / 14 + macro) : 0
    const shade = 1 + .16 * macro + stripe
    const c = frozen ? new T.Color(0xffffff) : tint.clone().lerp(new T.Color(0xffffff), snow + steep * (1 - snow))
    color.setXYZ(i, c.r * shade, c.g * shade, c.b * shade)
  }
  plane.setAttribute('color', color)
  plane.setAttribute('blend', blend)
  const terrain = new T.Mesh(plane, terrainMaterial(biome, quality, frozen))
  terrain.receiveShadow = true
  scene.add(terrain)

  // PlaneGeometry uses the diagonal between the upper-right and lower-left vertices.
  function heightAt(x: number, z: number) {
    const u = (x - min.x) / step, v = (z - min.z) / step
    const col = Math.floor(u), row = Math.floor(v)
    if (col < 0 || col >= nx || row < 0 || row >= nz) return NaN
    const a = row * (nx + 1) + col, dx = u - col, dz = v - row
    const b = position.getY(a + 1), c = position.getY(a + nx + 1)
    return dx + dz <= 1 ? position.getY(a) * (1 - dx - dz) + b * dx + c * dz
      : position.getY(a + nx + 2) * (dx + dz - 1) + b * (1 - dz) + c * (1 - dx)
  }
  if (biome.water) for (let i = 0; i < grid.mask.length; i++) {
    const x = min.x + (i % grid.width) * 2 + 1, z = min.z + Math.floor(i / grid.width) * 2 + 1
    if ((type === 'islands' || z < 0) && heightAt(x, z) < seaLevel) grid.mask[i] |= Zone.Water
    else grid.mask[i] &= ~Zone.Water
  }
  function grassy(x: number, z: number) {
    const i = Math.round((x - min.x) / step) + (nx + 1) * Math.round((z - min.z) / step)
    return !!biome.grass && !frozen && blend.getX(i) > .5
  }
  return { grid, biome, heightAt, grassy, noise, quality, random, track }
}

export type Land = ReturnType<typeof landscape>
