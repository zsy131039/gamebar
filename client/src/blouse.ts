import * as T from 'three'
import { embroidery } from './embroidery.ts'
import { Weave } from './weave.ts'
type Arm = { arm: T.Group; hand: T.Group; side: number }
const smooth = T.MathUtils.smoothstep

// 前后身片共享侧线。在袖窿处展开两片边缘，直接作为袖山的第一圈。
export function blouse(
  body: T.Group,
  arms: Arm[],
  top: string,
  suit: number,
  color: string,
  girl: boolean,
  lite: boolean,
  extra: number,
) {
  const coat = top === '13' || top === '30',
    short = top === '08' || top === '37'
  const g = new Weave(),
    n = lite ? 10 : 18,
    m = lite ? 16 : 30,
    edges: number[] = []
  const rim: number[][] = arms.map(() => [])
  const r = 0.158 + extra
  const h = suit ? 0.82 : 0.788
  const torso = [
    [h, r + 0.006, 0.127 + extra],
    [h + 0.005, r + 0.012, 0.132 + extra],
    [h + 0.024, r + 0.012, 0.132 + extra],
    [h + 0.033, r + 0.01, 0.13 + extra],
    [0.862, r + 0.005, 0.127 + extra],
    [0.89, r - 0.005, 0.12 + extra],
    [0.923, r - 0.016, 0.112 + extra],
    [0.951, r - 0.02, 0.11 + extra],
    [0.99, r - 0.014, 0.112 + extra],
    [1.012, r - 0.01, 0.117 + extra],
  ]
  if (coat) {
    torso.splice(4)
    for (let j = 0; j < 20; j++) {
      const t = j / 20
      torso.push([
        0.827 + 0.205 * t,
        r - 0.004 - 0.009 * Math.sin(t * Math.PI),
        0.117 + extra - 0.007 * Math.sin(t * Math.PI),
      ])
    }
  }
  const shoulder = torso.length
  for (let i = 0; i <= n; i++) {
    const q = (Math.PI * i) / n,
      t = 0.5 - 0.5 * Math.cos(q),
      round = Math.sin(q)
    torso.push([
      1.032 + t * 0.156,
      r - 0.006 + 0.01 * round ** 2 - (0.048 + extra) * t * t,
      0.118 + extra - 0.043 * t - extra * t * t + 0.011 * round ** 2,
      round * 0.72,
    ])
  }
  torso.push([1.198, 0.089, 0.072], [1.207, 0.066, 0.059], [1.214, 0.063, 0.057], [1.218, 0.049, 0.047])
  const chestY = (y: number) => 4 + ((1.218 - y) * 494) / (1.218 - h)
  for (const front of [1, -1]) {
    let prev: number[] = []
    for (const [j, [y, rx, rz, cut = 0]] of torso.entries()) {
      const row = []
      for (let i = 0; i <= m; i++) {
        const a = (i / m - 0.5) * (Math.PI - 2 * cut)
        const shading =
          Math.sin(a * 10 + 29 * y) * 0.0027 * (1 - smooth(y, 0.83, 1.035)) * smooth(y, h + 0.025, h + 0.057)
        const quilt = coat
          ? 0.0065 *
            Math.cos(((chestY(y) - 78) * Math.PI) / 38) *
            smooth(y, 0.818, 0.84) *
            (1 - smooth(y, 1.097, 1.16))
          : 0
        const x = (rx + shading + quilt * 0.62) * Math.sin(a),
          z = front * (rz + shading + quilt) * Math.cos(a)
        const u = (a * 512) / Math.PI
        const k = g.add(
          x,
          y + 0.025 * Math.sin(a) ** 8 * Math.exp(-(((y - 1.032) / 0.052) ** 2)),
          z,
          front > 0 ? 512 + u : i > m / 2 ? 1024 - u : -u,
          chestY(y),
        )
        if (front < 0 && i === m / 2) {
          const copy = g.add(x, y, z, 1024, chestY(y))
          edges.push(k, copy)
          row.push(k, copy)
        } else row.push(k)
        if (i === 0 || i === m) {
          if (j >= shoulder && j <= shoulder + n) {
            const ix = front > 0 ? j - shoulder : 2 * n - (j - shoulder)
            rim[i === 0 ? 0 : 1][ix] = k
          }
          edges.push(k)
        }
      }
      if (prev.length) {
        if (front > 0) g.row(prev, row)
        else {
          const mid = m / 2 + 1
          g.row(prev.slice(0, mid), row.slice(0, mid), true)
          g.row(prev.slice(mid), row.slice(mid), true)
        }
      }
      prev = row
    }
  }
  const animators = arms.map(({ arm, hand, side }, slot) => {
    const shape = rim[slot]
    const cap = lite ? 5 : 9
    const size = (girl ? 0.046 : 0.052) + 0.017 + extra * 0.41
    const flow: {
      idx: number
      x: number
      y: number
      z: number
      w: number
      sx: number
      sy: number
      sz: number
      f: number
    }[] = []
    const sleeve = short
      ? [-0.076, -0.093, -0.106, -0.109, -0.113, -0.117, -0.121]
      : [
          -0.076, -0.099, -0.123, -0.147, -0.165, -0.178, -0.192, -0.204, -0.216, -0.231, -0.247, -0.264,
          -0.285, -0.308, -0.33, -0.35, -0.365, -0.37, -0.374, -0.389, -0.406, -0.412,
        ]
    let prev: number[] = []
    for (let j = 0; j <= cap + sleeve.length; j++) {
      const row = []
      const fold = j === cap + sleeve.length
      const t = Math.min(1, j / cap),
        y = fold ? sleeve[sleeve.length - 1] + 0.003 : sleeve[Math.max(0, j - cap)]
      const v = fold
        ? 1018
        : j < cap
          ? 519 + t * 75
          : 594 + (420 * (-y - 0.076)) / (-sleeve[sleeve.length - 1] - 0.076)
      const factor = short
        ? 1.04 + smooth(-y, 0.105, 0.111) * 0.048 - smooth(-y, 0.116, 0.121) * 0.12
        : 1 -
          0.136 * smooth(-y, 0.08, 0.193) +
          0.11 * smooth(-y, 0.196, 0.275) -
          0.212 * smooth(-y, 0.288, 0.37) -
          0.049 * smooth(-y, 0.366, 0.377) -
          0.08 * smooth(-y, 0.404, 0.412)
      const r = fold
        ? short
          ? 0.039
          : 0.022
        : size * factor +
          (coat ? 0.0055 * Math.cos(((v - 628) * Math.PI) / 39) * (1 - smooth(-y, 0.346, 0.375)) : 0)
      for (let i = 0; i <= 2 * n; i++) {
        const a = (i * Math.PI) / n - Math.PI / 2,
          outer = 0.5 + 0.5 * Math.sin(a)
        const point = shape[i] * 3
        const sx = g.xyz[point],
          sy = g.xyz[point + 1],
          sz = g.xyz[point + 2]
        const x = r * side * Math.sin(a),
          z = r * 1.08 * Math.cos(a)
        const idx = g.add(sx, sy, sz, (1024 * i) / (n * 2), v)
        if (!j) edges.push(idx)
        row.push(idx)
        // 贝塞尔连接肩峰与大臂，衣片根部固定，末端跟随手臂旋转。
        const w = 1 - t,
          blend = t * t * (3 - 2 * t)
        const slope = 0.009 + 0.08 * outer
        flow.push({
          idx,
          sx: sx * (1 - blend) + 3 * w * w * t * side * (-0.001 + 0.082 * outer),
          sy: sy * (1 - blend) + 3 * w * w * t * (-0.025 * outer - 0.009 * (1 - outer)),
          sz: sz * (1 - blend) + 3 * w * w * t * 0.032 * Math.cos(a),
          x: x * blend,
          y: y * blend + 3 * w * t * t * slope,
          z: z * blend,
          w: blend,
          f: smooth(-y, 0.155, 0.236),
        })
      }
      if (prev.length) g.row(row, prev, side < 0)
      if (j > 0) g.links.push([row[0], row[2 * n]])
      prev = row
    }
    const local = new T.Vector3()
    return (p: T.BufferAttribute) => {
      for (const a of flow) {
        const angle = hand.rotation.x * a.f,
          s = Math.sin(angle),
          c = Math.cos(angle)
        const y = a.y - hand.position.y * a.w
        local
          .set(a.x, hand.position.y * a.w + y * c - a.z * s, a.z * c + y * s)
          .applyQuaternion(arm.quaternion)
        p.setXYZ(
          a.idx,
          a.sx + arm.position.x * a.w + local.x,
          a.sy + arm.position.y * a.w + local.y,
          a.sz + local.z,
        )
      }
    }
  })
  g.bind(edges)
  const { p, update } = g.finish(body, embroidery(color, top, suit, lite), 'Blouse')
  const animate = () => {
    for (const f of animators) f(p)
    update()
  }
  animate()
  return animate
}
