import assert from 'node:assert/strict'
import test from 'node:test'
import { localDb } from './local-db.ts'
import type { Settlement } from '../server/src/store.ts'
test('PostgreSQL 事务、信誉、账号及 RLS', async (t) => {
  const {
    db,
    store,
    ids: [a, b, c],
  } = await localDb()
  t.after(() => db.close())
  const get = () => store.account(a)
  function match(outcome: string): Settlement {
    return {
      id: crypto.randomUUID(),
      room: 1,
      game: 'five',
      ai: false,
      start: Date.now(),
      reason: '测试',
      players: [
        { uid: a, outcome },
        { uid: b, outcome: 'complete' },
      ],
    }
  }
  await t.test('注册、初始值、设置、唯一用户名和未解锁成就', async () => {
    const user = await get()
    assert.equal(user.rep, 90)
    assert.equal(user.balance, 0)
    assert.equal(user.look.model, 'bunny')
    const action = {
      type: 'profile' as const,
      name: '岛友小茶',
      gender: '保密',
      display: null,
      settings: { ...user.settings, low: true },
    }
    await store.change(a, action)
    assert((await get()).settings.low)
    await assert.rejects(store.change(b, action))
    await assert.rejects(store.change(a, { ...action, display: 'ten' }))
    await assert.rejects(store.change(a, { type: 'buy', item: 'cat' }))
  })
  await t.test('对局编号幂等，任何一步失败全部回滚，购买不影响排行', async () => {
    const bad = match('win')
    bad.players[1].uid = a
    await assert.rejects(store.settle(bad))
    assert.equal((await get()).score, 0)
    const m = match('win')
    await store.settle(m)
    await store.settle(m)
    const user = await get()
    assert.equal(user.rep, 93)
    assert.equal(user.balance, 15)
    assert.equal(user.history.length, 1)
    assert(user.badges.find((x) => x.id === 'win')?.earned)
    await store.change(a, { type: 'buy', item: 'cat' })
    await assert.rejects(store.change(a, { type: 'buy', item: 'cat' }))
    await store.change(a, { type: 'equip', item: 'cat' })
    assert.equal((await get()).look.model, 'cat')
    assert.equal((await get()).score, 15)
    assert.equal((await get()).balance, 0)
    const solo = match('win')
    solo.game = 'go'
    solo.ai = true
    solo.players.pop()
    await store.settle(solo)
    assert.equal((await get()).balance, 10)
  })
  await t.test('连续退出第四场开始扣分，上下限，完成重置', async () => {
    for (let i = 0; i < 3; i++) await store.settle(match('exit'))
    assert.equal((await get()).rep, 96)
    await store.settle(match('exit'))
    assert.equal((await get()).rep, 86)
    for (let i = 0; i < 10; i++) await store.settle(match('exit'))
    assert.equal((await get()).rep, 0)
    await store.settle(match('loss'))
    assert.equal((await get()).streak, 0)
    assert.equal((await get()).rep, 3)
    assert.equal((await store.account(b)).rep, 120)
  })
  await t.test('只允许真实同局举报，核实两次警告，重复处理和低分不回升', async () => {
    const file = async (match: string, by: string, target: string) => {
      await store.change(by, { type: 'report', match, target, reason: '不文明游戏' })
      const { id } = (
        await db.query<{ id: string }>('select id from reports where user_id=$1 and match_id=$2', [by, match])
      ).rows[0]
      const review = () => db.query('select gamebar_private.review($1,true)', [id])
      await review()
      await review()
    }
    for (let i = 0; i < 3; i++) {
      const m = match('exit')
      m.game = 'cards'
      m.players.push({ uid: c, outcome: 'complete' })
      await store.settle(m)
      await file(m.id, a, b)
      await file(m.id, c, b)
      await file(m.id, b, a)
      assert.equal((await store.account(b)).warnings, Math.min(2, i + 1))
      assert.equal((await store.account(b)).rep, i === 2 ? 30 : 120)
    }
    assert.equal((await get()).rep, 3)
    await assert.rejects(file(match('exit').id, c, b))
  })
  await t.test('搜索、隐私、单方不能接受自己发出的请求、删除与拒绝', async () => {
    const friend = (id: string, target: string, op: 'add' | 'remove' | 'accept' | 'decline') =>
      store.change(id, { type: 'friend', target, op })
    assert.equal((await store.search(b, '小茶'))[0].id, a)
    await friend(a, b, 'add')
    await assert.rejects(friend(a, b, 'accept'))
    assert.equal((await get()).friends[0].relation, 'sent')
    await friend(b, a, 'accept')
    assert.equal((await get()).friends[0].relation, 'friend')
    await friend(b, a, 'remove')
    await friend(a, b, 'add')
    await friend(b, a, 'decline')
    assert.deepEqual((await get()).friends, [])
    await db.query('update player_settings set requests=false where user_id=$1', [a])
    await assert.rejects(friend(b, a, 'add'))
    assert.deepEqual(await store.search(b, '小茶'), [])
  })
  await t.test('匿名目录和实名行级权限，客户端不能发积分、查他人或核实举报', async () => {
    await db.exec('set role anon')
    await db.query('select * from scores')
    await assert.rejects(db.query('select * from profiles'))
    await db.exec("reset role;set role authenticated;set request.jwt.claim.sub='" + a + "'")
    await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ session_id: a })])
    assert.equal((await db.query('select * from profiles')).rows.length, 1)
    assert.equal(
      (await db.query("update profiles set gender='男' where user_id=$1 returning user_id", [b])).rows.length,
      0,
    )
    await db.query("update profiles set gender='男' where user_id=$1", [a])
    await assert.rejects(db.query('update player_points set balance=999'))
    await assert.rejects(db.query('select gamebar_private.review(gen_random_uuid(),true)'))
    await assert.rejects(db.query('select gamebar_private.account($1)', [b]))
    await db.exec('reset role')
  })
})
