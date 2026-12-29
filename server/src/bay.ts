import type { Hall, Member } from './hall.ts'
import { requireRule } from './games/board.ts'
import { checkReputation } from '../../shared/src/protocol.ts'
import {
  HIDE_SECONDS,
  HIDE_CAPACITY,
  PREP_SECONDS,
  pier,
  bayGrid as grid,
  type BayAction,
  type BayState,
} from '../../shared/src/bay.ts'
import { clear, path, distance, type Pos } from '../../shared/src/lockdown.ts'
import type { Store } from './store.ts'

function runner(slot: number) {
  return { slot, ...pier, caught: false, yaw: 0, vx: 0, vz: 0, until: 0, route: [] as Pos[], lastTap: 0 }
}
type Runner = ReturnType<typeof runner>
type Player = Runner & { m: Member }
const open = (a: Pos, b: Pos) => clear(a, b, 0.02, grid)
const visible = (a: Pos, b: Pos) => distance(a, b) < 6.7 && open(a, b)
type Receipt = Parameters<Store['bay']>[0]
export class Bay {
  hall: Hall
  id: number
  constructor(h: Hall, id: number) {
    this.hall = h
    this.id = id
  }
  players: Player[] = []
  seeker: Runner = runner(8)
  match: string | null = null
  previous: string | null = null
  result = ''
  started = 0
  settling = false
  pending = new Set<string>()
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private loop?: ReturnType<typeof setInterval>
  private last = 0
  private patrol: Pos[] = []
  private closed = false
  get remaining() {
    return this.players.filter((p) => p !== this.seeker && !p.caught)
  }
  get bot() {
    return this.seeker.slot === 8
  }
  info() {
    return { id: this.id, count: this.players.length, playing: !!this.match }
  }
  sync(now = Date.now()) {
    const state: BayState = {
      ...this.info(),
      match: this.match,
      previous: this.previous,
      result: this.result,
      started: this.started,
      now,
      settling: this.settling,
      seeker: this.seeker.slot,
      players: this.players.map(({ slot, caught, m }) => {
        const { id, name, badge, look } = m.account
        return { id, name, badge, look, slot, online: !!m.link, caught }
      }),
    }
    for (const p of this.players) p.m.link?.send('bay', state)
    if (this.match && !this.settling) this.frames(now)
  }
  join(m: Member) {
    requireRule(!this.match, '这间房已经开局，请选择另一间或等待下一局')
    requireRule(this.players.length < HIDE_CAPACITY, '房间已满，请试试另一间')
    const slot = Array.from({ length: HIDE_CAPACITY }, (_, i) => i).find(
      (i) => !this.players.some((p) => p.slot === i),
    )!
    m.bay = this
    this.players.push({ ...runner(slot), m })
    this.sync()
    this.hall.lobby()
  }
  async start(m: Member) {
    const list = this.players.slice()
    requireRule(list[0]?.m === m && !this.match, '请等待房主开始')
    await Promise.all(
      list.map(async (p) => {
        const score = await this.hall.store.reputation(p.m.id)
        try {
          checkReputation('hide', score)
        } catch (e) {
          const msg = (e as Error).message
          p.m.link?.send('notice', msg)
          throw Error('玩家 ' + p.m.account.name + ' 信誉不足 30 分，暂时无法开局')
        }
      }),
    )
    requireRule(
      !this.match &&
        list.length === this.players.length &&
        list.every((p, i) => p === this.players[i] && p.m.link),
      '座位已变化或有玩家断线，请稍后再试',
    )
    this.started = this.last = Date.now()
    this.match = crypto.randomUUID()
    this.result = ''
    this.seeker = list.length === 1 ? runner(8) : list[Math.floor(Math.random() * list.length)]
    this.patrol = []
    for (const p of list) {
      Object.assign(p, runner(p.slot))
      if (p !== this.seeker) {
        const k = this.remaining.indexOf(p)
        p.x = 9.42 + (k % 3)
        p.z = 6.37 + Math.floor(k / 3) * 0.65
      }
    }
    this.sync()
    this.hall.lobby()
    this.loop = setInterval(() => this.step(Date.now()), 100)
  }
  control(m: Member, a: Extract<BayAction, { type: 'bayMove' | 'bayWalk' }>) {
    const p = this.players.find((p) => p.m === m),
      now = Date.now()
    if (
      !p ||
      !this.match ||
      this.match !== a.match ||
      this.settling ||
      p.caught ||
      !Number.isFinite(a.x) ||
      !Number.isFinite(a.z)
    )
      return
    if (p === this.seeker && now < this.started + PREP_SECONDS * 1000) return
    if (a.type === 'bayWalk') {
      if (now - p.lastTap < 160 || a.x < 1 || a.x > 20 || a.z < 1 || a.z > 15) return
      p.lastTap = now
      const center = (v: number) => Math.floor(v) + Math.max(0.16, Math.min(0.84, v % 1))
      p.route = path(p, { x: center(a.x), z: center(a.z) }, grid)
      p.until = 0
    } else {
      const norm = Math.max(1, Math.hypot(a.x, a.z))
      p.vx = a.x / norm
      p.vz = a.z / norm
      p.until = now + 350
      p.route = []
    }
  }
  private steerBot() {
    const bot = this.seeker,
      target = this.remaining[0]
    if (!target) return
    if (visible(bot, target)) {
      bot.route = path(bot, target, grid)
    } else if (!bot.route.length) {
      // 巡查海边各条小路。只在有视线时记住目标最后的位置。
      if (!this.patrol.length) {
        for (const z of [1, 4, 6, 9, 12, 14]) {
          const row = []
          for (const x of [1, 4, 7, 10, 13, 16, 19]) {
            if (grid[z][x] === '.') row.push({ x: x + 0.5, z: z + 0.5 })
          }
          this.patrol.push(...(z % 2 ? row : row.reverse()))
        }
        const shift = Math.floor(Math.random() * this.patrol.length)
        this.patrol.push(...this.patrol.splice(0, shift))
      }
      bot.route = path(bot, this.patrol.shift()!, grid)
    }
  }
  private advance(p: Runner, now: number, dt: number) {
    const step = dt * (p === this.seeker ? (this.bot ? 1.42 : 1.58) : 1.28)
    while (p.route.length && distance(p, p.route[0]) < 0.008) p.route.shift()
    const next = p.route[0]
    let dx = 0,
      dz = 0
    if (next) {
      const k = Math.min(1, step / distance(p, next))
      dx = (next.x - p.x) * k
      dz = (next.z - p.z) * k
    } else if (now <= p.until) {
      dx = p.vx * step
      dz = p.vz * step
    }
    if (!dx && !dz) return
    p.yaw = Math.atan2(dx, dz)
    const dest = { x: p.x + dx, z: p.z + dz }
    if (clear(p, dest, 0.13, grid)) {
      p.x = dest.x
      p.z = dest.z
    } else {
      if (clear(p, { x: dest.x, z: p.z }, 0.13, grid)) p.x = dest.x
      if (clear(p, { x: p.x, z: dest.z }, 0.13, grid)) p.z = dest.z
      if (next) p.route = []
    }
  }
  private frames(now: number) {
    const ready = now - this.started >= PREP_SECONDS * 1000
    const active = [this.seeker, ...this.remaining]
    for (const p of this.players) {
      if (!p.m.link) continue
      // 被抓后跟随寻找者，无法借观战查看暗处的其他玩家。
      const eye = p.caught ? this.seeker : p
      const data = [now - this.started]
      for (const q of active) {
        if (eye !== q && ((eye === this.seeker && !ready) || !visible(eye, q))) continue
        data.push(q.slot, Math.round(q.x * 1000), Math.round(q.z * 1000), Math.round(q.yaw * 100))
      }
      p.m.link.send('bayFrame', data)
    }
  }
  step(now: number) {
    if (!this.match || this.settling) return
    const elapsed = now - this.started
    if (elapsed >= HIDE_SECONDS * 1000) return this.finish('时间到，躲藏方胜利', 'hide')
    const dt = Math.max(0, Math.min(0.16, (now - this.last) / 1000))
    this.last = now
    const ready = elapsed >= PREP_SECONDS * 1000
    for (const p of this.players)
      if (!p.caught && p.m.link && (ready || p !== this.seeker)) this.advance(p, now, dt)
    if (ready && this.bot) {
      this.steerBot()
      this.advance(this.seeker, now, dt)
    }
    if (ready && (this.bot || (this.seeker as Player).m.link)) {
      let changed = false
      for (const h of this.remaining) {
        if (distance(h, this.seeker) > 0.59 || !open(h, this.seeker)) continue
        h.caught = true
        changed = true
        for (const p of this.players) p.m.link?.send('notice', h.m.account.name + ' 被找到了')
      }
      if (!this.remaining.length) return this.finish('全部找到，寻找方胜利', 'seek')
      if (changed) return this.sync(now)
    }
    this.frames(now)
  }
  leave(m: Member) {
    const p = this.players.find((p) => p.m === m)
    if (!p) return
    if (this.match && !this.settling) {
      if (Date.now() - this.started >= HIDE_SECONDS * 1000) this.step(Date.now())
      else if (p === this.seeker || (!p.caught && this.remaining.length === 1)) {
        this.finish(m.account.name + ' 退出，本局结束', 'complete', p)
      } else this.save([{ uid: m.id, outcome: 'exit' }], m.account.name + ' 中途退出', false)
    }
    this.players = this.players.filter((v) => v !== p)
    m.bay = undefined
    m.link?.send('bay', null)
    if (!this.match && !this.players.length) {
      this.previous = null
      this.result = ''
    }
    this.sync()
    this.hall.lobby()
  }
  private finish(reason: string, winner: 'seek' | 'hide' | 'complete', quitter?: Player) {
    clearInterval(this.loop)
    this.settling = true
    this.result = reason
    this.sync()
    this.save(
      this.players.map((p) => ({
        uid: p.m.id,
        outcome:
          p === quitter
            ? 'exit'
            : winner === 'complete'
              ? 'complete'
              : (winner === 'seek') === (p === this.seeker)
                ? 'win'
                : 'loss',
      })),
      reason,
      true,
    )
  }
  private save(players: Receipt['players'], reason: string, final: boolean) {
    const data: Receipt = {
      id: this.match!,
      room: this.id,
      ai: this.bot,
      start: this.started,
      end: Math.max(this.started, Math.min(Date.now(), this.started + HIDE_SECONDS * 1000)),
      reason,
      players,
    }
    for (const p of players) this.pending.add(p.uid)
    void this.commit(data, final, 0)
  }
  private async commit(run: Receipt, final: boolean, attempt: number) {
    try {
      await this.hall.store.bay(run)
    } catch {
      if (this.closed) return
      for (const p of run.players)
        this.hall.members.get(p.uid)?.link?.send('notice', '正在重试海湾结算，请稍候')
      const retry = setTimeout(
        () => {
          this.timers.delete(retry)
          void this.commit(run, final, attempt + 1)
        },
        Math.min(30000, 1000 * 2 ** attempt),
      )
      this.timers.add(retry)
      return
    }
    for (const p of run.players) this.pending.delete(p.uid)
    if (final) {
      this.previous = this.players.length ? run.id : null
      if (!this.players.length) this.result = ''
      this.match = null
      this.settling = false
      this.seeker = runner(8)
      this.players.forEach((p) => (p.caught = false))
      this.sync()
      this.hall.lobby()
    }
    await Promise.all(
      run.players.map((p) => {
        const member = this.hall.members.get(p.uid)
        if (member) return this.hall.refresh(member)
      }),
    )
  }
  shutdown() {
    this.closed = true
    clearInterval(this.loop)
    for (const t of this.timers) clearTimeout(t)
  }
}
