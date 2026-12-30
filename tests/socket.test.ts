import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { Client, type Room } from '@colyseus/sdk'
import type { Action, Table, Account, Lobby } from '../shared/src/protocol.ts'
import { fixture } from './fixture.ts'
async function until(predicate: () => boolean, label: string) {
  for (let i = 0; i < 150; i++) {
    if (predicate()) return
    await delay(35)
  }
  throw Error('未收到 ' + label)
}
function monitor(r: Room) {
  const p = {
    room: r,
    notice: '',
    table: null as Table | null,
    lobby: null as Lobby | null,
    account: null as Account | null,
    send: (a: Action) => r.send('act', a),
  }
  r.reconnection.enabled = false
  r.onMessage('expedition', () => {})
  r.onMessage('bay', () => {})
  r.onMessage('front', () => {})
  r.onMessage('lobby', (v) => (p.lobby = v))
  r.onMessage('table', (v) => (p.table = v))
  r.onMessage('account', (v) => (p.account = v))
  r.onMessage('notice', (v) => (p.notice = v))
  return p
}
test('本地 HTTPS 入场、WSS 联机、断线续座、观战与数据库结算', { timeout: 100000 }, async (t) => {
  const f = await fixture()
  t.after(() => f.close())
  const api = new Client('wss://127.0.0.1:' + f.port)
  const join = async (i: number) => monitor(await api.joinById('gamebar', { access: f.ids[i] }))
  await assert.rejects(join(7))
  const a = await join(0),
    b = await join(1),
    s = await join(2),
    v = await join(3)
  await assert.rejects(join(4))
  await until(() => a.lobby?.rooms.length === 10, '十张桌')
  a.send({ type: 'join', id: 1, game: 'five' })
  await until(() => !!a.table, '首桌')
  b.send({ type: 'join', id: 1 })
  s.send({ type: 'join', id: 1, watch: true })
  v.send({ type: 'join', id: 1, watch: true })
  await until(() => a.table?.people.length === 4, '满桌')
  a.send({ type: 'start' })
  await until(() => !!s.table?.match, '开局')
  const mid = s.table!.match!
  s.send({ type: 'play', move: { at: 12 }, match: mid, step: 0 })
  await until(() => s.notice.includes('观战'), '拒绝观战操作')
  const token = b.room.reconnectionToken
  b.room.connection.close(4100, 'testing')
  await until(() => !!a.table?.people.some((m) => !m.online), '掉线')
  const b2 = monitor(await api.reconnect(token))
  assert.equal(b2.room.sessionId, b.room.sessionId)
  await until(() => b2.table?.match === mid, '恢复局面')
  for (const [step, at] of [0, 15, 1, 16, 2, 17, 3, 18, 4].entries()) {
    const turn = step % 2 ? b2 : a
    turn.send({ type: 'play', move: { at }, step, match: mid })
    await until(() => s.table?.state?.step === step + 1, '观战同步' + step)
  }
  await until(() => a.account?.score === 15 && b2.account?.score === 10, '结算')
  assert.equal(s.account?.score, 0)
  assert.equal((await f.store.account(f.ids[2])).history.length, 0)
  assert.equal(a.table?.playing, false)
  await Promise.all([a, b2, s, v].map((p) => p.room.leave()))
})
