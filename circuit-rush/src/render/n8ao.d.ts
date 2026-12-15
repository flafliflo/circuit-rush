declare module 'n8ao' {
  import { Pass } from 'postprocessing'
  import { Scene, PerspectiveCamera } from 'three'

  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: PerspectiveCamera)
    configuration: {
      halfRes: boolean
      gammaCorrection: boolean
      aoRadius: number
      intensity: number
    }
    setQualityMode(mode: 'Performance'): void
  }
}
