import * as T from 'three'

// 衣片边缘使用不同的纹理坐标。把同一缝线的顶点成组记录，每帧共用位置和法线。
export class Weave {
  xyz: number[] = []
  uv: number[] = []
  index: number[] = []
  links: number[][] = []
  add(x: number, y: number, z: number, u: number, v: number) {
    this.uv.push(u / 1024, v / 1024)
    return this.xyz.push(x, y, z) / 3 - 1
  }
  row(a: number[], b: number[], flip = false) {
    for (let i = 1; i < a.length; i++) {
      const h = a[i - 1],
        j = a[i],
        k = b[i - 1],
        l = b[i]
      this.index.push(...(flip ? [h, k, j, k, l, j] : [h, j, k, k, j, l]))
    }
  }
  // 静止态恰好重合的点只在指定边界焊接，避免把相碰的袖子与腰部绑定。
  bind(edges: number[]) {
    const groups = new Map<string, number[]>()
    for (const i of new Set(edges)) {
      const key = [0, 1, 2].map((d) => Math.round(this.xyz[i * 3 + d] * 1e6)).join('/')
      const list = groups.get(key) ?? []
      list.push(i)
      groups.set(key, list)
    }
    for (const list of groups.values()) if (list.length > 1) this.links.push(list)
  }
  finish(parent: T.Group, map: T.Texture | null, name: string) {
    const g = new T.BufferGeometry()
    const p = new T.Float32BufferAttribute(this.xyz, 3)
    g.setAttribute('position', p)
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.index)
    const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ map, roughness: 0.84, side: T.DoubleSide }))
    mesh.name = name
    parent.add(mesh)
    g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.75, 0), 1.05)
    const d = new T.Vector3()
    const update = () => {
      for (const a of this.links) {
        const base = a[0] * 3
        for (let j = 1; j < a.length; j++) p.setXYZ(a[j], p.array[base], p.array[base + 1], p.array[base + 2])
      }
      p.needsUpdate = true
      g.computeVertexNormals()
      const normals = g.attributes.normal
      for (const a of this.links) {
        d.set(0, 0, 0)
        for (const i of a) {
          d.x += normals.getX(i)
          d.y += normals.getY(i)
          d.z += normals.getZ(i)
        }
        d.normalize()
        for (const i of a) normals.setXYZ(i, d.x, d.y, d.z)
      }
    }
    update()
    return { p, update, mesh }
  }
}

// 用同一张局部图集绘制滚边、压线与绣章，随网格变形，不增加独立贴片。
export function loom(lite: boolean, paint: (pen: Pen) => void, thin = false) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = lite ? 256 : thin ? 512 : 1024
  canvas.height = thin ? canvas.width / 2 : canvas.width
  const c = canvas.getContext('2d')!
  c.scale(canvas.width / 1024, canvas.height / 1024)
  paint(new Pen(c))
  const t = new T.CanvasTexture(canvas)
  t.flipY = false
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 2
  return t
}
export class Pen {
  c: CanvasRenderingContext2D
  constructor(c: CanvasRenderingContext2D) {
    this.c = c
    c.lineJoin = 'round'
    c.lineCap = 'round'
  }
  fill(color: string, x = 0, y = 0, w = 1024, h = 1024) {
    this.c.fillStyle = color
    this.c.fillRect(x, y, w, h)
  }
  path(points: number[], ink: string, width = 0, dash = 0) {
    const c = this.c
    c.beginPath()
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    if (!width) {
      c.closePath()
      c.fillStyle = ink
      c.fill()
    } else {
      c.strokeStyle = ink
      c.lineWidth = width
      c.setLineDash(dash ? [dash, dash] : [])
      c.stroke()
      c.setLineDash([])
    }
  }
  line(y: number, color: string, size: number, dash = 0) {
    this.path([0, y, 1024, y], color, size, dash)
  }
  dot(x: number, y: number, r: number, ink: string) {
    this.c.fillStyle = ink
    this.c.beginPath()
    this.c.arc(x, y, r, 0, Math.PI * 2)
    this.c.fill()
  }
  star(x: number, y: number, r: number, ink: string, n = 4) {
    const points = []
    for (let j = 0; j < n * 2; j++) {
      const a = (j * Math.PI) / n,
        d = j % 2 ? r * 0.37 : r
      points.push(x + Math.sin(a) * d, y - Math.cos(a) * d)
    }
    this.path(points, ink)
  }
  mirror(fn: () => void) {
    this.c.save()
    fn()
    this.c.translate(1024, 0)
    this.c.scale(-1, 1)
    fn()
    this.c.restore()
  }
  // 斜纹棉布的经纬线，缩小显示时由 mipmap 自动滤去。
  twill() {
    for (let i = -1024; i < 1024; i += 5) {
      this.path([i, 0, i + 1024, 1024], '#ffffff0c', 1)
      this.path([i + 2, 0, i + 1026, 1024], '#29163a09', 1)
    }
  }
}
