import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Look } from '../../shared/src/protocol.ts'
import type { Fabric } from './fabric.ts'

const gold = '#ecb552',
  pearl = '#fff9eb',
  ink = '#262639',
  rose = '#ea8496'
type V = [number, number, number]
// All local coordinates are in the same frame as the head or the chest. Batch the trim per attachment.
class Trim {
  lite: boolean
  parts: T.BufferGeometry[] = []
  constructor(lite: boolean) {
    this.lite = lite
  }
  add(g: T.BufferGeometry, color: string) {
    const b = g.index ? g.toNonIndexed() : g
    if (g !== b) g.dispose()
    b.deleteAttribute('uv')
    const c = new T.Color(color),
      rgb = new Float32Array(b.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
    b.setAttribute('color', new T.BufferAttribute(rgb, 3))
    this.parts.push(b)
  }
  bead(p: V, size: V, c: string, angle = 0) {
    const g = new T.SphereGeometry(1, this.lite ? 10 : 18, this.lite ? 7 : 12)
    this.add(
      g
        .scale(...size)
        .rotateZ(angle)
        .translate(...p),
      c,
    )
  }
  line(points: V[], w: number, c: string) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    this.add(new T.TubeGeometry(path, points.length * (this.lite ? 2 : 4), w, this.lite ? 5 : 8, false), c)
  }
  star(p: V, size: number, c: string, points = 5) {
    const s = new T.Shape()
    for (let i = 0; i < points * 2; i++) {
      const a = (i * Math.PI) / points,
        w = i % 2 ? size * 0.49 : size
      if (i) s.lineTo(w * Math.sin(a), w * Math.cos(a))
      else s.moveTo(0, size)
    }
    s.closePath()
    this.add(
      new T.ExtrudeGeometry(s, {
        depth: 0.003,
        bevelEnabled: true,
        bevelSize: 0.0015,
        bevelThickness: 0.001,
        bevelSegments: 1,
      }).translate(...p),
      c,
    )
  }
  flush(to: T.Object3D) {
    if (!this.parts.length) return
    const merged = mergeGeometries(this.parts)
    this.parts.forEach((p) => p.dispose())
    this.parts = []
    to.add(
      new T.Mesh(
        merged,
        new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.085 }),
      ),
    )
  }
}
function charm(parent: T.Group, anchor: V, len: number, side: number, lite: boolean, gem: string) {
  const root = new T.Group(),
    trim = new Trim(lite)
  parent.add(root)
  root.position.set(...anchor)
  trim.line(
    [
      [0, 0, 0],
      [0, -len, 0],
    ],
    0.0025,
    gold,
  )
  for (let j = 0; j < 4; j++) trim.bead([0, (-j * len) / 4, 0], [0.005, 0.005, 0.005], j % 2 ? pearl : gold)
  trim.star([0, -len, 0], 0.024, gold, 4)
  trim.bead([0, -len, 0.005], [0.009, 0.013, 0.007], gem)
  trim.flush(root)
  return { root, side }
}

