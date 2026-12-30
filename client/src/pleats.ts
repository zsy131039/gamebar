import * as T from 'three'
import type { Fabric } from './fabric.ts'

// 每片褶裥有独立的回弹速度，腰口固定。先积分再对两腿的运动包络做碰撞限制。
export function pleats(
  mesh: T.BufferGeometry,
  cloth: Fabric,
  sectors: number,
  rows: number,
  back: boolean,
  slit: boolean,
) {
  const pos = mesh.attributes.position,
    base = pos.clone()
  const bend = new Float32Array(sectors + 1),
    speed = bend.slice(),
    light = new T.Vector3()
  let then = 0
  const bounds = new T.Sphere(new T.Vector3(0, 0.7, 0), 1.3)
  mesh.boundingSphere = bounds
  return (time: number, swing: number) => {
    const dt = Math.min(1 / 15, Math.max(0, time - then))
    then = time
    const n = Math.max(1, Math.ceil(dt * 100)),
      step = dt / n
    const offset = cloth.offsets[5]
    for (let t = 0; t < n; t++)
      for (let i = 0; i <= sectors; i++) {
        const a = (i * Math.PI * (back ? 1 : 2)) / sectors
        const j = i === 0 ? (slit || back ? 0 : sectors - 1) : i - 1
        const k = i === sectors ? (slit || back ? sectors : 1) : i + 1
        const drive = offset.x * Math.sin(a) + offset.y * Math.cos(a)
        const pulse = 0.009 * Math.sin(time * 3 - a * 4) + swing * 0.019 * Math.sin(a * 2)
        speed[i] +=
          (86 * (pulse + drive * 0.28 - bend[i]) - 10 * speed[i] + 34 * (bend[j] + bend[k] - 2 * bend[i])) *
          step
        bend[i] = T.MathUtils.clamp(bend[i] + speed[i] * step, -0.048, 0.063)
      }
    if (!back && !slit) {
      bend[sectors] = bend[0]
      speed[sectors] = speed[0]
    }
    for (let j = 1; j <= rows; j++) {
      const v = j / rows,
        off = cloth.offsets[Math.round(v * 5)]
      for (let i = 0; i <= sectors; i++) {
        const at = j * (sectors + 1) + i
        const x = base.getX(at),
          z = base.getZ(at)
        let y = base.getY(at)
        light.set(x, 0, z).normalize()
        const flex = v * v * (back ? 0.95 : 0.38)
        let px = x + off.x * flex + light.x * bend[i] * v
        let pz = z + off.y * flex + light.z * bend[i] * v
        if (back) pz = Math.min(-0.044, pz)
        else {
          // 前后裙片都和同侧的大腿、小腿保持间距，避免走动时穿出衣料。
          const h = Math.max(0, 0.75 - y)
          const knee = Math.min(0.302, h),
            shin = h - knee
          const side = x < 0 ? -1 : 1
          const legZ =
            -knee * Math.sin(side * swing * 0.38) -
            shin * Math.sin(side * swing * 0.38 + Math.max(0, -side * swing) * 0.43)
          const dx = px - side * (0.084 + h * 0.115)
          const reach = Math.sqrt(Math.max(0, 0.114 ** 2 - dx * dx))
          if (reach > 0) pz = z > 0 ? Math.max(pz, legZ + reach) : Math.min(pz, legZ - reach)
          if (y > 0.665) {
            px = T.MathUtils.lerp(px, x, 1 - v)
            pz = T.MathUtils.lerp(pz, z, 1 - v)
          }
        }
        y += flex * (Math.abs(bend[i]) * 0.54 + Math.abs(swing) * 0.021)
        pos.setXYZ(at, px, y, pz)
      }
    }
    pos.needsUpdate = true
    mesh.computeVertexNormals()
  }
}
