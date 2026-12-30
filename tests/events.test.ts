import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from './local-db.ts'
import { Hall } from '../server/src/hall.ts'
import { BATTLE_AT, type Schedule } from '../shared/src/events.ts'

test('活动权限、定时发布、四种任务、一次领奖、兑换名额、并发、背包和积分流水', async () => {
  const {
    db,
    store,
    ids: [owner, p, q],
  } = await localDb()
  const now = Date.now()
  const iso = (ms: number) => new Date(now + ms).toISOString()
  const draft: Schedule = {
    kind: 'task',
    title: '海风计划',
    description: '集齐奖励',
    enabled: true,
    starts: iso(100000),
    ends: iso(300000),
    capacity: null,
    points: 55,
    items: ['bear', 'wear01'],
    tasks: [
      { label: '来签到', game: 'all', goal: 1, metric: 'checkin' },
      { label: '开一桌', game: 'five', goal: 1, metric: 'play' },
      { label: '获胜', game: 'all', goal: 1, metric: 'win' },
      { label: '攒积分', game: 'all', goal: 15, metric: 'earn' },
    ],
  }
  const save = (d: Schedule, id = owner) => store.eventAction(id, { type: 'saveEvent', draft: d })
  const redeem = (code: string, id = p) => store.eventAction(id, { type: 'redeem', code })
  const hall = new Hall(store)
  try {
    await db.query('insert into gamebar_private.staff values($1)', [owner])
    await db.exec('set role authenticated')
    await assert.rejects(store.events(p), /permission denied/)
    await assert.rejects(db.exec('select * from gamebar_private.events'), /permission denied/)
    await db.exec('set role gamebar_server')
    await assert.rejects(save(draft, p), /管理权限/)
    await assert.rejects(save({ ...draft, items: ['missing'] }), /奖品/)
    await assert.rejects(save({ ...draft, tasks: [] }), /任务/)
    await assert.rejects(save({ ...draft, ends: iso(-5000) }), /结束时间/)
    await save(draft)
    const future = (await store.events(p)).entries[0]
    assert.equal(future.tasks, undefined)
    assert.equal(future.points, undefined)
    assert.equal((await store.events(owner)).entries[0].tasks.length, 4)
    let id = future.id,
      revision = 1
    const claim = () => store.eventAction(p, { type: 'claim', id, revision })
    const checkin = () => store.eventAction(p, { type: 'checkin', id, revision })
    await assert.rejects(claim(), /尚未开始/)
    await assert.rejects(checkin(), /尚未开始/)
    const live = { ...draft, id, revision, starts: iso(-60000) }
    await save(live)
    await assert.rejects(save(live), /已更新/)
    await assert.rejects(claim(), /已更新/)
    revision++
    await checkin()
    await assert.rejects(checkin(), /已经签到/)
    await assert.rejects(claim(), /完成全部/)
    await store.settle({
      id: crypto.randomUUID(),
      game: 'five',
      room: 1,
      ai: false,
      start: now,
      reason: '五子连珠',
      players: [
        { uid: p, outcome: 'win' },
        { uid: q, outcome: 'loss' },
      ],
    })
    const current = (await store.events(p)).entries[0]
    assert.deepEqual(
      current.tasks.map((t) => t.progress),
      [1, 1, 1, 15],
    )
    const pair = await Promise.allSettled([claim(), claim()])
    assert.equal(pair.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal((await store.account(p)).balance, 70)
    assert.equal((await store.account(p)).score, 15)
    for (const sku of draft.items)
      assert((await store.account(p)).shop.some((s) => s.id === sku && s.owned && !s.equipped))
    await save({ ...live, revision, points: 500 })
    revision++
    await assert.rejects(claim(), /已领取/)
    assert.equal((await store.events(p)).history[0].points, 55)
    const code = {
      ...draft,
      kind: 'code' as const,
      title: '节日',
      code: 'LAB-PRESENT',
      capacity: 1,
      tasks: [],
      starts: iso(-50000),
    }
    await save(code)
    await assert.rejects(save(code), /已存在/)
    await assert.rejects(redeem('NOPE'), /无效/)
    const adminBoard = await store.events(owner)
    const hidden = adminBoard.entries.find((e) => e.kind === 'code')!
    assert.equal(hidden.hint, 'NT')
    assert(!JSON.stringify(adminBoard).includes(code.code))
    assert.equal((await store.events(p)).entries.length, 1)
    await assert.rejects(store.eventAction(p, { type: 'claim', id: hidden.id, revision: 1 }), /无效/)
    await redeem('lab-present')
    await assert.rejects(redeem(code.code), /已领取/)
    await assert.rejects(redeem(code.code, q), /用完/)
    await save({ ...code, id: hidden.id, revision: 1, capacity: 2, code: '', enabled: false })
    await assert.rejects(redeem(code.code, q), /下架/)
    await save({ ...code, id: hidden.id, revision: 2, capacity: 2, code: '', enabled: true })
    await redeem(code.code, q)
    await save({ ...live, revision, ends: iso(-1000) })
    await assert.rejects(store.eventAction(q, { type: 'claim', id, revision: revision + 1 }), /已结束/)
    assert.equal((await store.events(p)).entries.length, 0)
    assert.equal((await store.account(p)).balance, 125)
    await save({
      ...draft,
      title: '战场任务',
      starts: iso(-60000),
      tasks: [{ metric: 'win', label: '赢一局', game: 'battle', goal: 1 }],
    })
    assert.equal((await store.events(q)).entries[0].tasks[0].progress, 0)
    await store.battle({
      id: crypto.randomUUID(),
      room: 1,
      ai: false,
      start: now - 30000,
      end: now - 2000,
      reason: '模拟结算',
      players: [
        { uid: q, outcome: 'win' },
        { uid: owner, outcome: 'loss' },
      ],
    })
    assert.equal((await store.events(q)).entries[0].tasks[0].progress, 1)
    assert.equal((await store.events(p)).entries[0].tasks[0].progress, 0)
    await db.exec('reset role')
    assert.equal(
      (await db.query('select * from points_log where user_id=$1 and match_id is null', [p])).rows.length,
      2,
    )
    let last = ''
    const link = {
      sessionId: crypto.randomUUID(),
      send: (name: string, value: unknown) => {
        last = name + JSON.stringify(value)
      },
    }
    await hall.connect(link, p)
    await hall.action(link, { type: 'saveEvent', draft })
    assert.match(last, /没有管理权限/)
    for (let i = 0; i < 9; i++) await hall.action(link, { type: 'redeem', code: 'badcode' })
    assert.match(last, /频繁/)
    const real = Date.now
    try {
      Date.now = () => BATTLE_AT - 1
      await hall.action(link, { type: 'battleEntry' })
      assert.match(last, /2027/)
      Date.now = () => BATTLE_AT
      await hall.action(link, { type: 'battleEntry' })
      assert.match(last, /battleReady/)
      await db.query('update public.player_reputation set reputation=59 where user_id=$1', [p])
      await hall.action(link, { type: 'battleEntry' })
      assert.match(last, /信誉分不足/)
    } finally {
      Date.now = real
    }
  } finally {
    hall.shutdown()
    await db.close()
  }
})
