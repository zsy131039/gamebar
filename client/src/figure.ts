import * as T from 'three'
import { islandRig } from './island-rig.ts'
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
    const rig = islandRig(look, lite, this.cloth)
    const ids = [look.wear?.hat, look.wear?.audio].filter(
      (id): id is string => !!id && ['07', '25', '26', '27', '29'].includes(id),
    )
    const results = await Promise.allSettled(
      ids.map(async (id) => {
        const item = (
          await loader.loadAsync(wardrobeURL + look.model + (lite ? '/lite/' : '/') + id + '.glb')
        ).scene
        item.scale.set(id === '29' ? 2.18 : 2.74, id === '29' ? 1.84 : 2.18, 2.39)
        item.position.set(0, -1.653 * item.scale.y - 0.01, 0.037)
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
    const { body, face, joints } = this.rig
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
    for (const { side, arm, leg, hand, shin } of joints) {
      arm.rotation.set(
        -side * swing * 0.34,
        0,
        side * (0.303 - this.pace * 0.15 + 0.019 * Math.sin(time * 2.4)),
      )
      leg.rotation.x = side * swing * 0.38
      hand.rotation.x = -0.093 - 0.11 * this.pace
      shin.rotation.x = Math.max(0, -side * swing) * 0.43
    }
    for (const step of this.rig.deform) step()
    this.cloth.step(dt, this.rotation.y, this.pace, time)
  }
  dispose() {
    this.revision++
    release(this)
    this.clear()
    this.rig = undefined
  }
}
