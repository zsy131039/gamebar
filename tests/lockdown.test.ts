import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hall } from '../server/src/hall.ts'
import {
  spawn,
  fuses,
  gate,
  switchBox,
  path,
  clear,
  reward,
  layout,
  nearbyDoor,
} from '../shared/src/lockdown.ts'
import { localDb } from './local-db.ts'
test('地图所有任务点可达，寻路不会穿过墙角', () => {
  let p = spawn
  for (const dest of [...fuses, switchBox, gate]) {
    const route = path(p, dest)
    assert.ok(route.length)
    for (const next of route) {
      assert.ok(clear(p, next))
      p = next
    }
    assert.deepEqual(p, dest)
  }
})
test('一百个随机种子，捷径关闭时所有任务可达，开门复现且不移动障碍', () => {
  for (let seed = 0; seed < 100; seed++) {
    const map = layout(seed)
    assert.equal(map.grid.join('').split('X').length, 16)
    assert.equal(map.doors.length, 7)
    for (const point of [...fuses, gate, switchBox]) assert(path(spawn, point, map.grid).length > 0)
    const d = map.doors[0],
      near = { x: d.x - Number(d.alongX), z: d.z - Number(!d.alongX) }
    assert.equal(nearbyDoor(near, map), 0)
    assert(!clear(near, d, 0.13, map.grid))
    const open = layout(seed, 1)
    assert(clear(near, d, 0.13, open.grid))
    assert.deepEqual(open.doors, map.doors)
  }
})
test('地下封锁 · 独立数据库角色、计时、混合结算、重试和画质', async () => {
  const { db, store, ids } = await localDb()
  try {
    await db.exec('set role gamebar_server')
    await store.change(ids[0], { type: 'video', settings: { volume: 55, quality: 'high', gentle: true } })
    assert.equal((await store.account(ids[0])).settings.volume, 55)
    for (const secs of [900, 959, 960, 1020, 7200]) {
      const id = crypto.randomUUID(),
        start = Date.now()
      const run = {
        id,
        start,
        end: start + secs * 1000,
        reason: '撤离',
        players: ids.slice(0, 4).map((uid, i) => ({
          uid,
          outcome: i < 2 ? ('escaped' as const) : i === 2 ? ('failed' as const) : ('exit' as const),
          late: i % 2 === 1,
        })),
      }
      await store.lockdown(run)
      await store.lockdown(run)
      for (const [i, uid] of ids.slice(0, 4).entries()) {
        const me = await store.account(uid)
        assert.equal(
          me.history.find((h) => h.id === id)!.points,
          i === 3 ? 0 : reward(secs, i < 2, i % 2 === 1),
        )
      }
    }
    for (const [i, rep] of [105, 105, 90, 70].entries()) assert.equal(await store.reputation(ids[i]), rep)
    assert.equal((await store.account(ids[0])).balance, 119)
  } finally {
    await db.close()
  }
})
test('单人开局、中途加入、容量、断线保位、死亡观战、全员撤离、空闲和生命周期', async () => {
  const { db, store, ids } = await localDb(),
    hall = new Hall(store),
    u = hall.underground
  const links = ids.map((sessionId) => ({ sessionId, send: () => {} }))
  const flush = async () => {
    for (let i = 0; i < 100 && u.pending.size; i++) await new Promise((r) => setTimeout(r, 10))
    assert.equal(u.pending.size, 0)
  }
  try {
    for (const l of links) await hall.connect(l, l.sessionId)
    const ms = ids.map((id) => hall.members.get(id)!)
    await hall.action(links[0], { type: 'underground' })
    await hall.action(links[0], { type: 'begin' })
    assert.ok(u.match)
    clearInterval(u.loop)
    for (let i = 1; i < 5; i++) await hall.action(links[i], { type: 'underground' })
    assert.equal(u.people.length, 4)
    assert.ok(u.people[1].late)
    hall.drop(links[1])
    hall.resume(links[1])
    assert.equal(u.people.length, 4)
    const now = u.started + 5000,
      p = u.people[2]
    for (let i = 0; i < 3; i++) u.capture(p, now)
    assert.equal(p.hits, 3)
    assert.equal(u.alive.length, 3)
    hall.disconnect(links[3])
    for (const pos of [...fuses, switchBox, gate]) {
      Object.assign(u.people[0], pos)
      u.control(ms[0], { type: 'interact', match: u.match! }, now)
      u.tick(now)
    }
    assert.ok(u.playing && u.people[0].safe)
    Object.assign(u.people[1], gate)
    u.control(ms[1], { type: 'interact', match: u.match! }, now)
    u.tick(now)
    await flush()
    assert.equal(u.match, null)
    for (const [i, points] of [30, 24, 2, 0].entries())
      assert.equal((await store.account(ids[i])).balance, points)
    u.leave(ms[1])
    u.leave(ms[2])
    u.tick(Date.now() + 180001)
    assert.equal(u.people.length, 0)
    u.join(ms[0])
    await u.begin(ms[0])
    u.tick(u.created + 7200001)
    await flush()
    assert.equal(u.people.length, 0)
    assert.equal((await store.account(ids[0])).balance, 32)
  } finally {
    hall.shutdown()
    await db.close()
  }
})
