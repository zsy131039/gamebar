import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hall } from '../server/src/hall.ts'
import { localDb } from './local-db.ts'
test('频道隔离、限频、原消息取证、人工核实幂等与授权', async () => {
  const { db, store, ids } = await localDb()
  const hall = new Hall(store)
  try {
    const out = ids.map(() => new Map<string, any>())
    const links = ids.map((sessionId, i) => ({
      sessionId,
      send: (name: string, value: unknown) => out[i].set(name, value),
    }))
    for (const link of links) await hall.connect(link, link.sessionId)
    await db.exec('set role gamebar_server')
    await hall.action(links[0], { type: 'say', channel: 'lobby', body: '测试消息' })
    const { line } = out[1].get('line')
    assert.equal(line.author, ids[0])
    await hall.action(links[0], { type: 'say', channel: 'lobby', body: '连发' })
    assert.match(out[0].get('notice'), /太快/)
    await hall.action(links[1], {
      type: 'flag',
      channel: 'lobby',
      reason: '举报测试',
      target: ids[2],
      message: line.id,
    })
    assert.match(out[1].get('notice'), /过期/)
    for (const i of [1, 2]) {
      await hall.action(links[i], {
        type: 'flag',
        channel: 'lobby',
        reason: '举报测试',
        target: ids[0],
        message: line.id,
      })
      assert.match(out[i].get('notice'), /核实/)
    }
    await hall.action(links[2], { type: 'underground' })
    await hall.action(links[3], { type: 'underground' })
    await hall.action(links[3], { type: 'say', channel: 'lobby', body: '私密聊天' })
    assert.match(out[3].get('notice'), /频道/)
    await hall.action(links[3], { type: 'say', channel: 'horror', body: '私密聊天' })
    assert.equal(out[2].get('line').line.body, '私密聊天')
    assert.equal(out[0].get('line').line.body, '测试消息')
    await hall.action(links[1], { type: 'roster' })
    assert.equal(out[1].get('roster').people.length, 4)
    await hall.action(links[2], { type: 'depart' })
    await hall.action(links[3], { type: 'depart' })
    await hall.action(links[4], { type: 'underground' })
    await hall.action(links[4], { type: 'messages' })
    assert.equal(out[4].get('messages').messages.length, 0)
    await db.exec('reset role')
    const reports = await db.query<{ id: string; excerpt: string }>('select id,excerpt from public.reports')
    assert.equal(reports.rows.length, 2)
    for (const r of reports.rows) {
      assert.equal(r.excerpt, '测试消息')
      await db.query('select gamebar_private.review($1,true)', [r.id])
    }
    assert.equal((await store.account(ids[0])).warnings, 1)
    await db.exec('set role authenticated')
    await assert.rejects(
      db.query(
        "insert into reports(user_id,target,incident,channel,reason) values ($1,$2,gen_random_uuid(),'lobby','伪造')",
        [ids[0], ids[1]],
      ),
    )
  } finally {
    hall.shutdown()
    await db.close()
  }
})
