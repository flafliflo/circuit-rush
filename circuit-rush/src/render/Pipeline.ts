import type { Environment } from '../world/Environment'
import * as T from 'three'
import { CSM } from 'three/addons/csm/CSM.js'
import { N8AOPostPass } from 'n8ao'
import {
  BlendFunction, BloomEffect, Effect, EffectComposer, EffectPass,
  RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect
} from 'postprocessing'
import { graphics } from './GraphicsConfig'
import { configureTextures } from './Assets'

export function createRenderer(low: boolean) {
  return new T.WebGLRenderer({
    antialias: low, depth: low, stencil: false, powerPreference: 'high-performance'
  })
}

// SMAA already occupies the convolution slot. Add just the channel differences
// to its antialiased output instead of running a second convolution pass.
const fringeShader = `
  uniform float amount;
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec2 shift = (uv - 0.5) * amount;
    vec3 center = texture2D(inputBuffer, uv).rgb;
    outputColor = inputColor;
    outputColor.r += texture2D(inputBuffer, uv + shift).r - center.r;
    outputColor.b += texture2D(inputBuffer, uv - shift).b - center.b;
    outputColor.rgb = max(outputColor.rgb, vec3(0.0));
  }
`

// Keep values above 1 intact until ACES maps the HDR highlights to the display.
const gradeShader = `
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    float luminance = dot(inputColor.rgb, vec3(.2126, .7152, .0722));
    vec3 graded = mix(vec3(luminance), inputColor.rgb, 1.08);
    outputColor = vec4(max(graded, vec3(0.0)), inputColor.a);
  }
`

export class Pipeline {
  private composer?: EffectComposer
  private shadows?: CSM
  private amount = new T.Uniform(0)
  private previousFov = 0

  constructor(private scene: T.Scene, private camera: T.PerspectiveCamera,
    private renderer: T.WebGLRenderer, readonly quality: number, environment: Environment) {
    configureTextures(renderer)
    renderer.toneMapping = quality ? T.NoToneMapping : T.ACESFilmicToneMapping
    renderer.toneMappingExposure = environment.exposure
    if (!quality) return
    const composer = this.composer = new EffectComposer(renderer, { frameBufferType: T.HalfFloatType })
    composer.addPass(new RenderPass(scene, camera))
    if (quality === 2) {
      const ao = new N8AOPostPass(scene, camera)
      ao.setQualityMode('Performance')
      ao.configuration.halfRes = true
      ao.configuration.gammaCorrection = false
      ao.configuration.aoRadius = 1.5
      ao.configuration.intensity = 2.3
      composer.addPass(ao)
      const shadows = this.shadows = new CSM({
        parent: scene, camera, cascades: graphics.cascades, maxFar: graphics.shadowDistance,
        mode: 'practical', shadowMapSize: graphics.shadowSize, shadowBias: graphics.shadowBias,
        lightDirection: environment.direction.clone().negate().normalize(),
        lightIntensity: environment.sun.intensity
      })
      shadows.fade = true
      for (const light of shadows.lights) {
        light.color.copy(environment.sun.color)
        light.shadow.normalBias = graphics.shadowNormalBias
      }
    }
    const fringe = new Effect('SpeedFringe', fringeShader, {
      blendFunction: BlendFunction.NORMAL, uniforms: new Map([['amount', this.amount]])
    })
    composer.addPass(new EffectPass(camera,
      new SMAAEffect({ preset: SMAAPreset.HIGH }),
      fringe,
      new BloomEffect({ blendFunction: BlendFunction.ADD, mipmapBlur: true, luminanceThreshold: 1, intensity: graphics.bloom }),
      new VignetteEffect({ offset: .3, darkness: .5 }),
      new Effect('ColorGrade', gradeShader, { blendFunction: BlendFunction.NORMAL }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
    ))
  }

  refreshMaterials() {
    const shadows = this.shadows
    if (!shadows) return
    shadows.dispose()
    const register = (material: T.Material) => {
      if (material instanceof T.MeshStandardMaterial && !shadows.shaders.has(material)) {
        const effect = material.userData.effect as T.Material['onBeforeCompile'] | undefined
        shadows.setupMaterial(material)
        if (effect) {
          const shadow = material.onBeforeCompile
          material.onBeforeCompile = (shader, renderer) => {
            shadow.call(material, shader, renderer)
            effect.call(material, shader, renderer)
          }
        }
        material.needsUpdate = true
      }
    }
    this.scene.traverse(node => {
      if (!(node instanceof T.Mesh)) return
      if (Array.isArray(node.material)) node.material.forEach(register)
      else register(node.material)
    })
  }

  resize() {
    this.composer?.setSize(innerWidth, innerHeight)
    this.shadows?.updateFrustums()
  }

  render(seconds: number, speed: number) {
    if (this.shadows) {
      this.camera.updateMatrixWorld()
      if (Math.abs(this.previousFov - this.camera.fov) > .5) {
        this.shadows.updateFrustums()
        this.previousFov = this.camera.fov
      }
      this.shadows.update()
    }
    this.amount.value = graphics.aberration * T.MathUtils.smoothstep(speed, 20, 65)
    if (this.composer) this.composer.render(seconds)
    else this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.composer?.dispose()
    if (this.shadows) {
      this.shadows.remove()
      for (const light of this.shadows.lights) light.dispose()
      this.shadows.dispose()
    }
  }
}
