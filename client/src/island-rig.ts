import { accessories } from './finery.ts'
import { pleats } from './pleats.ts'
import { flexible, sportShorts } from './tailor.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Fabric, drape, jewel } from './fabric.ts'
import { profile, type Ring } from './profile-mesh.ts'
import { anime } from './anime.ts'
import type { Miniature } from './miniature.ts'
import type { Look } from '../../shared/src/protocol.ts'

const gold = '#f6bc62',
  ivory = '#fff7df',
  skin = '#fff0ea',
  dark = '#282740'
const tops: Record<string, string> = {
  '08': '#ff9842',
  '11': '#c94758',
  '13': '#ffab2e',
  '14': '#239389',
  '30': '#8e79e3',
  '31': '#3e69c9',
  '32': '#77bcdb',
  '37': '#ec91ae',
}
const bottoms: Record<string, string> = {
  '09': '#42435a',
  '10': '#c8caca',
  '12': '#fffef3',
  '21': '#403b62',
  '23': '#25243b',
  '24': '#465165',
  '34': '#8bafc9',
  '35': '#dbc8c3',
}
const suits = ['', '#324087', '#684296', '#263359', '#401d38', '#2a729a', '#318293']

// 每个关节的硬质零件合并为一个网格，摆动布片单独保留。
class Parts {
  pieces: T.BufferGeometry[] = []
  lite: boolean
  constructor(lite: boolean) {
    this.lite = lite
  }
  form(rows: Ring[], color: string, shape?: (p: T.Vector3, a: number, j: number) => void) {
    const g = profile(rows, this.lite ? 14 : 26, shape)
    const c = new T.Color(color),
      colors = []
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(...c.toArray())
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    this.pieces.push(g.toNonIndexed())
    g.dispose()
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    round = 0.02,
    twist = 0,
  ) {
    const g = new RoundedBoxGeometry(
      w,
      h,
      d,
      this.lite ? 1 : round > 0.035 ? 4 : 2,
      Math.min(round, w / 2, h / 2, d / 2),
    )
    g.rotateZ(twist)
    g.translate(x, y, z)
    const c = new T.Color(color),
      rgb = []
    for (let i = 0; i < g.attributes.position.count; i++) rgb.push(c.r, c.g, c.b)
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    this.pieces.push(g)
  }
  finish(parent: T.Group, cloth?: Fabric, weight = 0) {
    const geo = mergeGeometries(this.pieces)
    this.pieces.forEach((p) => p.dispose())
    parent.add(
      cloth
        ? drape(geo, cloth, weight)
        : new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })),
    )
  }
}
function mantle(rig: T.Group, cloth: Fabric, id: number, lite: boolean, back: boolean) {
  const layers = lite ? 22 : 48,
    sectors = lite ? 48 : 100,
    verts = [],
    colors = [],
    indices = []
  const tint = new T.Color(suits[id]),
    hem = new T.Color(id > 4 ? '#b1edee' : gold)
  for (let j = 0; j <= layers; j++)
    for (let i = 0; i <= sectors; i++) {
      const v = j / layers,
        u = i / sectors
      const slit = id === 4 ? 0.29 * T.MathUtils.smoothstep(v, 0.51, 1) : 0
      const angle = back
        ? (u - 0.5) * Math.PI + Math.PI
        : (id === 4 ? 0.68 + slit : 0) + u * (Math.PI * 2 - 2 * slit)
      const fold = 1 + (id === 2 ? 0.073 : 0.044) * Math.cos(angle * (id === 3 ? 18 : 14)) * v
      const flare = (id <= 3 ? 0.25 : 0.16) * v
      const y = back
        ? 1.183 - v * (id === 1 ? 0.52 : 0.82)
        : 0.849 - v * (id < 3 ? 0.54 : id < 5 ? 0.625 : 0.577)
      const edge = id <= 2 ? 0.038 * Math.cos(angle * 10) * v ** 5 : 0
      verts.push(
        Math.sin(angle) *
          (back ? 0.181 + 0.162 * v : 0.165 + flare * 0.76 + 0.042 * Math.sin(v * Math.PI)) *
          fold,
        y + edge,
        Math.cos(angle) *
          (back ? 0.116 + 0.206 * v : 0.131 + flare * 0.84 + 0.042 * Math.sin(v * Math.PI)) *
          fold -
          (back ? 0.046 : 0),
      )
      const col = tint
        .clone()
        .lerp(new T.Color(id > 4 ? '#8ee4dc' : '#b2aff5'), v * v * 0.58)
        .multiplyScalar(0.87 + 0.13 * Math.cos(angle * 14))
      const star =
        j === layers - (lite ? 3 : 5) ||
        (id === 2 && j > layers * 0.4 && (i + j) % 10 === 0) ||
        (j > layers * 0.52 && j < layers - 3 && (i * 7 + j * 41 + id * 3) % 137 === 3)
      colors.push(
        ...(star ||
        j === layers ||
        (j === layers - 2 && i % 4 === 0) ||
        ((i === 0 || i === sectors) && id === 4 && v > 0.5)
          ? hem
          : col
        ).toArray(),
      )
      if (i && j) {
        const a = j * (sectors + 1) + i
        indices.push(a - 1, a - sectors - 2, a, a, a - sectors - 2, a - sectors - 1)
      }
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  rig.add(
    new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.57, side: T.DoubleSide })),
  )
  return pleats(geo, cloth, sectors, layers, back, id === 4)
}

