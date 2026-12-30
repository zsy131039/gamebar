import { icon } from './art.ts'
import { button, esc } from './views.ts'
import { thumbnail } from './shop.ts'
import { human } from './outfit.ts'
import type { Account, Action } from '../../shared/src/protocol.ts'
import {
  metrics,
  targets,
  type Prize,
  type EventBoard,
  type Entry,
  type Task,
  type Schedule,
  type EventStatus,
  type EventWrite,
} from '../../shared/src/events.ts'
import './events.css'

const stamp = (n: number) => new Date(n + 8 * 3600000).toISOString().slice(0, 19)
const date = (s: string) => stamp(Date.parse(s)).replace('T', ' ')
const day = (ms: number) => stamp(ms).slice(0, 10)
const richTime = (s: string) => '<time datetime="' + esc(s) + '">' + date(s) + '</time>'
const issue = (t: string) => '<p class="evt-error" role="alert">' + esc(t) + '</p>'
const key = (t: Task) =>
  t.metric === 'checkin'
    ? '签到 ' + t.goal + ' 天'
    : (t.game === 'all' ? '任意游戏' : targets[t.game]) +
      ' · ' +
      { win: '获胜或通关', play: '完成', earn: '获得' }[t.metric] +
      ' ' +
      t.goal +
      (t.metric === 'earn' ? ' 积分' : ' 局')
const prize = (p: Prize, me: Account) =>
  '<div class="evt-rewards">' +
  (p.points ? '<span>' + icon('Coins') + p.points + ' 积分</span>' : '') +
  p.items
    .map((id) => {
      const item = me.shop.find((s) => s.id === id)
      return item
        ? '<span><i>' +
            thumbnail(item, human(me.look.model) ? me.look.model : 'M39', me) +
            '</i>' +
            esc(item.name) +
            '</span>'
        : ''
    })
    .join('') +
  '</div>'

