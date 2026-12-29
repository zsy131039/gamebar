import test from 'node:test'
import assert from 'node:assert/strict'
import { LocalMotion } from '../client/src/motion.ts'
const grid = ['#####', '#..##', '#...#', '#####']
test('本地运动在回包前起步，防止穿墙和丢包漂移，传送重新定位', () => {
  const move = new LocalMotion()
  move.sample(1.4, 1.5, 0)
  move.drive(1, 0, 1.58)
  assert(move.draw(16, grid)!.x > 1.41)
  for (let t = 32; t < 420; t += 16) assert(move.draw(t, grid)!.x < 1.75)
  for (let t = 420; t < 1320; t += 16) move.draw(t, grid)
  assert(Math.abs(move.draw(1320, grid)!.x - 1.4) < 0.002)
  move.sample(2.84, 1.5, 1350)
  assert(move.draw(1370, grid)!.x <= 2.87)
  move.drive(0, 0, 0)
  move.sample(1.5, 2.5, 1400)
  assert.deepEqual(move.draw(1401, grid), { x: 1.5, z: 2.5 })
})
