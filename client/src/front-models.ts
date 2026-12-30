import * as T from 'three'
import { WIDTH, DEPTH, RADIUS, ground, type Kind, type Theater } from '../../shared/src/front.ts'
import type { Look } from '../../shared/src/protocol.ts'
import { Figure } from './figure.ts'
import { human } from './outfit.ts'
import { explorer } from './models.ts'

export const teams = ['#f87649', '#46bcff']
type Shape = 'box' | 'disc' | 'stone' | 'peak'
type Part = [number, number, number, number, number, number, string, number?, number?, number?]
// 以几何体类型合批，几百块砖石和波纹只占几次绘制。
function kit() {
  const groups: Record<Shape, Part[]> = { box: [], disc: [], stone: [], peak: [] }
  const stamp =
    (kind: Shape) =>
    (...p: Part) => {
      groups[kind].push(p)
    }
  function finish(parent: T.Object3D) {
    const mat = new T.MeshLambertMaterial({ flatShading: true })
    for (const k of Object.keys(groups) as Shape[]) {
      const list = groups[k]
      if (!list.length) continue
      const geometry =
        k === 'box'
          ? new T.BoxGeometry()
          : k === 'disc'
            ? new T.CylinderGeometry(0.5, 0.5, 1, 12)
            : k === 'peak'
              ? new T.ConeGeometry(0.5, 1, 7)
              : new T.DodecahedronGeometry(0.5)
      const batch = new T.InstancedMesh(geometry, mat, list.length)
      const object = new T.Object3D()
      list.forEach(([x, y, z, w, h, d, c, ry = 0, rz = 0, rx = 0], i) => {
        object.position.set(x, y, z)
        object.scale.set(w, h, d)
        object.rotation.set(rx, ry, rz)
        object.updateMatrix()
        batch.setMatrixAt(i, object.matrix)
        batch.setColorAt(i, new T.Color(c))
      })
      parent.add(batch)
    }
  }
  return { box: stamp('box'), disc: stamp('disc'), stone: stamp('stone'), peak: stamp('peak'), finish }
}
export function ring(r: number, w: number, c: string, opacity = 1) {
  const m = new T.Mesh(
    new T.RingGeometry(Math.max(0, r - w), r, 64),
    new T.MeshBasicMaterial({ color: c, transparent: true, opacity, depthWrite: false }),
  )
  m.rotation.x = -Math.PI / 2
  return m
}
export function dispose(root: T.Object3D) {
  root.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose()
    if (o instanceof T.Mesh) {
      o.geometry.dispose()
      for (const m of [o.material].flat()) m.dispose()
    }
  })
  root.removeFromParent()
}
export function terrain(scene: T.Scene, m: Theater) {
  const { box, disc, stone, peak, finish } = kit()
  let seed = m.year + 11
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const island = m.key === 'midway',
    beach = m.key === 'omaha',
    town = m.key === 'canal',
    city = m.key === 'volga'
  const [land, dark] = m.colors
  scene.background = new T.Color(island || beach ? '#64899a' : '#566557')
  scene.add(new T.HemisphereLight('#fff5df', '#aaaea4', 1.65))
  const sun = new T.DirectionalLight('#fff2d8', 2.0)
  sun.position.set(-12, 20, 9)
  scene.add(sun)
  box(22, -1.6, 16, 120, 2, 100, island ? '#276c92' : beach ? '#537e8b' : '#5b6655')
  for (let i = 0; i < 130; i++) {
    const x = random() * 70 - 13,
      z = i % 2 ? -random() * 13 - 1 : DEPTH + 1 + random() * 13
    if (island || (beach && z < 0)) box(x, -0.57, z, random() * 2 + 0.34, 0.014, 0.079, '#85bbcd')
    else if (city && x < 40) {
      const h = random() * 3 + 1
      box(x, h / 2 - 0.55, z, 2.2, h, 1.7, i % 2 ? '#76615b' : '#846b5f')
      box(x, h - 0.54, z, 2.4, 0.13, 1.9, '#524847')
    } else if (!town || z < 0) {
      stone(x, 0.04, z, 2 + random() * 2, 1.7 + random() * 2, 2.4, '#65755c')
      peak(x, 1.25, z, 1.4, 2.4, 1.4, '#3d5340')
    }
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 22; j++) box(1 + j * 2, 0.048, 16 + side * 15.92, 1.3, 0.05, 0.08, '#ffe7ab')
    for (let j = 0; j < 16; j++) box(22 + side * 21.9, 0.048, 1 + j * 2, 0.08, 0.05, 1.3, '#ffe7ab')
  }
  box(22, -0.3, 16, 44, 0.56, 32, land)
  if (city) box(42.25, -0.04, 16, 3.5, 0.08, 32, '#537a86')
  if (town) box(22, -0.04, 30.5, 44, 0.08, 3, '#478693')
  if (beach) {
    box(22, -0.04, 3.5, 44, 0.08, 7, '#4299af')
    box(22, 0.003, 6.6, 44, 0.008, 0.8, '#89d3cd')
    box(22, 0, 26, 44, 0.035, 12, '#a0ac68')
    box(22, 0.017, 25, 5, 0.02, 14, '#c8af7e')
  }
  if (city || town) {
    for (const i of [4, 21, 36]) box(i, 0.002, 14, 2.7, 0.022, 28, city ? '#887b71' : '#d0b683')
    box(20, 0.002, city ? 15 : 13, 40, 0.024, 2.6, city ? '#887b71' : '#d0b683')
    for (let i = 0; i < 47; i++) box(4, 0.024, 0.6 + i * 0.6, 2.24, 0.04, 0.22, '#665047')
    for (const x of [3.35, 4.65]) box(x, 0.074, 14.2, 0.1, 0.09, 28, '#44484b')
  }
  if (m.key === 'verdun') {
    for (let i = 0; i < 46; i++) {
      const x = random() * 43,
        z = random() * 31,
        d = 0.7 + random() * 2
      disc(x, 0.008, z, d, 0.035, d, '#7f744c')
      disc(x, 0.018, z, d * 0.72, 0.035, d * 0.72, '#685939')
    }
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 11; i++) {
        const z = 8 + j * 16 + (i % 2)
        box(2 + i * 4, 0, z, 4.15, 0.09, 1.5, '#675331')
        if (i) box(i * 4, 0.02, z + (i % 2 ? -0.5 : 0.5), 1.4, 0.1, 2, '#675331')
        for (let a = -1; a <= 1; a++) box(2 + i * 4 + a * 1.19, 0.12, z + 0.77, 1.1, 0.28, 0.33, '#b5a477')
      }
  }
  for (let i = 0; i < 460; i++) {
    const x = 0.5 + random() * 43,
      z = 0.4 + random() * 31
    if (ground(m, x, z) !== 'land') {
      box(
        x,
        0.023,
        z,
        0.25 + random() * 1.2,
        0.017,
        0.032 + random() * 0.06,
        random() < 0.4 ? '#98dcd8' : '#5fb5c7',
        random() * 0.22,
      )
    } else {
      const w = 0.05 + random() * 0.2
      stone(x, 0.01, z, w * 1.7, w * 0.65, w, random() < 0.6 ? dark : land, random() * 3)
      if (!city && random() < 0.33) peak(x, 0.09, z, 0.14, 0.33, 0.17, '#708142', random() * 3, 0.3)
    }
  }
  for (const { x, z, w, d, style: s } of m.blocks) {
    if (s === 'reef') {
      box(x, 0.04, z, w, 0.16, d, '#ebd895')
      box(x, 0.16, z, w * 0.92, 0.23, d * 0.88, '#76a754')
      if (w > 6) {
        box(x, 0.29, z, w * 0.83, 0.04, 0.68, '#636c6a', 0.12)
        for (let i = -3; i <= 3; i++) box(x + i, 0.32, z - i * 0.12, 0.43, 0.02, 0.066, '#f2ecd0', 0.12)
        box(x + 1.4, 0.57, z - 1.2, 1.6, 0.6, 0.81, '#e6d2a6')
      }
      for (let j = 0; j < 4; j++) {
        const u = x - w * 0.38 + random() * w * 0.3,
          v = z + d * 0.29
        disc(u, 0.86, v, 0.12, 1.19, 0.12, '#8b6341')
        for (let t = 0; t < 3; t++) stone(u, 1.48, v, 1.3, 0.25, 0.27, '#3d7c45', t * 1.1)
      }
      continue
    }
    if (s === 'hedgehog') {
      for (const rot of [-0.76, 0.76]) box(x, 0.69, z, 1.95, 0.18, 0.21, '#494a42', 0.6, rot)
      box(x, 0.66, z, 0.2, 0.2, 1.81, '#383d3f', 0.6)
      continue
    }
    box(x + 0.15, 0.013, z - 0.19, w + 0.26, 0.045, d + 0.3, city ? '#79685f' : town ? '#887857' : '#7a7957')
    if (s === 'wood') {
      for (let i = 0; i < 11; i++) {
        const u = x + (random() - 0.5) * w,
          v = z + (random() - 0.5) * d,
          h = 1.35 + random() * 1.4
        disc(u, h * 0.32, v, 0.22, h * 0.68, 0.22, '#5a4632')
        peak(u, h * 0.66, v, 1.66, h * 0.7, 1.66, '#425536')
        peak(u, h * 0.92, v, 1.3, h * 0.7, 1.3, i % 2 ? '#697749' : '#536b40')
      }
    } else if (s === 'rock') {
      for (let i = 0; i < 5; i++)
        stone(
          x + (i - 2) * w * 0.18,
          0.5,
          z + ((i % 2) - 0.5) * 0.71,
          w * 0.42,
          1.75 + random(),
          d * 0.94,
          i % 2 ? '#84795d' : '#a09371',
        )
    } else if (s === 'wall') {
      for (let i = 0; i < 4; i++) {
        box(x, 0.17 + i * 0.35, z, w, 0.33, d, i % 2 ? '#8c7761' : '#786553')
      }
      for (let i = 0; i < Math.floor(w); i += 2) box(x - w * 0.5 + 0.55 + i, 1.56, z, 1, 0.36, d, '#98866e')
    } else if (s === 'bunker') {
      box(x, 0.69, z, w, 1.38, d, '#817f6e')
      box(x, 1.24, z, w * 0.86, 0.33, d + 0.04, '#292b27')
      box(x, 1.58, z, w + 0.25, 0.4, d + 0.26, '#a09b80')
      disc(x, 1.9, z, 1, 0.4, 1, '#626650')
      box(x, 1.94, z - 1, 0.19, 0.19, 1.9, '#373c38')
    } else if (s === 'house') {
      box(x, 0.97, z, w, 1.95, d, '#e3d1a8')
      for (const n of [-1, 1]) {
        box(x, 2.23, z + n * d * 0.27, w + 0.58, 0.24, d * 0.61, '#42494a', 0, 0, n * 0.35)
        box(x + n * w * 0.31, 1, z + d * 0.5, 0.69, 0.83, 0.07, '#7b4634')
        box(x + n * w * 0.31, 1, z - d * 0.5, 0.7, 0.83, 0.07, '#7b4634')
      }
      box(x, 2.64, z, w + 0.82, 0.19, 0.22, '#35383c')
      box(x, 0.74, z + d * 0.5, 0.77, 1.5, 0.15, '#67372e')
    } else {
      const h = s === 'ruin' ? 1.68 : 2.6
      for (let j = 0; j < 5; j++) {
        const u = x + (random() - 0.5) * w,
          v = z + (random() - 0.5) * d
        box(u, h + 0.22, v, 0.16, 0.32, 0.96, '#484040', random() * Math.PI)
      }
      box(x, h * 0.41, z, w, h * 0.82, d, '#955943')
      for (let j = 0; j < Math.floor(w); j++) {
        const u = x - w / 2 + 0.48 + j
        box(u, h * 0.84, z, 0.96, 0.3 + random() * 0.6, d, '#aa7257')
        for (const sign of [-1, 1]) box(u, h * 0.56, z + (sign * d) / 2, 0.54, 0.76, 0.1, '#3b3938')
      }
      if (s === 'factory') {
        disc(x + w * 0.26, 2, z, 0.9, 4, 0.9, '#874e38')
        disc(x + w * 0.26, 4, z, 0.98, 0.3, 0.98, '#493a33')
        for (let i = 0; i < 3; i++)
          box(x - w * 0.26, 2.62, z + d * 0.31 * (i - 1), w * 0.48, 0.19, d * 0.36, '#605652', 0, 0, 0.26)
      } else
        for (let i = 0; i < 14; i++)
          stone(x + w * (random() - 0.5), 0.3, z + d * (random() - 0.5), 1, 0.93, 1, '#886853')
    }
  }
  const { x, z } = m.objective
  disc(x, 0.05, z, 1.1, 0.1, 1.1, '#716556')
  disc(x, 0.92, z, 0.1, 1.9, 0.1, '#413c30')
  box(x + 0.56, 1.7, z, 1.12, 0.67, 0.08, '#ffb812')
  finish(scene)
  const edge = ring(RADIUS, 0.14, '#ffe689')
  const aura = ring(RADIUS, RADIUS, '#ffd966', 0.17)
  edge.position.set(x, 0.101, z)
  aura.position.set(x, 0.095, z)
  scene.add(edge, aura)
  return aura
}

