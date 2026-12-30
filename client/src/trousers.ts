import * as T from 'three'
import { loom, Weave } from './weave.ts'

type Leg = { side: number; leg: T.Group; shin: T.Group }
const smooth = T.MathUtils.smoothstep,
  mix = T.MathUtils.lerp
export const isShorts = (id: string) => !id || id === '12' || id === '34'
function denim(id: string, color: string, lite: boolean) {
  return loom(lite, (b) => {
    const short = isShorts(id),
      cargo = id === '23' || id === '24',
      lantern = id === '21',
      track = id === '34'
    const shade = short && !track ? '#98a1ba' : '#22233a'
    const thread = !id
      ? '#b9bbcd'
      : id === '12'
        ? '#d5b379'
        : id === '23'
          ? '#ffbf4b'
          : id === '24'
            ? '#a8d2df'
            : id === '35'
              ? '#fff2de'
              : '#e1ecff'
    b.fill(color)
    b.fill('#10193535', 0, 0, 1024, short ? 127 : 47)
    b.line(short ? 124 : 43, thread, short ? 9 : 4)
    b.line(short ? 109 : 36, shade + '88', 3, 6)
    // 侧缝双针及织带
    b.fill(shade + '41', 488, 0, 44)
    b.path([480, 0, 480, 1024], thread + 'ac', 4, 8)
    b.path([541, 0, 541, 1024], thread + 'ab', 4, 8)
    if (track || id === '09' || id === '24')
      for (const x of [495, 529]) b.path([x, 0, x, 1024], thread, track ? 13 : 9)
    if (track) b.path([512, 0, 512, 1024], '#2d5482', 16)
    const top = short ? 157 : 59
    const welt = [454, top, 428, top + 23, 390, top + 46, 326, top + 60]
    b.path(welt, shade + '99', 12)
    b.path(welt, '#ffffff96', 5)
    b.path([449, top + 19, 392, top + 57, 326, top + 71], thread, 3, 6)
    b.dot(326, top + 61, 6, thread)
    // 后袋与翻盖
    const pocket = [624, top + 9, 863, top, 845, top + 113, 747, top + 139, 637, top + 115, 624, top + 9]
    b.path(pocket, shade + '29')
    b.path(pocket, shade + '84', 6)
    b.path(
      [639, top + 20, 649, top + 104, 748, top + 129, 832, top + 103, 846, top + 19],
      thread + 'a8',
      3.8,
      7,
    )
    b.path([633, top + 24, 744, top + 45, 850, top + 16], thread + '9e', 6)
    if (cargo) {
      const panel = [323, 267, 664, 267, 652, 454, 349, 454, 323, 267]
      b.path(panel, '#111930ab')
      b.path(panel, thread + '91', 6)
      b.fill('#ffffff1e', 372, 304, 242, 129)
      b.path([310, 254, 675, 254, 661, 304, 514, 325, 324, 307], color)
      b.path([314, 297, 502, 318, 665, 297], thread, 6, 11)
      for (const x of [370, 615]) {
        b.dot(x, 286, 12, shade)
        b.dot(x, 285, 6, thread)
      }
      if (id === '23') b.path([502, 330, 541, 330, 495, 372, 548, 368, 447, 436, 472, 387, 431, 391], thread)
      else for (const y of [358, 380]) b.path([408, y, 573, y], thread, 9)
      b.fill('#12152566', 113, 534, 273, 111)
      b.path([116, 546, 265, 566, 380, 546], thread + '9f', 4, 8)
    } else if (lantern) {
      for (const x of [249, 728]) {
        b.star(x, 707, 93, thread, 8)
        b.star(x, 707, 61, '#9ca8df', 8)
        b.star(x, 707, 38, '#faffff')
        b.dot(x, 707, 10, '#7e86b6')
        for (const d of [-1, 1])
          for (let i = 0; i < 5; i++) b.star(x + d * (108 + i * 11), 732 - i * 27, 10 - i, thread)
      }
      for (let i = 0; i < 16; i++) b.path([i * 64, 844, i * 64 + 32, 817, i * 64 + 64, 844], thread, 6)
    } else if (id) {
      b.path([295, short ? 625 : 295, 429, short ? 625 : 295], shade + 'bb', short ? 47 : 33)
      const y = short ? 625 : 295
      b.star(322, y, short ? 20 : 14, thread)
      b.path([352, y - 4, 420, y - 4], thread, 5)
      b.path([352, y + 6, 401, y + 6], thread, 3)
    }
    const y = short ? 942 : 917
    b.fill(shade + '36', 0, y, 1024, 120)
    b.line(y, thread + 'dd', 6)
    if (!short && id !== '10') for (let i = 2; i < 1024; i += 12) b.path([i, y, i, 1024], '#05081f2c', 5)
    b.line(994, thread, 5, 10)
    b.line(1006, shade + 'aa', 4)
    b.twill()
  })
}

