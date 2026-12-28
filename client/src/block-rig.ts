import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Fabric, drape, jewel } from './fabric.ts'
import { anime } from './anime.ts'
import type { Look } from '../../shared/src/protocol.ts'

const gold = '#f6bc62',
  ivory = '#fff7df',
  skin = '#ffdfbf',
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
  const layers = lite ? 14 : 26,
    sectors = lite ? 32 : 72,
    verts = [],
    colors = [],
    indices = []
  const tint = new T.Color(suits[id]),
    hem = new T.Color(id > 4 ? '#b1edee' : gold)
  for (let j = 0; j <= layers; j++)
    for (let i = 0; i <= sectors; i++) {
      const v = j / layers,
        u = i / sectors
      const angle = back
        ? (u - 0.5) * Math.PI + Math.PI
        : (id === 4 ? 0.39 : 0) + u * (2 * Math.PI - (id === 4 ? 0.78 : 0))
      const fold = 1 + 0.042 * Math.cos(angle * 14) * v
      const flare = (id <= 3 ? 0.25 : 0.132) * v
      const y = back
        ? 1.25 - v * (id === 1 ? 0.52 : 0.82)
        : 0.815 - v * (id < 3 ? 0.54 : id < 5 ? 0.625 : 0.577)
      const edge = id <= 2 ? 0.038 * Math.cos(angle * 10) * v ** 5 : 0
      verts.push(
        Math.sin(angle) * (back ? 0.49 + 0.1 * v : 0.325 + flare) * fold,
        y + edge,
        Math.cos(angle) * (back ? 0.25 + 0.135 * v : 0.194 + flare * 0.8) * fold - (back ? 0.046 : 0),
      )
      const col = tint
        .clone()
        .lerp(new T.Color(id > 4 ? '#8ee4dc' : '#b2aff5'), v * v * 0.58)
        .multiplyScalar(0.87 + 0.13 * Math.cos(angle * 14))
      colors.push(
        ...(j === layers || (j === layers - 2 && i % 4 === 0) || (i === 0 && id === 4) ? hem : col).toArray(),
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
  rig.add(drape(geo, cloth, back ? 1 : 0.51))
}

export function blockRig(look: Look, lite: boolean, cloth: Fabric) {
  const w = look.wear || {},
    girl = look.model === 'F38',
    suit = Number(w.suit || 0),
    top = w.top || '',
    pants = w.pants || ''
  const color = suits[suit] || tops[top] || (girl ? '#d95673' : '#377998'),
    trousers = bottoms[pants] || dark
  const padded = ['13', '30'].includes(top),
    zip = padded || ['14', '31'].includes(top)
  const short = !suit && (!top || ['08', '37'].includes(top)),
    wide = ['30', '31', '32', '37'].includes(top)
  const root = new T.Group(),
    body = new T.Group(),
    face = anime(look, lite)
  root.add(body)
  body.add(face.group)
  const chest = new Parts(lite)
  const width = wide ? 0.581 : girl ? 0.513 : 0.548
  chest.box(0, 1.275, 0, 0.248, 0.115, 0.22, skin, 0.04)
  chest.box(0, 1.004, 0, width, 0.54, 0.302, color, 0.049)
  if (padded)
    for (let i = 0; i < 4; i++) chest.box(0, 0.817 + i * 0.124, 0, width + 0.047, 0.146, 0.352, color, 0.046)
  chest.box(0, 0.759, 0, width + 0.009, 0.054, 0.309, suit ? dark : color, 0.021)
  chest.box(0, 1.246, 0.014, 0.276, 0.071, 0.305, zip ? dark : ivory, 0.029)
  if (zip) {
    chest.box(0, 0.996, 0.182, 0.027, 0.485, 0.015, dark, 0.005)
    chest.box(0, 1.166, 0.203, 0.038, 0.07, 0.029, gold, 0.008)
    for (const s of [-1, 1]) chest.box(s * 0.15, 0.885, 0.18, 0.02, 0.13, 0.019, ivory, 0.006, -s * 0.6)
  } else if (suit) {
    for (const s of [-1, 1]) {
      chest.box(0.11 * s, 1.1, 0.16, 0.073, 0.332, 0.028, suit < 4 ? ivory : '#98ede8', 0.012, -s * 0.58)
      chest.box(s * 0.118, 0.84, 0.165, 0.049, 0.045, 0.019, gold)
    }
    chest.box(0, 0.806, 0.008, width + 0.047, 0.068, 0.337, dark)
    chest.box(0, 0.81, 0.189, 0.091, 0.074, 0.02, gold)
  } else {
    for (let n = 0; n < 3; n++)
      chest.box(0.119, 1.131, 0.16, 0.019, 0.108, 0.012, ivory, 0.005, (n * Math.PI) / 3)
    chest.box(0, 0.809, 0, width + 0.003, 0.016, 0.303, ivory, 0.004)
  }
  if (suit) {
    mantle(body, cloth, suit, lite, false)
    if (suit <= 2) mantle(body, cloth, suit, lite, true)
    // 沧澜长袍两侧的透明纱带。高画质下对后面的衣料折射。
    if (suit >= 5)
      for (const s of [-1, 1]) {
        const ribbon = new T.PlaneGeometry(0.098, 0.54, 4, 12)
        const attr = ribbon.attributes.position
        const dye = []
        for (let i = 0; i < attr.count; i++) {
          const y = attr.getY(i),
            x = attr.getX(i),
            t = 0.5 - y / 0.54
          attr.setXYZ(i, s * (0.101 + t * 0.13) + x, 0.535 + y, 0.196 + t * 0.087 + 0.017 * Math.cos(29 * x))
          if (Math.abs(x) > 0.046) dye.push(0.93, 0.68, 0.28)
          else dye.push(0.29, 0.84, 0.94)
        }
        ribbon.computeVertexNormals()
        ribbon.setAttribute('color', new T.Float32BufferAttribute(dye, 3))
        body.add(drape(ribbon, cloth, 0.63, !lite))
      }
  }
  if (w.scarf) {
    chest.box(0, 1.254, 0, 0.558, 0.132, 0.439, '#278dab', 0.058)
    chest.box(0, 1.217, 0.001, 0.563, 0.036, 0.449, '#7cdeed')
    for (const s of [-1, 1]) {
      const tail = new Parts(lite)
      const h = s < 0 ? 0.439 : 0.32
      tail.box(0.118 * s, 1.2 - h / 2, 0.205, 0.111, h, 0.047, '#3177b3')
      tail.box(0.118 * s, 1.222 - h, 0.206, 0.115, 0.044, 0.048, '#7edcec')
      for (let i = -2; i <= 2; i++)
        tail.box(0.118 * s + i * 0.02, 1.173 - h, 0.205, 0.01, 0.079, 0.018, '#326fa9')
      const geo = mergeGeometries(tail.pieces)
      tail.pieces.forEach((p) => p.dispose())
      body.add(drape(geo, cloth, 0.44))
    }
  }
  if (w.scarf || suit) body.add(jewel(w.scarf || w.suit!, lite))
  chest.finish(body, cloth, padded ? 0.038 : 0.071)
  const joints = []
  for (const side of [-1, 1]) {
    const arm = new T.Group(),
      leg = new T.Group(),
      hand = new T.Group(),
      shin = new T.Group()
    arm.position.set(side * (width / 2 + 0.117), 1.184, 0)
    leg.position.set(side * 0.132, 0.73, 0)
    shin.position.y = -0.304
    hand.position.y = -0.25
    body.add(arm)
    root.add(leg)
    arm.add(hand)
    leg.add(shin)
    const upper = new Parts(lite),
      lower = new Parts(lite)
    upper.box(0, -0.09, 0, 0.201, 0.346, 0.261, short ? skin : color, 0.047)
    upper.box(0, -0.051, 0, padded ? 0.257 : 0.229, 0.283, 0.283, suit === 1 ? ivory : color, 0.052)
    upper.box(0, -0.153, 0, 0.231, 0.029, 0.283, suit ? gold : ivory, 0.012)
    lower.box(0, -0.111, 0, 0.192, 0.25, 0.24, short ? skin : color, 0.04)
    if (!short) lower.box(0, -0.192, 0, 0.211, 0.062, 0.249, suit ? gold : dark, 0.012)
    lower.box(0, -0.28, 0.011, 0.178, 0.156, 0.198, skin, 0.044)
    lower.box(-side * 0.081, -0.267, 0.066, 0.063, 0.083, 0.092, skin, 0.026)
    upper.finish(arm, cloth, 0.035)
    lower.finish(hand, short ? undefined : cloth, 0.029)
    const thigh = new Parts(lite),
      calf = new Parts(lite)
    const shorts = pants === '12' || pants === '34',
      baggy = ['21', '23', '24', '35'].includes(pants)
    thigh.box(0, -0.141, 0, 0.252, 0.356, 0.28, trousers, 0.034)
    if (shorts) thigh.box(0, -0.266, 0, 0.256, 0.047, 0.288, pants === '34' ? dark : ivory)
    if (pants === '23' || pants === '24') {
      thigh.box(side * 0.12, -0.144, 0.02, 0.046, 0.16, 0.21, dark)
      thigh.box(
        0.057 * side,
        -0.147,
        0.142,
        0.08,
        0.153,
        0.014,
        pants === '23' ? gold : '#90a9b9',
        0.006,
        -0.28,
      )
    }
    calf.box(0, -0.138, 0, baggy ? 0.26 : 0.224, 0.329, baggy ? 0.308 : 0.25, shorts ? skin : trousers, 0.037)
    if (pants !== '10')
      calf.box(0, -0.266, 0, 0.229, 0.052, 0.263, shorts || pants === '21' ? ivory : dark, 0.013)
    if (pants === '21')
      for (let j = 0; j < 3; j++)
        calf.box(0, -0.128, 0.154, 0.018, 0.133, 0.012, '#c5cfdf', 0.006, (j * Math.PI) / 3)
    const shoe = w.shoes === '22' ? '#31559a' : '#f1e8d9'
    calf.box(0, -0.349, 0.041, 0.252, 0.145, 0.354, shoe, 0.042)
    calf.box(0, -0.4, 0.047, 0.26, 0.05, 0.376, '#fffcf3', 0.018)
    for (let i = 0; i < 3; i++)
      calf.box(0, -0.294, 0.146 + i * 0.021, 0.142, 0.023, 0.014, w.shoes === '22' ? ivory : '#939daf', 0.005)
    calf.box(0.121 * side, -0.341, 0.045, 0.012, 0.026, 0.141, w.shoes === '22' ? gold : '#70afaa')
    thigh.finish(leg, cloth, baggy ? 0.047 : 0.022)
    calf.finish(shin)
    joints.push({ side, arm, leg, hand, shin })
  }
  return { root, body, face, joints }
}
