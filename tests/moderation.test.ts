import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from './local-db.ts'
import { Hall } from '../server/src/hall.ts'
import type { Moderation } from '../shared/src/protocol.ts'

test('管理权限绑定 UUID，操作留痕，警告和核实不重复，禁言、封禁与过期重连', async () => {
  const {
    db,
    ids: [admin, target, reporter],
    store,
  } = await localDb()
  const hall = new Hall(store)
  const messages: string[] = []
  const link = () => ({
    sessionId: crypto.randomUUID(),
    send: (key: string, v: unknown) => messages.push(key + ':' + JSON.stringify(v)),
  })
  const a = link(),
    b = link()
  try {
    await assert.rejects(
      db.query("update profiles set username='admin' where user_id=$1", [target]),
      /名称已保留/,
    )
    await db.query('insert into gamebar_private.staff values ($1)', [admin])
    await db.query("update profiles set username='admin' where user_id=$1", [admin])
    await db.exec('set role anon')
    assert.equal(
      (await db.query<{ email: string }>("select game_admin_address('LAB-000-DEV') as email")).rows[0].email,
      'seat0@example.invalid',
    )
    assert.equal(
      (await db.query<{ email: string | null }>("select game_admin_address('BAD-000-KEY') as email")).rows[0]
        .email,
      null,
    )
    await db.exec('set role authenticated')
    await assert.rejects(store.dashboard(admin), /permission denied/)
    await assert.rejects(db.query('select * from gamebar_private.staff'), /permission denied/)
    await db.exec('reset role')
    const rid = crypto.randomUUID()
    await db.query(
      "insert into reports(id,user_id,target,reason,channel,incident,excerpt,message_id) values ($1,$2,$3,'测试举报','lobby',$4,'消息原文',$5)",
      [rid, reporter, target, crypto.randomUUID(), crypto.randomUUID()],
    )
    await db.exec('set role gamebar_server')
    const mod = (op: Moderation['op'], amount?: number, report?: string): Moderation => ({
      type: 'moderate',
      target,
      op,
      amount,
      report,
      reason: '测试记录',
    })
    await assert.rejects(store.dashboard(target), /没有管理权限/)
    await assert.rejects(store.moderate(target, mod('rep', 100)), /没有管理权限/)
    await assert.rejects(store.moderate(admin, mod('rep', 121)), /信誉/)
    await assert.rejects(store.moderate(admin, mod('balance', -1)), /积分/)
    await assert.rejects(store.moderate(admin, mod('ban', 0)), /期限/)
    await hall.connect(a, admin)
    await hall.connect(b, target)
    await hall.action(b, mod('warn'))
    assert.match(messages.at(-1)!, /没有管理权限/)
    await hall.action(a, { type: 'dashboard' })
    assert.match(messages.at(-1)!, /消息原文/)
    for (const action of [mod('balance', 77), mod('rep', 66), mod('warn'), mod('verify', undefined, rid)])
      await hall.action(a, action)
    const account = await store.account(target)
    assert.deepEqual([account.balance, account.score, account.rep, account.warnings], [77, 0, 66, 2])
    await assert.rejects(store.moderate(admin, mod('warn')), /两次警告/)
    await assert.rejects(store.moderate(admin, mod('verify', undefined, rid)), /举报已处理/)
    await hall.action(a, mod('mute', 5))
    await hall.action(b, { type: 'say', channel: 'lobby', body: '测试' })
    assert.match(messages.at(-1)!, /禁言/)
    await hall.action(a, mod('unmute'))
    assert.equal((await store.account(target)).mutedUntil, undefined)
    await hall.action(b, { type: 'join', id: 1, game: 'five' })
    assert.equal(hall.desks[0].size, 1)
    await hall.action(a, mod('ban', 20))
    assert.equal(hall.desks[0].size, 0)
    assert(!hall.members.has(target))
    assert((await store.account(target)).bannedUntil)
    await hall.connect(link(), target)
    assert.match(messages.at(-1)!, /^banned:/)
    await hall.action(b, { type: 'bayJoin', id: 1 })
    assert.equal(hall.bays[0].players.length, 0)
    await hall.action(a, mod('unban'))
    await hall.connect(link(), target)
    assert(hall.members.has(target))
    await hall.action(a, mod('ban', 1))
    await db.exec(
      "reset role; update gamebar_private.restrictions set banned_until=now()-interval '1 second'",
    )
    assert.equal((await store.account(target)).bannedUntil, undefined)
    assert.equal((await db.query('select * from gamebar_private.admin_log')).rows.length, 9)
  } finally {
    hall.shutdown()
    await db.close()
  }
})
