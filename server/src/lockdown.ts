import {
  clear,
  layout,
  nearbyDoor,
  distance,
  floor,
  fuses,
  gate,
  path,
  spawn,
  switchBox,
  type Controls,
  type Cue,
  type Expedition,
  type Pos,
} from '../../shared/src/lockdown.ts'
import { checkReputation } from '../../shared/src/protocol.ts'
import type { Hall, Member } from './hall.ts'
import type { RunResult } from './store.ts'
import { requireRule } from './games/board.ts'
type Runner = Pos & {
  m: Member
  late: boolean
  hits: number
  safe: boolean
  torch: boolean
  ready: number
  yaw: number
  drive: Pos
  until: number
  route: Pos[]
  idle: number
  immune: number
}
const nest = { x: 12.5, z: 7.5 }
const patrol = [nest, { x: 21.5, z: 9.5 }, { x: 19.5, z: 1.5 }, { x: 4.5, z: 5.5 }, { x: 9.5, z: 13.5 }]
function advance(a: Pos, route: Pos[], speed: number) {
  const b = route[0]
  if (!b) return
  const d = distance(a, b)
  if (d <= speed) {
    a.x = b.x
    a.z = b.z
    route.shift()
    return
  }
  a.x += ((b.x - a.x) * speed) / d
  a.z += ((b.z - a.z) * speed) / d
}
function runner(m: Member, late: boolean, now: number): Runner {
  return {
    ...spawn,
    m,
    late,
    idle: now,
    hits: 0,
    safe: false,
    torch: true,
    ready: 0,
    drive: { x: 0, z: 0 },
    until: 0,
    yaw: 0,
    route: [],
    immune: now + 5000,
  }
}
export class Lockdown {
  hall: Hall
  people: Runner[] = []
  prior = new Set<string>()
  pending = new Set<string>()
  retries = new Set<ReturnType<typeof setTimeout>>()
  seed = 0
  opened = 0
  map = layout(0)
  created = 0
  started = 0
  match: string | null = null
  result = ''
  ending = false
  power = false
  fuses = 0
  closeAfter = false
  closed = false
  beast = { ...nest }
  trail: Pos[] = []
  nextPath = 0
  patrol = 1
  stun = 0
  hunt = 0
  danger = 0
  fright = 0
  loop?: ReturnType<typeof setInterval>
  constructor(hall: Hall) {
    this.hall = hall
  }
  get alive() {
    return this.people.filter((p) => p.hits < 3)
  }
  get playing() {
    return !!this.match && !this.ending
  }
  find(m: Member) {
    return this.people.find((p) => p.m === m)
  }
  send(name: string, value: unknown) {
    for (const p of this.people) p.m.link?.send(name, value)
  }
  cue(cue: Cue) {
    this.send('cue', cue)
  }
  sync() {
    const s: Expedition = {
      people: this.people.map(({ m, late, hits, safe }) => {
        const { id, name, badge, look } = m.account
        return { id, name, look, badge, late, hits, safe, online: !!m.link }
      }),
      match: this.match,
      seed: this.seed,
      opened: this.opened,
      started: this.started,
      now: Date.now(),
      fuses: this.fuses,
      power: this.power,
      result: this.result,
      settling: this.ending,
    }
    this.send('expedition', s)
    if (this.match) this.frame(Date.now())
  }
  join(m: Member, now = Date.now()) {
    requireRule(!this.ending && this.people.length < 4, '地下设施已满或正在结算，可以先去桌游大厅')
    requireRule(!this.find(m) && !this.prior.has(m.id), '本局已经参与过，请等待下一局')
    if (!this.people.length) {
      this.created = now
      this.loop = setInterval(() => this.tick(Date.now()), 100)
      this.loop.unref()
    }
    this.people.push(runner(m, this.playing, now))
    this.sync()
    this.hall.lobby()
  }
  async begin(m: Member) {
    requireRule(this.people[0]?.m === m && !this.match, '请等待房主开始')
    const people = this.people.slice()
    await Promise.all(
      people.map(async (p) => checkReputation('horror', await this.hall.store.reputation(p.m.id))),
    )
    requireRule(
      !this.match &&
        this.people.length === people.length &&
        people.every((p, i) => p === this.people[i] && p.m.link && !this.pending.has(p.m.id)),
      '队伍有变化，请稍后开始',
    )
    const now = Date.now()
    this.started = now
    this.seed = crypto.getRandomValues(new Uint32Array(1))[0]
    this.opened = 0
    this.map = layout(this.seed)
    this.match = crypto.randomUUID()
    this.fuses = 0
    this.power = false
    this.result = ''
    this.hunt = 0
    this.stun = 0
    this.trail = []
    this.nextPath = 0
    this.patrol = 1
    this.fright = now + 12500
    this.danger = now + 48000
    this.beast = { ...nest }
    this.people = people.map((p) => runner(p.m, false, now))
    this.sync()
    this.hall.lobby()
  }
  control(m: Member, a: Controls, now = Date.now()) {
    const p = this.find(m)
    if (!this.playing || a.match !== this.match || !p || p.hits >= 3 || p.safe) return
    if (a.type === 'interact') {
      const index = nearbyDoor(p, this.map)
      if (index >= 0) {
        this.opened |= 1 << index
        this.map = layout(this.seed, this.opened)
        this.sync()
        m.link?.send('notice', '隔离门已开启，队友也能通过')
      } else if (!this.objectives(p)) m.link?.send('notice', '靠近保险丝、配电箱、出口或隔离门再互动')
    } else if (a.type === 'move') {
      if (![a.x, a.z, a.heading].every(Number.isFinite)) return
      const length = Math.max(1, Math.hypot(a.x, a.z))
      p.drive = { x: a.x / length, z: a.z / length }
      p.until = now + 350
      p.route = []
      p.yaw = a.heading % (Math.PI * 2)
    } else if (a.type === 'walk') {
      p.until = 0
      if (![a.x, a.z, a.heading].every(Number.isFinite) || !floor(a.x, a.z, this.map.grid)) return
      p.route = path(p, a, this.map.grid)
      p.yaw = a.heading % (2 * Math.PI)
    } else if (a.type === 'torch') p.torch = !p.torch
    else {
      if (p.ready > now) return
      p.ready = now + 4300
      this.cue('gun')
      if (distance(p, this.beast) <= 4.4 && clear(p, this.beast, 0.01, this.map.grid)) {
        this.stun = now + 5100
        this.hunt = 0
        const away = [...patrol].sort((a, b) => distance(p, b) - distance(p, a))[0]
        this.trail = path(this.beast, away, this.map.grid).slice(0, 3)
        this.cue('stun')
      }
    }
    p.idle = now
  }
  frame(now: number) {
    const q = (v: number) => Math.round(v * 100)
    this.send('frame', [
      q(this.beast.x),
      q(this.beast.z),
      now < this.stun ? 2 : now < this.hunt ? 1 : 0,
      ...this.people.flatMap((p) => [
        q(p.x),
        q(p.z),
        q(p.yaw),
        +p.torch,
        Math.max(0, Math.ceil((p.ready - now) / 100)),
      ]),
    ])
  }
  objectives(p: Runner) {
    const near = (pos: Pos) => distance(p, pos) < 0.88 && clear(p, pos, 0.01, this.map.grid)
    for (const [i, f] of fuses.entries())
      if (!(this.fuses & (1 << i)) && near(f)) {
        this.fuses |= 1 << i
        this.cue('fuse')
        this.sync()
        return true
      }
    if (this.fuses === 7 && !this.power && near(switchBox)) {
      this.power = true
      this.cue('power')
      this.sync()
      return true
    }
    if (this.power && near(gate)) {
      p.safe = true
      p.route = []
      this.cue('escape')
      p.until = 0
      this.sync()
      return true
    }
  }
  capture(p: Runner, now: number) {
    p.until = 0
    p.hits++
    p.route = []
    p.immune = now + 12000
    p.m.link?.send('cue', 'caught')
    if (p.hits === 3) this.save([p], 'failed', '第三次被捕', now)
    else Object.assign(p, spawn)
    this.beast = { ...nest }
    this.trail = []
    this.hunt = 0
    this.stun = now + 3500
    this.sync()
  }
  tick(now: number) {
    if (this.ending || !this.people.length) return
    if (now - this.created >= 7200000) {
      if (this.playing) this.finish(false, '设施已关闭，达到两小时上限', now, true)
      else this.destroy('房间已达到两小时上限')
      return
    }
    const lone = this.people[0]
    if (this.people.length === 1 && lone.m.link && !lone.safe && now - lone.idle >= 180000) {
      lone.m.link.send('notice', '单人空闲 180 秒，已离开地下设施')
      this.leave(lone.m, now)
      return
    }
    if (!this.playing) return
    const active = this.alive.filter((p) => !p.safe && p.m.link)
    for (const p of active) {
      if (p.until > now) {
        for (const key of ['x', 'z'] as const) {
          const to = { x: p.x, z: p.z }
          to[key] += p.drive[key] * 0.105
          if (clear(p, to, 0.13, this.map.grid)) p[key] = to[key]
        }
      } else advance(p, p.route, 0.105)
    }
    if (this.check(now)) return
    const targets = active.filter((p) => !p.safe && now >= p.immune)
    if (targets.length && now >= this.fright) {
      this.fright = now + 19000 + Math.random() * 13000
      for (const t of targets) t.m.link?.send('cue', 'scare')
    }
    const closest = targets.sort((a, b) => distance(a, this.beast) - distance(b, this.beast))[0]
    if (closest && now >= this.danger && now >= this.stun) {
      this.hunt = now + 11500
      this.danger = now + 83000
      this.nextPath = 0
      if (distance(this.beast, closest) > 6) {
        const approach = path(closest, this.beast, this.map.grid)
        if (approach[5]) this.beast = { ...approach[5] }
      }
      this.cue('danger')
    }
    if (now < this.stun) advance(this.beast, this.trail, 0.085)
    else if (closest) {
      if (now < this.hunt && now >= this.nextPath) {
        this.trail = path(this.beast, closest, this.map.grid)
        this.nextPath = now + 600
      } else if (now >= this.hunt && !this.trail.length)
        this.trail = path(this.beast, patrol[this.patrol++ % patrol.length], this.map.grid)
      advance(this.beast, this.trail, now < this.hunt ? 0.099 : 0.037)
      if (
        distance(closest, this.beast) < 0.52 &&
        clear(closest, this.beast, 0.01, this.map.grid) &&
        distance(closest, spawn) > 0.95
      ) {
        this.capture(closest, now)
        if (this.check(now)) return
      }
    }
    this.frame(now)
  }
  check(now: number) {
    if (!this.playing) return false
    if (this.alive.every((p) => p.safe)) {
      const won = !!this.alive.length
      this.finish(won, won ? '存活队员已全部撤离' : '没有存活队员', now, false)
      return true
    }
    return false
  }
  leave(m: Member, now = Date.now()) {
    const p = this.find(m)
    if (!p) return
    if (this.playing) {
      this.prior.add(m.id)
      if (p.hits < 3) this.save([p], 'exit', '队员中途退出', now)
    }
    this.people = this.people.filter((v) => v !== p)
    m.link?.send('expedition', null)
    if (this.people.length === 1) this.people[0].idle = now
    if (!this.people.length) {
      clearInterval(this.loop)
      this.loop = undefined
    }
    if (!this.check(now)) this.sync()
    this.hall.lobby()
  }
  save(team: Runner[], outcome: 'failed' | 'escaped' | 'exit', reason: string, now: number) {
    if (!team.length) return
    const record: RunResult = {
      id: this.match!,
      start: this.started,
      end: now,
      reason,
      players: team.map((p) => ({ uid: p.m.id, late: p.late, outcome })),
    }
    for (const p of record.players) this.pending.add(p.uid)
    void this.commit(record)
  }
  async commit(r: RunResult, attempt = 0) {
    try {
      await this.hall.store.lockdown(r)
    } catch {
      if (this.closed) return
      if (!attempt) this.send('notice', '结算连接中断，正在重试')
      const timer = setTimeout(
        () => {
          this.retries.delete(timer)
          void this.commit(r, attempt + 1)
        },
        Math.min(30000, 1000 * 2 ** attempt),
      )
      this.retries.add(timer)
      return
    }
    for (const p of r.players) {
      this.pending.delete(p.uid)
      const m = this.hall.members.get(p.uid)
      if (m) void this.hall.refresh(m)
    }
    this.reset()
  }
  finish(won: boolean, reason: string, now: number, close: boolean) {
    if (!this.playing) return
    this.ending = true
    this.result = reason
    this.closeAfter = close
    this.save(this.alive, won ? 'escaped' : 'failed', reason, now)
    this.sync()
    this.reset()
  }
  reset() {
    if (!this.ending || this.pending.size) return
    this.match = null
    this.ending = false
    this.prior.clear()
    if (this.closeAfter) {
      this.destroy(this.result)
      return
    }
    this.people = this.people.map((p) => runner(p.m, false, Date.now()))
    this.fuses = 0
    this.power = false
    this.sync()
    this.hall.lobby()
    if (!this.people.length) this.result = ''
  }
  destroy(reason: string) {
    this.send('notice', reason)
    this.send('expedition', null)
    this.people = []
    clearInterval(this.loop)
    this.loop = undefined
    this.result = ''
    this.hall.lobby()
  }
  shutdown() {
    this.closed = true
    clearInterval(this.loop)
    for (const t of this.retries) clearTimeout(t)
  }
}
