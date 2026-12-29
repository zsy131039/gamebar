import * as T from 'three'
import { profile } from './profile-mesh.ts'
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
  const ink = '#392125'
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
      skin.addColorStop(0, '#f7d5cb')
      skin.addColorStop(0.58, '#fff0e9')
      skin.addColorStop(1, '#ffded7')
      c.fillStyle = skin
      c.fillRect(0, 0, 768, 768)
      for (const side of [-1, 1]) {
        c.save()
        c.translate(384 + side * 148, 416)
        c.scale(side * 0.995, girl ? 0.66 : 0.62)
        const pink = c.createRadialGradient(27, 88, 0, 27, 88, 79)
        pink.addColorStop(0, '#ff9c9975')
        pink.addColorStop(1, '#ff949400')
        oval(27, 88, 92, 56, pink)
        stroke(
          girl ? 'M-60 -122 Q-21 -152 55 -119' : 'M-78 -147 Q-10 -174 60 -157',
          '#483434',
          girl ? 10 : 29,
        )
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
                      ? '#ffc568'
                      : '#ffad68'
          const grad = c.createLinearGradient(0, -79, 0, 59)
          grad.addColorStop(0, '#29191e')
          grad.addColorStop(0.46, w.eyes ? '#453356' : '#773a29')
          grad.addColorStop(1, hue)
          oval(-9, -10, 54, 81, ink)
          oval(-9, -10, 50, 75, grad)
          oval(-10, 42, 27, 12, hue)
          for (let index = 0; index < 16; index++) {
            const a = ((index + 0.5) * Math.PI) / 16
            const x = -10 + Math.cos(a) * 40,
              y = -6 + Math.sin(a) * 59
            stroke('M' + x + ' ' + y + ' l' + Math.cos(a) * 4 + ' ' + Math.sin(a) * 9, '#fff0bc88', 2)
          }
          if (w.eyes === '18') {
            c.fillStyle = '#282443'
            c.fill(new Path2D('M-9 -62 L22 -4 L-9 32 L-39 -4Z'))
          } else oval(-10, -13, w.eyes === '19' ? 9 : 20, 40, '#241c40')
          oval(-14 * side - 9, -36, 10, 13, '#ffffff')
          oval(25 * side - 9, 25, 5, 6, '#fffce0')
          oval(-18 * side - 8, 46, 12, 5, '#ffffffbc')
          c.restore()
          stroke('M43 58 Q60 51 70 38', '#a36064', 4)
        }
        stroke(upper, ink, girl ? 15 : 13)
        if (open > 0.33) {
          c.save()
          c.translate(78, 29 - 54 * open)
          c.scale(1, open)
          c.fillStyle = ink
          c.fill(new Path2D('M-36 -56 Q-10 -24 16 -25 Q14 -20 -14 37 Q-10 -13 -36 -56'))
          c.restore()
          stroke('M-65 ' + (y + 13) + ' Q-40 ' + (y - 28) + ' 24 ' + (y - 17), '#ac736d', 2)
          stroke('M-32 65 Q-5 75 28 66', '#bc8275', 2.8)
        }
        if (girl) {
          stroke('M70 ' + (28 - 55 * open) + ' l23 -16', ink, 9)
          stroke('M58 ' + (19 - 69 * open) + ' l16 -20', ink, 6)
        }
        c.restore()
      }
      stroke('M386 481 Q370 498 392 497', '#e2a18d', 5)
      oval(379, 485, 5, 4, '#fffaf4')
      if (w.mouth === '15') {
        const mouth = new Path2D('M345 565 Q384 578 423 565 Q381 648 345 565')
        c.fillStyle = '#953d58'
        c.fill(mouth)
        c.fillStyle = '#fff'
        c.fill(new Path2D('M350 567 L362 583 L370 570 M395 570 L404 583 L418 567'))
        oval(384, 593, 14, 6, '#ff92a2')
      } else
        stroke(w.mouth === '16' ? 'M319 550 Q385 633 449 550' : 'M326 562 Q384 583 442 561', '#703938', 4)
      map.needsUpdate = true
    },
  }
}