export function islandRig(look: Look, lite: boolean, cloth: Fabric, model?: Miniature) {
  const fitted = model?.tailoring
  const w = look.wear || {},
    girl = look.model === 'F38',
    suit = Number(w.suit || 0),
    top = w.top || '',
    pants = w.pants || ''

  const color = suits[suit] || tops[top] || '#fffdf9',
    trousers = bottoms[pants] || '#fafafe'
  const padded = ['13', '30'].includes(top),
    zip = padded || ['14', '31'].includes(top)
  const basic = !suit && !top,
    short = basic || ['08', '37'].includes(top)
  const wide = ['30', '31', '32', '37'].includes(top)
  const root = new T.Group(),
    body = new T.Group(),
    face = model?.face || anime(look, lite)
  root.add(body)
  body.add(face.group)
  if (fitted) body.add(fitted.base)
  const ornaments = accessories(face.group, body, look, lite, cloth)
  const panels: ReturnType<typeof pleats>[] = []
  const chest = new Parts(lite),
    waist = girl ? 0.104 : 0.12
  if (!fitted?.upper)
    chest.form(
      [
        [0.822, 0.128, 0.085],
        [0.919, waist, 0.076],
        [1.035, 0.121, 0.085],
        [1.117, 0.135, 0.085],
        [1.17, 0.127, 0.066],
        [1.19, 0.096, 0.058],
        [1.206, 0.049, 0.049],
        [1.27, 0.048, 0.048],
        [1.305, 0.055, 0.054],
      ],
      skin,
    )
  const extra = (wide ? 0.023 : 0) + (padded ? 0.021 : 0)
  const hem = basic && girl ? 1.0 : 0.822
  if (basic && !fitted?.upper) {
    // 领口中央下凹，背面高于前面，两侧随肩峰收拢。
    chest.form(
      [
        [hem, girl ? 0.121 : 0.154, girl ? 0.093 : 0.116],
        [hem + 0.012, girl ? 0.124 : 0.157, girl ? 0.095 : 0.119],
        [girl ? 1.026 : 0.865, girl ? 0.125 : 0.143, girl ? 0.096 : 0.114],
        ...(girl
          ? []
          : ([
              [0.899, 0.144, 0.105],
              [0.951, 0.133, 0.099],
              [1, 0.137, 0.101],
            ] as Ring[])),
        [1.071, 0.139, 0.103],
        [1.107, 0.141, 0.102],
        [1.137, 0.137, 0.101],
        [1.19, 0.127, 0.098],
        [1.197, 0.121, 0.096],
      ],
      color,
      (p, a, j) => {
        const front = Math.max(0, Math.cos(a)),
          back = Math.max(0, -Math.cos(a))
        const t = T.MathUtils.smoothstep(p.y, 1.063, 1.21)
        p.y -= t * (0.087 * front ** 4 + 0.036 * back ** 4 + 0.022 * Math.sin(a) ** 10)
        if (!girl && j > 1 && j < 6) {
          p.y += 0.012 * Math.sin(3 * a + j)
          p.z *= 1 + 0.037 * Math.cos(a * 5 + j * 2)
        }
      },
    )
    // 沿衣领包边，贴合前后不同深度的弧线。
    chest.form(
      [
        [1.188, 0.124, 0.098],
        [1.192, 0.125, 0.099],
        [1.2, 0.118, 0.093],
      ],
      '#ececf1',
      (p, a) => {
        const c = Math.cos(a)
        p.y -= (c > 0 ? 0.085 : 0.035) * c ** 4 + 0.02 * Math.sin(a) ** 10
      },
    )
    if (girl)
      chest.form(
        [
          [0.997, 0.121, 0.093],
          [1.003, 0.125, 0.095],
          [1.012, 0.124, 0.096],
        ],
        '#f2eef0',
      )
  } else if (!basic) {
    const r = 0.158 + extra
    const seam = suit ? 0 : 0.004
    chest.form(
      [
        [0.794, 0.161 + extra + seam, 0.122 + extra + seam],
        [0.824, r + seam, 0.124 + extra + seam],
        [0.88, r - 0.01 + seam * 0.62, 0.119 + extra + seam * 0.73],
        [0.944, r - 0.025, 0.107 + extra],
        [1.07, r, 0.12 + extra],
        [1.126, r - 0.001, 0.112 + extra],
        [1.153, r - 0.008, 0.101 + extra * 0.8],
        [1.174, r - 0.023, 0.086 + extra * 0.5],
        [1.19, 0.101, 0.077],
        [1.205, 0.057, 0.055],
      ],
      color,
      (p, a) => {
        const fold = Math.sin(10 * a + 25 * p.y) * 0.0035 * (1 - T.MathUtils.smoothstep(p.y, 0.83, 1.09))
        p.z += Math.cos(a) * fold
        p.x += Math.sin(a) * fold
      },
    )
    if (!suit) {
      chest.form(
        [
          [0.793, r + 0.009, 0.125 + extra],
          [0.801, r + 0.011, 0.127 + extra],
          [0.816, r + 0.009, 0.126 + extra],
        ],
        new T.Color(color).multiplyScalar(0.8).getStyle(),
      )
      chest.form(
        [
          [0.798, r + 0.011, 0.127 + extra],
          [0.802, r + 0.012, 0.128 + extra],
        ],
        ivory,
      )
    }
    if (padded)
      for (let i = 0; i < 4; i++) {
        const y = 0.822 + i * 0.087,
          w = r + (i === 1 ? -0.016 : 0),
          d = 0.11 + extra
        chest.form(
          [
            [y, w - 0.009, d],
            [y + 0.016, w + 0.003, d + 0.009],
            [y + 0.058, w + 0.008, d + 0.012],
            [y + 0.091, w - 0.011, d],
          ],
          color,
        )
      }
    chest.form(
      [
        [1.166, 0.109, 0.09],
        [1.199, 0.09, 0.079],
        [1.206, 0.051, 0.05],
      ],
      zip ? dark : ivory,
    )
    if (zip) {
      for (let j = 0; j < 14; j++)
        chest.box(
          0.003 * (j % 2 ? 1 : -1),
          0.847 + j * 0.019,
          0.132 + extra,
          0.009,
          0.004,
          0.005,
          ivory,
          0.001,
        )
      chest.box(0, 0.996, 0.123 + extra, 0.012, 0.352, 0.011, dark, 0.004)
      chest.box(0, 1.135, 0.132 + extra, 0.019, 0.041, 0.01, gold, 0.004)
      for (const s of [-1, 1])
        chest.box(0.094 * s, 0.89, 0.094 + extra, 0.012, 0.091, 0.013, ivory, 0.005, -s * 0.62)
    } else if (suit) {
      for (const s of [-1, 1])
        chest.box(
          0.047 * s,
          1.094,
          0.107,
          0.035,
          0.203,
          0.019,
          suit < 4 ? ivory : '#a5f5f8',
          0.006,
          -s * 0.57,
        )
      chest.form(
        [
          [0.815, 0.173, 0.136],
          [0.847, 0.166, 0.134],
          [0.874, 0.159, 0.128],
        ],
        dark,
      )
      chest.box(0, 0.846, 0.135, 0.049, 0.048, 0.012, gold)
      chest.box(0, 0.846, 0.145, 0.022, 0.022, 0.008, suit < 4 ? '#6ecdf6' : '#d7ecdd', 0.003, 0.785)
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++)
          chest.box(
            side * (0.043 + i * 0.021),
            0.85 + i * 0.002,
            0.132 - i * 0.008,
            0.009,
            0.009,
            0.007,
            gold,
            0.001,
            0.785,
          )
        chest.box(0.057 * side, 1.1, 0.121, 0.007, 0.179, 0.008, gold, 0.002, -side * 0.57)
      }
    } else
      for (let n = 0; n < 3; n++)
        chest.box(0.064, 1.074, 0.112 + extra, 0.011, 0.062, 0.012, ivory, 0.005, (n * Math.PI) / 3)
  }
  if (suit) {
    panels.push(mantle(body, cloth, suit, lite, false))
    if (suit <= 2) panels.push(mantle(body, cloth, suit, lite, true))
    // 沧澜长袍两侧的透明纱带。高画质下对后面的衣料折射。
    if (suit >= 5)
      for (const s of [-1, 1]) {
        const ribbon = new T.PlaneGeometry(0.062, 0.54, 4, 12)
        const attr = ribbon.attributes.position
        const dye = []
        for (let i = 0; i < attr.count; i++) {
          const y = attr.getY(i),
            x = attr.getX(i),
            t = 0.5 - y / 0.54
          attr.setXYZ(
            i,
            s * (0.069 + t * 0.071) + x,
            0.535 + y,
            0.155 + t * 0.131 + 0.039 * Math.sin(t * Math.PI) + 0.017 * Math.cos(29 * x),
          )
          if (Math.abs(x) > 0.028) dye.push(0.93, 0.68, 0.28)
          else dye.push(0.29, 0.84, 0.94)
        }
        ribbon.computeVertexNormals()
        ribbon.setAttribute('color', new T.Float32BufferAttribute(dye, 3))
        body.add(drape(ribbon, cloth, 0.31, !lite))
      }
  }

  if (w.scarf) {
    chest.form(
      [
        [1.132, 0.139, 0.144],
        [1.146, 0.154, 0.15],
        [1.194, 0.128, 0.127],
        [1.211, 0.06, 0.066],
      ],
      '#278dab',
    )
    chest.form(
      [
        [1.147, 0.155, 0.152],
        [1.164, 0.149, 0.147],
      ],
      '#8bddec',
    )
    for (const s of [-1, 1]) {
      const tail = new Parts(lite),
        h = s < 0 ? 0.318 : 0.229
      const edge = 0.165 + extra
      const ribbon = new T.PlaneGeometry(0.083, h, 8, 24)
      const rgb: number[] = [],
        pos = ribbon.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          t = 0.5 - pos.getY(i) / h
        const a = 0.04 * s + x + 0.026 * s * t
        pos.setXYZ(
          i,
          a,
          1.166 - h * t,
          edge + 0.014 * Math.sin(t * 5) + 0.006 * Math.cos(x * 154) + t * 0.034,
        )
        rgb.push(
          ...new T.Color(
            Math.abs(x) > 0.037 || Math.abs(t - 0.89) < 0.019
              ? '#fce7b0'
              : Math.abs(t - 0.8) < 0.035 || Math.abs(t - 0.96) < 0.03
                ? '#8ae5e3'
                : '#25769d',
          ).toArray(),
        )
      }
      ribbon.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
      ribbon.computeVertexNormals()
      body.add(drape(ribbon, cloth, 0.29))
      for (let i = -3; i <= 3; i++) {
        tail.box(
          0.066 * s + i * 0.011,
          1.15 - h,
          edge + 0.018,
          0.007,
          0.046 + 0.007 * Math.sin(i),
          0.009,
          i % 2 ? '#65bed7' : '#2676a2',
        )
      }
      const tassels = new T.Group()
      tail.finish(tassels)
      body.add(tassels)
      panels.push(() => {
        tassels.position.set(0.29 * cloth.offsets[5].x, 0, 0.29 * cloth.offsets[5].y)
      })
    }
  }
  if (w.scarf || suit) {
    const brooch = jewel(w.scarf || w.suit!, lite)
    brooch.position.z = w.scarf ? 0.185 + extra : 0.15
    body.add(brooch)
  }
  if (chest.pieces.length) chest.finish(body, cloth, padded ? 0.03 : 0.021)
  const deform: (() => void)[] = []
  const shorts = !pants || pants === '12' || pants === '34'
  if (!shorts) {
    const hips = new Parts(lite)
    hips.form(
      [
        [0.691, 0.109, 0.088],
        [0.706, 0.155, 0.097],
        [0.743, 0.172, 0.114],
        [0.785, 0.163, 0.114],
        [0.846, 0.141, 0.101],
        [0.856, 0.133, 0.089],
      ],
      trousers,
      (p, a, j) => {
        if (j < 4) p.z *= 1 + Math.sin(a) ** 2 * (0.66 - j * 0.13)
      },
    )
    hips.form(
      [
        [0.826, 0.15, 0.108],
        [0.856, 0.14, 0.101],
        [0.857, 0.129, 0.088],
      ],
      pants ? dark : '#f0eef1',
    )
    hips.finish(root)
  }
  const joints: { side: number; arm: T.Group; leg: T.Group; hand: T.Group; shin: T.Group }[] = []
  for (const side of [-1, 1]) {
    const arm = new T.Group(),
      leg = new T.Group(),
      hand = new T.Group(),
      shin = new T.Group()
    arm.rotation.z = side * 0.303
    arm.position.set(side * ((girl ? 0.132 : 0.144) + extra * 0.51), 1.126, 0)
    leg.position.set(side * 0.084, 0.75, 0)
    leg.rotation.z = side * 0.115
    shin.position.y = -0.302
    hand.position.y = -0.198
    body.add(arm)
    root.add(leg)
    arm.add(hand)
    leg.add(shin)
    const upper = new Parts(lite),
      lower = new Parts(lite)
    const size = (girl ? 0.046 : 0.052) + (basic ? 0 : 0.017 + extra * 0.41)

    if (!fitted?.upper) {
      if (short) {
        const r = girl ? 0.046 : 0.052
        deform.push(
          flexible(
            arm,
            hand,
            [
              [-0.42, 0.027],
              [-0.398, 0.03],
              [-0.343, 0.034],
              [-0.304, r * 0.89],
              [-0.27, r * 0.98],
              [-0.242, r * 0.95],
              [-0.215, r * 0.84],
              [-0.198, r * 0.81],
              [-0.18, r * 0.83],
              [-0.155, r * 0.89],
              [-0.096, r * 0.94],
              [-0.044, r * 1.02],
              [-0.014, r * 1.07],
              [0.008, r * 1.08],
              [0.028, r * 0.99],
              [0.042, r * 0.81],
              [0.054, r * 0.55],
              [0.06, 0.003],
            ],
            lite,
          ),
        )
      }
      if (!basic && short) {
        upper.form(
          [
            [-0.113, size * 1.04],
            [-0.074, size],
            [-0.033, size * 1.07],
            [0.006, size * 1.09],
            [0.034, size * 0.93],
            [0.053, size * 0.56],
            [0.06, 0.002],
          ],
          color,
        )
        if (short)
          upper.form(
            [
              [-0.116, size * 1.04],
              [-0.099, size * 1.07],
              [-0.096, size * 1.02],
            ],
            ivory,
          )
      }
      const wrist = size * 0.69,
        elbow = size * 0.85
      if (!short) {
        deform.push(
          flexible(
            arm,
            hand,
            [
              [-0.399, wrist],
              [-0.375, wrist * 1.08],
              [-0.33, elbow * 1.08],
              [-0.282, elbow * 1.16],
              [-0.239, elbow * 1.08],
              [-0.216, elbow * 0.99],
              [-0.202, elbow * 1.04],
              [-0.193, elbow],
              [-0.178, elbow * 1.03],
              [-0.156, size * 0.91],
              [-0.089, size],
              [-0.032, size * 1.07],
              [0.008, size * 1.09],
              [0.032, size * 0.969],
              [0.05, size * 0.752],
              [0.059, size * 0.49],
              [0.063, 0.001],
            ],
            lite,
            color,
          ),
        )
        lower.form(
          [
            [-0.219, wrist],
            [-0.207, wrist * 1.11],
            [-0.178, wrist * 1.18],
          ],
          suit ? gold : dark,
        )
        if (suit)
          lower.form(
            [
              [-0.173, wrist * 1.165],
              [-0.168, wrist * 1.196],
            ],
            ivory,
          )
      }
      lower.form(
        [
          [-0.282, 0.017, 0.026],
          [-0.264, 0.031, 0.041],
          [-0.239, 0.033, 0.042],
          [-0.213, 0.028, 0.029],
          [-0.192, 0.023],
        ],
        skin,
      )
      for (let i = 0; i < 4; i++) {
        const z = (i - 1.5) * 0.018,
          len = 0.317 - 0.012 * Math.abs(1.6 - i)
        lower.form(
          [
            [-len, 0.002, 0.002, z, -0.003 * side],
            [-len + 0.007, 0.009, 0.009, z, -0.005 * side],
            [-0.285, 0.011, 0.011, z, 0.007 * side],
            [-0.264, 0.012, 0.011, z, 0.008 * side],
          ],
          skin,
        )
      }
      lower.form(
        [
          [-0.283, 0.001, 0.001, 0.032, -0.042 * side],
          [-0.274, 0.012, 0.012, 0.032, -0.042 * side],
          [-0.254, 0.014, 0.015, 0.026, -0.035 * side],
          [-0.228, 0.015, 0.02, 0.018, -0.014 * side],
        ],
        skin,
      )
      if (!basic && short) upper.finish(arm)
      lower.finish(hand)
    }
    joints.push({ side, arm, leg, hand, shin })
    if (fitted?.lower) continue
    const thigh = new Parts(lite),
      calf = new Parts(lite)
    const baggy = ['21', '23', '24', '35'].includes(pants)
    const knee = baggy ? 0.093 : 0.071

    if (shorts) {
      deform.push(sportShorts(root, leg, side, pants, suit ? suits[suit] : trousers, lite))
      deform.push(
        flexible(
          leg,
          shin,
          [
            [-0.584, 0.046],
            [-0.535, 0.048],
            [-0.505, 0.053],
            [-0.462, 0.059],
            [-0.42, 0.063, 0.062, -0.005],
            [-0.38, 0.062, 0.061, -0.004],
            [-0.347, 0.055, 0.055, 0.001],
            [-0.324, 0.053, 0.057, 0.004],
            [-0.302, 0.055, 0.059, 0.006],
            [-0.28, 0.056, 0.058, 0.005],
            [-0.254, 0.057, 0.058, 0.002],
            [-0.193, 0.066, 0.068],
            [-0.16, 0.07, 0.074],
            [-0.094, 0.072, 0.08],
            [-0.055, 0.062, 0.066],
            [-0.031, 0.028, 0.044],
          ],
          lite,
        ),
      )
    } else {
      const r = baggy ? 0.077 : 0.061
      deform.push(
        flexible(
          leg,
          shin,
          [
            [-0.665, 0.049],
            [-0.625, 0.055],
            [-0.585, r],
            [-0.558, r * 1.11],
            [-0.517, r * 1.15],
            [-0.442, knee * 1.13],
            [-0.399, knee * 1.15],
            [-0.353, knee * 1.07],
            [-0.319, knee * 1.03],
            [-0.302, knee * 0.97],
            [-0.291, knee * 1.012],
            [-0.278, knee],
            [-0.235, knee * 1.04],
            [-0.163, 0.089, 0.093],
            [-0.102, 0.094, 0.102],
            [-0.052, 0.09, 0.107],
            [0.004, 0.08, 0.095],
            [0.039, 0.059, 0.066],
            [0.063, 0.002],
          ],
          lite,
          trousers,
        ),
      )
    }
    if (pants && !shorts) {
      thigh.box(
        side * 0.014,
        -0.063,
        -0.101,
        0.079,
        0.064,
        0.014,
        new T.Color(trousers).multiplyScalar(0.82).getStyle(),
        0.009,
      )
      thigh.box(side * 0.014, -0.039, -0.107, 0.075, 0.008, 0.008, ivory, 0.003)
    }
    if (pants === '23' || pants === '24') {
      thigh.box(side * 0.088, -0.156, 0.004, 0.028, 0.109, 0.135, dark)
      thigh.box(
        0.046 * side,
        -0.145,
        0.08,
        0.022,
        0.097,
        0.014,
        pants === '23' ? gold : '#90a9b9',
        0.006,
        -0.28,
      )
    }
    const cuff = baggy ? 0.077 : 0.061
    if (shorts)
      calf.form(
        [
          [-0.372, 0.051],
          [-0.275, 0.051],
          [-0.228, 0.058],
          [-0.226, 0.059],
          [-0.215, 0.059],
          [-0.214, 0.058],
          [-0.203, 0.06],
          [-0.198, 0.059],
          [-0.197, 0.054],
        ],
        '#fffdfd',
      )
    else
      calf.form(
        [
          [-0.302, 0.059],
          [-0.287, cuff],
          [-0.257, cuff * 1.065],
        ],
        pants === '10' ? trousers : pants === '21' ? ivory : dark,
      )
    if (pants === '21')
      for (let j = 0; j < 3; j++)
        calf.box(0, -0.125, 0.108, 0.01, 0.077, 0.01, '#dfecff', 0.005, (j * Math.PI) / 3)
    const blue = w.shoes === '22',
      shoe = blue ? '#31559a' : '#fffdfc'
    const foot = new Parts(lite)
    foot.form(
      [
        [0, 0.058, 0.112, 0.048],
        [0.018, 0.068, 0.128, 0.051],
        [0.041, 0.067, 0.12, 0.049],
        [0.059, 0.061, 0.097, 0.036],
        [0.09, 0.057, 0.072, 0.012],
        [0.116, 0.052, 0.055],
        [0.12, 0.044, 0.046],
      ],
      shoe,
    )
    foot.form(
      [
        [0, 0.001],
        [0.002, 0.066, 0.127, 0.051],
        [0.019, 0.069, 0.13, 0.051],
      ],
      blue ? '#fff5d9' : '#e9eaf2',
    )
    for (let i = 0; i < 3; i++)
      foot.box(0, 0.092 - i * 0.011, 0.079 + i * 0.018, 0.07, 0.009, 0.011, blue ? ivory : '#ebedf3', 0.004)
    if (blue) foot.box(0.063 * side, 0.049, 0.044, 0.01, 0.014, 0.083, gold)
    const ankle = new T.Group()
    ankle.position.y = -0.444
    ankle.rotation.z = -side * 0.115
    ankle.rotation.y = side * 0.27
    shin.add(ankle)
    foot.finish(ankle)
    if (thigh.pieces.length) thigh.finish(leg, cloth, baggy ? 0.043 : 0.012)
    calf.finish(shin)
  }
  function pose(time: number, swing: number, pace: number) {
    fitted?.pose(time, swing, pace)
    ornaments(time, swing)
    for (const panel of panels) panel(time, swing)
    for (const { side, arm, leg, hand, shin } of joints) {
      arm.rotation.set(-side * swing * 0.34, 0, side * (0.303 - pace * 0.15 + 0.019 * Math.sin(time * 2.4)))
      leg.rotation.x = side * swing * 0.38
      hand.rotation.x = -0.093 - 0.11 * pace
      shin.rotation.x = Math.max(0, -side * swing) * 0.43
    }
    for (const step of deform) step()
  }
  return { root, body, face, pose }
}