function countdown(t: number) {
  const seconds = Math.max(0, Math.ceil(t / 1000))
  return (
    (seconds >= 86400 ? Math.floor(seconds / 86400) + ' 天 ' : '') +
    [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
      .map((i) => String(i).padStart(2, '0'))
      .join(':')
  )
}

function clock(start: string, now: number) {
  return `<div class="evt-watch">
 <svg aria-hidden="true" viewBox="-70 -70 140 140">
 <circle r="61" fill="#e9f5ff26" stroke="#fff" stroke-width="3"/>
 ${Array.from({ length: 60 }, (_, i) => '<path transform="rotate(' + i * 6 + ')" d="M0 -56v' + (i % 5 === 0 ? '10' : '4') + '" stroke="#fff" stroke-width="' + (i % 5 === 0 ? 3 : 1) + '"/>').join('')}
 <path class="evt-minute" d="M0 5V-36" stroke="white" stroke-linecap="round" stroke-width="4"/>
 <path d="M0 0L-19 -13" stroke="white" stroke-linecap="round" stroke-width="5"/>
 <path class="evt-second" stroke="#fff" d="M0 9V-43" stroke-width="1.8"/>
 <circle r="4" fill="#fff"/></svg>
 <div><small>距离开始</small><strong role="timer" data-countdown="${esc(start)}">${countdown(Date.parse(start) - now)}</strong></div></div>`
}

function card(e: Entry, me: Account, now: number) {
  const closed = !!e.ends && now >= Date.parse(e.ends),
    future = now < Date.parse(e.starts),
    code = e.kind === 'code'
  const state = !e.enabled
    ? '已下架'
    : closed
      ? '已结束'
      : future
        ? '即将开始'
        : e.claimed
          ? '已领取'
          : '进行中'
  const edit = me.admin ? button('evt-edit', code ? '编辑兑换码' : '编辑活动', 'soft', e.id) : ''
  const dates = richTime(e.starts) + (e.ends ? ' 至 ' + richTime(e.ends) : ' 起 · 长期有效')
  const adminInfo = me.admin
    ? '<small>已领 ' + e.used + (e.capacity ? ' / ' + e.capacity : '') + ' 人</small>'
    : ''
  const header =
    '<div class="evt-between"><span class="evt-state">' +
    state +
    '</span>' +
    adminInfo +
    '</div><h3>' +
    esc(e.title) +
    '</h3>'
  if ((future || !e.tasks) && !me.admin)
    return (
      '<article class="paper evt-tile evt-future">' +
      header +
      clock(e.starts, now) +
      '<small>' +
      richTime(e.starts) +
      ' 开始</small></article>'
    )
  const tasks = e.tasks || []
  const done = tasks.every((t) => t.progress >= t.goal)
  const active = e.enabled && !closed && !future && !e.claimed
  const checklist = tasks
    .map((t) => {
      const complete = t.progress >= t.goal
      return `<li class="${complete ? 'reached' : ''}"><div class="evt-between"><div>${t.label ? '<b>' + esc(t.label) + '</b><br>' : ''}${key(t)}</div>
 <strong>${complete ? icon('Check') : ''}${Math.min(t.progress, t.goal)} / ${t.goal}</strong></div>
 <progress value="${Math.min(t.progress, t.goal)}" max="${t.goal}"></progress></li>`
    })
    .join('')
  const signin = tasks.some((t) => t.metric === 'checkin' && t.progress < t.goal)
  return `<article class="paper evt-tile">${header}
 <small>${dates}</small>
 ${e.description ? '<p>' + esc(e.description) + '</p>' : ''}
 ${code ? '<div class="evt-hint">' + icon('Ticket') + ' 兑换码尾号 ··' + esc(e.hint || '') + '</div>' : ''}
 ${prize(e, me)}
 ${checklist ? '<ul>' + checklist + '</ul>' : ''}
 <div class="evt-actions">${active && !code ? (signin ? button('evt-checkin', e.checked ? '今日已签到' : '今日签到', 'soft', e.id, e.checked) : '') + button('evt-claim', done ? '领取奖品' : '完成全部任务后领取', 'primary', e.id, !done) : ''}${edit}</div>
 </article>`
}

function taskFields(task: Task = { metric: 'play', goal: 1, game: 'all', label: '' }) {
  const options = (all: Record<string, string>, selected: string) =>
    Object.entries(all)
      .map(
        ([k, v]) => '<option value="' + k + '" ' + (selected === k ? 'selected' : '') + '>' + v + '</option>',
      )
      .join('')
  return `<div class="evt-task">
 <div class="evt-between"><input name="label" maxlength="48" aria-label="任务名称" value="${esc(task.label)}" placeholder="任务名称（可选）">${button('evt-remove', icon('Trash2') + ' 移除', 'soft')}</div>
 <div class="evt-criteria">
 <select name="metric" aria-label="任务类型">${options(metrics, task.metric)}</select>
 <select name="game" aria-label="游戏" ${task.metric === 'checkin' ? 'disabled' : ''}>${options(targets, task.game)}</select>
 <input name="goal" type="number" aria-label="任务目标" required min="1" max="1000000" value="${task.goal}"></div>
 </div>`
}

function editForm(e: Entry | undefined, me: Account, code: boolean, now: number) {
  const start = stamp(e ? Date.parse(e.starts) : now),
    end = e ? (e.ends ? stamp(Date.parse(e.ends)) : '') : stamp(now + 7 * 86400000)
  return `<form id="evt-editor" data-id="${e?.id || ''}" data-version="${e?.revision || ''}" data-kind="${code ? 'code' : 'task'}">
 <h2>${e ? '编辑' : '新建'}${code ? '兑换码' : '活动'}</h2>
 <label>名称<input name="title" required maxlength="40" value="${esc(e?.title || '')}" placeholder="${code ? '如 新年礼包' : '如 海湾挑战'}"></label>
 <label>说明<textarea rows="2" name="description" maxlength="240" placeholder="选填，最多 240 字">${esc(e?.description || '')}</textarea></label>
 <div class="evt-pair"><label>开始时间（北京）<input type="datetime-local" name="starts" required step="1" value="${start}"></label>
 <label>结束时间（清空则长期有效）<input type="datetime-local" name="ends" step="1" value="${end}"></label></div>
 ${
   code
     ? `<div class="evt-pair"><label>兑换码<div class="evt-between"><input autocomplete="off" name="code" maxlength="40" minlength="4" ${e ? '' : 'required'} placeholder="${e ? '留空保持原码' : '输入或生成'}">${button('evt-generate', '生成', 'soft')}</div></label>
 <label>可兑换人数<input type="number" name="capacity" min="1" max="1000000" placeholder="留空不限" value="${e?.capacity ?? ''}"></label></div>
 <small>每人限领一次。请先复制兑换码，保存后仅显示末两位。换码保留原领取记录。</small>`
     : `<fieldset><legend>活动任务</legend>
 <small>全部完成后领奖。按活动期内的结算时间统计，退出和观战不计入。签到按北京时间每天一次。</small>
 <div id="evt-tasks">${e ? e.tasks.map(taskFields).join('') : taskFields()}</div>
 ${button('evt-add', icon('Plus') + '添加任务', 'soft')}</fieldset>`
 }
 <fieldset><legend>活动奖品</legend>
 <label>积分奖励<input type="number" min="0" max="1000000" name="points" required value="${e?.points ?? 0}"></label>
 <details><summary>选择商店物品（<span id="evt-chosen">${e?.items.length || 0}</span> / 8）</summary>
 <div class="evt-products">${me.shop.map((item) => '<label><input type="checkbox" name="items" value="' + esc(item.id) + '" ' + (e?.items.includes(item.id) ? 'checked' : '') + '>' + esc(item.name) + '</label>').join('')}</div>
 </details><small>积分只计入可用余额。已拥有的物品不会重复发放。</small></fieldset>
 <label class="evt-switch"><input type="checkbox" name="enabled" ${e && !e.enabled ? '' : 'checked'}>按指定时间开放，取消勾选可下架</label>
 <p class="evt-error" role="alert"></p><button class="primary wide">保存${code ? '兑换码' : '活动'}</button>
 </form>`
}
function parse(form: HTMLFormElement): Schedule {
  const data = new FormData(form),
    get = (k: string) => String(data.get(k) || '').trim()
  const iso = (name: string) => new Date(get(name) + '+08:00').toISOString()
  const tasks = Array.from(form.querySelectorAll<HTMLElement>('.evt-task')).map((row) => {
    const field = (k: string) => row.querySelector<HTMLInputElement>('[name=' + k + ']')!.value.trim()
    return {
      label: field('label'),
      goal: Number(field('goal')),
      game: field('game') as Task['game'],
      metric: field('metric') as Task['metric'],
    }
  })
  const starts = iso('starts'),
    ends = get('ends') ? iso('ends') : null
  const points = Number(get('points')),
    items = data.getAll('items').map(String)
  if (!get('title')) throw Error('请填写活动名称')
  if (ends && starts >= ends) throw Error('结束时间须晚于开始时间')
  if (!points && !items.length) throw Error('请填写奖励积分或选择商店物品')
  if (items.length > 8) throw Error('最多选择 8 件物品')
  if (!tasks.length && form.dataset.kind === 'task') throw Error('请至少设置一项任务')
  return {
    id: form.dataset.id || undefined,
    revision: Number(form.dataset.version) || undefined,
    kind: form.dataset.kind === 'code' ? 'code' : 'task',
    starts,
    ends,
    title: get('title'),
    description: get('description'),
    enabled: data.has('enabled'),
    points,
    items,
    tasks,
    code: get('code'),
    capacity: get('capacity') ? Number(get('capacity')) : null,
  }
}

export class Activities {
  board?: EventBoard
  tab = 'task'
  private action?: (a: Action) => void
  private busy = false
  private pending = 0
  private code = ''
  private error = ''
  private syncAt = Infinity
  private anchor = 0
  private clockAt = 0
  sync(now: number) {
    if (!Number.isFinite(now)) return
    this.anchor = now
    this.clockAt = performance.now()
  }
  now() {
    return this.anchor ? this.anchor + performance.now() - this.clockAt : Date.now()
  }
  reset() {
    clearTimeout(this.pending)
    this.action = undefined
    this.busy = false
    this.board = undefined
    this.code = this.error = ''
    this.tab = 'task'
    this.syncAt = Infinity
  }
  refresh() {
    this.action?.({ type: 'events' })
  }
  receive(board: EventBoard, me: Account) {
    this.board = board
    this.sync(board.now)
    const el = document.getElementById('evt-list')
    if (el) el.innerHTML = this.list(me)
  }
  private list(me: Account) {
    if (!this.board) return '<p class="paper evt-empty">正在同步活动…</p>'
    const now = this.now(),
      { entries, history } = this.board
    this.syncAt = Date.parse(day(now) + 'T00:00:00+08:00') + 86400000
    for (const entry of entries) {
      for (const date of [entry.starts, entry.ends])
        if (date && Date.parse(date) > now) this.syncAt = Math.min(this.syncAt, Date.parse(date))
    }
    if (this.tab === 'history')
      return history.length
        ? '<section class="paper evt-history">' +
            history
              .map(
                (p) =>
                  '<article><div><b>' +
                  esc(p.title) +
                  '</b><small>' +
                  date(p.at) +
                  '</small></div>' +
                  prize(p, me) +
                  '</article>',
              )
              .join('') +
            '</section>'
        : '<div class="paper evt-empty">' + icon('History') + ' 暂无领取记录</div>'
    const priority = (e: Entry) =>
      !e.enabled
        ? 4
        : e.ends && Date.parse(e.ends) <= now
          ? 3
          : e.claimed
            ? 2
            : Date.parse(e.starts) > now
              ? 1
              : 0
    const list = entries
      .filter(
        (e) =>
          e.kind === this.tab &&
          (me.admin || (e.kind === 'task' && e.enabled && (!e.ends || Date.parse(e.ends) > now))),
      )
      .sort((a, b) => priority(a) - priority(b) || Date.parse(a.starts) - Date.parse(b.starts))
    return list.length
      ? '<div class="evt-grid">' + list.map((e) => card(e, me, now)).join('') + '</div>'
      : '<div class="paper evt-empty">' +
          icon('CalendarDays') +
          (this.tab === 'task' ? ' 当前暂无限时活动' : ' 暂无兑换码') +
          '</div>'
  }
  view(me: Account, act: (a: Action) => void) {
    this.action = act
    const tab = (name: string, label: string) =>
      button('evt-tab', label, this.tab === name ? 'primary' : 'soft', name)
    return `<section class="evt-page">
   <div class="heading"><h2>活动</h2>${button('evt-update', icon('RefreshCw') + ' 刷新', 'quiet')}</div>
   <section class="paper evt-gift">
    <div class="present" aria-hidden="true"><i></i><b></b><em></em></div>
    <div class="evt-caption"><small>常驻活动</small><h3>兑换码兑换</h3><p>输入活动兑换码，领取你的礼物。</p></div>
    <form id="evt-redeem"><div><input name="voucher" autocomplete="off" aria-label="活动兑换码" maxlength="40" required placeholder="请输入活动兑换码" value="${esc(this.code)}"><button class="primary">${icon('Ticket')} 兑换</button></div>
    <small>同一兑换码，每个账号限领一次。请勿输入登录邀请码。</small>${issue(this.error)}</form>
   </section>
   <div class="evt-toolbar"><div>${tab('task', '限时活动')}${tab('history', '领取记录')}${me.admin ? tab('code', '兑换码管理') : ''}</div>
    ${me.admin ? '<div>' + button('evt-new', icon('Plus') + '新建活动', 'soft', 'task') + button('evt-new', icon('Plus') + '新建兑换码', 'soft', 'code') + '</div>' : ''}
   </div>
   <div id="evt-list">${this.list(me)}</div>
   <small class="evt-zone">活动时间均为北京时间</small>
  </section>`
  }
  tick() {
    const now = this.now()
    if (now >= this.syncAt) {
      this.syncAt = now + 5000
      this.refresh()
    }
    for (const timer of document.querySelectorAll<HTMLElement>('[data-countdown]')) {
      const next = countdown(Date.parse(timer.dataset.countdown!) - now)
      if (next === timer.textContent) continue
      timer.textContent = next
      if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
        timer.animate(
          [
            { opacity: 0.76, transform: 'translateY(-2px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 230 },
        )
    }
  }
  private send(a: EventWrite) {
    if (this.busy) return
    this.busy = true
    this.pending = window.setTimeout(() => {
      this.busy = false
      this.refresh()
    }, 12000)
    this.action?.(a)
  }
  feedback(s: EventStatus, modal: HTMLDialogElement, notice: (msg: string) => void) {
    if (s.op !== 'events') {
      clearTimeout(this.pending)
      this.busy = false
    }
    if (s.op === 'saveEvent' && modal.open && modal.querySelector('#evt-editor')) {
      if (!s.ok) {
        modal.querySelector<HTMLElement>('.evt-error')!.textContent = s.message
        return
      }
      this.tab = modal.querySelector<HTMLFormElement>('#evt-editor')!.dataset.kind || 'task'
      modal.close()
    }
    if (s.op === 'redeem') {
      this.error = s.ok ? '' : s.message
      const form = document.querySelector<HTMLFormElement>('#evt-redeem')
      if (s.ok) {
        this.code = ''
        if (form) form.querySelector('input')!.value = ''
      }
      if (form) form.querySelector('.evt-error')!.textContent = this.error
      if (!s.ok && form) return
    }
    notice(s.message)
    if (s.op !== 'events') this.refresh()
  }
  input(el: HTMLInputElement | HTMLSelectElement) {
    if (el.name === 'voucher') this.code = el.value
    if (el.name === 'metric') {
      const games = el.closest('.evt-task')!.querySelector<HTMLSelectElement>('[name=game]')!
      games.disabled = el.value === 'checkin'
      if (games.disabled) games.value = 'all'
    }
    if (el.name === 'items')
      document.querySelector('#evt-chosen')!.textContent = String(
        document.querySelectorAll('[name=items]:checked').length,
      )
  }
  submit(form: HTMLFormElement, me: Account) {
    if (form.id === 'evt-redeem') {
      const code = form.querySelector('input')!.value.trim()
      this.send({ type: 'redeem', code })
    }
    if (form.id === 'evt-editor' && me.admin) {
      try {
        const draft = parse(form)
        this.send({ type: 'saveEvent', draft })
      } catch (err) {
        form.querySelector('.evt-error')!.textContent = err instanceof Error ? err.message : '请检查输入'
      }
    }
  }
  click(el: HTMLButtonElement, me: Account, open: (html: string) => void, redraw: () => void) {
    const a = el.dataset.action,
      v = el.dataset.value || ''
    const entry = this.board?.entries.find((e) => e.id === v)
    if (a === 'evt-update') {
      this.refresh()
      return
    }
    if (a === 'evt-tab') {
      this.tab = v
      redraw()
      this.refresh()
      return
    }
    if ((a === 'evt-checkin' || a === 'evt-claim') && entry) {
      this.send({ type: a === 'evt-claim' ? 'claim' : 'checkin', id: v, revision: entry.revision })
      return
    }
    if (!me.admin) return
    if (a === 'evt-new' || (a === 'evt-edit' && entry)) {
      open(editForm(entry, me, entry ? entry.kind === 'code' : v === 'code', this.now()))
      return
    }
    if (a === 'evt-add') {
      const container = document.getElementById('evt-tasks')!
      if (container.children.length >= 8) {
        document.querySelector('#evt-editor .evt-error')!.textContent = '每个活动最多设置 8 个任务'
        return
      }
      container.insertAdjacentHTML('beforeend', taskFields())
      container.lastElementChild?.querySelector('input')?.focus()
    }
    if (a === 'evt-remove') el.closest('.evt-task')?.remove()
    if (a === 'evt-generate') {
      const input = document.querySelector<HTMLInputElement>('#evt-editor [name=code]')!
      input.value = Array.from(
        crypto.getRandomValues(new Uint8Array(12)),
        (n) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32],
      )
        .join('')
        .match(/.{4}/g)!
        .join('-')
      input.select()
    }
  }
}
