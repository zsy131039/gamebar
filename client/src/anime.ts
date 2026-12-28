import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Look } from '../../shared/src/protocol.ts'

type V = [number, number, number]
// 在曲面上绘制眼睑、虹膜和高光。睑裂逐帧变化，瞳孔保持原尺寸。
function expression(look: Look, lite: boolean) {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = lite ? 384 : 768
  const c = sheet.getContext('2d')!
  c.scale(sheet.width / 768, sheet.height / 768)
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  const girl = look.model === 'F38',
    w = look.wear || {}
  const ink = '#392339'
  const oval = (x: number, y: number, a: number, b: number, color: string | CanvasGradient) => {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, a, b, 0, 0, Math.PI * 2)
    c.fill()
  }
  const stroke = (d: string, col: string, width: number) => {
    c.lineCap = 'round'
    c.strokeStyle = col
    c.lineWidth = width
    c.stroke(new Path2D(d))
  }
  let prev = -1
  return {
    map,
    paint(amount: number) {
      const step = Math.round(amount * 9)
      if (step === prev) return
      prev = step
      const open = step / 9
      const skin = c.createLinearGradient(0, 280, 0, 760)
      skin.addColorStop(0, '#ffd5b9')
      skin.addColorStop(0.58, '#fff1de')
      skin.addColorStop(1, '#ffd3ba')
      c.fillStyle = skin
      c.fillRect(0, 0, 768, 768)
      for (const side of [-1, 1]) {
        c.save()
        c.translate(384 + side * 149, 425)
        c.scale(side * 0.86, girl ? 0.84 : 0.75)
        const pink = c.createRadialGradient(27, 88, 0, 27, 88, 79)
        pink.addColorStop(0, '#ff909594')
        pink.addColorStop(1, '#ff949400')
        oval(27, 88, 92, 56, pink)
        for (let j = 0; j < 3; j++) stroke('M' + (12 + j * 14) + ' 80 l-7 13', '#ed8b80', 3)
        stroke(girl ? 'M-60 -124 Q-8 -159 52 -139' : 'M-60 -114 Q15 -148 58 -132', '#634058', 10)
        const y = 47 - 135 * open
        const upper = 'M-79 29 Q-63 ' + (y - 26) + ' 10 ' + y + ' Q69 ' + y + ' 78 ' + (29 - 54 * open)
        if (open > 0.02) {
          c.save()
          const edge = new Path2D(upper + ' Q74 72 -4 68 Q-58 68 -79 29Z')
          c.clip(edge)
          c.fillStyle = '#fffafa'
          c.fillRect(-95, -110, 190, 205)
          const hue =
            w.eyes === '17'
              ? '#ffa349'
              : w.eyes === '18'
                ? '#a2b9d6'
                : w.eyes === '19'
                  ? '#ffd32b'
                  : w.eyes === '20'
                    ? side > 0
                      ? '#fc5784'
                      : '#35bdec'
                    : girl
                      ? '#31d7cd'
                      : '#56aeff'
          const grad = c.createLinearGradient(0, -79, 0, 59)
          grad.addColorStop(0, '#271f45')
          grad.addColorStop(0.46, girl ? '#384472' : '#233068')
          grad.addColorStop(1, hue)
          oval(-9, -10, 65, 83, ink)
          oval(-9, -10, 59, 77, grad)
          oval(-10, 36, 37, 20, hue)
          if (w.eyes === '18') {
            c.fillStyle = '#282443'
            c.fill(new Path2D('M-9 -62 L22 -4 L-9 32 L-39 -4Z'))
          } else oval(-10, -13, w.eyes === '19' ? 9 : 30, 46, '#241c40')
          oval(-34 * side - 9, -44, 19, 21, '#ffffff')
          oval(27 * side - 9, 25, 9, 10, '#fffce0')
          oval(-18 * side - 8, 46, 12, 5, '#ffffffbc')
          c.restore()
          stroke('M43 58 Q60 51 70 38', '#a36064', 4)
        }
        stroke(upper, ink, girl ? 14 : 12)
        if (girl) {
          stroke('M70 ' + (28 - 55 * open) + ' l23 -16', ink, 9)
          stroke('M58 ' + (19 - 69 * open) + ' l16 -20', ink, 6)
        }
        c.restore()
      }
      stroke('M386 481 Q370 498 392 497', '#e2a18d', 5)
      oval(379, 485, 5, 4, '#fffaf4')
      for (const side of [-1, 1])
        for (const [x, y] of [
          [129, 504],
          [151, 519],
          [184, 511],
        ])
          oval(384 + side * x, y, 3, 2.6, '#d18d76')
      if (w.mouth === '15') {
        const mouth = new Path2D('M345 565 Q384 578 423 565 Q381 648 345 565')
        c.fillStyle = '#953d58'
        c.fill(mouth)
        c.fillStyle = '#fff'
        c.fill(new Path2D('M350 567 L362 583 L370 570 M395 570 L404 583 L418 567'))
        oval(384, 593, 14, 6, '#ff92a2')
      } else
        stroke(w.mouth === '16' ? 'M319 550 Q385 633 449 550' : 'M337 559 Q389 589 434 553', '#a65054', 6)
      map.needsUpdate = true
    },
  }
}

