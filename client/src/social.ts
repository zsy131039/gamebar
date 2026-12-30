import type { Account, Action, ChatLine, ChatState, Online } from '../../shared/src/protocol.ts'
import { esc } from './views.ts'
import { avatar, icon } from './art.ts'
import './social.css'

type Mode = 'chat' | 'players' | 'report' | ''
const bubble =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"><path d="M21 12a9 9 0 0 1-9 9 10 10 0 0 1-4-1L3 21l1-5a9 9 0 1 1 17-4Z"/><path d="M7 10h10M7 14h6"/></svg>'
const btn = (tag: string, caption: string, id = '') =>
  '<button type="button" data-social="' + tag + '" data-id="' + esc(id) + '">' + caption + '</button>'
export class SocialPanel {
  private root = document.createElement('div')
  private channel = ''
  private screen = ''
  private mode: Mode = ''
  private me?: Account
  private send: (a: Action) => void
  private muted = new Set<string>()
  private people: Online[] = []
  private lines: ChatLine[] = []
  private unread = 0
  private selected?: { target: string; message?: string }
  constructor(send: (a: Action) => void) {
    this.send = send
    this.root.id = 'social'
    document.body.append(this.root)
    document.addEventListener('keydown', (e) => {
      if (
        !this.me ||
        e.isComposing ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector('dialog[open],#options:not([hidden])')
      )
        return
      if (e.code === 'Escape' && this.mode) {
        e.preventDefault()
        this.open('')
        return
      }
      if ((e.target as Element)?.closest('input,textarea,select,[contenteditable]')) return
      if (
        e.code === 'Tab' &&
        this.screen !== 'menu' &&
        !(e.target as Element)?.closest('.social-panel button')
      ) {
        e.preventDefault()
        this.open(this.mode === 'players' ? '' : 'players')
      } else if (e.code === 'KeyT' && this.channel !== 'lobby') {
        e.preventDefault()
        this.open(this.mode === 'chat' ? '' : 'chat')
      }
    })
    this.root.addEventListener('click', (e) => {
      const el = (e.target as Element).closest<HTMLButtonElement>('[data-social]')
      if (!el) return
      const key = el.dataset.social!,
        id = el.dataset.id!
      if (key === 'close') return this.open('')
      if (key === 'chat' || key === 'players') return this.open(key)
      if (key === 'mute') {
        if (this.muted.has(id)) this.muted.delete(id)
        else this.muted.add(id)
        this.roster()
        return
      }
      if (key === 'friend' || key === 'accept') {
        this.send({ type: 'friend', op: key === 'friend' ? 'add' : 'accept', target: id })
        el.disabled = true
        return
      }
      if (key === 'flag' || key === 'line') {
        const message = key === 'line' ? this.lines.find((m) => m.id === id) : undefined
        const who = message || this.people.find((m) => m.id === id)
        if (!who) return
        this.selected = { target: message?.author ?? id, message: message?.id }
        this.open('report')
        const box = this.root.querySelector('.social-content')!
        box.innerHTML =
          '<form class="complaint"><h3>举报 ' +
          esc(who.name) +
          '</h3>' +
          (message ? '<blockquote>' + esc(message.body) + '</blockquote>' : '') +
          '<label>举报原因<textarea maxlength="200" minlength="2" required placeholder="请描述作弊或不文明行为"></textarea></label><small>提交后由管理员人工核实。' +
          (message ? '此条消息将作为证据保存。' : '') +
          '</small><button class="primary wide">提交举报</button></form>'
        box.querySelector('textarea')!.focus()
      }
    })
    this.root.addEventListener('submit', (e) => {
      e.stopPropagation()
      e.preventDefault()
      const form = e.target as HTMLFormElement
      if (form.matches('.compose')) {
        const input = form.querySelector('input')!
        const body = input.value.trim()
        if (!body) return
        this.send({ type: 'say', channel: this.channel, body })
        input.value = ''
        input.focus()
      } else if (this.selected) {
        const reason = form.querySelector('textarea')!.value.trim()
        if (reason.length < 2) return
        this.send({ type: 'flag', channel: this.channel, ...this.selected, reason })
        this.selected = undefined
        this.open('')
      }
    })
  }
  sync(me: Account | null, channel: string, screen: string) {
    if (!me) {
      this.me = undefined
      this.mode = ''
      this.screen = ''
      this.channel = ''
      this.muted.clear()
      this.lines = []
      this.people = []
      this.root.replaceChildren()
      return
    }
    this.me = me
    if (this.channel !== channel || this.screen !== screen) {
      if (this.channel !== channel) {
        this.lines = []
        this.unread = 0
        this.people = []
      }
      this.channel = channel
      this.screen = screen
      this.root.className = screen === 'game' ? 'in-world' : ''
      this.open('')
    } else if (this.mode === 'players') this.roster()
  }
  reconnected() {
    if (this.mode === 'chat') this.send({ type: 'messages' })
    if (this.mode === 'players') this.send({ type: 'roster' })
  }
  attach() {
    if (this.screen !== 'panel') return
    const strip = document.querySelector('.strip')
    if (!strip) return
    const anchor = document.createElement('section')
    anchor.className = 'inline-social'
    anchor.innerHTML =
      (this.channel === 'lobby' ? '' : btn('chat', bubble + '<span>聊天</span>')) +
      btn('players', icon('Users') + '<span>玩家</span>')
    anchor.onclick = (e) => {
      const el = (e.target as Element).closest<HTMLButtonElement>('[data-social]')
      if (el) this.open(el.dataset.social === 'chat' ? 'chat' : 'players')
    }
    strip.insertBefore(anchor, strip.lastElementChild)
  }
  private launcher() {
    if (this.screen === 'panel') {
      this.root.replaceChildren()
      return
    }
    this.root.innerHTML =
      '<div class="social-launch">' +
      (this.screen === 'menu' || this.channel !== 'lobby'
        ? btn(
            'chat',
            bubble +
              (this.screen === 'menu' ? '大厅聊天' : '聊天') +
              (this.unread ? '<b>' + this.unread + '</b>' : ''),
          )
        : '') +
      (this.screen !== 'menu' ? btn('players', icon('Users') + '玩家') : '') +
      '</div>'
  }
  private open(mode: Mode) {
    this.mode = mode
    if (!mode) {
      this.launcher()
      return
    }
    window.dispatchEvent(new Event('game-overlay'))
    if (document.pointerLockElement) document.exitPointerLock()
    const title =
      this.channel === 'lobby'
        ? '大厅聊天'
        : this.channel === 'horror'
          ? '地下封锁 · 房间聊天'
          : this.channel === 'battle'
            ? '多人战场 · 房间聊天'
            : this.channel.startsWith('hide-')
              ? '海湾 ' + this.channel.slice(5) + ' 号房 · 房间聊天'
              : this.channel.slice(6) + ' 号桌 · 房间聊天'
    this.root.innerHTML =
      '<section class="social-panel" aria-label="聊天与玩家"><div class="social-top"><strong>' +
      (mode === 'chat' ? title : mode === 'players' ? '在线玩家' : '提交人工核实') +
      '</strong>' +
      (mode === 'chat' ? btn('players', icon('Users') + '玩家') : btn('chat', bubble + '聊天')) +
      btn('close', icon('X') + '<span>关闭</span>') +
      '</div><div class="social-content"></div></section>'
    if (mode === 'chat') {
      this.unread = 0
      this.root
        .querySelector('.social-panel')!
        .insertAdjacentHTML(
          'beforeend',
          '<form class="compose"><input aria-label="聊天消息" autocomplete="off" maxlength="200" placeholder="说点什么…"><button class="primary">发送</button></form>',
        )
      this.renderChat()
      this.root.querySelector('input')!.focus()
      this.send({ type: 'messages' })
    } else if (mode === 'players') {
      this.roster()
      this.send({ type: 'roster' })
    }
  }
  receive(v: ChatState) {
    if (v.channel === this.channel) {
      this.lines = v.messages
      this.renderChat()
    }
  }
  receiveLine(v: { channel: string; line: ChatLine }) {
    if (v.channel !== this.channel || this.lines.some((x) => x.id === v.line.id)) return
    this.lines.push(v.line)
    this.lines = this.lines.slice(-50)
    if (this.muted.has(v.line.author)) return
    if (this.mode === 'chat') this.renderChat()
    else if (v.line.author !== this.me?.id) {
      this.unread = Math.min(50, this.unread + 1)
      if (!this.mode) this.launcher()
    }
  }
  receivePeople(v: { channel: string; people: Online[] }) {
    if (v.channel !== this.channel) return
    this.people = v.people
    this.roster()
  }
  private renderChat() {
    if (this.mode !== 'chat') return
    const log = this.root.querySelector('.social-content')!
    const lines = this.lines.filter((m) => !this.muted.has(m.author))
    log.innerHTML =
      '<small>本频道仅暂存最近 50 条。请勿发送隐私信息。</small>' +
      lines
        .map((m) => {
          const mine = m.author === this.me?.id
          return (
            '<article class="' +
            (mine ? 'own' : '') +
            '"><small>' +
            esc(m.name) +
            ' · ' +
            new Date(m.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) +
            (mine ? '' : btn('line', '举报', m.id)) +
            '</small><p>' +
            esc(m.body) +
            '</p></article>'
          )
        })
        .join('') +
      (lines.length ? '' : '<p class="empty-chat">这里还没有消息，来打个招呼吧。</p>')
    log.scrollTop = log.scrollHeight
  }
  private roster() {
    if (this.mode !== 'players') return
    const content = this.root.querySelector('.social-content')!
    content.innerHTML =
      '<small>' +
      (this.channel === 'lobby' ? '大厅' : '本房间') +
      ' · ' +
      this.people.length +
      ' 人在线</small>' +
      this.people
        .map((p) => {
          const rel = this.me?.friends.find((x) => x.id === p.id)?.relation
          const mine = this.me?.id === p.id
          return (
            '<article class="player-line">' +
            avatar(p.look) +
            '<div><strong>' +
            esc(p.name) +
            (mine ? '（我）' : '') +
            '</strong>' +
            (mine
              ? ''
              : '<div>' +
                (!rel
                  ? btn('friend', '加好友', p.id)
                  : rel === 'received'
                    ? btn('accept', '同意好友', p.id)
                    : '<small>' + (rel === 'sent' ? '已申请' : '好友') + '</small>') +
                btn('mute', this.muted.has(p.id) ? '取消屏蔽' : '屏蔽', p.id) +
                btn('flag', '举报', p.id) +
                '</div>') +
            '</div></article>'
          )
        })
        .join('')
  }
}
