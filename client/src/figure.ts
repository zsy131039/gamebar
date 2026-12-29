import * as T from 'three'
import { islandRig } from './island-rig.ts'
import { miniature } from './miniature.ts'
import { Fabric } from './fabric.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { Look } from '../../shared/src/protocol.ts'
import { human, wardrobeURL } from './outfit.ts'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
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
    const ids = [look.wear?.hat, look.wear?.audio].filter(
      (id): id is string => !!id && ['07', '25', '26', '27', '29'].includes(id),
    )
    const results = await Promise.allSettled(
      ids.map(async (id) => {
        const item = (
          await loader.loadAsync(wardrobeURL + look.model + (lite ? '/lite/' : '/') + id + '.glb')
        ).scene
        item.scale.set(id === '29' ? 2.54 : 2.74, id === '29' ? 1.84 : 2.18, id === '29' ? 2.71 : 2.39)
        item.position.set(0, -1.653 * item.scale.y + (id === '29' ? 0.033 : -0.01), 0.037)
        rig.face.group.add(item)
      }),
    )
    if (seq !== this.revision || results.some((r) => r.status === 'rejected')) {
      release(rig.root)
      if (seq !== this.revision) return false
      throw Error('装扮加载失败')
    }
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
    pose(time, swing, this.pace)
    this.cloth.step(dt, this.rotation.y, this.pace, time)
  }
  dispose() {
    this.inks.clear()
    this.revision++
    release(this)
    this.clear()
    this.rig = undefined
  }
}
