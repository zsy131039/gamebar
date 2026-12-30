import type { Action, ChatLine, Online } from '../../shared/src/protocol.ts'
import type { Hall, Member } from './hall.ts'
import { requireRule } from './games/board.ts'

type Entry = ChatLine & { match: string | null }
const publicLine = ({ id, author, name, at, body }: Entry): ChatLine => ({ id, author, name, at, body })
const publicPlayer = ({ id, account: { name, look } }: Member): Online => ({ id, name, look })
export class Social {
  private archive = new Map<string, Entry[]>()
  private last = new WeakMap<Member, number>()
  private reports = new WeakMap<Member, number>()
  private incidents = new WeakMap<Member, string>()
  private hall: Hall
  constructor(h: Hall) {
    this.hall = h
  }
  channel(m: Member) {
    return m.front
      ? 'battle'
      : m.bay
        ? 'hide-' + m.bay.id
        : m.desk
          ? 'table-' + m.desk.id
          : this.hall.underground.find(m)
            ? 'horror'
            : 'lobby'
  }
  prune() {
    for (const channel of this.archive.keys())
      if (channel !== 'lobby' && ![...this.hall.members.values()].some((m) => this.channel(m) === channel))
        this.archive.delete(channel)
  }
  async handle(m: Member, a: Extract<Action, { type: 'say' | 'roster' | 'messages' | 'flag' }>) {
    const channel = this.channel(m),
      history = this.archive.get(channel) || []
    const viewers = [...this.hall.members.values()].filter((p) => p.link && this.channel(p) === channel)
    const match =
      m.front?.match ??
      m.bay?.match ??
      m.desk?.match ??
      (channel === 'horror' ? this.hall.underground.match : null)
    const now = Date.now()
    if (a.type === 'roster') {
      m.link?.send('roster', { channel, people: viewers.map(publicPlayer) })
      return
    }
    if (a.type === 'messages') {
      m.link?.send('messages', { channel, messages: history.map(publicLine) })
      return
    }
    if (a.type !== 'say' && a.type !== 'flag') return
    requireRule(a.channel === channel, '你已切换频道，请重新打开聊天')
    if (a.type === 'say') {
      requireRule(typeof a.body === 'string' && a.body.length <= 200, '消息最多 200 字')
      const body = a.body.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim()
      requireRule(!!body, '请填写消息')
      requireRule(now - (this.last.get(m) || 0) >= 1000, '发得太快，请稍等一秒')
      this.last.set(m, now)
      const entry = { id: crypto.randomUUID(), author: m.id, name: m.account.name, body, at: now, match }
      history.push(entry)
      if (history.length > 50) history.shift()
      this.archive.set(channel, history)
      for (const p of viewers) p.link?.send('line', { channel, line: publicLine(entry) })
      return
    }
    requireRule(
      m.id !== a.target &&
        typeof a.reason === 'string' &&
        a.reason.trim().length >= 2 &&
        a.reason.length <= 200,
      '请填写 2–200 字举报原因',
    )
    const message = history.find((x) => x.id === a.message && x.author === a.target)
    const peer = viewers.find((p) => p.id === a.target)
    requireRule(a.message !== undefined ? !!message : !!peer, '消息已过期或玩家已离开')
    requireRule(now - (this.reports.get(m) || 0) >= 3000, '举报已在处理，请稍后再试')
    this.reports.set(m, now)
    if (peer && !this.incidents.has(peer)) this.incidents.set(peer, crypto.randomUUID())
    // 同局举报共用对局 ID。非对局按消息 ID 或被举报人的在线会话归并。
    const event = message ? message.match || message.id : match || this.incidents.get(peer!)!
    await this.hall.store.sql(
      'insert into public.reports(user_id,target,reason,incident,channel,message_id,excerpt) values($1,$2,$3,$4,$5,$6,$7)',
      [m.id, a.target, a.reason.trim(), event, channel, message?.id ?? null, message?.body ?? null],
    )
    m.link?.send('notice', '举报已提交，等待人工核实')
  }
}
