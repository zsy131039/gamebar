import * as T from 'three'
// 纵向截面，从底部到顶部。每层可独立移动中心，塑造下颌、肩、膝和鞋尖。
export type Ring = [y: number, rx: number, rz?: number, z?: number, x?: number]
export function profile(rows: Ring[], n: number, shape?: (p: T.Vector3, angle: number, row: number) => void) {
  const coords: number[] = [],
    ix: number[] = [],
    uv: number[] = []
  const p = new T.Vector3()
  rows.forEach(([y, w, d = w, z = 0, x = 0], j) => {
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n,
        k = j * n + i,
        next = j * n + ((i + 1) % n)
      p.set(x + w * Math.sin(a), y, z + d * Math.cos(a))
      shape?.(p, a, j)
      coords.push(...p.toArray())
      uv.push(i / n, j / (rows.length - 1))
      if (j) ix.push(k - n, next - n, k, k, next - n, next)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  g.computeVertexNormals()
  return g
}
