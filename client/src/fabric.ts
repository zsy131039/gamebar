import * as T from 'three'

// 五段悬链，第一段固定在肩或腰，按固定步长进行 Verlet 积分和长度约束。
export class Fabric {
  private points = Array.from({ length: 6 }, (_, i) => new T.Vector3(0, -i * 0.128, 0))
  private old = this.points.map((p) => p.clone())
  private rest = 0
  private lastYaw = NaN
  reset() {
    this.speed = this.rest = 0
    this.lastYaw = NaN
    for (let i = 0; i < 6; i++) {
      this.points[i].set(0, -i * 0.128, 0)
      this.old[i].copy(this.points[i])
      this.offsets[i].set(0, 0)
    }
  }
  private speed = 0
  readonly offsets = this.points.map(() => new T.Vector2())
  step(dt: number, yaw: number, speed: number, clock: number) {
    if (!Number.isFinite(this.lastYaw)) this.lastYaw = yaw
    dt = Math.max(0.001, dt)
    const turn = T.MathUtils.clamp(Math.sin(yaw - this.lastYaw) / dt, -5, 5)
    const accel = T.MathUtils.clamp((speed - this.speed) / dt, -8, 8)
    this.lastYaw = yaw
    this.speed = speed
    this.rest += Math.min(dt, 0.067)
    const h = 1 / 90,
      delta = new T.Vector3()
    while (this.rest >= h) {
      this.rest -= h
      for (let i = 1; i < this.points.length; i++) {
        const p = this.points[i],
          prev = this.old[i]
        delta.subVectors(p, prev).multiplyScalar(0.95)
        prev.copy(p)
        p.add(delta)
        p.x +=
          h * h * (0.33 * Math.sin(clock * 2.7 + i * 0.22) + speed * Math.sin(clock * 8.7) * 2 - turn * 1.9)
        p.y -= 9.81 * h * h
        p.z -= h * h * (accel * 0.75 + speed * 2.7 + 0.23 * Math.sin(clock * 3))
      }
      for (let k = 0; k < 5; k++)
        for (let i = 1; i < this.points.length; i++) {
          const p = this.points[i],
            a = this.points[i - 1]
          delta.subVectors(p, a)
          delta.multiplyScalar((1 - 0.128 / Math.max(0.001, delta.length())) * (i === 1 ? 1 : 0.5))
          if (i > 1) a.add(delta)
          p.sub(delta)
          p.x = T.MathUtils.clamp(p.x, -i * 0.032, i * 0.032)
          p.z = T.MathUtils.clamp(p.z, -i * 0.042, i * 0.017)
        }
    }
    this.points.forEach((p, i) => this.offsets[i].set(p.x, p.z))
  }
}

// 一条布片的每个横截面分别采样悬链。领口固定，末端在转向和加速时滞后。
export function drape(geo: T.BufferGeometry, cloth: Fabric, strength: number, veil = false) {
  const p = geo.attributes.position
  geo.computeBoundingBox()
  const b = geo.boundingBox!,
    weights: number[] = []
  for (let i = 0; i < p.count; i++) weights.push((b.max.y - p.getY(i)) / Math.max(0.001, b.max.y - b.min.y))
  geo.setAttribute('drop', new T.Float32BufferAttribute(weights, 1))
  const mat = veil
    ? new T.MeshPhysicalMaterial({
        transmission: 0.57,
        ior: 1.37,
        thickness: 0.028,
        clearcoat: 0.42,
        roughness: 0.19,
        side: T.DoubleSide,
        vertexColors: true,
      })
    : new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.48 })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.sways = { value: cloth.offsets }
    shader.uniforms.freedom = { value: strength }
    shader.vertexShader =
      'attribute float drop; uniform vec2 sways[6]; uniform float freedom;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
 float along=drop*4.999;
 int j=int(floor(along));
 vec2 move=mix(sways[j],sways[j+1],fract(along))*freedom;
 transformed.xz+=move;
 transformed.y+=dot(move,move)*.8;
 #include <project_vertex>`,
      )
  }
  return new T.Mesh(geo, mat)
}
// 领口琉璃石与金属托。低画质用高光材质，避免额外折射通道。
export function jewel(id: string, lite: boolean) {
  const pin = new T.Group()
  const facet = new T.OctahedronGeometry(1, 0)
  const glass = lite
    ? new T.MeshStandardMaterial({ color: '#5ee5ee', roughness: 0.18, metalness: 0.4 })
    : new T.MeshPhysicalMaterial({
        color: Number(id) % 2 ? '#63e5ff' : '#ef98fc',
        transmission: 0.79,
        ior: 1.52,
        thickness: 0.045,
        roughness: 0.09,
        clearcoat: 1,
        side: T.DoubleSide,
      })
  const gem = new T.Mesh(facet, glass)
  gem.scale.set(0.045, 0.064, 0.022)
  const rim = new T.Mesh(
    facet,
    new T.MeshStandardMaterial({ color: '#ffbc4d', roughness: 0.31, metalness: 0.44 }),
  )
  rim.scale.set(0.055, 0.076, 0.013)
  rim.position.z = -0.014
  pin.add(rim, gem)
  pin.scale.setScalar(0.59)
  pin.position.set(0, id === '28' ? 1.16 : 1.071, id === '28' ? 0.168 : 0.128)
  return pin
}
