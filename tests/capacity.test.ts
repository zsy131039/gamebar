import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hall } from '../server/src/hall.ts'
import { Store } from '../server/src/store.ts'
test('默认上限 50，同时入场、十桌全满、断线保留名额、释放再入', async (t) => {
  const store = new Store(async (q, args) => ({
    rows: [
      q.includes('reputation')
        ? { reputation: 90 }
        : { data: { id: args![0], name: '测试玩家', friends: [] } },
    ],
  }))
  const hall = new Hall(store)
  t.after(() => hall.shutdown())
  const links = Array.from({ length: 51 }, (_, i) => ({
    sessionId: String(i),
    send: (_event: string, _payload: unknown) => {},
  }))
  const arrivals = await Promise.allSettled(links.map((l) => hall.connect(l, l.sessionId)))
  assert.equal(arrivals.filter((a) => a.status === 'fulfilled').length, 50)
  for (let i = 0; i < 40; i++)
    await hall.action(links[i], {
      type: 'join',
      id: Math.floor(i / 4) + 1,
      game: i % 4 === 0 ? 'five' : undefined,
      watch: i % 4 >= 2,
    })
  assert(hall.desks.every((d) => d.people.length === 4 && d.players.length === 2))
  hall.drop(links[2])
  await assert.rejects(hall.connect(links[50], '50'), /已满/)
  hall.resume(links[2])
  assert.equal(hall.desks[0].people.length, 4)
  hall.disconnect(links[2])
  await hall.connect(links[50], '50')
  assert.equal(hall.members.size, 50)
})
