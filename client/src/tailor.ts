import * as T from 'three'
import { profile, type Ring } from './profile-mesh.ts'

// 环形截面连续越过膝肘，关节前后各三厘米逐步混合两段姿势。
export function flexible(parent: T.Group, joint: T.Group, rows: Ring[], lite: boolean, cloth?: string) {
  const g = profile(rows, lite ? 14 : 28)
  const p = g.attributes.position,
    base = p.clone(),
    shade = []
  for (let i = 0; i < p.count; i++) {
    const dy = p.getY(i) - joint.position.y
    const c = cloth
      ? new T.Color(cloth).multiplyScalar(0.973 + 0.028 * Math.cos(dy * 87))
      : new T.Color('#ffdfd4').lerp(
          new T.Color('#ec9f90'),
          Math.exp(-((dy / 0.046) ** 2)) * (0.16 + Math.max(0, p.getZ(i) * 2.2)),
        )
    shade.push(...c.toArray())
  }
  g.setAttribute('color', new T.Float32BufferAttribute(shade, 3))
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }))
  parent.add(m)
  let last = 0
  return () => {
    const angle = joint.rotation.x
    if (Math.abs(last - angle) < 0.001) return
    last = angle
    for (let i = 0; i < p.count; i++) {
      const y = base.getY(i) - joint.position.y,
        z = base.getZ(i)
      if (y > 0.04) continue
      const a = angle * T.MathUtils.smoothstep(-y, -0.04, 0.04),
        c = Math.cos(a),
        s = Math.sin(a)
      p.setXYZ(i, p.getX(i), joint.position.y + y * c - z * s, z * c + y * s)
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  }
}

// 裤腰是一个椭圆，左右两片在裆部从半椭圆连续变成独立的裤管，腰头保持固定。
export function sportShorts(
  parent: T.Group,
  leg: T.Group,
  side: number,
  id: string,
  color: string,
  lite: boolean,
) {
  const n = lite ? 22 : 40
  const hem = id === '34' ? 0.49 : id === '12' ? 0.584 : 0.618
  const rows = [
    hem,
    hem + 0.005,
    hem + 0.012,
    hem + 0.015,
    (hem + 0.688) * 0.5,
    0.688,
    0.701,
    0.715,
    0.743,
    0.771,
    0.801,
    0.819,
    0.828,
    0.834,
    0.852,
    0.857,
  ]
  const vertices: number[] = [],
    tris: number[] = [],
    rgb: number[] = [],
    weights: number[] = []
  for (const [j, y] of rows.entries())
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI,
        b = a * 2 - Math.PI / 2
      const t = T.MathUtils.smoothstep(y, 0.651, 0.739)
      const taper = T.MathUtils.smoothstep(y, 0.74, 0.86)
      const fold = 0.0025 * Math.cos(12 * a + y * 31) * t * (1 - taper)
      const rx = 0.174 - 0.036 * taper + fold,
        rz = 0.118 - 0.019 * taper + fold
      const radius = 0.091 + (id === '34' ? 0.009 : 0)
      const x =
        side * T.MathUtils.lerp(0.084 + (0.75 - y) * 0.115 + Math.sin(b) * radius, Math.sin(a) * rx, t)
      const z = T.MathUtils.lerp(0.104 * Math.cos(b), Math.cos(a) * rz, t)
      const edge = Math.sin(a) ** 2
      const ride = 0.009 * edge * Math.cos((y - hem) * 12)
      const crease = 0.005 * Math.sin(a * 3.5 + 0.8) * Math.sin(a) * Math.sin(j * 0.96)
      vertices.push(x, y + ride + crease, z)
      const dye = new T.Color(
        j === 1 || j === 2
          ? id === '34'
            ? '#315074'
            : id
              ? '#e9ba69'
              : '#e6e6ee'
          : j === 12
            ? '#e1dfe9'
            : color,
      )
      dye.multiplyScalar(1 + fold * 13 - 0.07 * (1 - edge) * Math.sin(j * 0.8) ** 2)
      rgb.push(...dye.toArray())
      weights.push((1 - T.MathUtils.smoothstep(y, 0.674, 0.813)) * (1 - t + t * edge))
      if (k && j) {
        const v = j * (n + 1) + k
        const face = [v - n - 2, v - n - 1, v - 1, v - 1, v - n - 1, v]
        tris.push(...(side > 0 ? face : face.reverse()))
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(tris)
  g.computeVertexNormals()
  parent.add(
    new T.Mesh(
      g,
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.87,
        emissive: color,
        emissiveIntensity: id === '34' ? 0.04 : 0.23,
        side: T.DoubleSide,
      }),
    ),
  )
  const p = g.attributes.position
  let last = 0
  return () => {
    if (Math.abs(last - leg.rotation.x) < 0.001) return
    last = leg.rotation.x
    for (let i = 0; i < p.count; i++) {
      const a = last * weights[i],
        c = Math.cos(a),
        s = Math.sin(a)
      const y = vertices[i * 3 + 1] - 0.75,
        z = vertices[i * 3 + 2]
      p.setXYZ(i, p.getX(i), 0.75 + y * c - z * s, y * s + z * c)
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  }
}
