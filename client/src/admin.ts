import type { Dashboard, Moderation } from '../../shared/src/protocol.ts'
import { button, esc } from './views.ts'
import { icon } from './art.ts'
import './admin.css'

export function chinaTime(iso: string) {
  const date = new Date(Date.parse(iso) + 8 * 3600000).toISOString()
  return date.slice(0, 10) + ' ' + date.slice(11, 19).replaceAll(':', '-')
}
const labels = {
  ban: '封禁',
  unban: '解除封禁',
  mute: '禁言',
  unmute: '解除禁言',
  warn: '警告',
  rep: '修改信誉',
  balance: '修改积分',
  verify: '核实举报',
  reject: '驳回举报',
}
type Op = keyof typeof labels
const active = (date?: string) => date && Date.parse(date) > Date.now()
export function adminView(data: Dashboard | null, reports: boolean) {
  const reload = button('adminReload', icon('RefreshCw') + ' 刷新', 'quiet')
  const title = '<div class="mod-heading"><h2>管理</h2>' + reload + '</div>'
  if (!data) return title + '<section class="paper list">正在读取玩家列表…</section>'
  const pending = data.reports.filter((r) => r.status === 'pending')
  const menu =
    '<div class="mod-tabs">' +
    button('adminTab', '玩家列表 · ' + data.players.length, reports ? 'soft' : 'primary', 'users') +
    button('adminTab', '待处理举报 · ' + pending.length, reports ? 'primary' : 'soft', 'reports') +
    button('page', icon('Gift') + '活动管理', 'soft', 'Events') +
    (reports
      ? ''
      : '<input id="mod-search" type="search" aria-label="查找玩家" placeholder="输入玩家名查找" maxlength="16">') +
    '</div>'
  const name = (id: string) => esc(data.players.find((p) => p.id === id)?.name || '已注销')
  const entries = reports
    ? data.reports
        .map(
          (q) => `<article class="mod-row"><section><b>${name(q.author)} 举报 ${name(q.target)}</b>
 <p>${esc(q.reason)}</p>${q.excerpt ? '<blockquote>' + esc(q.excerpt) + '</blockquote>' : ''}
 <small>${chinaTime(q.at)} · ${esc(q.channel)}${q.match ? ' · ' + esc(q.match) : ''}</small></section>
 <div>${q.status === 'pending' ? button('case', '核实', 'primary', 'verify,' + q.id) + button('case', '驳回', 'soft', 'reject,' + q.id) : esc(q.action || '已处理')}</div></article>`,
        )
        .join('')
    : data.players
        .map(
          (p) => `<article class="mod-row" data-user="${esc(p.name.toLowerCase())}">
 <section><b>${esc(p.name)}</b> <small>${p.online ? '在线' : '离线'}</small>
 <p>积分 ${p.balance}　信誉 ${p.rep}　警告 ${p.warnings} / 2</p>
 ${active(p.bannedUntil) ? '<strong>封禁至 ' + chinaTime(p.bannedUntil!) + '</strong>' : ''}
 ${active(p.mutedUntil) ? '<strong>禁言至 ' + chinaTime(p.mutedUntil!) + '</strong>' : ''}</section>
 <div>${p.admin ? '管理员' : button('manage', '管理玩家', 'soft', p.id)}</div></article>`,
        )
        .join('')
  return (
    title +
    '<section class="paper list mod-panel">' +
    menu +
    '<small>时间均为北京时间' +
    (reports ? ' · 所有待处理举报及最近 30 条处理结果' : '') +
    '</small>' +
    (entries || '<p>暂无举报</p>') +
    '<p id="mod-empty" hidden>没找到这位玩家</p></section>'
  )
}
export function adminDialog(data: Dashboard, target: string, report?: string, op?: Op) {
  const p = data.players.find((p) => p.id === target)!
  const ops: Op[] = op
    ? [op]
    : [
        active(p.bannedUntil) ? 'unban' : 'ban',
        active(p.mutedUntil) ? 'unmute' : 'mute',
        'rep',
        'balance',
        'warn',
      ]
  return `<form id="moderate" data-user="${p.id}" data-report="${report || ''}">
 <h2>${esc(p.name)}</h2><p>可用积分 ${p.balance} · 信誉 ${p.rep} · 已警告 ${p.warnings} 次</p>
 <label>处理方式<select name="op">${ops.map((k) => '<option value="' + k + '">' + labels[k] + '</option>').join('')}</select></label>
 <div id="mod-fields"></div>
 <label>处理原因<textarea rows="3" name="reason" required minlength="2" maxlength="160" placeholder="填写原因，保留处理记录"></textarea></label>
 <button class="primary wide">确认处理</button></form>`
}
export function modFields(data: Dashboard, form: HTMLFormElement) {
  const p = data.players.find((p) => p.id === form.dataset.user)!
  const op = form.querySelector<HTMLSelectElement>('select')!.value
  form.querySelector('#mod-fields')!.innerHTML =
    op === 'ban' || op === 'mute'
      ? '<label>持续时间<span class="mod-time"><input aria-label="时长" name="amount" type="number" value="1" min="1" max="5256000" required><select name="unit" aria-label="时间单位"><option value="60">小时</option><option value="1">分钟</option><option value="1440">天</option></select></span></label>'
      : op === 'rep' || op === 'balance'
        ? '<label>新' +
          (op === 'rep' ? '信誉分' : '积分余额') +
          '<input type="number" name="amount" min="0" max="' +
          (op === 'rep' ? 120 : 1000000000) +
          '" required value="' +
          p[op] +
          '"></label>' +
          (op === 'balance' ? '<small>修改可用余额，累计排名保持不变。</small>' : '')
        : '<p>' +
          ({
            verify: '按原规则警告或限制信誉至 30，同一事件只处罚一次。',
            reject: '标为未核实，玩家不会受到处罚。',
            warn: '发出一次警告，最多两次。',
          }[op] || '确认后立即解除限制。') +
          '</p>'
}
export function submitModeration(form: HTMLFormElement): Moderation | undefined {
  const d = new FormData(form),
    op = String(d.get('op')) as Op
  const amount = d.has('amount') ? Number(d.get('amount')) * Number(d.get('unit') || 1) : undefined
  const reason = String(d.get('reason')).trim()
  const suffix = amount == null ? '' : op === 'ban' || op === 'mute' ? ' ' + amount + ' 分钟' : '为 ' + amount
  if (!confirm('确定对「' + form.querySelector('h2')!.textContent + '」执行' + labels[op] + suffix + '？'))
    return
  return {
    type: 'moderate',
    op,
    reason,
    amount,
    target: form.dataset.user!,
    report: form.dataset.report || undefined,
  }
}