export function anime(look: Look, lite: boolean) {
  const girl = look.model === 'F38',
    group = new T.Group(),
    face = expression(look, lite)
  group.position.y = 1.53
  group.scale.set(0.775, 0.774, 0.755)
  const sphere = new RoundedBoxGeometry(0.67, 0.62, 0.58, lite ? 4 : 8, 0.162)
  const pos = sphere.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      x = pos.getX(i)
    pos.setXYZ(i, x * (1 - 0.025 * Math.max(-y, 0)), y, pos.getZ(i))
    sphere.attributes.uv.setXY(i, 0.5 + x / 0.67, 0.5 + y / 0.62)
  }
  face.paint(1)
  group.add(new T.Mesh(sphere, new T.MeshStandardMaterial({ map: face.map, roughness: 0.78 })))
  const layers: T.BufferGeometry[] = []
  const dark = girl ? '#3c2546' : '#182348',
    hair = girl ? '#84435a' : '#384a7d',
    shine = girl ? '#ce7781' : '#759bd0'
  function tint(geo: T.BufferGeometry, col: string) {
    const colors = [],
      c = new T.Color(col)
    for (let j = 0; j < geo.attributes.position.count; j++) colors.push(c.r, c.g, c.b)
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    layers.push(geo)
  }
  function bead(p: V, r: V, col: string, twist = 0) {
    tint(
      new T.SphereGeometry(1, lite ? 10 : 16, lite ? 7 : 12)
        .scale(...r)
        .rotateZ(twist)
        .translate(...p),
      col,
    )
  }
  function lock(points: V[], width: number, depth: number, base = hair) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const geo = new T.TubeGeometry(path, lite ? 10 : 20, 1, lite ? 6 : 10, false)
    const a = geo.attributes.position,
      uv = geo.attributes.uv,
      colors = []
    for (let i = 0; i < a.count; i++) {
      const t = uv.getX(i),
        angle = uv.getY(i) * Math.PI * 2,
        center = path.getPointAt(t)
      const tan = path.getTangentAt(t)
      const normal = new T.Vector3(center.x * 0.54, center.y * 0.5, center.z).normalize()
      const side = normal.cross(tan).normalize()
      const out = tan.clone().cross(side).normalize()
      const f = (0.27 + 0.8 * Math.sin(Math.PI * (0.15 + t * 0.8))) * Math.min(1, (1 - t) * 5 + 0.02)
      center
        .addScaledVector(side, Math.cos(angle) * width * f)
        .addScaledVector(out, Math.sin(angle) * depth * f)
      a.setXYZ(i, center.x, center.y, center.z)
      const tone = new T.Color(base).lerp(new T.Color(dark), 0.44 * Math.pow(Math.cos(angle), 4) + 0.22 * t)
      tone.lerp(
        new T.Color(shine),
        0.64 * Math.exp(-Math.pow((center.y - 0.194 + Math.cos(angle) * 0.011) * 53, 2)) + 0.13 * (1 - t),
      )
      colors.push(tone.r, tone.g, tone.b)
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    layers.push(geo)
  }
  // 发冠与侧发沿头部弧面铺排。
  tint(new RoundedBoxGeometry(0.716, 0.589, 0.421, lite ? 3 : 6, 0.153).translate(0, 0.026, -0.172), dark)
  bead([0, 0.085, -0.067], [0.379, 0.308, 0.344], dark)
  bead([0, 0.189, -0.012], [0.359, 0.209, 0.337], hair)
  for (let s of [-1, 1]) {
    bead([s * 0.32, -0.066, 0], [0.047, 0.061, 0.036], '#ffc5ae')
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * 1.94 - 0.33,
        x = s * Math.cos(a),
        z = -Math.sin(a)
      const tip = girl ? -0.35 - 0.055 * Math.sin(i * 8) : -0.208 - 0.088 * Math.sin(i * 12)
      lock(
        [
          [0.02 * s, 0.37, -0.01],
          [x * 0.277, 0.272, z * 0.263],
          [x * 0.35, 0.063, z * 0.352],
          [x * 0.353, -0.093, z * 0.341],
          [x * (girl ? 0.38 : 0.322), tip, z * 0.32],
        ],
        0.079,
        0.054,
        i % 3 === 0 ? dark : hair,
      )
    }
    if (girl && !look.wear?.audio) {
      bead([s * 0.342, -0.02, -0.124], [0.088, 0.099, 0.09], '#d55069')
      for (let i = 0; i < 4; i++) {
        const k = i * 0.031
        lock(
          [
            [s * 0.35, -0.02, -0.14],
            [s * (0.454 - k), -0.117, -0.164 + k],
            [s * (0.477 - k), -0.31, -0.179 + k],
            [s * (0.402 - k), -0.49 + k, -0.134 + k],
            [s * (0.45 - k), -0.538 + k, -0.064],
          ],
          0.082,
          0.06,
        )
      }
    }
  }
  for (let i = -4; i <= 4; i++) {
    const k = i / 4,
      x = k * 0.305
    const tip = girl
      ? 0.099 + 0.042 * Math.abs(k) + 0.04 * Math.cos(i * 2.7)
      : 0.11 + 0.055 * Math.abs(k) + 0.064 * Math.sin(i * 7.7)
    const z = Math.sqrt(1 - k * k * 0.47)
    lock(
      [
        [x * 0.12, 0.377, 0.035],
        [x * 0.59, 0.306, 0.255 * z],
        [x * 0.95, 0.207, 0.365 * z],
        [x + (girl ? -0.027 : 0.053), tip, 0.365 * z],
      ],
      0.082,
      0.046,
    )
  }
  if (!look.wear?.hat && !look.wear?.audio) {
    lock(
      [
        [0, 0.37, 0],
        [0.018, 0.444, 0.045],
        [0.098, 0.452, 0.047],
        [0.139, 0.411, 0.042],
      ],
      0.024,
      0.018,
    )
  }
  // 珐琅星形发夹
  for (let n = 0; n < (girl ? 2 : 0); n++) {
    const x = (girl ? 1 : -1) * (0.266 + n * 0.051),
      y = 0.12 + n * 0.055,
      z = 0.278 - n * 0.022
    for (let j = 0; j < 5; j++) {
      const a = (j * 2 * Math.PI) / 5
      bead(
        [x - Math.sin(a) * 0.022, y + Math.cos(a) * 0.022, z],
        [0.012, 0.024, 0.009],
        n ? '#fff5c3' : '#ffc452',
        a,
      )
    }
    bead([x, y, z + 0.006], [0.014, 0.014, 0.012], '#fff7ba')
  }
  const merged = mergeGeometries(layers.map((g) => (g.index ? g.toNonIndexed() : g)))
  layers.forEach((g) => g.dispose())
  group.add(
    new T.Mesh(
      merged,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.67 }),
    ),
  )
  return { group, paint: face.paint }
}
