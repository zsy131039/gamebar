import test from 'node:test'
import assert from 'node:assert/strict'
import { Hall } from '../server/src/hall.ts'
import { Store } from '../server/src/store.ts'
import { localDb } from './local-db.ts'
import { maps, tickets, free, distance, naval, RADIUS, CAP, deployment } from '../shared/src/front.ts'
import { BATTLE_AT } from '../shared/src/events.ts'
import { setTimeout as sleep } from 'node:timers/promises'

test('五张地图两方全部席位均能抵达目标，舰艇可抵岸', () => {
  for (const f of maps) {
    assert(tickets(f).every((t) => t >= 70))
    for (const faction of f.forces)
      for (const { kind } of faction.units)
        for (let i = 0; i < CAP / 2; i++) {
          const coast = naval(kind) && f.key === 'omaha'
          const start = deployment(f, faction.base, kind, i)
          const label = [f.name, faction.name, kind, i + 1].join(' ')
          assert(free(f, kind, start.x, start.z), label)
          const queue = [start],
            seen = new Set<string>()
          let arrived = false
          for (const p of queue) {
            if (coast ? p.z >= 5 : distance(p, f.objective) < RADIUS) {
              arrived = true
              break
            }
            for (const [dx, dz] of [
              [-1, 0],
              [1, 0],
              [0, -1],
              [0, 1],
            ]) {
              const x = p.x + dx,
                z = p.z + dz,
                key = x + ',' + z
              if (!seen.has(key) && free(f, kind, x, z)) {
                seen.add(key)
                queue.push({ x, z })
              }
            }
          }
          assert(arrived, label)
        }
  }
})

const link = () => ({ sessionId: crypto.randomUUID(), send: (_name: string, _v: unknown) => {} })
test('十人上限、房主、投票门槛、三人分队、重连、阵亡、占领反转、结算及复用', async () => {
  const { db, store, ids } = await localDb()
  const real = Date.now
  const h = new Hall(store),
    f = h.front
  let t = BATTLE_AT - 1
  Date.now = () => t
  const links = ids.slice(0, 4).map(link)
  const ready = async () => {
    for (let i = 0; i < 100 && f.phase !== 'wait'; i++) await sleep(30)
    assert.equal(f.phase, 'wait')
  }
  try {
    for (let i = 0; i < links.length; i++) await h.connect(links[i], ids[i])
    const [a, b, c, d] = links.map((l) => h.session(l)!)
    await assert.rejects(f.join(a), /2027/)
    t++
    const rep = (v: number) =>
      db.query('update public.player_reputation set reputation=$1 where user_id=$2', [v, c.id])
    await rep(59)
    await assert.rejects(f.join(c), /信誉/)
    await rep(60)
    await f.join(a)
    await assert.rejects(f.start(a), /至少/)
    await f.join(b)
    await f.join(c)
    await assert.rejects(f.start(b), /房主/)
    await f.start(a)
    f.vote(a, 2, f.poll)
    await assert.rejects(f.join(d), /投票/)
    await rep(59)
    t += 20000
    await f.step(t)
    assert.equal(f.phase, 'wait')
    await rep(90)
    await f.start(a)
    f.vote(a, 3, f.poll)
    f.vote(a, 0, f.poll)
    f.vote(b, 0, f.poll)
    f.vote(c, 4, f.poll)
    t += 19999
    await f.step(t)
    assert.equal(f.phase, 'vote')
    await db.exec('set role gamebar_server')
    t++
    await f.step(t)
    assert.equal(f.map, 0)
    assert.equal(f.phase, 'fight')
    const atk = f.players.find((p) => !p.team)!,
      def = f.players.filter((p) => p.team)
    assert.equal(def.length, 2)
    for (const p of f.players) f.deploy(p.m, 0, f.match!)
    assert.throws(() => f.deploy(a, 0, f.match!), /部署/)
    h.drop(links[0])
    assert.equal(f.players.length, 3)
    h.resume(links[0])
    assert.equal(h.session(links[0])?.front, f)
    const point = f.field.objective
    Object.assign(atk, point)
    Object.assign(def[0], { x: point.x + 1, z: point.z })
    t += 4000
    await f.step(t)
    assert.equal(f.progress, 0)
    for (let i = 0; i < 3; i++) {
      f.input(atk.m, { type: 'frontInput', match: f.match!, x: 0, z: 0, fire: true, target: def[0].slot })
      await f.step(t)
      t += 1000
    }
    assert.equal(def[0].hp, 0)
    assert.equal(f.power[1], 69)
    f.deploy(def[0].m, 1, f.match!)
    assert.equal(def[0].hp, 100)
    t += 100000
    await f.step(t)
    assert.deepEqual(f.power, [-1, tickets(f.field)[0] * 2])
    assert.equal(f.attacker, 1)
    Object.assign(atk, f.field.forces[0].base)
    def.forEach((p) => Object.assign(p, point))
    t += 50000
    await f.step(t)
    assert.equal(f.attacker, 0)
    assert.equal(f.progress, 0)
    assert.deepEqual(f.power, [tickets(f.field)[0] * 2, -1])
    const id = f.match!
    f.power[0] = 1
    Object.assign(atk, { ...point, hp: 1 })
    f.input(def[0].m, { type: 'frontInput', match: id, x: 0, z: 0, fire: true, target: atk.slot })
    await f.step(t)
    await ready()
    assert.equal((await store.account(atk.m.id)).balance, 10)
    assert.equal((await store.account(def[0].m.id)).balance, 15)
    assert.equal((await store.account(atk.m.id)).rep, 93)
    assert.equal((await store.account(a.id)).history[0].game, 'battle')
    await store.battle({
      id,
      room: 1,
      ai: false,
      start: f.started,
      end: t,
      reason: '重复',
      players: [{ uid: atk.m.id, outcome: 'win' }],
    })
    assert.equal((await store.account(atk.m.id)).balance, 10)
    await f.start(a)
    t += 20000
    await f.step(t)
    const solo = f.players.find((p) => p.team === 0)!
    f.leave(solo.m)
    await ready()
    assert.equal((await store.account(solo.m.id)).streak, 1)
    assert.equal((await store.account(f.players[0].m.id)).history[0].points, 10)
    await f.start(f.players[0].m)
    t += 20000
    await f.step(t)
    const winner = f.players.find((p) => p.team === 1)!
    t = f.until
    await f.step(t)
    await ready()
    assert.equal((await store.account(winner.m.id)).history[0].points, 15)
  } finally {
    Date.now = real
    h.shutdown()
    await db.close()
  }
})
test('战场满员及断线保座', async () => {
  const store = new Store(async () => ({ rows: [{ reputation: 90, data: { friends: [] } }] }))
  const h = new Hall(store),
    real = Date.now
  Date.now = () => BATTLE_AT
  try {
    for (let i = 0; i < 11; i++) {
      const l = link()
      await h.connect(l, String(i))
      const task = h.front.join(h.session(l)!)
      if (i === 10) await assert.rejects(task, /满/)
      else await task
      if (!i) h.drop(l)
    }
    assert.equal(h.front.players.length, 10)
  } finally {
    h.shutdown()
    Date.now = real
  }
})
