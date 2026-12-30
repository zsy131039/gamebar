import * as T from 'three'
import { islandRig } from './island-rig.ts'
import { miniature } from './miniature.ts'
import { Fabric } from './fabric.ts'
import type { Look } from '../../shared/src/protocol.ts'
import { human } from './outfit.ts'

function release(root: T.Object3D) {
  const resources = new Set<{ dispose: () => void }>()
  root.traverse((o) => {
    if (o instanceof T.SkinnedMesh) resources.add(o.skeleton)
    if (!(o instanceof T.Mesh)) return
    resources.add(o.geometry)
    for (const m of [o.material].flat()) {
      if (m.map) resources.add(m.map)
      resources.add(m)
    }
  })
  resources.forEach((r) => r.dispose())
}

// 按服装编号生成曲面版型，头饰和耳机保留原有 GLB 并绑定至新头部。
export class Figure extends T.Group {
  private inks = new Set<T.MeshBasicMaterial>()
  shade(intensity: number) {
    for (const ink of this.inks) ink.color.setRGB(intensity * 0.82, intensity * 0.92, intensity)
  }
  private revision = 0
  private rig?: ReturnType<typeof islandRig>
  private cloth = new Fabric()
  private seed = Math.random() * 4
  private last = 0
  private stride = 0
  private pace = 0
  private forward = new T.Vector3()
  private blinkAt = 0
  async dress(look: Look, lite: boolean) {
    if (!human(look.model)) throw Error('未知的人物')
    const seq = ++this.revision
    const model = await miniature(look, lite).catch(() => undefined)
    const rig = islandRig(look, lite, this.cloth, model)
    if (seq !== this.revision) {
      release(rig.root)
      return false
    }
    this.cloth.reset()
    release(this)
    this.clear()
    this.rig = rig
    this.add(rig.root)
    this.inks.clear()
    if (model)
      this.traverse((o) => {
        if (o instanceof T.Mesh && o.material instanceof T.MeshBasicMaterial && o.material.vertexColors)
          this.inks.add(o.material)
      })
    return true
  }
  animate(t: number, moving = 0) {
    if (!this.rig) return
    const dt = this.last ? Math.max(0.001, Math.min(0.08, (t - this.last) / 1000)) : 1 / 60
    this.last = t
    const time = t / 1000 + this.seed
    this.pace += (moving - this.pace) * (1 - Math.exp(-dt * 13))
    this.stride += dt * (8 + this.pace * 2)
    const swing = Math.sin(this.stride) * this.pace
    const { body, face, pose } = this.rig
    if (!this.blinkAt) this.blinkAt = t + 1350 + this.seed * 410
    const blink = t - this.blinkAt
    if (blink > 210) this.blinkAt = t + 2100 + Math.random() * 3800
    face.paint(Math.min(1, Math.abs(blink - 86) / (blink < 86 ? 86 : 124)))
    face.group.rotation.set(
      0.019 * Math.sin(time * 1.9),
      0.11 * Math.sin(time * 0.86),
      0.029 * Math.sin(time * 1.4) + 0.025 * swing,
    )
    body.position.y = Math.sin(time * 2.4) * 0.007 + 0.024 * Math.abs(swing)
    body.rotation.y = 0.05 * swing
    this.getWorldDirection(this.forward)
    this.cloth.step(dt, Math.atan2(this.forward.x, this.forward.z), this.pace, time)
    pose(time, swing, this.pace)
  }
  dispose() {
    this.inks.clear()
    this.revision++
    release(this)
    this.clear()
    this.rig = undefined
  }
}
