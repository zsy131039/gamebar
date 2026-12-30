import * as T from 'three'
import { Figure } from './figure.ts'
import type { Look } from '../../shared/src/protocol.ts'

export class Studio {
  scene = new T.Scene()
  model = new Figure()
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 12)
  renderer: T.WebGLRenderer
  yaw = 0.16
  face = false
  walking = false
  private observer: ResizeObserver
  private raf = 0
  private last = 0
  private run = (t: number) => {
    this.raf = requestAnimationFrame(this.run)
    if (this.renderer.domElement.hidden || document.hidden || t - this.last < 1000 / 30) return
    this.last = t
    this.model.animate(t, this.walking ? 0.93 : 0)
    this.render()
  }
  private abort = new AbortController()
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.scene.add(this.model, new T.HemisphereLight(0xfffaf6, 0xdad0ca, 1.22))
    for (const [x, y, z, color, strength] of [
      [-4, 5, 5, 0xfff4e9, 2.12],
      [4, 1, 2, 0xd8eaff, 0.75],
      [2, 3, -4, 0xe3efff, 2.6],
    ]) {
      const light = new T.DirectionalLight(color, strength)
      light.position.set(x, y, z)
      this.scene.add(light)
    }
    let last = 0
    const signal = this.abort.signal
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        canvas.setPointerCapture(e.pointerId)
        last = e.clientX
      },
      { signal },
    )
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (!canvas.hasPointerCapture(e.pointerId)) return
        this.yaw += (e.clientX - last) * 0.018
        last = e.clientX
        this.render()
      },
      { signal },
    )
    canvas.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          this.yaw += e.key === 'ArrowLeft' ? -0.25 : 0.25
          this.render()
        }
      },
      { signal },
    )
    this.observer = new ResizeObserver(() => this.render())
    this.observer.observe(canvas)
    if (canvas.closest('.runway')) this.raf = requestAnimationFrame(this.run)
  }
  render(y = this.face ? 1.49 : 0.98, span = this.face ? 1.13 : 2.15, pitch = 0) {
    const el = this.renderer.domElement,
      w = el.clientWidth,
      h = el.clientHeight
    if (!w || !h) return
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(1250000 / (w * h)))
    if (el.width !== Math.floor(w * ratio) || el.height !== Math.floor(h * ratio)) {
      this.renderer.setPixelRatio(ratio)
      this.renderer.setSize(w, h, false)
    }
    this.renderer.setViewport(0, 0, w, h)
    this.model.rotation.y = this.yaw
    const camera = this.camera
    camera.top = span / 2
    camera.bottom = -span / 2
    camera.right = (span * w) / h / 2
    camera.left = -camera.right
    camera.position.set(0, y + pitch, 4)
    camera.lookAt(0, y, 0)
    camera.updateProjectionMatrix()
    this.renderer.render(this.scene, camera)
  }
  async show(look: Look, lite = false) {
    if (!(await this.model.dress(look, lite))) return false
    this.render()
    return true
  }
  dispose() {
    cancelAnimationFrame(this.raf)
    this.abort.abort()
    this.observer.disconnect()
    this.model.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
