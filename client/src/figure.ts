import * as T from 'three'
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

// 每个角色单独保存骨架和材质。换装时只下载变更的部件，整套就绪后再替换。
export class Figure extends T.Group {
  private parts = new Map<string, T.Group>()
  private revision = 0
  private joints: { bone: T.Bone; dir: number; arm: boolean }[] = []
  async dress(look: Look, lite: boolean) {
    if (!human(look.model)) throw Error('未知的人物')
    const seq = ++this.revision
    const base = wardrobeURL + look.model + (lite ? '/lite/' : '/')
    const w = look.wear ?? {}
    const ids = [
      '00',
      w.shoes ?? '33',
      w.suit,
      w.top,
      w.pants,
      w.audio,
      w.hat,
      w.scarf,
      w.eyes,
      w.mouth,
    ].filter((s): s is string => !!s && /^\d\d$/.test(s))
    if (!w.suit && (!w.top || !w.pants)) ids.push('basic')
    const paths = ids.map((id) => base + id + '.glb')
    const fresh = new Map<string, T.Group>()
    const loaded = await Promise.allSettled(
      paths
        .filter((url) => !this.parts.has(url))
        .map(async (url) => {
          const part = (await loader.loadAsync(url)).scene
          fresh.set(url, part)
        }),
    )
    const failed = loaded.find((x) => x.status === 'rejected')
    if (seq !== this.revision || failed) {
      fresh.forEach(release)
      if (seq !== this.revision) return false
      throw Error('装扮加载失败')
    }
    for (const [url, part] of this.parts)
      if (!paths.includes(url)) {
        this.remove(part)
        release(part)
        this.parts.delete(url)
      }
    fresh.forEach((part, url) => {
      this.parts.set(url, part)
      this.add(part)
    })
    const body = this.parts.get(paths[0])!
    for (const obj of body.children) {
      if (obj.name === 'Natural_Eyes') obj.visible = !w.eyes
      if (obj.name === 'Body_Arms') obj.visible = !w.suit && (!w.top || w.top === '08' || w.top === '37')
      if (obj.name === 'Body_Legs') obj.visible = !!w.suit || ['12', '34', '21', '23'].includes(w.pants ?? '')
    }
    for (const obj of this.parts.get(base + 'basic.glb')?.children ?? []) {
      if (/^(Shell|Sleeves|Collar)_/.test(obj.name)) obj.visible = !w.top
      if (/^(Leg|Waist|Finish)_/.test(obj.name)) obj.visible = !w.pants
    }
    // 独立 GLB 使用相同关节名、各自的逆绑定矩阵，同步施加步态。
    this.joints = []
    this.traverse((o) => {
      if (o instanceof T.Bone && /^(Thigh|UpperArm)[LR]$/.test(o.name))
        this.joints.push({ bone: o, dir: o.name.endsWith('R') ? 1 : -1, arm: o.name.startsWith('UpperArm') })
    })
    return true
  }
  walk(swing: number) {
    for (const { bone, dir, arm } of this.joints) bone.rotation.x = dir * swing * (arm ? -0.65 : 1)
  }
  dispose() {
    this.revision++
    this.parts.forEach(release)
    this.parts.clear()
    this.clear()
    this.joints = []
  }
}
