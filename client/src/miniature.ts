import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { Look } from '../../shared/src/protocol.ts'
import { wardrobeURL } from './outfit.ts'

// 仅缓存四组压缩包。每次装配独立的骨骼、服装与五官，换装和销毁互不影响。
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const source = new Map<string, Promise<ArrayBuffer>>()
async function asset(url: string) {
  let data = source.get(url)
  if (!data) {
    data = fetch(url).then((r) => {
      if (!r.ok) throw Error('模型下载失败')
      return r.arrayBuffer()
    })
    source.set(url, data)
  }
  try {
    return (await loader.parseAsync(await data, '')).scene
  } catch (error) {
    source.delete(url)
    throw error
  }
}

const scale = 1.223
function portrait(scene: T.Group, look: Look) {
  const group = new T.Group()
  group.position.y = 1.51
  scene.scale.setScalar(scale)
  scene.position.y = -group.position.y
  group.add(scene)
  const girl = look.model === 'F38'
  const eyes = look.wear?.eyes,
    smile = look.wear?.mouth
  const parts: T.Mesh<T.BufferGeometry, T.Material>[] = []
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const name = o.material.name
    if (['Iris', 'Eyes', 'Lashes'].includes(name)) parts.push(o)
    if (name === 'Iris' && eyes) {
      const c = o.geometry.attributes.color,
        p = o.geometry.attributes.position
      const hue = new T.Color()
      for (let i = 0; i < c.count; i++) {
        const right = p.getX(i) * o.parent!.scale.x + o.parent!.position.x > 0
        hue.set(
          eyes === '18'
            ? '#9edbfd'
            : eyes === '19'
              ? '#ffdc36'
              : eyes === '20'
                ? right
                  ? '#fc5784'
                  : '#35bdec'
                : '#ff8e21',
        )
        const value = c.getX(i)
        const gloss = T.MathUtils.smoothstep(value, 0.038, 0.48)
        c.setXYZ(
          i,
          value * hue.r + 0.04 * (1 - gloss),
          value * hue.g + 0.014,
          value * hue.b + 0.039 * (1 - gloss),
        )
      }
    }
    if (name === 'Smile' && smile) {
      const p = o.geometry.attributes.position
      o.geometry.computeBoundingBox()
      const bounds = o.geometry.boundingBox!,
        mid = (bounds.max.y + bounds.min.y) / 2
      const width = bounds.max.x - bounds.min.x
      const a = Array.from({ length: p.count }, (_, i) => {
        const dx = (2 * p.getX(i) - bounds.min.x - bounds.max.x) / width
        const dy = p.getY(i) - mid
        const spread = Math.max(0, 1 - dx * dx)
        const y = smile === '15' ? dy * 2.2 - spread * width * 0.105 : dy - spread * width * 0.135
        return [p.getX(i), mid + y, p.getZ(i) + width * 0.044]
      })
      o.geometry.setAttribute('position', new T.Float32BufferAttribute(a.flat(), 3))
    }
  })
  // 量化后的五官共享局部坐标系。向下眼睑闭合，完全闭眼时仅保留睫毛。
  const lids = parts.map((mesh) => {
    const p = mesh.parent!
    const center = ((1050 - (girl ? 269 : 277)) * 0.0015 - p.position.y) / p.scale.y
    return { mesh, center, unit: 0.0015 / p.scale.z }
  })
  return {
    group,
    paint(open: number) {
      for (const { mesh, center, unit } of lids) {
        const lash = mesh.material.name === 'Lashes'
        const amount = lash ? 0.22 + open * 0.78 : open
        mesh.visible = lash || open > 0.22
        mesh.position.y = (1 - amount) * center
        mesh.scale.y = amount
        mesh.position.z = (1 - open) * unit * (lash ? 5 : 2)
      }
    },
  }
}

export async function miniature(look: Look, lite: boolean) {
  const path = wardrobeURL + look.model + (lite ? '/lite/' : '/')
  const w = look.wear
  const upper = !w?.suit && !w?.top,
    lower = !w?.suit && !w?.pants && w?.shoes !== '22'
  const [head, base] = await Promise.all([
    asset(path + 'portrait.glb'),
    upper || lower ? asset(path + 'base.glb') : undefined,
  ])
  const face = portrait(head, look)
  if (!base) return { face }
  base.scale.setScalar(scale)
  base.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.visible = o.material.name.startsWith('Upper') ? upper : lower
    if (upper || !o.visible) return
    // 单穿上衣时将内侧裤腰收进下摆。描边和布料使用相同的权重，腿部和脚部保持原比例。
    const g = o.geometry,
      p = g.attributes.position
    g.computeBoundingBox()
    const { min, max } = g.boundingBox!
    const cx = (max.x + min.x) * 0.5,
      cz = min.z + (max.z - min.z) * 0.34
    for (let i = 0; i < p.count; i++) {
      const h = (p.getY(i) - min.y) / (max.y - min.y)
      if (h < 0.81) continue
      const w = T.MathUtils.smoothstep(h, 0.81, 0.95)
      p.setX(i, T.MathUtils.lerp(p.getX(i), cx, w * 0.18))
      p.setZ(i, T.MathUtils.lerp(p.getZ(i), cz, w * 0.44))
    }
  })
  const joint = (name: string) => base.getObjectByName(name)!
  const limbs = [-1, 1].map((side) => {
    const suffix = side < 0 ? 'R' : 'L'
    return {
      side,
      arm: joint('UpperArm' + suffix),
      elbow: joint('Forearm' + suffix),
      hip: joint('Thigh' + suffix),
      knee: joint('Shin' + suffix),
      foot: joint('Foot' + suffix),
    }
  })
  function pose(time: number, swing: number, pace: number) {
    for (const { side, arm, elbow, hip, knee, foot } of limbs) {
      const step = side * swing
      arm.rotation.set(-step * 0.37, 0, side * (0.014 * Math.sin(time * 2.4) - pace * 0.075))
      elbow.rotation.x = -0.04 - 0.13 * pace
      hip.rotation.x = step * 0.4
      knee.rotation.x = Math.max(0, -step) * 0.42
      foot.rotation.x = -0.08 * step
    }
  }
  return { face, tailoring: { base, upper, lower, pose } }
}
export type Miniature = Awaited<ReturnType<typeof miniature>>
