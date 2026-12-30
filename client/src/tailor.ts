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
      : new T.Color('#ffebdf').lerp(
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
