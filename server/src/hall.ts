import {
  GRACE_SECONDS,
  LIMIT_SECONDS,
  TABLES,
  checkReputation,
  games,
  seats,
  type Account,
  type Action,
  type Game,
  type Lobby,
  type Seat,
  type Summary,
  type Table,
} from '../../shared/src/protocol.ts'
import { Five, requireRule, type Outcome } from './games/board.ts'
import { Go } from './games/go.ts'
import { Chess } from './games/chess.ts'
import { Landlord } from './games/cards.ts'
import { Store, friendly, type Settlement } from './store.ts'
import { BATTLE_AT, type EventWrite } from '../../shared/src/events.ts'
export { GRACE_SECONDS }
const engines = { five: Five, go: Go, chess: Chess, cards: Landlord }
type Link = { sessionId: string; send: (name: string, payload: unknown) => void }
import { Social } from './social.ts'
import { Bay } from './bay.ts'
import { Front } from './front.ts'
import { HIDE_ROOMS } from '../../shared/src/bay.ts'
import { Lockdown } from './lockdown.ts'
export type Member = {
  id: string
  account: Account
  link: Link | null
  session: string
  desk?: Desk
  bay?: Bay
  front?: Front
  watch: boolean
  busy: boolean
}
class Desk {
  id: number
  game: Game | null = null
  ai = false
  people: Member[] = []
  participants: string[] = []
  engine?: Five | Go | Chess | Landlord
  match: string | null = null
  start = 0
  until = 0
  timer?: ReturnType<typeof setTimeout>
  result = ''
  pending?: Settlement
  constructor(id: number) {
    this.id = id
  }
  get players() {
    return this.people.filter((m) => !m.watch)
  }
  get host() {
    return this.players[0]
  }
  get size() {
    return this.players.length + Number(this.ai)
  }
  summary(): Summary {
    return {
      id: this.id,
      game: this.game,
      ai: this.ai,
      players: this.size,
      watchers: this.people.length - this.players.length,
      host: this.host?.account.name,
      playing: !!this.match,
    }
  }
  update() {
    const people: Seat[] = this.people.map((m) => {
      const { id, name, badge, look } = m.account
      return { id, name, badge, look, online: !!m.link, watch: m.watch }
    })
    for (const m of this.people) {
      const table: Table = {
        ...this.summary(),
        people,
        state: this.engine?.view(m.watch ? -1 : this.participants.indexOf(m.id)) ?? null,
        match: this.match,
        until: this.until,
        settling: !!this.pending,
        result: this.result,
        aiSource: this.engine instanceof Go && this.ai ? this.engine.source : '',
      }
      m.link?.send('table', { ...table, now: Date.now() })
    }
  }
}
export class Hall {
  bays = Array.from({ length: HIDE_ROOMS }, (_, i) => new Bay(this, i + 1))
  underground = new Lockdown(this)
  front = new Front(this)
  social = new Social(this)
  members = new Map<string, Member>()
  desks = Array.from({ length: TABLES }, (_, i) => new Desk(i + 1))
  store: Store
  max: number
  constructor(store: Store, max = 50) {
    this.store = store
    this.max = max
  }
  private accessRevision = 0
  async connect(link: Link, id: string) {
    requireRule(this.members.size < this.max || this.members.has(id), '大厅已满，请稍后再试，已有座位可重连')
    let revision: number, account: Account
    do {
      revision = this.accessRevision
      account = await this.store.account(id)
    } while (revision !== this.accessRevision)
    if (account.bannedUntil) {
      link.send('banned', account.bannedUntil)
      return
    }
    requireRule(!this.members.has(id), '账号已在线或正在保座，请回原标签页重连，或等待 90 秒')
    requireRule(this.members.size < this.max, '大厅已满，请稍后再试，已有座位可重连')
    this.members.set(id, { link, session: link.sessionId, account, id, watch: false, busy: false })
    link.send('account', account)
    link.send('table', null)
    link.send('expedition', null)
    link.send('bay', null)
    link.send('front', null)
    this.lobby()
  }
  lobby() {
    this.social.prune()
    const rooms = this.desks.map((d) => d.summary())
    const online = [...this.members.values()].filter((m) => m.link).length
    for (const { account, link } of this.members.values()) {
      if (!link) continue
      const state: Lobby = {
        serverNow: Date.now(),
        front: this.front.info(),
        bays: this.bays.map((b) => b.info()),
        underground: { count: this.underground.people.length, playing: this.underground.playing },
        rooms,
        online,
        max: this.max,
        friends: account.friends
          .filter((f) => f.relation === 'friend' && this.members.get(f.id)?.link)
          .map((f) => f.id),
      }
      link.send('lobby', state)
    }
  }
  session(link: Link) {
    return [...this.members.values()].find((m) => m.session === link.sessionId)
  }
  drop(link: Link) {
    const m = this.session(link)
    if (!m || m.link !== link) return
    m.link = null
    m.desk?.update()
    m.bay?.sync()
    m.front?.sync()
    if (this.underground.find(m)) this.underground.sync()
    this.lobby()
  }
  resume(link: Link) {
    const m = this.session(link)
    requireRule(m, '座位已过期')
    m.link = link
    link.send('account', m.account)
    if (m.desk) m.desk.update()
    else link.send('table', null)
    if (m.bay) m.bay.sync()
    else link.send('bay', null)
    if (m.front) m.front.sync()
    else link.send('front', null)
    if (this.underground.find(m)) this.underground.sync()
    else link.send('expedition', null)
    this.lobby()
    void this.refresh(m)
  }
  disconnect(link: Link) {
    const m = this.session(link)
    if (!m || (m.link && m.link !== link)) return
    m.link = null
    m.front?.leave(m)
    m.bay?.leave(m)
    this.underground.leave(m)
    this.leave(m)
    this.members.delete(m.id)
    this.lobby()
  }
  async reviewChanged(id: string) {
    const m = this.members.get(id)
    if (m) {
      await this.refresh(m)
      m.link?.send('notice', '信誉记录已更新，可在记录中查看')
    }
  }
  private block(m: Member, until: string) {
    if (this.members.get(m.id) !== m) return
    m.link?.send('banned', until)
    m.account.bannedUntil = until
    m.link = null
    m.front?.leave(m)
    m.bay?.leave(m)
    this.underground.leave(m)
    this.leave(m)
    this.members.delete(m.id)
    this.lobby()
  }
  private reads = new WeakMap<Member, number>()
  private background = new WeakSet<Member>()
  async refresh(m: Member) {
    const version = (this.reads.get(m) || 0) + 1
    this.reads.set(m, version)
    try {
      const next = await this.store.account(m.id)
      if (this.reads.get(m) !== version || this.members.get(m.id) !== m) return
      if (next.bannedUntil) {
        this.block(m, next.bannedUntil)
        return
      }
      m.account = next
      m.link?.send('account', m.account)
    } catch {
      m.link?.send('notice', '资料同步失败，请稍后刷新')
    }
  }
  private attempts = new Map<string, number[]>()
  private listing = new WeakMap<Link, { again: boolean }>()
  private async eventList(m: Member, link: Link) {
    const current = this.listing.get(link)
    if (current) {
      current.again = true
      return
    }
    const job = { again: false }
    this.listing.set(link, job)
    try {
      do {
        job.again = false
        const board = await this.store.events(m.id)
        if (m.link === link && !job.again) link.send('events', board)
      } while (job.again && m.link === link)
    } catch (e) {
      link.send('eventStatus', { op: 'events', ok: false, message: friendly(e) })
    } finally {
      this.listing.delete(link)
    }
  }
  private async eventWrite(m: Member, link: Link, a: EventWrite) {
    const send = (ok: boolean, message: string) => link.send('eventStatus', { op: a.type, ok, message })
    if (m.busy) return send(false, '上一次操作还在处理，请稍等')
    m.busy = true
    try {
      if (a.type === 'saveEvent') requireRule(m.account.admin, '没有管理权限')
      if (a.type === 'redeem') {
        const now = Date.now(),
          recent = (this.attempts.get(m.id) || []).filter((t) => t > now - 60000)
        requireRule(recent.length < 8, '兑换过于频繁，请稍后再试')
        this.attempts.set(m.id, [...recent, now])
      }
      const message = await this.store.eventAction(m.id, a)
      if (a.type === 'saveEvent') {
        for (const other of this.members.values()) if (other !== m) other.link?.send('eventsChanged', true)
      }
      if (a.type === 'claim' || a.type === 'redeem') await this.refresh(m)
      send(true, message)
    } catch (e) {
      send(false, friendly(e))
    } finally {
      m.busy = false
    }
  }
  async action(link: Link, a: Action) {
    const m = this.session(link)
    if (!m || m.link !== link) return
    if (m.account.bannedUntil) return
    if (a?.type === 'frontInput') return m.front?.input(m, a)
    if (a?.type === 'events') return this.eventList(m, link)
    if (a?.type === 'saveEvent' || a?.type === 'claim' || a?.type === 'redeem' || a?.type === 'checkin')
      return this.eventWrite(m, link, a)
    if (a?.type === 'battleEntry') {
      try {
        requireRule(Date.now() >= BATTLE_AT, '多人战场将于北京时间 2027 年 1 月 1 日 08:00 开启')
        checkReputation('battle', await this.store.reputation(m.id))
        if (m.link === link) link.send('battleReady', true)
      } catch (e) {
        link.send('notice', friendly(e))
      }
      return
    }
    if (a?.type === 'say' && m.account.mutedUntil && Date.parse(m.account.mutedUntil) > Date.now()) {
      link.send(
        'notice',
        '你已被禁言，' +
          new Date(m.account.mutedUntil).toLocaleString('zh-CN', {
            timeZone: 'Asia/Shanghai',
            hour12: false,
          }) +
          ' 解除（北京时间）',
      )
      return
    }
    if (a && (a.type === 'bayMove' || a.type === 'bayWalk')) return m.bay?.control(m, a)
    if (
      a &&
      (a.type === 'move' ||
        a.type === 'interact' ||
        a.type === 'walk' ||
        a.type === 'shoot' ||
        a.type === 'torch')
    ) {
      this.underground.control(m, a)
      return
    }
    if (a && (a.type === 'roster' || a.type === 'messages' || a.type === 'say' || a.type === 'flag')) {
      try {
        await this.social.handle(m, a)
      } catch (err) {
        link.send('notice', friendly(err))
      }
      return
    }
    // 浏览榜单不占用对局操作锁，不向其他房间广播。
    if (a?.type === 'refresh') {
      if (this.background.has(m) || m.busy) return
      this.background.add(m)
      try {
        await this.refresh(m)
      } finally {
        this.background.delete(m)
      }
      return
    }
    if (m.busy) {
      link.send('notice', '上一次操作还在处理，请稍等')
      return
    }
    m.busy = true
    try {
      requireRule(a && typeof a === 'object', '无效操作')
      if (a.type === 'dashboard' || a.type === 'moderate') {
        requireRule(m.account.admin, '没有管理权限')
        if (a.type === 'moderate') {
          const result = await this.store.moderate(m.id, a)
          this.accessRevision++
          link.send('notice', result.message)
          const target = this.members.get(a.target)
          if (target && a.op === 'ban' && result.deadline) {
            this.block(target, result.deadline)
          } else if (target) {
            if (a.op === 'mute' || a.op === 'unmute') target.account.mutedUntil = result.deadline ?? undefined
            await this.refresh(target)
            if (!['verify', 'reject'].includes(a.op))
              target.link?.send('notice', result.message + ' · ' + a.reason)
          }
        }
        const data = await this.store.dashboard(m.id)
        for (const p of data.players) p.online = !!this.members.get(p.id)?.link
        link.send('dashboard', data)
        return
      }
      const d = m.desk
      const u = this.underground
      if (a.type === 'begin') return await u.begin(m)
      if (a.type === 'depart') return u.leave(m)
      if (a.type === 'bayStart') return await m.bay?.start(m)
      if (a.type === 'bayLeave') return m.bay?.leave(m)
      if (a.type === 'frontLeave') return m.front?.leave(m)
      if (a.type === 'frontVote') return await m.front?.start(m)
      if (a.type === 'ballot') return m.front?.vote(m, a.map, a.poll)
      if (a.type === 'deploy') return m.front?.deploy(m, a.kit, a.match)
      if (a.type === 'join' || a.type === 'underground' || a.type === 'bayJoin' || a.type === 'frontJoin') {
        requireRule(!m.front && !m.bay && !u.find(m) && !d, '请先离开当前房间')
        requireRule(
          !this.front.pending.has(m.id) &&
            !this.bays.some((b) => b.pending.has(m.id)) &&
            !u.pending.has(m.id) &&
            !this.desks.some((t) => t.pending?.players.some((p) => p.uid === m.id)),
          '上局正在结算，请稍后入座',
        )
      }
      if (a.type === 'frontJoin') return await this.front.join(m)
      if (a.type === 'bayJoin') {
        const bay = this.bays[a.id - 1]
        requireRule(Number.isInteger(a.id) && bay, '请选择海湾房间')
        checkReputation('hide', await this.store.reputation(m.id))
        if (m.link === link) bay.join(m)
        return
      }
      if (a.type === 'underground') {
        checkReputation('horror', await this.store.reputation(m.id))
        if (m.link === link) u.join(m)
        return
      }
      if (a.type === 'join') {
        requireRule(
          !this.desks.some((t) => t.pending?.players.some((p) => p.uid === m.id)),
          '上局正在结算，请稍后入座',
        )
        requireRule(!d && Number.isInteger(a.id) && this.desks[a.id - 1], '请选择空闲桌或等待中的桌子')
        const score = await this.store.reputation(m.id)
        if (m.link !== link) return
        const desk = this.desks[a.id - 1]
        const game = desk.game ?? a.game
        requireRule(typeof game === 'string' && Object.hasOwn(games, game), '请选择玩法')
        checkReputation(game, score)
        requireRule(!desk.pending, '正在结算，请稍候')
        if (!desk.game) {
          requireRule(!a.watch, '这桌还没有玩家，请先开桌')
          desk.game = game
          desk.ai = game === 'go' && a.ai === true
        } else requireRule(!a.game, '这桌刚被选走，请重新选座')
        if (a.watch) {
          requireRule(desk.people.length - desk.players.length < 4 - seats(game), '观战席已满，请选其他桌')
        } else requireRule(!desk.match && desk.size < seats(game), '对战席已满，可观战或选择其他桌')
        m.desk = desk
        m.watch = !!a.watch
        desk.people.push(m)
        desk.update()
        this.lobby()
      } else if (a.type === 'leave') {
        this.leave(m)
      } else if (a.type === 'start') {
        requireRule(d?.game && d.host === m && !d.match, '请等待房主开局')
        const players = d.players,
          game = d.game
        requireRule(d.size === seats(game), '对战席坐满后即可开始')
        await Promise.all(players.map(async (p) => checkReputation(game, await this.store.reputation(p.id))))
        requireRule(
          m.desk === d && d.host === m && !d.match && players.every((p, i) => p === d.players[i] && p.link),
          '座位有变化，请等玩家到齐',
        )
        d.participants = players.map((p) => p.id)
        d.engine = new engines[game]()
        d.start = Date.now()
        d.until = d.start + LIMIT_SECONDS * 1000
        d.match = crypto.randomUUID()
        d.result = ''
        d.timer = setTimeout(() => this.timeout(d), LIMIT_SECONDS * 1000)
        d.update()
        this.lobby()
      } else if (a.type === 'play') {
        requireRule(d && d.engine && d.match && a.match === d.match && !d.pending, '本局已结束')
        if (Date.now() >= d.until) {
          this.timeout(d)
          return
        }
        requireRule(
          a.step === d.engine.b.step && d.players[d.engine.b.turn] === m,
          '还没轮到你，观战席不能出手',
        )
        requireRule(a.move && typeof a.move === 'object', '操作无效')
        const result = d.engine.play(a.move)
        if (result) this.end(d, result)
        else {
          d.update()
          if (d.ai && d.engine instanceof Go) void this.bot(d, d.engine)
        }
      } else if (a.type === 'search') {
        link.send('results', await this.store.search(m.id, a.name))
      } else {
        const notice = await this.store.change(m.id, a)
        link.send('notice', notice)
        const other = a.type === 'friend' ? this.members.get(a.target) : undefined
        await Promise.all([this.refresh(m), other && this.refresh(other)])
        m.desk?.update()
        m.bay?.sync()
        m.front?.sync()
        if (u.find(m)) u.sync()
        this.lobby()
      }
    } catch (e) {
      link.send('notice', friendly(e))
    } finally {
      m.busy = false
    }
  }
  async bot(d: Desk, go: Go) {
    const match = d.match
    await new Promise((resolve) => setTimeout(resolve, 420))
    if (!match || match !== d.match || d.pending) return
    const move = await go.ai(process.env.GO_AI_URL, process.env.GO_AI_KEY)
    if (match !== d.match || d.pending) return
    if (Date.now() >= d.until) return this.timeout(d)
    const result = go.play(move)
    if (result) this.end(d, result)
    else d.update()
  }
  timeout(d: Desk) {
    this.end(d, { winners: [], reason: '已到 60 分钟，平局' })
  }
  leave(m: Member) {
    const d = m.desk
    if (!d) return
    if (!m.watch && d.match && !d.pending) {
      if (Date.now() >= d.until) this.timeout(d)
      else this.end(d, { winners: [], reason: m.account.name + ' 退出，其他玩家获得完成奖励' }, m)
    }
    d.people = d.people.filter((p) => p !== m)
    m.desk = undefined
    m.watch = false
    m.link?.send('table', null)
    if (!d.pending) this.resetEmpty(d)
    d.update()
    this.lobby()
  }
  resetEmpty(d: Desk) {
    if (d.players.length) return
    for (const m of d.people) {
      m.link?.send('notice', '玩家已离席，已返回大厅')
      m.link?.send('table', null)
      m.desk = undefined
      m.watch = false
    }
    d.people = []
    d.game = null
    d.ai = false
    d.result = ''
    d.engine = undefined
  }
  end(d: Desk, out: Outcome, quitter?: Member) {
    if (!d.match || !d.game || d.pending) return
    clearTimeout(d.timer)
    const players = d.players.map((m, i) => ({
      uid: m.id,
      outcome: quitter
        ? m === quitter
          ? 'exit'
          : 'complete'
        : !out.winners.length
          ? 'draw'
          : out.winners.includes(i)
            ? 'win'
            : 'loss',
    }))
    const names = out.winners.map((i) => d.players[i]?.account.name ?? 'AI')
    d.result = out.reason + (names.length ? ' · ' + names.join('、') + ' 获胜' : '')
    d.pending = { id: d.match, room: d.id, game: d.game, ai: d.ai, start: d.start, reason: d.result, players }
    d.update()
    void this.commit(d)
  }
  async commit(d: Desk, attempt = 0) {
    const pending = d.pending!
    try {
      await this.store.settle(pending)
    } catch {
      for (const m of d.people) m.link?.send('notice', '数据库暂时不可用，正在重试结算')
      d.timer = setTimeout(() => void this.commit(d, attempt + 1), Math.min(30000, 1000 * 2 ** attempt))
      return
    }
    d.match = null
    d.pending = undefined
    d.until = 0
    this.resetEmpty(d)
    d.update()
    this.lobby()
    await Promise.all(
      pending.players.map(async (p) => {
        const m = this.members.get(p.uid)
        if (m) await this.refresh(m)
      }),
    )
  }
  shutdown() {
    this.front.shutdown()
    this.bays.forEach((b) => b.shutdown())
    this.underground.shutdown()
    for (const d of this.desks) clearTimeout(d.timer)
  }
}
