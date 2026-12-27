import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { Hall } from '../server/src/hall.ts'
import type { Table, Action } from '../shared/src/protocol.ts'
import { localDb } from './local-db.ts'
async function setup(t: import('node:test').TestContext) {
  const { db, ids, store } = await localDb()
  const hall = new Hall(store)
  t.after(async () => {
    hall.shutdown()
    await db.close()
  })
  const people = ids.map((id) => {
    const link = {
      sessionId: id,
      table: null as Table | null,
      notice: '',
      send: (name: string, payload: unknown) => {
        if (name === 'table') link.table = structuredClone(payload) as Table
        if (name === 'notice') link.notice = String(payload)
      },
    }
    return Object.assign(link, { act: (a: Action) => hall.action(link, a) })
  })
  for (const p of people) await hall.connect(p, p.sessionId)
  return { hall, store, people }
}
async function settled(p: { table: Table | null }) {
  for (let i = 0; i < 100 && p.table?.match; i++) await delay(30)
  assert.equal(p.table?.match, null)
}
test('三人叫分、观战保密、保座、退出及换桌复用', async (t) => {
  const {
    hall,
    store,
    people: [a, b, c, s, v],
  } = await setup(t)
  await a.act({ type: 'join', game: 'cards', id: 1 })
  for (const p of [b, c]) await p.act({ type: 'join', id: 1 })
  await s.act({ type: 'join', id: 1, watch: true })
  await v.act({ type: 'join', id: 1, watch: true })
  assert.match(v.notice, /已满/)
  await a.act({ type: 'start' })
  const state = a.table!.state!
  assert(state.kind === 'cards')
  assert.equal(state.hand.length, 17)
  assert.equal(state.bottom.length, 0)
  const landlord = [a, b, c][state.turn]
  await landlord.act({ type: 'play', step: 0, match: a.table!.match!, move: { bid: 3 } })
  const hand = landlord.table!.state!,
    publicState = s.table!.state!
  assert(hand.kind === 'cards' && publicState.kind === 'cards')
  assert.equal(hand.hand.length, 20)
  assert.equal(publicState.hand.length, 0)
  assert.equal(publicState.bottom.length, 3)
  await landlord.act({ type: 'play', step: 1, match: a.table!.match!, move: { cards: [hand.hand[0]] } })
  const watched = s.table!.state!
  assert(watched.kind === 'cards')
  assert.deepEqual(watched.table, [hand.hand[0]])
  hall.drop(c)
  assert.equal(hall.members.size, 6)
  hall.disconnect(c)
  await settled(a)
  assert.equal((await store.account(c.sessionId)).streak, 1)
  assert.equal((await store.account(a.sessionId)).score, 10)
  assert.equal((await store.account(b.sessionId)).rep, 93)
  assert.equal((await store.account(s.sessionId)).rep, 90)
  await v.act({ type: 'join', id: 1 })
  const after = v.table!.state!
  assert(after.kind === 'cards')
  assert.equal(after.hand.length, 0)
  await a.act({ type: 'start' })
  assert(a.table?.match)
  await a.act({ type: 'leave' })
  await settled(b)
  assert.equal(b.table?.host, (await store.account(b.sessionId)).name)
  await b.act({ type: 'leave' })
  await v.act({ type: 'leave' })
  assert.equal(hall.desks[0].game, null)
  assert.equal(s.table, null)
})
test('象棋轮次、旧消息拒绝、服务端超时平局、无重复奖', async (t) => {
  const {
    hall,
    store,
    people: [a, b],
  } = await setup(t)
  await a.act({ type: 'join', game: 'chess', id: 10 })
  await b.act({ type: 'join', id: 10 })
  await a.act({ type: 'start' })
  const match = a.table!.match!
  const move = { from: 54, to: 45 }
  await a.act({ type: 'play', step: 0, match, move })
  assert.equal(a.table?.state?.step, 1)
  await b.act({ type: 'play', step: 0, match, move: { from: 27, to: 36 } })
  assert.match(b.notice, /轮到/)
  const d = hall.desks[9]
  assert.equal(d.until - d.start, 3600000)
  d.until = Date.now() - 1
  await b.act({ type: 'play', step: 1, match, move: { from: 27, to: 36 } })
  hall.timeout(d)
  await settled(a)
  assert.equal((await store.account(b.sessionId)).history[0].result, 'draw')
  assert.equal((await store.account(a.sessionId)).balance, 10)
})
