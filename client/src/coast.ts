import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { baySize as size, island } from '../../shared/src/bay.ts'

const milk = '#fff6df',
  teal = '#217685',
  ink = '#245065',
  red = '#eb6553',
  sand = '#ffdd9d',
  green = '#56ad68',
  brown = '#a05f3e'
// 使用顶点色把同一物件合成一次绘制。分区保留可淡出的遮挡物。
export function coastline(scene: T.Scene) {
  const covers: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>[] = []
  const pile: T.BufferGeometry[] = []
  let ox = 0,
    oz = 0
  function piece(g: T.BufferGeometry, x: number, y: number, z: number, c: string, r = 0, t = 0) {
    const geom = g.index ? g.toNonIndexed() : g
    geom.rotateZ(t).rotateY(r).translate(x, y, z)
    const color = new T.Color(c),
      rgb = []
    for (let i = 0; i < geom.attributes.position.count; i++) rgb.push(color.r, color.g, color.b)
    geom.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    pile.push(geom)
    if (geom !== g) g.dispose()
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: string, r = 0, t = 0) {
    piece(new T.BoxGeometry(w, h, d), x, y, z, c, r, t)
  }
  function post(
    x: number,
    y: number,
    z: number,
    top: number,
    bottom: number,
    h: number,
    c: string,
    n = 12,
    t = 0,
  ) {
    piece(new T.CylinderGeometry(top, bottom, h, n), x, y, z, c, 0, t)
  }
  function stone(x: number, y: number, z: number, w: number, h: number, d: number, c: string) {
    piece(new T.DodecahedronGeometry(1, 0).scale(w, h, d), x, y, z, c)
  }
  function bake(cover = false) {
    const geo = mergeGeometries(pile)
    for (const g of pile) g.dispose()
    pile.length = 0
    const m = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
    m.position.set(ox, 0, oz)
    if (cover) covers.push(m)
    scene.add(m)
  }
  const wide = (island[0].length - 2) * size,
    deep = (island.length - 2) * size,
    cx = size + wide / 2,
    cz = size + deep / 2
  scene.background = new T.Color('#8ce2ea')
  scene.fog = new T.Fog('#b8ecea', 27, 61)
  const sun = new T.DirectionalLight(0xfff1d7, 2.02)
  sun.position.set(-11, 21, 9)
  scene.add(sun, new T.HemisphereLight(0xfff9ef, 0xb1d9fe, 1.73))
  box(cx, -0.84, cz, 280, 0.5, 280, '#28b4d0')
  for (let i = 1; i <= 4; i++) {
    box(
      cx,
      -0.59 - i * 0.005,
      cz,
      wide + i * 4,
      0.13,
      deep + i * 4,
      ['', '#adf5ed', '#7fe7df', '#5ddbdc', '#45cdd7'][i],
    )
  }
  box(cx, -0.44, cz, wide + 0.7, 0.3, deep + 0.7, '#ecfffa')
  box(cx, -0.29, cz, wide, 0.56, deep, sand)
  box(cx, -0.012, cz, wide - 6, 0.024, deep - 6, '#afda84')
  for (let x = 1; x <= 19; x++)
    for (let z = 1; z <= 14; z++) {
      const u = (x + 0.5) * size,
        v = (z + 0.5) * size
      const k = (x * 17 + z * 49) % 11,
        lot = island[z][x]
      if ((x === 10 || z === 8 || x === 4 || z === 4) && lot === '.')
        for (let i = -1; i <= 1; i++) {
          box(u, 0.008, v + 1.06 * i, 3.17, 0.019, 1.02, (k + i) % 3 ? '#f4d59d' : '#f9e5b9')
          for (const sign of [-1, 1]) {
            post(u + 1.41 * sign, 0.023, v + 1.06 * i, 0.035, 0.035, 0.012, '#ca935b', 6)
            box(u + 0.82 * sign, 0.02, v + 1.06 * i + 0.27 * sign, 0.46 + 0.02 * k, 0.009, 0.018, '#e9bf82')
          }
        }
      else if (x > 1 && x < 19 && z > 1 && z < 14) {
        for (let j = 0; j < 4; j++)
          box(
            u + Math.sin(x * j + z) * 1.31,
            0.012,
            v + Math.cos(z * j + x) * 1.2,
            0.21,
            0.016,
            0.095,
            j === 2 ? '#96c678' : '#c5e796',
            j,
          )
        if (k < 5) {
          for (let j = 0; j < 3; j++)
            stone(
              u + 1 + j * 0.16,
              0.062,
              v + 1.06 + 0.13 * Math.sin(j * 5),
              0.091,
              0.074,
              0.09,
              j % 2 ? '#ffc366' : milk,
            )
        }
      } else
        for (let j = 0; j < 3; j++)
          stone(u + Math.cos(k + j), -0.018, v + Math.sin(k * j), 0.11, 0.059, 0.086, '#efbd83')
      if (
        lot === '.' &&
        k % 3 === 0 &&
        z !== 8 &&
        x !== 10 &&
        z !== 4 &&
        x !== 4 &&
        x > 1 &&
        x < 19 &&
        z > 1 &&
        z < 14
      ) {
        for (let j = -1; j <= 1; j++) {
          const px = u + 0.76 + 0.15 * j,
            pz = v - 0.86 + j * 0.105
          stone(px, 0.092, pz, 0.12, 0.13, 0.106, j === -1 ? '#ff895a' : milk)
          stone(px, 0.184, pz, 0.065, 0.05, 0.061, '#ffb944')
        }
      }
      if (lot !== '.') {
        box(u + 0.34, 0.035, v - 0.36, 3.67, 0.022, 3.69, '#86b678')
        box(u + 0.16, 0.048, v - 0.18, 3.22, 0.022, 3.22, '#699e68')
      }
    }
  for (let i = 0; i < 340; i++) {
    const x = cx + Math.sin(i * 19.6) * 55,
      z = cz + Math.cos(i * 6.14) * 49
    if (Math.abs(x - cx) > wide / 2 || Math.abs(z - cz) > deep / 2)
      box(x, -0.491, z, 0.48 + (i % 7) * 0.19, 0.01, 0.097, i % 3 ? '#8ff0ef' : '#e4ffff')
  }
  // 海面上的小帆船和系缆桩
  for (const [x, z] of [
    [-2, 13],
    [11, -4],
    [39, 1],
    [68, 27],
    [57, 54],
    [27, 53],
    [1, 41],
    [69, 2],
  ]) {
    stone(x, -0.32, z, 2.62, 0.85, 1.03, milk)
    post(x, 1.28, z, 0.06, 0.08, 2.97, brown)
    piece(new T.ConeGeometry(1.13, 2.22, 3).scale(1, 0.98, 0.08), x + 0.45, 1.69, z, red, 0, 0.36)
    piece(new T.ConeGeometry(0.88, 1.86, 3).scale(1, 0.98, 0.08), x - 0.44, 1.42, z, milk, 0, -0.35)
  }
  // 出发广场的彩色罗盘镶嵌在地面。
  post(cx, 0.021, 8.5 * size, 1.51, 1.51, 0.009, teal, 48)
  post(cx, 0.028, 8.5 * size, 1.427, 1.427, 0.008, milk, 48)
  post(cx, 0.033, 8.5 * size, 1.285, 1.285, 0.005, '#78c3bb', 48)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    piece(
      new T.ConeGeometry(0.232, i % 2 ? 0.76 : 1.24, 4)
        .rotateX(Math.PI / 2)
        .scale(1, 0.01, 1)
        .translate(0, 0, i % 2 ? 0.39 : 0.62),
      cx,
      0.037,
      8.5 * size,
      i === 4 ? red : i % 2 ? teal : milk,
      a,
    )
  }
  post(cx, 0.04, 8.5 * size, 0.203, 0.203, 0.01, '#efad53')
  for (let i = 0; i < 18; i++) {
    const x = 8 + i * 3.1
    post(x, 0.36, 48, 0.112, 0.138, 0.86, brown)
    post(x, 0.79, 48, 0.13, 0.13, 0.12, milk)
    if (i < 17) box(x + 1.55, 0.58, 48, 3.1, 0.08, 0.084, '#d68848')
  }
  bake()
  function cottage(i: number) {
    const roof = [red, teal, '#437cc3', '#e9943f'][i % 4]
    box(0, 1.26, 0, 3.14, 2.52, 3.14, milk)
    for (const x of [-1, 1]) {
      box(x * 0.797, 3.01, 0, 1.85, 0.18, size - 0.025, roof, 0, -x * 0.52)
      box(x * 1.49, 1.29, 1.576, 0.13, 2.6, 0.12, roof)
      for (const z of [-1, 1]) {
        box(x * 1.566, 1.48, z * 0.71, 0.07, 0.99, 0.87, teal)
        box(x * 1.61, 1.49, z * 0.71, 0.061, 0.05, 0.88, milk)
        box(x * 1.61, 1.49, z * 0.71, 0.061, 1, 0.065, milk)
      }
    }
    for (let j = 0; j < 9; j++) box(0, 2.48 + j * 0.107, 0, 3.14 - j * 0.34, 0.122, 3.13, milk)
    box(-0.63, 0.99, 1.58, 0.86, 1.96, 0.104, roof)
    box(-0.63, 1.44, 1.641, 0.59, 0.61, 0.053, ink)
    stone(-0.36, 0.84, 1.68, 0.081, 0.081, 0.08, '#f6bb55')
    box(0.72, 1.29, 1.59, 1.07, 1.02, 0.09, ink)
    box(0.72, 1.29, 1.65, 0.064, 1.02, 0.08, milk)
    for (let j = -2; j <= 2; j++) box(0.72 + j * 0.26, 1.89, 1.69, 0.26, 0.26, 0.43, j % 2 ? milk : roof)
    box(0.72, 0.719, 1.65, 1.2, 0.12, 0.23, brown)
    box(-0.94, 3.31, -0.78, 0.4, 1.01, 0.42, '#c3624b')
    box(-0.94, 3.81, -0.78, 0.52, 0.17, 0.51, milk)
  }
  function beacon() {
    for (let j = 0; j < 5; j++)
      post(0, j * 1.19 + 0.6, 0, 1.395 - 0.13 * j, 1.53 - 0.13 * j, 1.2, j % 2 ? red : milk)
    post(0, 6, 0, 1.21, 1.11, 0.23, ink)
    post(0, 6.66, 0, 0.77, 0.77, 1.16, '#ffe588')
    post(0, 7.58, 0, 0.13, 1.18, 0.84, red)
    for (let j = 0; j < 8; j++)
      post(0.785 * Math.cos(j * 0.785), 6.65, 0.785 * Math.sin(j * 0.785), 0.04, 0.04, 1.12, ink)
    box(0, 1, 1.46, 0.8, 1.96, 0.2, teal)
    post(0, 8.29, 0, 0.04, 0.06, 0.86, ink)
    box(0.37, 8.48, 0, 0.71, 0.39, 0.07, red)
  }
  for (let z = 1; z < island.length - 1; z++)
    for (let x = 1; x <= 19; x++) {
      const kind = island[z][x],
        i = z * 3 + x
      if (kind === '.') continue
      ox = (x + 0.5) * size
      oz = (z + 0.5) * size
      switch (kind) {
        case 'L':
          beacon()
          break
        case 'H':
          cottage(i)
          break
        case 'P':
        case 'B':
          box(0, 0.34, 0, 3.13, 0.65, 3.13, '#ae744c')
          for (const side of [-1, 1]) {
            box(0, 0.44, 1.565 * side, 3.14, 0.26, 0.082, '#d99760')
            box(1.565 * side, 0.44, 0, 0.082, 0.26, 3.14, '#d99760')
            for (const k of [-1, 0, 1]) {
              stone(k * 1.26, 0.26, 1.55 * side, 0.35, 0.31, 0.32, k ? '#60ad59' : '#91c84f')
              stone(1.54 * side, 0.18, k * 1.26, 0.27, 0.26, 0.28, '#79c462')
              if (k) stone(k * 1.26, 0.51, 1.68 * side, 0.095, 0.09, 0.092, i % 2 ? milk : '#ffad44')
            }
          }
          box(0, 1.29, 0, 3.1, 1.61, 3.11, green)
          for (let k = 0; k < 5; k++)
            stone(
              Math.sin(k * 2) * 1.02,
              1.97,
              Math.cos(k * 2) * 1.01,
              0.81,
              0.66,
              0.77,
              [green, '#7bca58', '#90d26c'][(i + k) % 3],
            )
          if (kind === 'P') {
            post(0, 2.81, 0, 0.17, 0.34, 2.36, brown)
            for (let k = 0; k < 6; k++)
              piece(
                new T.DodecahedronGeometry(1).scale(1.31, 0.41, 0.54).translate(1, 0, 0),
                0,
                4.07,
                0,
                k % 2 ? '#6bc369' : '#328b63',
                k * 1.047,
                0.17 * Math.sin(k + i),
              )
            stone(0.24, 3.86, 0.24, 0.28, 0.32, 0.27, brown)
          } else
            for (let j = -1; j <= 1; j++)
              stone(
                j * 0.81,
                1.91 + 0.18 * Math.sin(i + j),
                1.52,
                0.143,
                0.16,
                0.13,
                i % 2 ? '#ffcd61' : '#ffe1c7',
              )
          break
        case 'C':
          for (const a of [-1, 1])
            for (const b of [-1, 1]) {
              const h = a === b ? 2.53 : 2.06
              box(a * 0.77, h / 2, b * 0.77, 1.51, h - 0.035, 1.51, '#cf8249')
              for (const sign of [-1, 1]) {
                box(a * 0.77 + sign * 0.62, h / 2, b * 0.77, 0.15, h + 0.02, 1.54, '#efb76c')
                box(a * 0.77, h / 2 + sign * (h / 2 - 0.11), b * 0.77, 1.526, 0.18, 1.572, '#f6c080')
              }
              if (b === 1) {
                box(a * 0.77, h / 2, 1.57, 0.48, 0.37, 0.035, milk, 0, 0.14)
                box(a * 0.77, h / 2, 1.594, 0.33, 0.08, 0.022, i % 2 ? red : teal, 0, 0.14)
              }
              box(a * 0.77, h / 2, b * 0.77, 1.52, 0.13, 1.57, '#ffc780', 0, 1)
            }
      }
      bake(true)
    }
  return covers
}
