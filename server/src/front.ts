import type { Hall, Member } from './hall.ts'
import type { Store } from './store.ts'
import { checkReputation } from '../../shared/src/protocol.ts'
import { BATTLE_AT } from '../../shared/src/events.ts'
import {
  CAP,
  VOTE_MS,
  ROUND_MS,
  RADIUS,
  maps,
  stats,
  tickets,
  distance,
  other,
  naval,
  free,
  clearShot,
  type FrontInfo,
  type FrontState,
  type FrontInput,
  type Side,
} from '../../shared/src/front.ts'
import { requireRule } from './games/board.ts'

function seat(m: Member, slot: number) {
  return {
    m,
    slot,
    team: 0 as Side,
    vote: -1,
    kit: -1,
    kills: 0,
    deaths: 0,
    x: 0,
    z: 0,
    yaw: 0,
    hp: 0,
    shield: 0,
    next: 0,
    expires: 0,
    dx: 0,
    dz: 0,
    fire: false,
    target: -1,
    hit: -1,
    shots: 0,
  }
}
type Soldier = ReturnType<typeof seat>
type Result = Parameters<Store['battle']>[0]
export class Front {
  hall: Hall
  constructor(h: Hall) {
    this.hall = h
  }
  players: Soldier[] = []
  phase: FrontInfo['phase'] = 'wait'
  poll = ''
  until = 0
  match: string | null = null
  map = 0
  result = ''
  started = 0
  attacker: Side = 0
  power: [number, number] = [0, 0]
  progress = 0
  flips = 0
  private last = 0
  private checking = false
  private closed = false
  private timer?: ReturnType<typeof setInterval>
  private retries = new Set<ReturnType<typeof setTimeout>>()
  pending = new Set<string>()
  get field() {
    return maps[this.map]
  }
  info(): FrontInfo {
    return { count: this.players.length, phase: this.phase }
  }
  sync() {
    const s: FrontState = {
      ...this.info(),
      now: Date.now(),
      map: this.map,
      until: this.until,
      match: this.match,
      poll: this.poll,
      result: this.result,
      players: this.players.map(({ m, slot, vote, team, kit, kills, deaths }) => {
        const { name, id, look, badge } = m.account
        return { name, id, look, badge, slot, vote, team, kit, kills, deaths, online: !!m.link }
      }),
    }
    for (const p of this.players) p.m.link?.send('front', s)
  }
  private announce() {
    this.sync()
    this.hall.lobby()
  }
  private gate() {
    requireRule(Date.now() >= BATTLE_AT, '多人战场将于北京时间 2027 年 1 月 1 日 08:00 开启')
  }
  async join(m: Member) {
    this.gate()
    const link = m.link
    checkReputation('battle', await this.hall.store.reputation(m.id))
    if (!link || m.link !== link) return
    requireRule(this.phase === 'wait', '战场正在投票或已开局，请先试试其他房间')
    requireRule(this.players.length < CAP, '战场已满，去其他房间玩一局吧')
    requireRule(!m.front && !m.desk && !m.bay && !this.hall.underground.find(m), '请先离开当前房间')
    m.front = this
    const slot = Array.from({ length: CAP }, (_, i) => i).find(
      (i) => !this.players.some((p) => p.slot === i),
    )!
    this.players.push(seat(m, slot))
    this.announce()
  }
  private async check(list: Soldier[]) {
    this.gate()
    await Promise.all(
      list.map(async (p) => {
        const score = await this.hall.store.reputation(p.m.id)
        if (score < 60) p.m.link?.send('notice', '多人战场需要至少 60 信誉分，当前 ' + score + ' 分')
        requireRule(score >= 60, p.m.account.name + ' 信誉不足 60 分，无法开局')
      }),
    )
    requireRule(
      list.length >= 2 &&
        this.players.length === list.length &&
        list.every((p, i) => p === this.players[i] && p.m.link),
      '座位发生变化或有人断线，请等待所有人就绪',
    )
  }
  async start(m: Member) {
    requireRule(this.players[0]?.m === m && this.phase === 'wait' && !this.checking, '请等待房主发起投票')
    requireRule(this.players.length >= 2, '至少需要两位玩家')
    await this.check(this.players.slice())
    requireRule(this.phase === 'wait', '已在投票中')
    this.poll = crypto.randomUUID()
    this.result = ''
    for (const p of this.players) Object.assign(p, seat(p.m, p.slot))
    this.phase = 'vote'
    this.until = Date.now() + VOTE_MS
    this.announce()
    this.timer = setInterval(() => {
      void this.step(Date.now())
    }, 125)
  }
  vote(m: Member, i: number, poll: string) {
    requireRule(this.phase === 'vote' && Date.now() < this.until && poll === this.poll, '投票已结束')
    requireRule(Number.isInteger(i) && maps[i], '无效地图')
    const p = this.players.find((p) => p.m === m)
    if (!p || p.vote === i) return
    p.vote = i
    this.sync()
  }
  private cancel(msg: string) {
    clearInterval(this.timer)
    this.phase = 'wait'
    this.result = msg
    this.poll = ''
    this.until = 0
    this.announce()
  }
  private async launch() {
    if (this.checking) return
    this.checking = true
    const poll = this.poll
    try {
      const list = this.players.slice()
      await this.check(list)
      if (this.phase !== 'vote' || poll !== this.poll || this.closed) return
      const totals = maps.map((_, i) => list.filter((p) => p.vote === i).length)
      const tied = maps.map((_, i) => i).filter((i) => totals[i] === Math.max(...totals))
      this.map = tied[Math.floor(Math.random() * tied.length)]
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[list[i], list[j]] = [list[j], list[i]]
      }
      list.forEach((p, i) => (p.team = i < Math.floor(list.length / 2) ? 0 : 1))
      this.power = tickets(this.field)
      this.attacker = 0
      this.flips = this.progress = 0
      this.started = this.last = Date.now()
      this.until = this.started + ROUND_MS
      this.phase = 'fight'
      this.match = crypto.randomUUID()
      this.announce()
      this.frame(this.started)
    } catch (e) {
      if (poll === this.poll && this.phase === 'vote')
        this.cancel(
          e instanceof Error && /信誉|座位/.test(e.message) ? e.message : '无法验证信誉，请重新投票',
        )
    } finally {
      this.checking = false
    }
  }
  private unit(p: Soldier) {
    return this.field.forces[p.team].units[p.kit]
  }
  deploy(m: Member, i: number, match: string) {
    const p = this.players.find((p) => p.m === m),
      now = Date.now()
    requireRule(
      this.phase === 'fight' && match === this.match && now < this.until && p && !p.hp,
      '当前无法部署',
    )
    const side = this.field.forces[p.team]
    requireRule(Number.isInteger(i) && side.units[i], '请选择本方可用装备')
    const k = side.units[i].kind
    const index = this.players.filter((q) => q.team === p.team).indexOf(p)
    const offset = [0, -2, 2, -4, 4][index]
    const horizontal = this.field.key === 'volga' || this.field.key === 'midway'
    p.x = side.base.x + (horizontal ? 0 : offset)
    p.z = side.base.z + (horizontal ? offset : 0)
    if (this.field.key === 'omaha' && naval(k)) p.z = 3
    p.yaw = Math.atan2(this.field.objective.x - p.x, this.field.objective.z - p.z)
    p.hp = 100
    p.kit = i
    p.shield = now + 3000
    p.next = p.expires = 0
    p.fire = false
    p.hit = -1
    this.sync()
  }
  input(m: Member, a: FrontInput) {
    if (this.phase !== 'fight' || a.match !== this.match || !Number.isFinite(a.x) || !Number.isFinite(a.z))
      return
    const p = this.players.find((v) => v.m === m)
    if (!p?.hp) return
    const k = this.unit(p).kind
    if (this.field.key === 'omaha' && naval(k) && a.land === true && p.z >= 5) {
      p.kit = 0
      p.z = 8
      p.shield = 0
      this.sync()
    }
    const scale = Math.max(1, Math.hypot(a.x, a.z))
    p.dx = a.x / scale
    p.dz = a.z / scale
    p.fire = a.fire === true
    p.target = Number.isInteger(a.target) ? a.target : -1
    p.expires = Date.now() + 365
  }
  private advance(p: Soldier, dt: number) {
    const k = this.unit(p).kind
    const speed = stats[k].speed * dt
    if (!p.dx && !p.dz) return
    p.yaw = Math.atan2(p.dx, p.dz)
    const steps = Math.max(1, Math.ceil(speed / 0.25))
    for (let n = 0; n < steps; n++) {
      const x = p.x + (p.dx * speed) / steps,
        z = p.z + (p.dz * speed) / steps
      if (free(this.field, k, x, p.z)) p.x = x
      if (free(this.field, k, p.x, z)) p.z = z
    }
  }
  private attack(p: Soldier, now: number) {
    const k = this.unit(p).kind,
      w = stats[k]
    const available = this.players.filter(
      (q) =>
        q.hp &&
        q.m.link &&
        q.team !== p.team &&
        q.shield <= now &&
        distance(p, q) <= w.range &&
        (k === 'plane' ||
          this.unit(q).kind === 'plane' ||
          k === 'ship' ||
          k === 'gun' ||
          clearShot(this.field, p, q)),
    )
    const q =
      available.find((v) => v.slot === p.target) ??
      available.sort((a, b) => distance(p, a) - distance(p, b))[0]
    if (!q) return false
    p.yaw = Math.atan2(q.x - p.x, q.z - p.z)
    p.next = now + w.delay
    p.hit = q.slot
    p.shots++
    p.shield = 0
    const armor = ['tank', 'ship'].includes(this.unit(q).kind)
    const light = k === 'auto' || k === 'rifle' || k === 'boat'
    const bomb = k === 'plane' && p.kit === 2
    if (bomb) p.next = now + 1550
    const damage = bomb ? 62 : Math.round(w.damage * (armor && light ? 0.66 : 1))
    q.hp = Math.max(0, q.hp - damage)
    if (q.hp) return false
    q.kit = -1
    q.expires = 0
    q.deaths++
    p.kills++
    q.m.link?.send('notice', '被 ' + p.m.account.name + ' 击中，请重新选择部署')
    if (this.power[q.team] > 0 && --this.power[q.team] === 0) {
      this.finish(other(q.team), '对方战力耗尽')
    }
    return true
  }
  async step(now: number) {
    if (this.phase === 'vote') {
      if (now >= this.until) await this.launch()
      return
    }
    if (this.phase !== 'fight') return
    if (now >= this.until) {
      this.finish(other(this.attacker), '时间到，防守成功')
      return
    }
    const delta = Math.max(0, (now - this.last) / 1000)
    this.last = now
    const active = this.players.filter((p) => p.m.link && p.hp > 0)
    for (const p of active) if (p.expires >= now) this.advance(p, Math.min(0.2, delta))
    let changed = false
    for (const p of active) {
      if (p.hp && p.expires >= now && p.fire && p.next <= now) changed = this.attack(p, now) || changed
      if (!this.match || this.phase !== 'fight') return
    }
    let rate = 0
    for (const p of active)
      if (p.hp && distance(p, this.field.objective) <= RADIUS) rate += p.team === this.attacker ? 1 : -1
    this.progress = Math.max(0, this.progress + rate * delta)
    if (this.progress >= 100) {
      const old = this.attacker
      this.attacker = other(old)
      this.power[old] = -1
      this.power[this.attacker] = tickets(this.field)[0] * 2
      this.progress = 0
      this.flips++
      for (const p of this.players)
        p.m.link?.send('notice', this.field.forces[old].name + ' 已占领据点，攻守互换')
    }
    if (changed) this.sync()
    this.frame(now)
  }
  private frame(now: number) {
    const a = [
      this.until - now,
      this.attacker,
      ...this.power,
      Math.round(this.progress * 100),
      this.flips,
      now - this.started,
    ]
    for (const p of this.players)
      a.push(
        p.slot,
        Math.round(p.x * 100),
        Math.round(p.z * 100),
        Math.round(p.yaw * 100),
        p.hp,
        p.shield > now ? 1 : 0,
        p.shots,
        p.hit,
        Math.max(0, p.next - now),
      )
    for (const p of this.players) p.m.link?.send('frontFrame', a)
  }
  leave(m: Member) {
    const p = this.players.find((p) => p.m === m)
    if (!p) return
    if (this.phase === 'fight') {
      if (Date.now() >= this.until) this.finish(other(this.attacker), '时间到，防守成功')
      else if (!this.players.some((q) => q !== p && q.team === p.team))
        this.finish(null, '一方全部退出，其他人获得完成奖励', p)
      else this.save([{ uid: m.id, outcome: 'exit' }], '中途退出', false)
    }
    this.players = this.players.filter((q) => q !== p)
    m.front = undefined
    m.link?.send('front', null)
    if (this.phase === 'vote' && this.players.length < 2) {
      this.cancel('人数不足，投票已取消')
      return
    }
    if (!this.players.length && this.phase === 'wait') this.result = ''
    this.announce()
  }
  private finish(winner: Side | null, why: string, quitter?: Soldier) {
    if (this.phase !== 'fight') return
    clearInterval(this.timer)
    this.phase = 'settle'
    this.result =
      this.field.name + ' · ' + (winner === null ? '' : this.field.forces[winner].name + ' 获胜 · ') + why
    this.announce()
    this.save(
      this.players.map((p) => ({
        uid: p.m.id,
        outcome: p === quitter ? 'exit' : winner === null ? 'complete' : winner === p.team ? 'win' : 'loss',
      })),
      this.result,
      true,
    )
  }
  private save(players: Result['players'], reason: string, final: boolean) {
    for (const p of players) this.pending.add(p.uid)
    const run = {
      id: this.match!,
      room: 1,
      ai: false,
      start: this.started,
      end: Math.max(this.started, Math.min(this.until, Date.now())),
      players,
      reason,
    }
    void this.commit(run, final, 0)
  }
  private async commit(data: Result, final: boolean, attempt: number) {
    try {
      await this.hall.store.battle(data)
    } catch {
      if (this.closed) return
      for (const p of data.players)
        this.hall.members.get(p.uid)?.link?.send('notice', '战场结算重试中，请稍等')
      const retry = setTimeout(
        () => {
          this.retries.delete(retry)
          void this.commit(data, final, attempt + 1)
        },
        Math.min(30000, 1000 * 2 ** attempt),
      )
      this.retries.add(retry)
      return
    }
    for (const p of data.players) this.pending.delete(p.uid)
    if (final) {
      this.match = null
      this.phase = 'wait'
      this.poll = ''
      this.until = 0
      if (!this.players.length) this.result = ''
      this.announce()
    }
    await Promise.all(
      data.players.map((p) => {
        const m = this.hall.members.get(p.uid)
        if (m) return this.hall.refresh(m)
      }),
    )
  }
  shutdown() {
    clearInterval(this.timer)
    this.closed = true
    for (const t of this.retries) clearTimeout(t)
  }
}
