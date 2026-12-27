import * as T from 'three'
import type { Look } from '../../shared/src/protocol.ts'
export function block(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
  glow = false,
) {
  const mat = glow
    ? new T.MeshBasicMaterial({ color })
    : new T.MeshStandardMaterial({ color, flatShading: true })
  const box = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
  box.position.set(x, y, z)
  parent.add(box)
  return box
}
function rock(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
) {
  const mesh = new T.Mesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({ color, flatShading: true }),
  )
  mesh.scale.set(w, h, d)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
// 裂面者。分开的面甲和下颌可独立开合。局部正方向为 +Z。
export function creature() {
  const body = new T.Group()
  const ash = '#988979',
    pale = '#e0ccb1',
    soot = '#201b26',
    rust = '#693837'
  rock(body, 0, 1.25, 0, 0.44, 0.67, 0.29, soot)
  rock(body, 0, 1.6, 0.13, 0.38, 0.46, 0.23, rust)
  const head = new T.Group()
  body.add(head)
  head.position.set(0, 1.96, 0.23)
  rock(head, 0, 0.05, 0, 0.36, 0.45, 0.31, soot)
  const jaw = new T.Group()
  head.add(jaw)
  jaw.position.set(0, -0.09, 0.11)
  rock(jaw, 0, -0.27, 0.04, 0.26, 0.11, 0.25, rust)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const rib = block(body, 0.19 * side, 1.32 + j * 0.12, 0.31 - j * 0.006, 0.31, 0.044, 0.07, ash)
      rib.rotation.z = side * (0.28 - j * 0.05)
    }
    const arm = rock(body, side * 0.51, 1.27, 0.08, 0.128, 0.59, 0.16, ash)
    arm.rotation.z = side * 0.27
    rock(body, side * 0.67, 0.62, 0.2, 0.08, 0.47, 0.1, soot).rotation.x = -0.23
    for (let k = -1; k <= 1; k++)
      block(body, side * 0.68 + k * 0.056, 0.2, 0.38, 0.023, 0.34, 0.037, pale).rotation.x = -0.58
    rock(body, side * 0.18, 0.6, -0.02, 0.125, 0.66, 0.13, soot)
    const cheek = rock(head, side * 0.195, 0.1, 0.15, 0.17, 0.31, 0.145, pale)
    cheek.rotation.z = side * -0.12
    block(head, side * 0.17, 0.06, 0.286, 0.226, 0.123, 0.05, soot, true).rotation.z = side * 0.22
    block(head, side * 0.17, 0.055, 0.317, 0.048, 0.088, 0.025, '#ff3a1b', true)
    block(head, side * 0.17, 0.067, 0.333, 0.014, 0.041, 0.012, '#fffad8', true)
    for (let k = 0; k < 2; k++) {
      const horn = block(head, side * (0.26 + k * 0.09), 0.39 - k * 0.105, 0, 0.054, 0.45, 0.07, ash)
      horn.rotation.z = -side * (0.32 + k * 0.47)
    }
    for (let j = 0; j < 5; j++) {
      const tooth = new T.ConeGeometry(0.031, j % 2 ? 0.09 : 0.16, 5)
      for (const lower of [true, false]) {
        const fang = new T.Mesh(tooth, new T.MeshStandardMaterial({ color: pale, flatShading: true }))
        fang.position.set(
          side * (0.023 + j * 0.045),
          lower ? -0.17 : -0.124,
          lower ? 0.22 - j * j * 0.003 : 0.318 - j * j * 0.003,
        )
        if (!lower) fang.rotation.z = Math.PI
        ;(lower ? jaw : head).add(fang)
      }
    }
  }
  return { body, head, jaw }
}
// 替换玩家美术时保留 1.8 米身高、脚下原点和 +Z 朝向。
export function explorer(look: Look) {
  const g = new T.Group()
  rock(g, 0, 0.94, 0, 0.32, 0.48, 0.21, look.color)
  rock(g, 0, 1.51, 0, 0.278, 0.266, 0.245, '#d3c9ab')
  block(g, 0, 1.54, 0.205, 0.38, 0.14, 0.092, '#102330')
  block(g, 0, 1.55, 0.254, 0.21, 0.033, 0.01, '#9afcff', true)
  block(g, 0, 1.15, -0.226, 0.46, 0.56, 0.17, '#253740')
  for (const s of [-1, 1]) {
    block(g, s * 0.15, 0.32, 0, 0.19, 0.64, 0.2, '#293d49')
    block(g, s * 0.35, 0.96, 0.08, 0.13, 0.54, 0.15, look.color)
    const bunny = look.model === 'bunny'
    block(g, s * 0.14, 1.77, 0, 0.09, bunny ? 0.28 : 0.15, 0.092, look.color).rotation.z = -s * 0.27
  }
  return g
}
export function repulsor() {
  const g = new T.Group()
  block(g, 0, 0, 0, 0.114, 0.122, 0.39, '#18222c')
  block(g, 0, 0.024, -0.035, 0.13, 0.075, 0.25, '#62747a')
  block(g, 0, 0.035, -0.18, 0.139, 0.095, 0.024, '#ffbd59', true)
  block(g, 0, 0.035, 0.05, 0.135, 0.092, 0.012, '#16181b')
  block(g, 0, 0.079, -0.01, 0.056, 0.007, 0.11, '#8cfff2', true)
  block(g, 0, 0.04, 0.17, 0.065, 0.025, 0.053, '#9efde1', true)
  block(g, 0, -0.085, 0.087, 0.076, 0.13, 0.072, '#343a40')
  for (const x of [-1, 1]) {
    block(g, x * 0.048, 0.08, 0.03, 0.012, 0.035, 0.14, '#25303a')
    for (let i = 0; i < 5; i++) block(g, x * 0.066, 0.026, 0.02 - i * 0.028, 0.008, 0.05, 0.012, '#212b32')
  }
  g.traverse((child) => {
    if (!(child instanceof T.Mesh) || !(child.material instanceof T.MeshStandardMaterial)) return
    const normals = child.geometry.getAttribute('normal'),
      rgb = []
    for (let i = 0; i < normals.count; i++) {
      const shade = 0.73 + 0.42 * normals.getY(i) - 0.24 * normals.getX(i) - 0.35 * normals.getZ(i)
      rgb.push(shade, shade, shade)
    }
    child.geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    const mat = child.material
    child.material = new T.MeshBasicMaterial({ color: mat.color, vertexColors: true })
    mat.dispose()
  })
  return g
}