export function accessories(face: T.Group, body: T.Group, look: Look, lite: boolean, cloth: Fabric) {
  const trim = new Trim(lite),
    w = look.wear ?? {},
    girl = look.model === 'F38',
    cat = w.hat === '07',
    white = w.audio === '25'
  const headset = white || w.audio === '27'
  const accent = white ? '#64bed2' : cat ? rose : '#81ceea'
  const hangs: ReturnType<typeof charm>[] = []
  const ext = girl ? 0.284 : 0.27
  let pom: T.Group | undefined
  if (cat || headset) {
    const band: V[] = []
    for (let j = 0; j <= 16; j++) {
      const a = (j * Math.PI) / 16
      band.push([ext * Math.cos(a), 0.04 + 0.302 * Math.sin(a), -0.017])
    }
    trim.line(band, headset ? 0.027 : 0.014, white ? pearl : ink)
    trim.line(
      band.map(([x, y, z]): V => [x, y + 0.007, z + (headset ? 0.024 : 0.011)]),
      0.004,
      cat ? gold : accent,
    )
  }
  for (const s of [-1, 1]) {
    if (cat || white) {
      // 猫耳外圈、绒面内衬和背片分层。
      const base = white ? pearl : ink
      for (const inner of [false, true]) {
        const k = inner ? 0.69 : 1
        const shape = new T.Shape()
        shape.moveTo(-0.104 * k, 0)
        shape.quadraticCurveTo(-0.077 * k, 0.101 * k, 0, 0.184 * k)
        shape.quadraticCurveTo(0.068 * k, 0.113 * k, 0.101 * k, 0)
        shape.quadraticCurveTo(0, -0.034 * k, -0.104 * k, 0)
        const geom = new T.ExtrudeGeometry(shape, {
          depth: inner ? 0.014 : 0.072,
          bevelSegments: lite ? 2 : 4,
          bevelSize: inner ? 0.006 : 0.011,
          bevelThickness: 0.009,
          curveSegments: lite ? 5 : 12,
        })
        trim.add(
          geom
            .rotateZ(-s * 0.49)
            .translate(s * (inner ? 0.172 : 0.164), inner ? 0.268 : 0.249, inner ? 0.055 : -0.018),
          inner ? (white ? '#f3b2b4' : '#9f5978') : base,
        )
      }
      for (let i = -1; i <= 1; i++)
        trim.bead(
          [s * (0.19 + i * 0.018), 0.301, 0.078],
          [0.012, 0.025, 0.008],
          white ? pearl : '#e1a0b3',
          s * 0.39 + i * 0.38,
        )
      trim.star([s * 0.224, 0.239, 0.105], 0.026, gold)
      if (cat) hangs.push(charm(face, [s * 0.254, 0.242, 0.106], 0.069, s, lite, '#ffe9a0'))
    }
    if (headset) {
      const x = (ext + 0.016) * s,
        y = girl ? -0.012 : -0.039
      trim.bead([x, y, 0], [0.065, 0.109, 0.113], white ? '#e3cbbb' : '#141725')
      trim.bead([x + 0.04 * s, y, -0.001], [0.056, 0.094, 0.101], white ? pearl : '#343546')
      const arc: V[] = []
      for (let i = 0; i <= 32; i++)
        arc.push([
          x + 0.078 * s,
          y + 0.073 * Math.sin((i * Math.PI) / 16),
          0.075 * Math.cos((i * Math.PI) / 16),
        ])
      trim.line(arc, 0.006, accent)
      trim.bead([x + 0.09 * s, y, 0], [0.013, 0.054, 0.056], white ? '#ddedf3' : '#161e2f')
      for (let j = -2; j <= 2; j++)
        trim.bead([x + 0.104 * s, y, j * 0.014], [0.004, 0.036 - 0.009 * Math.abs(j), 0.0035], accent)
      trim.line(
        [
          [s * ext, 0.115, 0.032],
          [x + 0.046 * s, 0.082, 0.041],
          [x + 0.058 * s, y + 0.022, 0.077],
        ],
        0.011,
        white ? gold : '#889bb6',
      )
      trim.bead([x + 0.05 * s, y + 0.026, 0.081], [0.014, 0.015, 0.015], gold)
      if (white) hangs.push(charm(face, [x + 0.028 * s, y - 0.075, 0.076], 0.069, s, lite, accent))
    }
    if (w.audio === '26') {
      const x = s * (girl ? 0.271 : 0.249),
        y = -0.119
      trim.bead([x, y, 0.067], [0.027, 0.037, 0.021], pearl)
      trim.bead([x, y, 0.082], [0.019, 0.026, 0.007], '#9bc4d3')
      trim.line(
        [
          [x, y, 0.063],
          [x + 0.012 * s, y - 0.037, 0.056],
          [x + 0.011 * s, y - 0.066, 0.041],
        ],
        0.009,
        pearl,
      )
      trim.star([x, y, 0.092], 0.012, gold, 4)
    }
  }
  if (w.hat === '29') {
    const path: V[] = [
      [-0.02, 0.198, -0.016],
      [-0.018, 0.28, -0.013],
      [0.012, 0.382, -0.01],
      [0.104, 0.447, 0.009],
      [0.211, 0.419, 0.047],
      [0.284, 0.318, 0.083],
    ]
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
    const g = new T.TubeGeometry(curve, 32, 1, 32, false)
    const data = g.attributes.position
    for (let i = 0; i < data.count; i++) {
      const v = Math.floor(i / 33) / 32,
        o = curve.getPointAt(v)
      const a = new T.Vector3()
        .fromBufferAttribute(data, i)
        .sub(o)
        .multiplyScalar(0.267 * (1 - v) ** 1.55 + 0.018)
      data.setXYZ(i, o.x + a.x, o.y + a.y, o.z + a.z)
    }
    g.computeVertexNormals()
    trim.add(g, '#c53146')
    for (let j = 0; j < 36; j++) {
      const a = (j * Math.PI) / 18
      trim.bead(
        [0.282 * Math.sin(a), 0.219 + 0.029 * Math.sin(a), 0.24 * Math.cos(a)],
        [0.053, 0.043, 0.05],
        j % 2 ? pearl : '#fff2d8',
      )
    }
    trim.star([-0.068, 0.325, 0.202], 0.035, gold, 6)
    pom = new T.Group()
    pom.position.set(...path[5])
    face.add(pom)
    const puff = new Trim(lite)
    puff.bead([0, -0.052, 0], [0.06, 0.063, 0.06], pearl)
    for (let i = 0; i < 9; i++)
      puff.bead(
        [0.043 * Math.cos(i * 2), -0.052 + 0.044 * Math.sin(i * 2), 0.018],
        [0.025, 0.025, 0.025],
        '#fff4dc',
      )
    puff.flush(pom)
  }
  trim.flush(face)
  if (w.suit) {
    const blue = Number(w.suit) >= 5,
      ornament = blue ? '#9cf1de' : gold
    for (const s of [-1, 1]) {
      trim.line(
        [
          [s * 0.075, 1.17, 0.08],
          [s * 0.119, 1.141, 0.084],
          [s * 0.147, 1.135, 0.084],
        ],
        0.008,
        ornament,
      )
      trim.line(
        [
          [s * 0.028, 0.847, 0.142],
          [s * 0.083, 0.811, 0.13],
          [s * 0.134, 0.833, 0.091],
        ],
        0.0035,
        ornament,
      )
      for (let j = 0; j < 5; j++)
        trim.bead(
          [s * (0.042 + 0.018 * j), 0.83 - 0.011 * Math.sin(j * 0.76), 0.143 - j * 0.008],
          [0.005, 0.005, 0.006],
          pearl,
        )
      for (let j = 0; j < 3; j++)
        trim.bead(
          [s * 0.033, 0.908 + j * 0.036, 0.112 + (j === 2 ? 0.003 : 0)],
          [0.006, 0.006, 0.006],
          ornament,
        )
    }
    if (!w.scarf) {
      if (blue) {
        trim.line(
          [
            [-0.098, 1.169, 0.09],
            [-0.024, 1.066, 0.129],
            [0.103, 0.949, 0.09],
          ],
          0.012,
          ornament,
        )
        for (let i = 0; i < 3; i++)
          trim.line(
            [
              [0.045, 0.99 - i * 0.04, 0.12],
              [0.07, 1 - i * 0.04, 0.107],
              [0.084, 0.99 - i * 0.04, 0.094],
            ],
            0.004,
            gold,
          )
      } else {
        for (const s of [-1, 1]) {
          trim.bead(
            [s * 0.045, 1.096, 0.13],
            [0.046, 0.028, 0.017],
            w.suit === '04' ? rose : '#7087cc',
            s * 0.29,
          )
          trim.line(
            [
              [s * 0.019, 1.082, 0.136],
              [s * 0.046, 1.031, 0.125],
              [s * 0.052, 1.007, 0.118],
            ],
            0.009,
            ornament,
          )
        }
      }
    }
    hangs.push(charm(body, [0.111, 0.833, 0.117], 0.09, 1, lite, blue ? '#67eee4' : '#a6b8fc'))
  } else if (w.top) {
    const wide = ['30', '31', '32', '37'].includes(w.top),
      pad = ['13', '30'].includes(w.top)
    const z = 0.108 + (wide ? 0.023 : 0) + (pad ? 0.028 : 0)
    if (['13', '14', '30', '31'].includes(w.top)) {
      for (const s of [-1, 1]) {
        trim.line(
          [
            [0.029 * s, 1.185, 0.095],
            [0.051 * s, 1.126, z + 0.013],
            [0.046 * s, 1.052, z + 0.015],
          ],
          0.0045,
          pearl,
        )
        trim.bead([s * 0.046, 1.05, z + 0.015], [0.006, 0.013, 0.006], gold)
      }
      hangs.push(charm(body, [0, 1.124, z + 0.024], 0.051, 1, lite, '#aee3e4'))
    } else {
      trim.line(
        [
          [-0.109, 1.102, z * 0.74],
          [-0.061, 1.09, z + 0.01],
          [-0.025, 1.105, z + 0.015],
        ],
        0.0045,
        pearl,
      )
      trim.star([-0.065, 1.043, z + 0.006], 0.024, pearl)
    }
  }
  trim.flush(body)
  return (time: number, swing: number) => {
    const off = cloth.offsets[5]
    for (const { root, side } of hangs) {
      root.rotation.z = T.MathUtils.clamp(
        off.x * 4.6 + 0.094 * Math.sin(time * 2.7 + side) + swing * 0.15,
        -0.68,
        0.68,
      )
      root.rotation.x = T.MathUtils.clamp(off.y * 2.4 + Math.sin(time * 3) * 0.065, -0.46, 0.15)
    }
    if (pom) pom.rotation.z = off.x * 4.5 + swing * 0.3
  }
}
