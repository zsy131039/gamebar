import { loom } from './weave.ts'

// 星夜、典礼、沧澜共用圆周坐标，花纹在闭合边处周期衔接。
export function brocade(id: number, back: boolean, lite: boolean, color: string) {
  const water = id >= 5,
    royal = id === 3 || id === 4
  const trim = water ? '#b5fff1' : id === 4 ? '#ffcc97' : '#ffd777'
  const second = water ? '#edf9ff' : id === 4 ? '#ff9f9f' : '#d1dbff'
  const shadow = water ? '#143d68' : '#201c50'
  const steps = back ? 6 : water ? 12 : 16,
    n = 1024 / steps
  return loom(lite, (b) => {
    const c = b.c
    const base = c.createLinearGradient(0, 0, 0, 1024)
    base.addColorStop(0, color)
    base.addColorStop(1, water ? '#58a9b8' : id === 4 ? '#85465e' : id === 2 ? '#9670b6' : '#535797')
    c.fillStyle = base
    c.fillRect(0, 0, 1024, 1024)
    if (back) {
      b.fill('#8580ac', 0, 0, 1024, 96)
      b.line(95, trim, 11)
      b.line(118, second, 5, 7)
      for (const x of [10, 1014]) {
        b.path([x, 0, x, 1024], trim, 19)
        b.path([x < 512 ? 30 : 994, 0, x < 512 ? 30 : 994, 1024], second, 5, 6)
      }
      b.star(512, 397, 171, trim, 6)
      b.star(512, 397, 135, shadow, 6)
      b.star(512, 397, 100, second)
      b.star(512, 397, 60, '#8678dc')
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8
        b.star(512 + 190 * Math.cos(a), 397 + 190 * Math.sin(a), k % 2 ? 11 : 22, trim)
      }
    } else {
      b.fill('#686181', 0, 0, 1024, 63)
      b.line(63, trim, 7)
      b.line(80, second, 3, 7)
    }
    if (id === 2 || id === 3) {
      for (let i = -1; i <= steps; i++) {
        const x = n * i
        for (let k = 0; k < 4; k++) {
          const y = k * 163 + 114
          b.path(
            [x, y, x + n / 2, y + 81, x, y + 163, x - n / 2, y + 81, x, y],
            id === 2 ? '#edd3ff90' : '#b1bee153',
            3,
          )
          if (!back) b.star(x, y, 6, second)
        }
      }
    }
    for (let i = 0; i < steps; i++) {
      const x = (i + 0.5) * n
      if (!royal && !back) {
        const t = 193 + ((i * 73) % 265)
        b.star(x, t, 7 + (i % 3) * 3, second)
        b.star(x + 13, t + 101, 5, trim)
      }
      if (!back && id === 1) {
        b.path([x, 81, x, 121 + (i % 3) * 45], trim, 2)
        b.star(x, 130 + (i % 3) * 45, 11, trim)
      }
      if (water) {
        c.beginPath()
        c.moveTo(x - n / 2, 803)
        c.bezierCurveTo(x - 14, 813, x - 17, 726, x + 12, 737)
        c.bezierCurveTo(x + 47, 747, x + 11, 791, x + 1, 769)
        c.strokeStyle = trim
        c.lineWidth = 6
        c.stroke()
        b.path([x - n / 2, 850, x, 807, x + n / 2, 850], second, 5)
        for (let j = 0; j < 3; j++) b.dot(x - 26 + j * 11, 702 - j * 19, 6 - j, second)
      } else {
        const y = back ? 680 : 645 + (i % 2) * 79
        b.path([x - n / 2, 871, x, 775, x + n / 2, 871], trim, 5)
        b.path([x - n / 2, 847, x, 748, x + n / 2, 847], second, 2.5)
        b.path([x - 6, 844, x, 809, x + 6, 844, x, 862], trim)
        b.star(x, y, back ? 33 : 16, trim, royal ? 6 : 4)
        if (!back) b.path([x, y + 15, x, 742], trim, 1.5)
        if (royal)
          for (const d of [-1, 1]) {
            b.path([x, 745, x + d * 12, 708, x + d * 19, 675, x + d * 21, 718, x, 745], second)
          }
      }
    }
    b.fill(shadow + '99', 0, 878, 1024, 140)
    for (const y of [881, 900, 981, 1011])
      b.line(y, y === 900 || y === 981 ? second : trim, y === 1011 ? 17 : 7)
    for (let i = 0; i < 2 * steps; i++) {
      const x = (n * (i + 0.5)) / 2
      b.path([x - 9, 940, x, 920, x + 9, 940, x, 961], i % 2 ? trim : second)
      b.dot(x, 940, 3, shadow)
    }
    if (id === 4)
      for (const x of [5, 1019]) {
        const x1 = x === 5 ? 20 : 1004
        b.path([x, 487, x, 1024], trim, 10)
        b.path([x1, 515, x1, 1024], second, 3, 8)
      }
    b.twill()
  })
}