export function anime(look: Look, lite: boolean) {
  const girl = look.model === 'F38',
    group = new T.Group(),
    face = expression(look, lite)
  group.position.y = 1.51
  const head = profile(
    [
      [-0.26, 0.001, 0.001, 0.102],
      [-0.253, 0.04, 0.047, 0.101],
      [-0.233, 0.086, 0.105, 0.074],
      [-0.205, 0.135, 0.158, 0.044],
      [-0.175, 0.169, 0.187, 0.022],
      [-0.14, 0.19, 0.212, 0.004],
      [-0.125, 0.196, 0.213, 0.002],
      [-0.111, 0.201, 0.216],
      [-0.097, 0.205, 0.216],
      [-0.077, 0.21, 0.218],
      [-0.04, 0.217, 0.223],
      [0.01, 0.22, 0.228],
      [0.078, 0.214, 0.218],
      [0.15, 0.19, 0.191],
      [0.21, 0.133, 0.142],
      [0.24, 0.06, 0.059],
      [0.25, 0.001],
    ],
    lite ? 40 : 72,
    (p, a) => {
      if (Math.cos(a) > 0) {
        p.z +=
          0.014 * Math.exp(-((p.x / 0.026) ** 2 + ((p.y + 0.125) / 0.017) ** 2)) +
          0.025 * Math.sin(a) ** 2 * Math.cos(a)
      }
    },
  )
  const pos = head.attributes.position
  for (let i = 0; i < pos.count; i++)
    head.attributes.uv.setXY(
      i,
      0.5 + pos.getX(i) / 0.49,
      pos.getZ(i) > 0 ? 0.5 + (pos.getY(i) + 0.059) / 0.52 : 0.98,
    )
  face.paint(1)
  group.add(
    new T.Mesh(
      head,
      new T.MeshStandardMaterial({
        map: face.map,
        emissiveMap: face.map,
        emissive: 0xffffff,
        emissiveIntensity: 0.31,
        roughness: 0.95,
      }),
    ),
  )
  const layers: T.BufferGeometry[] = []
  const dark = girl ? '#302632' : '#191720',
    base = girl ? '#5d4544' : '#2d2933',
    shine = girl ? '#b78884' : '#796a7a'
  const color = new T.Color(base),
    shadow = new T.Color(dark),
    light = new T.Color(shine)
  function layer(g: T.BufferGeometry, shade: (i: number, p: T.Vector3) => T.Color) {
    const p = new T.Vector3(),
      colors = []
    for (let i = 0; i < g.attributes.position.count; i++)
      colors.push(...shade(i, p.fromBufferAttribute(g.attributes.position, i)).toArray())
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    layers.push(g)
  }
  for (const s of [-1, 1]) {
    for (const inner of [false, true]) {
      const skin = new T.Color(inner ? '#e4a49b' : '#ffe6da')
      layer(
        new T.SphereGeometry(1, 12, 9)
          .scale(inner ? 0.027 : 0.052, inner ? 0.034 : 0.059, inner ? 0.011 : 0.033)
          .rotateZ(-s * 0.5)
          .translate(s * 0.218, -0.112, inner ? 0.042 : 0.018),
        () => skin,
      )
    }
  }
  // 耳轮和耳屏
  for (const s of [-1, 1]) {
    const rim = new T.CatmullRomCurve3(
      [
        [0.2, -0.083],
        [0.23, -0.067],
        [0.249, -0.093],
        [0.246, -0.113],
        [0.225, -0.136],
        [0.202, -0.13],
      ].map(([x, y]) => new T.Vector3(x * s, y, 0.042)),
    )
    layer(new T.TubeGeometry(rim, 16, 0.009, 7), () => new T.Color('#ffd8cb'))
    layer(
      new T.SphereGeometry(1, 10, 7).scale(0.016, 0.017, 0.012).translate(0.208 * s, -0.112, 0.053),
      () => new T.Color('#ffe2d7'),
    )
  }
  // 贴合颅骨的发底，后脑和前额分别限定发际线。
  const cap = profile(
    Array.from({ length: 15 }, () => [0, 0]),
    lite ? 44 : 80,
    (p, a, j) => {
      const u = j / 14,
        k = Math.cos(a),
        front = T.MathUtils.smoothstep(k, 0.31, 0.73)
      const end = girl
        ? 2.44 - 0.822 * front
        : 2.42 - 1.38 * front - 0.5 * T.MathUtils.smoothstep(k, -0.6, 0.23) * (1 - front)
      const b = (end + 0.042 * Math.cos(a * 8) + (girl ? 0 : 0.023 * Math.cos(a * 31))) * (1 - u) + 0.001
      p.set(0.252 * Math.sin(b) * Math.sin(a), 0.015 + 0.293 * Math.cos(b), 0.263 * Math.sin(b) * k - 0.024)
    },
  )
  layer(cap, (_, p) => shadow.clone().lerp(color, T.MathUtils.smoothstep(p.y, -0.1, 0.2)))
  // 发束截面沿曲线转动，根部嵌进发底、末端收尖。高光随发束的局部曲率变化。
  function lock(ctrl: V[], width: number, depth: number, tint = 1) {
    const path = new T.CatmullRomCurve3(ctrl.map((p) => new T.Vector3(...p)))
    const steps = lite ? 12 : 26,
      n = lite ? 8 : 16
    const g = new T.TubeGeometry(path, steps, 1, n, false)
    const a = g.attributes.position,
      colors = []
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        center = path.getPointAt(t),
        tan = path.getTangentAt(t)
      const out = new T.Vector3(center.x, center.y * 0.85, center.z)
      const side = out.cross(tan).normalize()
      out.crossVectors(tan, side).normalize()
      const f =
        Math.min(1, 0.004 + Math.sqrt(t) * 2.9) *
        (girl ? 0.62 + 0.4 * Math.sin(Math.PI * t) : 0.49 + 0.52 * Math.sin(Math.PI * t)) *
        Math.min(1, 0.003 + (1 - t) * (girl ? 4.2 : 2.49))
      for (let k = 0; k <= n; k++) {
        const phi = (k / n + 0.25) * 2 * Math.PI,
          c = Math.cos(phi)
        const v = center
          .clone()
          .addScaledVector(side, width * c * f)
          .addScaledVector(out, depth * Math.sin(phi) * f)
        a.setXYZ(j * (n + 1) + k, ...v.toArray())
        const b = color
          .clone()
          .lerp(shadow, 0.53 * c ** 4 + 0.32 * t)
          .multiplyScalar(tint)
        const band = (v.y - (girl ? 0.172 : 0.192) + 0.012 * Math.sin(31 * v.x)) * (girl ? 56 : 46)
        b.lerp(light, (girl ? 0.7 : 0.47) * Math.exp(-band * band) * (1 - c ** 6))
        colors.push(...b.toArray())
      }
    }
    g.computeVertexNormals()
    // 闭合发束截面接缝处的法线，消除逐束出现的亮线。
    const normals = g.attributes.normal
    for (let j = 0; j <= steps; j++) {
      const first = j * (n + 1)
      const blend = new T.Vector3()
        .fromBufferAttribute(normals, first)
        .add(new T.Vector3().fromBufferAttribute(normals, first + n))
        .normalize()
      for (const ix of [first, first + n]) normals.setXYZ(ix, ...blend.toArray())
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    layers.push(g)
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const a = 1.08 + 0.222 * i,
        x = s * Math.sin(a),
        z = Math.cos(a),
        noise = Math.sin(42 * i + s)
      if (girl) {
        lock(
          [
            [0.009 * s, 0.302, 0],
            [0.19 * x, 0.236, 0.19 * z - 0.016],
            [0.241 * x, 0.099, 0.244 * z - 0.014],
            [0.249 * x, -0.106, 0.248 * z - 0.023],
            [0.235 * x - 0.009 * s, -0.199 + 0.021 * noise, 0.235 * z - 0.01],
            [0.205 * x - 0.029 * s, -0.247 + 0.018 * noise, 0.21 * z - 0.007],
          ],
          0.054,
          0.029,
          1 + 0.072 * noise,
        )
      } else {
        const sweep = 0.21 + 0.084 * noise,
          tx = s * Math.sin(a + sweep),
          tz = Math.cos(a + sweep)
        lock(
          [
            [s * 0.026, 0.285, -0.004],
            [0.166 * x, 0.252, 0.164 * z],
            [0.25 * x, 0.166, 0.26 * z],
            [0.273 * tx, 0.096 + noise * 0.047, 0.266 * tz - 0.023],
          ],
          0.057,
          0.026,
          1 + 0.11 * noise,
        )
        if (i % 3 === 1)
          lock(
            [
              [0.12 * x, 0.27, 0.101 * z],
              [0.205 * x, 0.222, 0.198 * z],
              [0.269 * tx, 0.168 + noise * 0.052, 0.272 * tz - 0.02],
            ],
            0.049,
            0.022,
          )
      }
    }
    if (girl) {
      lock(
        [
          [0.017 * s, 0.306, 0.019],
          [0.173 * s, 0.218, 0.137],
          [0.22 * s, 0.021, 0.141],
          [0.207 * s, -0.104, 0.143],
          [0.159 * s, -0.196, 0.142],
        ],
        0.062,
        0.028,
      )
      lock(
        [
          [0.1 * s, 0.278, 0.056],
          [0.219 * s, 0.17, 0.115],
          [0.237 * s, -0.025, 0.15],
          [0.154 * s, -0.148, 0.185],
        ],
        0.037,
        0.02,
      )
    } else {
      lock(
        [
          [0.168 * s, 0.19, 0.114],
          [0.212 * s, 0.082, 0.114],
          [0.221 * s, -0.008, 0.091],
          [0.192 * s, -0.111, 0.086],
        ],
        0.055,
        0.02,
        0.76,
      )
      for (let i = 0; i < 3; i++) {
        const d = 0.032 * i
        lock(
          [
            [-0.021 * s, 0.148 + d, 0.232 - d],
            [0.064 * s, 0.211 + d, 0.236 - d],
            [0.153 * s, 0.183 + d, 0.185 - d],
            [s * (0.171 + d * 1.52), 0.071 + 0.032 * i + 0.019 * s, 0.166 - d],
          ],
          0.042,
          0.023,
          1 + i * 0.04,
        )
      }
      for (let j = 0; j < 3; j++) {
        const z = 0.132 - 0.101 * j
        lock(
          [
            [0, 0.187, z],
            [0.078 * s, 0.278, z - 0.006],
            [s * (0.093 + 0.037 * j), 0.324 + 0.021 * Math.sin(j * 4 + s), z - 0.044],
          ],
          0.056,
          0.026,
        )
      }
    }
  }
  if (girl) {
    lock(
      [
        [-0.01, 0.293, 0.004],
        [0.034, 0.3, 0.067],
        [0.087, 0.25, 0.156],
        [0.132, 0.172, 0.207],
      ],
      0.043,
      0.018,
    )
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.052,
        k = (i / 3) ** 2
      lock(
        [
          [0.016, 0.298, 0.019],
          [x * 0.63 + 0.017, 0.235, 0.181 - 0.04 * k],
          [x + 0.016, 0.107, 0.25 - 0.057 * k],
          [x + 0.004, 0.014, 0.245 - 0.062 * k],
          [x - 0.019, -0.026 - 0.012 * Math.cos(i * 3) + 0.025 * k, 0.238 - 0.058 * k],
        ],
        0.052,
        0.023,
        1 + 0.12 * Math.sin(i * 7),
      )
    }
  } else {
    lock(
      [
        [0.017, 0.139, 0.22],
        [-0.025, 0.208, 0.233],
        [-0.107, 0.214, 0.215],
        [-0.188, 0.144, 0.19],
      ],
      0.047,
      0.023,
      1.2,
    )
    for (const s of [-1, 1]) {
      lock(
        [
          [s * 0.102, 0.222, 0.074],
          [s * 0.237, 0.17, 0.124],
          [s * 0.297, 0.142, 0.061],
        ],
        0.059,
        0.029,
      )
      lock(
        [
          [s * 0.113, 0.23, 0.092],
          [s * 0.216, 0.182, 0.175],
          [s * 0.285, 0.077, 0.099],
        ],
        0.043,
        0.022,
      )
      lock(
        [
          [s * 0.118, 0.206, 0.126],
          [s * 0.199, 0.206, 0.142],
          [s * 0.262, 0.232, 0.086],
        ],
        0.034,
        0.015,
      )
    }
    lock(
      [
        [-0.069, 0.225, 0.152],
        [-0.028, 0.279, 0.149],
        [0.043, 0.315, 0.097],
        [0.102, 0.33, 0.029],
      ],
      0.061,
      0.024,
    )
    for (let i = 0; i < 6; i++) {
      const x = i * 0.054 - 0.145
      lock(
        [
          [x - 0.065, 0.22, 0.11],
          [x - 0.034, 0.278, 0.09],
          [x + 0.013, 0.297 + 0.026 * Math.cos(i * 5), 0.043],
          [x + 0.039, 0.307 + 0.023 * Math.sin(i * 9), -0.043],
        ],
        0.034,
        0.018,
      )
    }
    lock(
      [
        [0.012, 0.153, 0.225],
        [-0.046, 0.243, 0.2],
        [-0.114, 0.302, 0.171],
      ],
      0.046,
      0.019,
    )
  }
  // 额发和鬓角边缘的细束，打散主发片的整齐轮廓。
  for (const sign of [-1, 1]) {
    if (girl) {
      lock(
        [
          [0.17 * sign, 0.194, 0.151],
          [0.228 * sign, 0.062, 0.163],
          [0.207 * sign, -0.099, 0.173],
          [0.136 * sign, -0.17, 0.171],
        ],
        0.016,
        0.01,
        0.9,
      )
      lock(
        [
          [0.065 * sign, 0.238, 0.173],
          [0.126 * sign, 0.151, 0.218],
          [0.14 * sign, 0.022, 0.203],
          [0.124 * sign, -0.04, 0.21],
        ],
        0.017,
        0.009,
        0.88,
      )
      lock(
        [
          [0, 0.3, 0.028],
          [0.044 * sign, 0.196, 0.223],
          [0.054 * sign, 0.078, 0.257],
          [0.043 * sign, -0.022, 0.245],
        ],
        0.022,
        0.008,
        1.22,
      )
    } else {
      lock(
        [
          [-0.014 * sign, 0.154, 0.212],
          [0.075 * sign, 0.231, 0.256],
          [0.141 * sign, 0.2, 0.224],
          [0.201 * sign, 0.134, 0.18],
        ],
        0.031,
        0.013,
        1.58,
      )
      lock(
        [
          [0.023 * sign, 0.144, 0.22],
          [0.081 * sign, 0.174, 0.233],
          [0.13 * sign, 0.154, 0.206],
          [0.149 * sign, 0.087, 0.18],
        ],
        0.024,
        0.012,
        0.9,
      )
      lock(
        [
          [0.036 * sign, 0.18, 0.196],
          [0.081 * sign, 0.269, 0.171],
          [0.14 * sign, 0.287, 0.121],
          [0.162 * sign, 0.329, 0.074],
        ],
        0.028,
        0.018,
      )
      lock(
        [
          [0.119 * sign, 0.222, 0.182],
          [0.189 * sign, 0.252, 0.105],
          [0.254 * sign, 0.246, 0.03],
        ],
        0.031,
        0.014,
      )
      lock(
        [
          [0.135 * sign, 0.164, 0.175],
          [0.24 * sign, 0.16, 0.148],
          [0.292 * sign, 0.175, 0.082],
        ],
        0.027,
        0.018,
      )
      lock(
        [
          [0.194 * sign, 0.089, 0.127],
          [0.24 * sign, 0.134, 0.135],
          [0.282 * sign, 0.071, 0.096],
        ],
        0.025,
        0.013,
      )
    }
  }
  const mesh = mergeGeometries(layers)
  layers.forEach((g) => g.dispose())
  group.add(
    new T.Mesh(mesh, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.87, side: T.DoubleSide })),
  )
  return { group, paint: face.paint }
}
