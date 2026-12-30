import * as T from 'three'
import { loom, Weave } from './weave.ts'

// 鞋底、包头、鞋帮和内翻鞋口连成同一张网格。
export function runner(parent: T.Group, blue: boolean, lite: boolean) {
  const g = new Weave(),
    n = lite ? 24 : 44
  const shape = [
    [0, 0.001, 0.001, 0.047],
    [0.002, 0.059, 0.114, 0.049],
    [0.006, 0.068, 0.128, 0.051],
    [0.016, 0.069, 0.13, 0.051],
    [0.021, 0.068, 0.129, 0.051],
    [0.024, 0.067, 0.127, 0.051],
    [0.031, 0.066, 0.123, 0.049],
    [0.044, 0.065, 0.118, 0.047],
    [0.054, 0.063, 0.107, 0.041],
    [0.068, 0.061, 0.088, 0.028],
    [0.082, 0.059, 0.077, 0.016],
    [0.094, 0.056, 0.066, 0.007],
    [0.104, 0.056, 0.059, 0.002],
    [0.114, 0.056, 0.056, 0],
    [0.121, 0.052, 0.053, 0],
    [0.12, 0.04, 0.041, 0],
    [0.11, 0.037, 0.038, 0],
  ]
  let prev: number[] = []
  for (const [j, [y, w, d, z]] of shape.entries()) {
    const row = []
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * Math.PI * 2
      row.push(
        g.add(
          w * Math.sin(a),
          y + Math.max(0, Math.cos(a)) ** 5 * Math.exp(-(((y - 0.094) / 0.023) ** 2)) * 0.01,
          z + d * Math.cos(a),
          (1024 * i) / n,
          1024 - j * 64,
        ),
      )
    }
    g.links.push([row[0], row[n]])
    if (prev.length) g.row(prev, row)
    prev = row
  }
  const tex = loom(
    lite,
    (b) => {
      const line = blue ? '#ffcc71' : '#aec2e3',
        edge = blue ? '#143570' : '#dce4ef'
      b.fill(blue ? '#355ca3' : '#fffdfb')
      b.fill(edge, 0, 0, 1024, 183)
      b.line(175, line, 13)
      b.fill('#fff6e7', 0, 768, 1024, 256)
      b.fill(edge, 0, 890, 1024, 134)
      b.line(772, edge, 10)
      b.line(810, line, 9, 14)
      b.mirror(() => {
        b.path([23, 196, 126, 269, 202, 511, 317, 347, 405, 363, 442, 556, 463, 711, 0, 738], edge)
        b.path([0, 276, 127, 516, 293, 616, 423, 529], line, 39)
        b.path([0, 355, 131, 589, 267, 674, 395, 618], '#ffffffbf', 12)
        b.path([413, 263, 417, 506, 447, 673], line, 9, 14)
        for (let j = 0; j < 3; j++) {
          b.dot(438 + j * 5, 330 + j * 96, 21, line)
          b.dot(438 + j * 5, 330 + j * 96, 13, edge)
        }
        b.star(179, 379, 51, line)
      })
      for (let j = 0; j < 3; j++) {
        b.path([438 + j * 5, 330 + j * 96, 581 - j * 5, 426 + j * 96], '#f3f2ef', 26)
        b.path([586 - j * 5, 330 + j * 96, 443 + j * 5, 426 + j * 96], blue ? '#fff8e6' : '#b2bdce', 23)
      }
      b.line(726, line, 9, 12)
      b.twill()
    },
    true,
  )
  return g.finish(parent, tex, 'Sneakers').mesh
}
