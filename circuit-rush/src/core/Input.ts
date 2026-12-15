import { clamp } from '../world/Track'
export class Input {
  private connected = false
  private keys = new Set<string>()
  private edges = new Set<string>()
  private buttons = new Uint8Array(16)
  private mapping = ['Space', '', '', 'KeyE', 'ShiftLeft', 'KeyC', '', '', 'KeyR', 'Escape']
  analogSteer = false
  analogGas = false
  gas = 0
  brake = 0
  steer = 0
  sprint = false
  hand = false
  yaw = 0
  pitch = .25
  constructor(canvas: HTMLCanvasElement) {
    this.connected = !!navigator.getGamepads?.()[0]
    window.addEventListener('gamepadconnected', () => this.connected = true)
    window.addEventListener('gamepaddisconnected', () => this.connected = !!navigator.getGamepads?.()[0])
    window.onkeydown = e => {
      if (!e.repeat) this.edges.add(e.code)
      this.keys.add(e.code)
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    }
    window.onkeyup = e => this.keys.delete(e.code)
    window.onblur = () => { this.keys.clear(); this.edges.clear() }
    this.bindCanvas(canvas)
    window.onmousemove = e => {
      if (document.pointerLockElement) {
        this.yaw -= e.movementX * .003
        this.pitch = clamp(this.pitch + e.movementY * .003, -.08, .9)
      }
    }
  }
  bindCanvas(canvas: HTMLCanvasElement) {
    canvas.onclick = () => canvas.requestPointerLock()?.catch(() => { })
  }
  poll() {
    const pad = this.connected ? navigator.getGamepads()[0] : null, k = this.keys
    for (let i = 0; i < this.mapping.length; i++) {
      const on = Number(!!pad?.buttons[i]?.pressed)
      if (on && !this.buttons[i] && this.mapping[i]) this.edges.add(this.mapping[i])
      this.buttons[i] = on
    }
    const x = pad?.axes[0] || 0, y = pad?.axes[1] || 0
    this.steer = Number(k.has('KeyA') || k.has('ArrowLeft')) - Number(k.has('KeyD') || k.has('ArrowRight')) || (Math.abs(x) > .11 ? -x : 0)
    this.gas = k.has('KeyW') || k.has('ArrowUp') ? 1 : pad?.buttons[7]?.value || 0
    this.brake = k.has('KeyS') || k.has('ArrowDown') ? 1 : pad?.buttons[6]?.value || 0
    if (this.steer) this.analogSteer = Math.abs(x) > .11 && this.steer === -x
    this.analogGas = !!pad?.buttons[7]?.value && !k.has('KeyW') && !k.has('ArrowUp')
    this.walk = this.gas - this.brake || (Math.abs(y) > .12 ? -y : 0)
    this.hand = k.has('Space') || !!this.buttons[0]
    this.sprint = k.has('ShiftLeft') || k.has('ShiftRight') || !!this.buttons[4]
  }
  walk = 0
  pressed(code: string) { return this.edges.delete(code) }
  clear() { this.edges.clear() }
}