export function unit(k: Kind, team: number, look: Look, mine: boolean) {
  const root = new T.Group(),
    body = new T.Group()
  root.add(body)
  const { box, disc, stone, finish } = kit()
  const c = teams[team],
    base = team ? '#536d63' : '#78644c',
    high = team ? '#89a599' : '#b59967',
    ink = '#273031'
  let figure: Figure | undefined
  if (k === 'rifle' || k === 'auto') {
    const doll = explorer(look)
    body.add(doll)
    if (human(look.model)) {
      const person = (figure = new Figure())
      body.add(person)
      void person
        .dress(look, true)
        .then((ok) => {
          if (ok) doll.visible = false
        })
        .catch(() => {})
    }
    box(0.32, 0.85, 0.56, 0.145, 0.18, 1.08, '#734832')
    box(0.32, 0.89, 1.23, 0.104, 0.12, 0.6, ink)
    if (k === 'auto') disc(0.32, 0.78, 0.88, 0.28, 0.32, 0.28, '#3a4142')
  } else if (k === 'tank' || k === 'gun') {
    for (const side of [-1, 1]) {
      box(side * 0.79, 0.38, 0, 0.44, 0.62, 2.36, ink)
      for (let n = -2; n <= 2; n++) disc(side * 1.01, 0.39, n * 0.44, 0.36, 0.08, 0.36, high, 0, Math.PI / 2)
      box(side * 0.78, 0.72, 0, 0.48, 0.15, 2.45, base)
    }
    box(0, 0.59, 0, 1.49, 0.66, 2.18, base)
    if (k === 'tank') {
      box(0, 1.09, 0.05, 1.21, 0.57, 1.32, high)
      disc(-0.26, 1.43, -0.14, 0.48, 0.18, 0.48, base)
    } else box(0, 1.05, -0.14, 1.59, 1.02, 0.23, high, 0, 0, 0.3)
    box(0, 1.26, 1.21, 0.18, 0.2, 2.06, ink)
    box(0, 1.26, 2.17, 0.25, 0.26, 0.38, base)
    box(0, 0.83, -1.09, 0.96, 0.19, 0.12, c)
  } else if (k === 'plane') {
    body.position.y = 2.4
    stone(0, 0, 0, 0.63, 0.67, 2.95, high)
    box(0, 0.01, 0.29, 3.45, 0.11, 0.71, base)
    box(0, 0.07, -1, 0.99, 0.1, 0.47, base)
    box(0, 0.32, -1, 0.09, 0.5, 0.48, c)
    stone(0, 0.23, 0, 0.39, 0.39, 0.75, '#263f51')
    for (const i of [-1, 1]) disc(1.24 * i, 0.08, 0.29, 0.35, 0.04, 0.35, c)
  } else {
    const ship = k === 'ship'
    const l = ship ? 4.3 : 2.6
    box(0, 0.24, -0.18, 1.1, 0.48, l - 0.4, '#3e4b4f')
    box(0, 0.49, -0.18, 1.13, 0.13, l - 0.4, '#849297')
    if (ship) {
      stone(0, 0.29, 1.74, 1.21, 0.59, 1.38, '#63767a')
      box(0, 0.83, 0.37, 0.75, 0.69, 1, '#c3c2b2')
      box(0, 1.27, 0.37, 0.65, 0.2, 0.63, '#617276')
      disc(0, 1, -0.58, 0.47, 0.98, 0.47, ink)
      box(0, 1.38, 0.07, 0.06, 1.77, 0.06, ink)
      box(0.24, 2.16, 0.07, 0.43, 0.3, 0.05, c)
      for (const n of [-1, 1]) {
        disc(0, 0.68, n * 1.37, 0.58, 0.39, 0.58, '#738384')
        box(0, 0.89, n * 1.83, 0.08, 0.09, 1.1, ink)
      }
    } else {
      for (const n of [-1, 1]) box(0.5 * n, 0.78, 0, 0.13, 0.55, l, '#708188')
      box(0, 0.77, 1.17, 1, 0.63, 0.18, high)
      box(0.26, 1, -0.86, 0.49, 0.55, 0.47, c)
    }
  }
  finish(body)
  const ringR = k === 'rifle' || k === 'auto' ? 0.79 : 1.36
  const halo = ring(ringR, 0.115, c),
    shadow = ring(ringR, ringR, '#071625', 0.26)
  halo.position.y = 0.134
  shadow.position.y = 0.12
  root.add(halo, shadow)
  if (mine) {
    const white = ring(ringR + 0.15, 0.06, '#ffffff')
    white.position.y = 0.14
    root.add(white)
  }
  return { root, body, figure, halo, goal: new T.Vector3(), yaw: 0, first: true, shots: -1 }
}
