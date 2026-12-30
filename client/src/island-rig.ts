import { runner } from './runner.ts'
import { brocade } from './brocade.ts'
import { accessories } from './finery.ts'
import { pleats } from './pleats.ts'
import { blouse } from './blouse.ts'
import { trousers as makePants, isShorts } from './trousers.ts'
import { flexible } from './tailor.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Fabric, drape, jewel } from './fabric.ts'
import { profile, type Ring } from './profile-mesh.ts'
import { anime } from './anime.ts'
import type { Miniature } from './miniature.ts'
import type { Look } from '../../shared/src/protocol.ts'

const skin = '#ffebdf'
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
    tex = [],
    indices = []
  const tint = new T.Color('#ffffff')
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
        ? 1.202 - v * (id === 1 ? 0.52 : 0.82) - 0.045 * Math.sin(angle) ** 2 * (1 - v) ** 4
        : 0.849 - v * (id < 3 ? 0.54 : id < 5 ? 0.625 : 0.577)
      const edge = id <= 2 ? 0.038 * Math.cos(angle * 10) * v ** 5 : 0
      verts.push(
        Math.sin(angle) *
          (back
            ? 0.09 + 0.061 * T.MathUtils.smoothstep(v, 0, 0.16) + 0.188 * v
            : 0.165 + flare * 0.76 + 0.042 * Math.sin(v * Math.PI)) *
          fold,
        y + edge,
        Math.cos(angle) *
          (back
            ? 0.056 + 0.052 * T.MathUtils.smoothstep(v, 0, 0.16) + 0.206 * v
            : 0.131 + flare * 0.84 + 0.042 * Math.sin(v * Math.PI)) *
          fold -
          (back ? 0.003 + 0.047 * T.MathUtils.smoothstep(v, 0, 0.16) : 0),
      )
      const lit = 0.94 + 0.06 * Math.cos(angle * (id === 3 ? 18 : 14))
      const col = tint.clone().multiplyScalar(lit)
      colors.push(...col.toArray())
      tex.push(u, v)
      if (i && j) {
        const a = j * (sectors + 1) + i
        indices.push(a - 1, a - sectors - 2, a, a, a - sectors - 2, a - sectors - 1)
      }
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  rig.add(
    new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.69,
        map: brocade(id, back, lite, suits[id]),
        side: T.DoubleSide,
      }),
    ),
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
  const padded = ['13', '30'].includes(top)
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
        ...(basic
          ? ([
              [0.822, 0.128, 0.085],
              [0.919, waist, 0.076],
              [1.035, 0.121, 0.085],
              [1.117, 0.135, 0.085],
              [1.17, 0.127, 0.066],
              [1.19, 0.096, 0.058],
            ] as Ring[])
          : [[1.185, 0.052, 0.05] as Ring]),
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
  }
  if (suit) {
    panels.push(mantle(body, cloth, suit, lite, false))
    if (suit <= 2) panels.push(mantle(body, cloth, suit, lite, true))
    // 沧澜长袍两侧的透明纱带。高画质下对后面的衣料折射。
    if (suit >= 5)
      for (const s of [-1, 1]) {
        const ribbon = new T.PlaneGeometry(0.062, 0.54, 4, 24)
        const attr = ribbon.attributes.position
        const dye = []
        for (let i = 0; i < attr.count; i++) {
          const y = attr.getY(i),
            x = attr.getX(i),
            t = 0.5 - y / 0.54,
            px = s * (0.069 + t * 0.071) + x
          attr.setXYZ(
            i,
            px,
            0.535 + y,
            T.MathUtils.lerp(
              0.143 * Math.sqrt(1 - (px / 0.19) ** 2),
              0.15 + t * 0.124 + 0.039 * Math.sin(t * Math.PI) + 0.014 * Math.cos(29 * x),
              T.MathUtils.smoothstep(t, 0, 0.18),
            ),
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
      const edge = 0.151 + extra * 0.82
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
          T.MathUtils.lerp(
            0.135 * Math.sqrt(1 - (a / 0.15) ** 2),
            edge + 0.014 * Math.sin(t * 5) + 0.006 * Math.cos(x * 154) + t * 0.034,
            T.MathUtils.smoothstep(t, 0, 0.18),
          ),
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
    brooch.position.z = w.scarf ? 0.155 : suit >= 5 ? 0.128 : 0.146
    body.add(brooch)
  }
  if (chest.pieces.length) chest.finish(body, cloth, padded ? 0.03 : 0.021)
  const deform: (() => void)[] = []
  const shorts = isShorts(pants)
  let shoeMesh: T.Mesh | undefined
  const joints: { side: number; arm: T.Group; leg: T.Group; hand: T.Group; shin: T.Group }[] = []
  for (const side of [-1, 1]) {
    const arm = new T.Group(),
      leg = new T.Group(),
      hand = new T.Group(),
      shin = new T.Group()
    arm.rotation.z = side * 0.303
    arm.position.set(side * ((girl ? 0.132 : 0.144) + (basic ? 0 : 0.014) + extra * 0.77), 1.126, 0)
    leg.position.set(side * 0.084, 0.75, 0)
    leg.rotation.z = side * 0.115
    shin.position.y = -0.302
    hand.position.y = -0.198
    body.add(arm)
    root.add(leg)
    arm.add(hand)
    leg.add(shin)
    const lower = new Parts(lite)
    if (!fitted?.upper) {
      if (short) {
        const r = girl ? 0.046 : 0.052
        deform.push(
          flexible(
            arm,
            hand,
            [
              [-0.48, 0.017, 0.026],
              [-0.462, 0.031, 0.041],
              [-0.437, 0.033, 0.042],
              [-0.411, 0.028, 0.029],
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
              ...(basic
                ? ([
                    [-0.044, r * 1.02],
                    [-0.014, r * 1.07],
                    [0.008, r * 1.08],
                    [0.028, r * 0.99],
                    [0.042, r * 0.81],
                    [0.054, r * 0.55],
                    [0.06, 0.003],
                  ] as Ring[])
                : ([[-0.071, r * 0.89]] as Ring[])),
            ],
            lite,
          ),
        )
      }
      if (!short)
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
      lower.finish(hand)
    }
    joints.push({ side, arm, leg, hand, shin })
    if (fitted?.lower) continue
    const calf = new Parts(lite)
    if (shorts) {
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
    }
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
    if (shorts)
      for (const y of [-0.217, -0.206])
        calf.form(
          [
            [y, 0.0605],
            [y + 0.004, 0.0605],
          ],
          suit ? suits[suit] : pants === '34' ? '#416380' : '#d7dce9',
        )
    const ankle = new T.Group()
    ankle.position.y = -0.444
    ankle.rotation.z = -side * 0.115
    ankle.rotation.y = side * 0.27
    shin.add(ankle)
    if (shoeMesh) ankle.add(shoeMesh.clone())
    else shoeMesh = runner(ankle, w.shoes === '22', lite)
    if (calf.pieces.length) calf.finish(shin)
  }
  if (!basic) deform.push(blouse(body, joints, top, suit, color, girl, lite, extra))
  if (!fitted?.lower) deform.push(makePants(root, joints, pants, suit ? suits[suit] : trousers, lite))
  function pose(time: number, swing: number, pace: number) {
    fitted?.pose(time, swing, pace)
    ornaments(time, swing)
    for (const panel of panels) panel(time, swing)
    for (const { side, arm, leg, hand, shin } of joints) {
      arm.rotation.set(
        -side * swing * 0.34,
        0,
        side *
          ((suit && suit <= 3 ? 0.377 : 0.303) -
            pace * (suit ? 0.035 : 0.108) +
            0.019 * Math.sin(time * 2.4)),
      )
      leg.rotation.x = side * swing * 0.38
      hand.rotation.x = -0.093 - 0.11 * pace
      shin.rotation.x = Math.max(0, -side * swing) * 0.43
    }
    for (const step of deform) step()
  }
  return { root, body, face, pose }
}
