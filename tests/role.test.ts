import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from './local-db.ts'
test('游戏服务专属账号可结算、提交举报，不能自行核实或直接写积分', async () => {
  const {
    db,
    store,
    ids: [a, b],
  } = await localDb()
  try {
    await db.exec('set role gamebar_server')
    assert.equal(await store.reputation(a), 90)
    assert.equal((await store.account(a)).balance, 0)
    assert.equal((await store.search(a, '岛友')).length, 5)
    const id = crypto.randomUUID()
    await store.settle({
      id,
      room: 1,
      game: 'five',
      ai: false,
      start: Date.now(),
      reason: '五子连珠',
      players: [
        { uid: a, outcome: 'win' },
        { uid: b, outcome: 'loss' },
      ],
    })
    await store.change(a, { type: 'report', target: b, match: id, reason: '不文明游戏' })
    assert.equal((await store.account(a)).balance, 15)
    const start = Date.now()
    const run = {
      id: crypto.randomUUID(),
      room: 2,
      ai: false,
      start,
      end: start + 300000,
      reason: '测试海湾',
      players: [
        { uid: a, outcome: 'win' },
        { uid: b, outcome: 'loss' },
      ],
    }
    await store.bay(run)
    await store.bay(run)
    assert.equal((await store.account(a)).balance, 30)
    await db.exec('set role authenticated')
    await assert.rejects(store.bay({ ...run, id: crypto.randomUUID() }), /permission denied/)
    await db.exec('set role gamebar_server')
    await assert.rejects(
      db.exec('select gamebar_private.review(gen_random_uuid(),true)'),
      /permission denied/,
    )
    await assert.rejects(db.exec('update public.player_points set balance=99'), /permission denied/)
  } finally {
    await db.close()
  }
})