// 每条裤管上端展开为半个裤身，前后中线及裆点共用焊接边。膝、胯各自连续蒙皮。
export function trousers(root: T.Group, legs: Leg[], id: string, color: string, lite: boolean) {
  const short = isShorts(id),
    bag = ['21', '23', '24', '35'].includes(id),
    straight = id === '10'
  const hem = short ? (id === '34' ? 0.49 : id === '12' ? 0.584 : 0.618) : 0.109
  const width = bag ? 0.091 : 0.072
  const cuff = straight ? 0.075 : bag ? 0.065 : 0.061
  const rings: number[][] = short
    ? [
        [hem, 0.093],
        [hem + 0.003, 0.096],
        [hem + 0.012, 0.096],
        [hem + 0.017, 0.094],
        [(hem + 0.674) / 2, 0.092],
      ]
    : [
        [hem - 0.003, cuff * 0.77],
        [hem, cuff * 0.965],
        [hem + 0.004, cuff],
        [0.141, cuff * 1.02],
        [0.155, cuff],
        [0.168, cuff + 0.006],
        [0.18, width * 1.05],
        [0.195, width * (bag ? 1.09 : 1)],
        [0.218, width * 1.03],
        [0.277, width * 1.09],
        [0.355, width * 1.09],
        [0.393, width * 1.05],
        [0.42, width * 0.98],
        [0.439, width * 0.99],
        [0.454, width * 0.97],
        [0.467, width],
        [0.48, width * 1.02],
        [0.51, width],
        [0.58, bag ? 0.09 : 0.08],
        [0.629, 0.087],
      ]
  rings.push(
    [0.658, 0.09],
    [0.674, 0.092],
    [0.684, 0.092],
    [0.7, 0.09],
    [0.722, 0.088],
    [0.75, 0.086],
    [0.769, 0.084],
    [0.79, 0.081],
    [0.816, 0.078],
    [0.824, 0.077],
    [0.827, 0.078],
    [0.845, 0.074],
    [0.854, 0.073],
    [0.858, 0.065],
  )
  const cloth = new Weave(),
    n = lite ? 20 : 40,
    edges: number[] = []
  const sides = legs.map(({ side, leg, shin }) => {
    const start = cloth.xyz.length / 3
    const influence: number[] = [],
      bend: number[] = []
    let prev: number[] = []
    for (const [y, r] of rings) {
      const row = []
      for (let i = 0; i <= n; i++) {
        const a = (i * Math.PI) / n,
          edge = Math.sin(a),
          t = smooth(y, 0.674, 0.748)
        const waist = smooth(y, 0.736, 0.864)
        const offset = 0.084 + (0.75 - y) * 0.115 + 0.009 * (1 - smooth(y, 0.119, 0.31))
        const ease = short && id === '34' ? 1 - smooth(y, 0.49, 0.68) : 0
        const tube = mix(offset, r + ease * 0.008, smooth(0.67 - y, 0, 0.05))
        const folds = Math.sin(8 * a + 23 * y) * 0.0024 + Math.sin(16 * a - 34 * y) * 0.0012
        const wrinkle = folds * (1 - waist) * edge
        const x = mix(offset - tube * Math.cos(a * 2), (0.175 - 0.034 * waist) * edge, t) + wrinkle * edge
        const z =
          mix(
            (short ? 0.104 + ease * 0.003 : tube * 1.12) * Math.sin(a * 2),
            (0.117 - 0.016 * waist) * Math.cos(a),
            t,
          ) +
          wrinkle * Math.sin(2 * a)
        const fy = short
          ? 0.006 * edge * edge
          : 0.005 * Math.sin(a * 3 + y * 44) * edge * Math.exp(-((y - 0.449) ** 2) / 0.009)
        const idx = cloth.add(side * x, y + fy, z, (1024 * i) / n, (1024 * (0.858 - y)) / (0.858 - hem))
        row.push(idx)
        if (!i || i === n) edges.push(idx)
        influence.push((1 - smooth(y, 0.676, 0.818)) * mix(1, edge, smooth(y, 0.64, 0.674)))
        bend.push(smooth(0.448 - y, -0.055, 0.055))
      }
      if (prev.length) cloth.row(prev, row, side < 0)
      prev = row
    }
    return { leg, shin, side, start, influence, bend }
  })
  cloth.bind(edges)
  const { p, update } = cloth.finish(root, denim(id, color, lite), 'Trousers')
  let last = NaN
  return () => {
    if (Math.abs(last - legs[0].leg.rotation.x) < 0.0001) return
    last = legs[0].leg.rotation.x
    for (const { leg, shin, start, influence, bend } of sides) {
      for (let k = 0; k < influence.length; k++) {
        const i = start + k,
          y = cloth.xyz[3 * i + 1] - 0.448,
          z = cloth.xyz[3 * i + 2]
        const knee = shin.rotation.x * bend[k],
          hip = leg.rotation.x * influence[k]
        const dy = y * Math.cos(knee) - z * Math.sin(knee) - 0.302
        const dz = y * Math.sin(knee) + z * Math.cos(knee)
        p.setXYZ(
          i,
          p.getX(i),
          0.75 + dy * Math.cos(hip) - dz * Math.sin(hip),
          dy * Math.sin(hip) + dz * Math.cos(hip),
        )
      }
    }
    update()
  }
}
