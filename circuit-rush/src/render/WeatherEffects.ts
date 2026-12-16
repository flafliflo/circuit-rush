import * as T from 'three'
import { randomStream, type Weather } from '../world/Weather'
import { graphics } from './GraphicsConfig'

export class WeatherEffects {
  private time = new T.Uniform(0)
  private map?: T.DataTexture
  private nextUpload = 0

  constructor(private scene: T.Scene, private weather: Weather) {}

  // Called after Pipeline installs its CSM material callbacks.
  configure(quality: number) {
    const { weather, scene } = this
    let road: T.MeshStandardMaterial | undefined
    scene.traverse(object => {
      if (object instanceof T.Mesh && object.material.name === 'RaceAsphalt') road = object.material
    })
    if (!quality) {
      if (road && weather.water) {
        road.color.multiplyScalar(1 - .45 * weather.water)
        road.roughness = .2
      }
      return
    }
    if (road) this.pavement(road)
    const count = graphics.precipitation[quality]
    const random = randomStream(weather.seed)
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { elapsed: this.time, snow: { value: weather.frozen }, strength: { value: weather.intensity } },
      vertexShader: `
        uniform float elapsed;
        uniform bool snow;
        varying vec2 local;
        varying float fade;
        void main() {
          vec3 p = instanceMatrix[3].xyz;
          p.y -= elapsed * (snow ? 1.4 : 21.);
          p.x += snow ? sin(elapsed * 1.7 + p.z) * .6 : elapsed * 2.;
          vec3 box = vec3(60., 30., 60.);
          p = mod(p - cameraPosition + box * .5, box) - box * .5;
          vec4 eye = viewMatrix * vec4(p + cameraPosition, 1.);
          local = position.xy;
          fade = (1. - smoothstep(19., 30., length(p))) * smoothstep(.4, 2., -eye.z);
          eye.xy += local * (snow ? vec2(.085) : vec2(.022, .65));
          gl_Position = projectionMatrix * eye;
        }`,
      fragmentShader: `
        uniform float strength;
        varying vec2 local;
        varying float fade;
        void main() {
          float alpha = 1. - smoothstep(.12, .5, length(local));
          gl_FragColor = vec4(.76, .87, 1., alpha * strength * fade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    })
    const mesh = new T.InstancedMesh(new T.PlaneGeometry(), material, count)
    const matrix = new T.Matrix4()
    for (let i = 0; i < count; i++)
      mesh.setMatrixAt(i, matrix.makeTranslation(random() * 60, random() * 30, random() * 60))
    mesh.frustumCulled = false
    scene.add(mesh)
  }

  private pavement(road: T.MeshStandardMaterial) {
    const { weather } = this
    const n = weather.line.n
    const data = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) {
      data[4 * i + 1] = (weather.line.offsets[i] + 12) * 10
      data[4 * i + 2] = (weather.center[i] + 12) * 10
      data[4 * i + 3] = weather.depth[i] * 255
    }
    const map = this.map = new T.DataTexture(data, n, 1)
    map.wrapS = T.RepeatWrapping
    this.update(0)
    const previous = road.onBeforeCompile
    road.customProgramCacheKey = () => weather.frozen ? 'snow-road' : 'wet-road'
    road.onBeforeCompile = (shader, renderer) => {
      previous.call(road, shader, renderer)
      shader.uniforms.roadState = { value: map }
      shader.uniforms.baseWater = { value: weather.water }
      shader.uniforms.trackLength = { value: weather.line.track.length }
      shader.vertexShader = 'varying vec2 roadUV;\n' + shader.vertexShader.replace(
        '#include <uv_vertex>', '#include <uv_vertex>\nroadUV = uv;')
      shader.fragmentShader = `
        varying vec2 roadUV;
        uniform sampler2D roadState;
        uniform float trackLength, baseWater;
      ` + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        vec4 state = texture2D(roadState, vec2(roadUV.y / trackLength, .5));
        float distanceToLine = abs(roadUV.x - (state.g * 25.5 - 12.));
        float poolDistance = (roadUV.x - (state.b * 25.5 - 12.)) / 1.4;
        float pool = state.a * max(0., 1. - poolDistance * poolDistance);
        float film = mix(state.r, baseWater, smoothstep(1., 1.8, distanceToLine));
        ${weather.frozen ? `
          float snowCover = .15 + .65 * smoothstep(2., 6., distanceToLine);
          snowCover *= smoothstep(.1, .5, abs(distanceToLine - .82));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .8, .9), snowCover);
        ` : `
          diffuseColor.rgb *= 1. - .45 * film - .15 * pool;
          roughnessFactor = mix(mix(roughnessFactor, .08, film), .02, pool);
        `}
      `)
    }
    road.needsUpdate = true
  }

  update(seconds: number) {
    this.time.value += seconds
    if (!this.map || this.time.value < this.nextUpload) return
    this.nextUpload = this.weather.frozen ? Infinity : this.time.value + .2
    const { wetness } = this.weather
    for (let i = 0; i < wetness.length; i++) this.map.image.data[i * 4] = wetness[i] * 255
    this.map.needsUpdate = true
  }

  dispose() { this.map?.dispose() }
}
