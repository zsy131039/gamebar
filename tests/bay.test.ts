import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hall } from '../server/src/hall.ts'
import { localDb } from './local-db.ts'
import { bayGrid, island, pier } from '../shared/src/bay.ts'
import { path } from '../shared/src/lockdown.ts'
import type { Account, Action } from '../shared/src/protocol.ts'
import { Store } from '../server/src/store.ts'
import { setTimeout as pause } from 'node:timers/promises'
async function seat(hall: Hall, id: string) {
  const inbox = new Map<string, any>()
  const link = { sessionId: id, send: (k: string, p: unknown) => inbox.set(k, p) }
  await hall.connect(link, id)
  const act = (a: Action) => hall.action(link, a)
  return { link, inbox, act, m: hall.members.get(id)! }
}
test('海湾全图可达、两间各八人、双重信誉门槛、开局时座位变化', async (t) => {
  for (const [z, r] of island.entries()) {
    assert.equal(r.length, 21)
    for (const [x, c] of Array.from(r).entries())
      if (c === '.') assert(path(pier, { x: x + 0.5, z: z + 0.5 }, bayGrid).length)
  }
  let rep = 29
  const store = new Store(async () => ({ rows: [] }))
  store.account = async (id) => ({ id, name: '小岛', friends: [] }) as unknown as Account
  store.reputation = async () => rep
  const hall = new Hall(store)
  t.after(() => hall.shutdown())
  const list = await Promise.all(Array.from({ length: 17 }, (_, i) => seat(hall, String(i))))
  const enter = { type: 'bayJoin', id: 1 } as const
  await list[0].act(enter)
  assert.match(list[0].inbox.get('notice'), /30/)
  rep = 30
  for (const [i, p] of list.entries()) await p.act({ ...enter, id: i < 8 ? 1 : 2 })
  assert.deepEqual(
    hall.bays.map((b) => b.players.length),
    [8, 8],
  )
  assert.match(list[16].inbox.get('notice'), /已满/)
  const b = hall.bays[0]
  rep = 29
  await list[0].act({ type: 'bayStart' })
  assert(!b.match)
  rep = 30
  await Promise.all([list[0].act({ type: 'bayStart' }), list[7].act({ type: 'bayLeave' })])
  assert(!b.match)
  await list[0].act({ type: 'bayStart' })
  assert(b.match)
  await list[7].act(enter)
  assert.match(list[7].inbox.get('notice'), /已经开局/)
})
test('海湾视线、断线保座、观战、计时、重试、提前退出和复用', async (t) => {
  const { db, store, ids } = await localDb()
  const hall = new Hall(store)
  t.after(async () => {
    hall.shutdown()
    await db.close()
  })
  const peers = []
  for (const id of ids.slice(0, 4)) {
    const p = await seat(hall, id)
    peers.push(p)
    await p.act({ type: 'bayJoin', id: 1 })
  }
  const b = hall.bays[0]
  await peers[0].act({ type: 'bayStart' })
  const seeker = peers[b.seeker.slot]
  const [a, other, last] = peers.filter((p) => p !== seeker)
  const match = b.match!
  assert.equal(seeker.inbox.get('bayFrame').length, 5)
  await seeker.act({ type: 'bayMove', match, x: 1, z: 0 })
  b.step(b.started + 500)
  assert.equal(b.seeker.x, pier.x)
  hall.drop(a.link)
  assert.equal(b.players.length, 4)
  hall.resume(a.link)
  assert.equal(a.inbox.get('bay').match, match)
  const [u, v, w] = b.remaining
  Object.assign(u, { x: 8.84, z: 5.84 })
  Object.assign(b.seeker, { x: 9.2, z: 6.19 })
  // 直线掠过障碍物的内角。
  Object.assign(b.seeker, { x: 9.17, z: 6.24 })
  Object.assign(u, { x: 8.73, z: 5.84 })
  b.step(b.started + 30001)
  assert(!u.caught)
  assert(
    !seeker.inbox
      .get('bayFrame')
      .filter((_: number, i: number) => i % 4 === 1)
      .includes(u.slot),
  )
  Object.assign(u, { x: 9.33, z: 6.24 })
  b.step(b.started + 30200)
  assert(u.caught)
  assert.deepEqual(a.inbox.get('bayFrame'), seeker.inbox.get('bayFrame'))
  await other.act({ type: 'bayLeave' })
  while (b.pending.has(other.m.id)) await pause(15)
  assert.equal((await store.account(other.m.id)).streak, 1)
  assert.equal((await store.account(other.m.id)).balance, 0)
  b.step(b.started + 300000)
  while (b.settling) await pause(15)
  assert.equal((await store.account(a.m.id)).balance, 15)
  assert.equal((await store.account(last.m.id)).rep, 93)
  assert.equal((await store.account(seeker.m.id)).balance, 10)
  assert.equal((await store.account(a.m.id)).history[0].game, 'hide')
  const old = store.bay.bind(store)
  let calls = 0
  store.bay = async (r) => {
    await old(r)
    if (++calls === 1) throw Error('丢失响应')
  }
  await b.start(b.players[0].m)
  await peers[b.seeker.slot].act({ type: 'bayLeave' })
  while (b.settling) await pause(20)
  assert.equal(calls, 2)
  assert.equal((await store.account(b.players[0].m.id)).history[0].points, 10)
  assert.equal((await store.account(b.players[0].m.id)).history.length, 2)
  b.leave(b.players[1].m)
  const solo = b.players[0].m
  await b.start(solo)
  assert(b.bot)
  b.step(b.started + 300000)
  while (b.settling) await pause(10)
  assert.equal((await store.account(solo.id)).history[0].points, 10)
})
