import * as T from 'three'
import { effect, type Land } from './Landscape'
import { seaLevel } from './Clearance'

export function horizon(scene: T.Scene, sky: T.Object3D, land: Land, time: T.Uniform<number>) {
  const { biome, quality, track, noise, grid } = land
  const type = biome.horizon
  const alpine = type === 'peaks' || type === 'bowl'
  const fog = scene.fog!.color
  const haze = track.weather?.intensity || (scene.fog as T.Fog).far < 250
  const base = new T.Color(track.night ? 0x070a18 : alpine ? 0x48648a : type === 'islands' ? 0x695274 : 0x485d41)
  for (let layer = 0; layer < (quality ? 3 : 1); layer++) {
    const radius = 840 + 175 * layer
    const positions: number[] = [], colors: number[] = [], indices: number[] = []
    const n = 256
    for (let i = 0; i <= n; i++) {
      const a = (i % n) * Math.PI * 2 / n
      const x = Math.cos(a), z = Math.sin(a)
      const sample = (scale: number) => noise.noise(x * scale + layer * 7, z * scale)
      const ridge = Math.abs(sample(6)) + .37 * Math.abs(sample(24))
      let h = 24 + sample(4) * 17 + layer * 16
      if (alpine) h = (95 + ridge * 155 + layer * 53) * (type === 'bowl' ? 1.65 : 1)
      if (type === 'mesas') h = 26 + 38 * Math.floor(1.4 + sample(5) * 1.45) + layer * 15
      if (type === 'islands') h = -27 + 89 * sample(4) + layer * 12
      if (type === 'fields') h = 9 + 6 * sample(8) + 9 * layer
      if (type === 'skyline') h = 36 + Math.floor(ridge * 6) * 18 + layer * 35
      for (let j = 0; j < 3; j++) {
        positions.push(x * radius, j === 0 ? -190 : j === 1 ? h * .79 : h, z * radius)
        const color = base.clone()
        if (alpine && j === 2 && h > 165 && !track.night) color.setHex(0xf7fbff)
        color.lerp(fog, haze ? .96 : .19 + .22 * layer + (j === 0 ? .25 : 0))
        colors.push(color.r, color.g, color.b)
        const k = i * 3 + j
        if (i && j) indices.push(k - 4, k - 1, k, k, k - 3, k - 4)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setIndex(indices)
    sky.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide })))
  }
  if (!biome.water) return
  const material = new T.MeshStandardMaterial({
    color: track.night ? 0x15628a : 0x099fae, metalness: .08, roughness: quality ? .23 : .45,
    emissive: track.night ? 0x052039 : 0x003747
  })
  if (quality) effect(material, 'waves', shader => {
    shader.uniforms.waveTime = time
    shader.vertexShader = 'varying vec2 waterPos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwaterPos = position.xy;')
    shader.fragmentShader = 'varying vec2 waterPos; uniform float waveTime;\n' + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `
        vec2 ripple = sin(waterPos * vec2(.58,1.7) + waveTime) + cos(waterPos.yx * vec2(.86,.35) - waveTime*.7);
        normal = normalize(normal + mat3(viewMatrix) * vec3(ripple.x,0.,ripple.y)*.055);
        diffuseColor.rgb += .09 * pow(1.-abs(dot(normal,normalize(vViewPosition))),4.);
      `)
  })
  // Cala Serena is an island. The harbour opens only to the north.
  const size = grid.bounds.getSize(new T.Vector3())
  const reach = 1650
  const depth = type === 'islands' ? size.z + 2 * reach : reach - grid.bounds.min.z
  const sea = new T.Mesh(new T.PlaneGeometry(size.x + 2 * reach, depth), material)
  sea.name = 'sea'
  sea.rotation.x = -Math.PI / 2
  grid.bounds.getCenter(sea.position)
  sea.position.y = seaLevel
  if (type !== 'islands') sea.position.z = -depth / 2
  scene.add(sea)
}
