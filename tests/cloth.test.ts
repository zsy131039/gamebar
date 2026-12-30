import test from 'node:test'
import assert from 'node:assert/strict'
import { Fabric } from '../client/src/fabric.ts'
import { pleats } from '../client/src/pleats.ts'
import { profile } from '../client/src/profile-mesh.ts'
test('布料转身滞后、根部固定、褶裥活动、换装复位', () => {
  const cloth = new Fabric()
  const g = profile(
    Array.from({ length: 7 }, (_, i) => [0.85 - i * 0.09, 0.16 + i * 0.024, 0.12 + i * 0.02]),
    13,
  )
  const deform = pleats(g, cloth, 12, 6, false, false)
  const at = g.attributes.position,
    before = at.array.slice()
  for (let i = 0; i < 90; i++) {
    cloth.step(1 / 60, i * 0.055, 1, i / 60)
    deform(i / 60, Math.sin(i / 6))
  }
  assert.deepEqual(at.array.slice(0, 39), before.slice(0, 39))
  assert.notDeepEqual(at.array.slice(-39), before.slice(-39))
  assert(Array.from(at.array).every(Number.isFinite))
  assert.equal(cloth.offsets[0].length(), 0)
  assert(cloth.offsets[5].length() > 0.02)
  cloth.reset()
  assert(cloth.offsets.every((p) => p.length() === 0))
  g.dispose()
})
