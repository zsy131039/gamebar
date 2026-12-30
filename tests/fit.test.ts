import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, PlaneGeometry } from '../client/test-three.ts'
import { islandRig } from '../client/src/island-rig.ts'
import { Fabric } from '../client/src/fabric.ts'

// 按空间位置折叠 UV 展开边。除领口、腰口、袖口和裤脚外，每一条边都应属于方向相反的两个面。
function check(mesh: Mesh, open: number, label: string) {
  const g = mesh.geometry,
    p = g.attributes.position,
    n = g.attributes.normal
  const points = new Map<string, number>(),
    indices: number[] = []
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)]
    assert(v.every(Number.isFinite), label)
    const key = v.map((x) => Math.round(x * 1e6)).join('/')
    const j = points.get(key) ?? i
    if (j !== i) {
      const d = Math.hypot(n.getX(i) - n.getX(j), n.getY(i) - n.getY(j), n.getZ(i) - n.getZ(j))
      assert(d < 1e-5, label + ' 的光照断开')
    }
    points.set(key, j)
    indices.push(j)
  }
  const ix = g.index!.array,
    edges = new Map<number, number>()
  for (let j = 0; j < ix.length; j += 3)
    for (let k = 0; k < 3; k++) {
      const a = indices[ix[j + k]],
        b = indices[ix[j + ((k + 1) % 3)]]
      assert.notEqual(a, b, label + ' 三角面退化')
      const pair = b * p.count + a
      if (edges.has(pair)) edges.delete(pair)
      else {
        const key = a * p.count + b
        assert(!edges.has(key), label + ' 存在同向重叠面')
        edges.set(key, j)
      }
    }
  assert.equal(edges.size, open, label + ' 存在额外开口')
}
test('两种精度的衣片在抬臂、跨步和屈膝时保持边界闭合与法线连续', () => {
  for (const lite of [true, false]) {
    for (const girl of [true, false]) {
      const items = ['08', '11', '13', '14', '30', '31', '32', '37', '01', '02', '03', '04', '05', '06']
      for (const [i, id] of items.entries()) {
        const pants = ['09', '10', '12', '21', '23', '24', '34', '35'][i]
        const wear = {
          ...(pants ? { top: id, pants } : { suit: id }),
          shoes: i % 2 ? '22' : '33',
          scarf: i === 4 ? '28' : undefined,
        }
        const fabric = new Fabric()
        const { root, pose } = islandRig(
          { model: girl ? 'F38' : 'M39', color: '#123456', wear },
          lite,
          fabric,
          { face: { group: new Group(), paint() {} } },
        )
        const wings: PlaneGeometry[] = []
        root.traverse((obj) => {
          if (obj instanceof Mesh && obj.geometry instanceof PlaneGeometry) wings.push(obj.geometry)
        })
        if (id === '05' || id === '06' || wear.scarf) {
          assert.equal(wings.length, 2)
          for (const geometry of wings) {
            const p = geometry.attributes.position
            const width = geometry.parameters.widthSegments
            for (let j = 0; j <= width; j++) {
              const radius = wear.scarf ? 0.15 : 0.19
              const d = wear.scarf ? 0.14 : 0.15
              assert(Math.hypot(p.getX(j) / radius, p.getZ(j) / d) < 1, '纱带或围巾根部离开衣服')
            }
          }
        }
        check(root.getObjectByName('Sneakers') as Mesh, lite ? 48 : 88, '鞋')
        for (const x of [-1, 0, 1]) {
          fabric.step(0.05, x, 1, x + 2)
          pose(2 + x, x, 1)
          check(root.getObjectByName('Blouse') as Mesh, lite ? 104 : 192, '衣服 ' + id)
          check(root.getObjectByName('Trousers') as Mesh, lite ? 80 : 160, '裤子 ' + pants)
        }
      }
    }
  }
})
