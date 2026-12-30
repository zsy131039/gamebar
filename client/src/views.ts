import { controller } from './pearl.ts'
import { avatar, brand, icon, scene } from './art.ts'
import {
  games,
  seats,
  cardLabel,
  type Account,
  type Lobby,
  type Person,
  type Table,
  type Game,
  type Board,
  type Cards,
} from '../../shared/src/protocol.ts'
export const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export const nav = {
  House: '主菜单',
  Users: '好友',
  Store: '商店',
  Trophy: '排行榜',
  History: '记录',
  Settings: '设置',
  Admin: '管理',
  Events: '活动',
} as const
export type Page = keyof typeof nav
export const rules = {
  five: '黑方先手，横、竖或斜向连成五子即获胜。',
  go: '9 路中国数子法，黑贴 3.5 目。请先提净死子，双方连续停一手后按盘面数子。禁止全局同形。',
  chess: '红方先行。点选棋子，再点目的地。将死或困毙对方获胜，单方长将判负。',
  cards:
    '三人轮流叫分，最高分者获得底牌并先出。点选手牌，出相同牌型中更大的牌，或使用炸弹、火箭。一方出完即获胜。',
}
export const title = (k: Page) => nav[k]
export const button = (a: string, text: string, style = '', data = '', disabled = false) =>
  `<button type="button" ${a === 'logout' ? 'aria-label="退出登录"' : a === 'show' ? 'aria-label="显示或隐藏密码"' : a === 'close' ? 'aria-label="关闭"' : ''} class="${style}" data-action="${a}" data-value="${esc(data)}" ${disabled ? 'disabled' : ''}>${text}</button>`
export function login(signup: boolean) {
  return `<header><div class="wrap">${brand}${button('help', icon('CircleHelp') + ' 游玩说明', 'quiet')}</div></header>
 <main class="welcome wrap"><section class="poster"><h1>好久不见，<br>来玩一局吧<span>！</span></h1>
 <p>桌游大厅　·　海湾藏猫猫　·　地下封锁</p>${controller}</section>
 <form id="auth" class="paper">
 <h2>${signup ? '加入同桌岛' : '欢迎回来'}</h2><p>${signup ? '注册后即可游玩，可在设置中验证邮箱。' : '请用账号、密码和邀请码登录。'}</p>
 <label>${signup ? '邮箱' : '邮箱或账号'}<div class="field">${icon('Mail')}<input name="email" type="${signup ? 'email' : 'text'}" placeholder="${signup ? '请输入邮箱地址' : '请输入邮箱地址或账号'}" autocapitalize="none" autocomplete="${signup ? 'email' : 'username'}" required></div></label>
 <label>密码<div class="field">${icon('LockKeyhole')}<input name="password" type="password" placeholder="${signup ? '设置账号密码' : '请输入密码'}" autocomplete="${signup ? 'new-password' : 'current-password'}" required>${button('show', icon('Eye'), 'quiet')}</div></label>
 <label>邀请码<div class="field">${icon('Gamepad2')}<input name="invite" type="text" placeholder="XXX-XXX-XXX" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="11" pattern="[A-Za-z0-9]{3}-[A-Za-z0-9]{3}-[A-Za-z0-9]{3}" title="请输入三组字母或数字，中间用短横线连接" required></div></label>
 <button class="primary big">${signup ? '注册账号' : '登录游戏'} ${icon('ArrowRight')}</button>
 <div class="switch">${signup ? '已有账号？' : '第一次来？'} ${button('signup', signup ? '返回登录' : '注册账号', 'link')}</div>
 <small id="authNote" role="alert"></small></form></main>`
}
export function shell(me: Account, page: Page, lobby: Lobby | null) {
  return `<header><div class="wrap">${brand}<nav>${(Object.keys(nav) as Page[])
    .filter((n) => n !== 'Events' && (n !== 'Admin' || me.admin))
    .map((n) =>
      button(
        'page',
        icon(n === 'Admin' ? 'ShieldCheck' : n === 'Events' ? 'Gift' : n) + nav[n],
        page === n ? 'active' : '',
        n,
      ),
    )
    .join('')}</nav>
 <div class="me">${button('page', avatar(me.look) + '<b>' + esc(me.name) + '</b>', 'quiet', 'Settings')}${button('page', icon('Gift') + '活动', 'event-link ' + (page === 'Events' ? 'active' : 'quiet'), 'Events')}${button('logout', icon('LogOut'), 'quiet')}</div></div></header>
 <main class="wrap home"><section class="strip"><div>${avatar(me.look)}<strong>${esc(me.name)}</strong> ${me.badge ? '<em>' + esc(me.badge) + '</em>' : ''}</div>
 <div><span>${icon('Coins')} 积分 <b>${me.balance}</b></span><span>${icon('ShieldCheck')} 信誉 <b>${me.rep}</b></span></div></section>
 <div id="view"></div></main>`
}
const num = (v: number) => String(v).padStart(2, '0')
export function hall(l: Lobby) {
  return `<div class="heading"><div><h2>桌游大厅</h2><span class="status">在线 ${l.online} / ${l.max}</span></div>
 ${button('help', icon('CircleHelp') + ' 玩法说明', 'quiet')}</div>
 <section class="tables">${l.rooms
   .map((d) => {
     const game = d.game,
       full = game && d.players === seats(game),
       watch = game && d.watchers < 4 - seats(game)
     return `<article class="paper desk ${game ? 'busy' : ''}"><div class="line"><b>${num(d.id)} 号桌</b><small>${d.playing ? '对局中' : game ? '等开局' : '空闲'}</small></div>
 <div class="mini"><div>${game === 'cards' ? icon('Spade') : game === 'chess' ? '帥' : game ? '⚫' : '<i></i>'}</div></div>
 <h3>${game ? games[game] + (d.ai ? ' · AI' : '') : '空桌'}</h3>
 <p>${game ? '玩家 ' + d.players + '/' + seats(game) + ' · 观战 ' + d.watchers + '/' + (4 - seats(game)) : '可选 4 种玩法'}</p>
 <div class="actions">${!game ? button('open', icon('Plus') + ' 开桌', 'soft', String(d.id)) : (!full ? button('join', '入座', 'primary', String(d.id)) : '') + (watch ? button('watch', icon('Eye') + ' 观战', 'soft', String(d.id)) : full ? '<small>已满，请选其他桌</small>' : '')}</div></article>`
   })
   .join('')}</section>`
}
export function choose(id: string) {
  return `<h2>${num(+id)} 号桌</h2><p>选择玩法，第一位入座的玩家是房主。</p>
 ${(Object.keys(games) as Game[]).map((g) => button('create', `<b>${games[g]}</b><span>${seats(g)} 人对战 · ${4 - seats(g)} 人观战</span>${icon('ChevronRight')}`, 'game', id + ',' + g)).join('')}
 ${button('create', icon('Bot') + ' 围棋 · AlphaGo/AI 对决', 'soft wide', id + ',go,ai')}<small>未配置外部引擎时使用内置轻量 AI，未接入官方 AlphaGo 服务。</small>`
}
const pieces = [
  ['', '帅', '仕', '相', '马', '车', '炮', '兵'],
  ['', '将', '士', '象', '馬', '車', '砲', '卒'],
]
export function boardView(b: Board, from: number) {
  const n = b.size,
    h = b.cells.length / n,
    chess = h === 10
  return `<div class="board ${chess ? 'chess' : ''}" style="--n:${n};aspect-ratio:${n}/${h}">
 <svg viewBox="0 0 ${n * 10} ${h * 10}" aria-hidden="true">
 <g stroke="#896336" fill="none" stroke-width=".38">
 ${Array.from({ length: h }, (_, i) => `<path d="M5 ${i * 10 + 5}h${n * 10 - 10}"/>`).join('')}
 ${Array.from({ length: n }, (_, i) => `<path d="M${i * 10 + 5} 5${chess && i && i < 8 ? 'v40m0 10v40' : 'v' + (h * 10 - 10)}"/>`).join('')}
 ${chess ? '<path d="M35 5l20 20m0-20-20 20m0 50 20 20m0-20-20 20"/>' : ''}</g>
 ${chess ? '<text x="15" y="52" font-size="5" fill="#886031">楚 河　　　　 汉 界</text>' : (n === 9 ? [2, 6] : [3, 11]).flatMap((x) => (n === 9 ? [2, 6] : [3, 11]).map((y) => `<circle cx="${5 + x * 10}" cy="${5 + y * 10}" r=".96"/>`)).join('') + `<circle cx="${5 * n}" cy="${5 * n}" r=".96"/>`}</svg>
 ${b.cells.map((v, i) => `<button aria-label="第${Math.floor(i / n) + 1}行第${(i % n) + 1}列" class="${i === from ? 'selected' : ''} ${i === b.last ? 'last' : ''}" data-action="point" data-value="${i}">${v ? `<span class="${chess ? (v > 0 ? 'red' : 'black') : v === 1 ? 'black' : 'white'}">${chess ? pieces[Number(v < 0)][Math.abs(v)] : ''}</span>` : ''}</button>`).join('')}</div>`
}
export function cardsView(c: Cards, mine: boolean, chosen: Set<number>) {
  const card = (id: number, active = false) =>
    button(
      'card',
      cardLabel(id),
      'card ' +
        (([1, 2].includes(id % 4) && id < 52) || id === 53 ? 'red ' : '') +
        (active && chosen.has(id) ? 'chosen' : ''),
      String(id),
      !active,
    )
  return `<section class="felt"><div>底牌 ${c.bottom.length ? c.bottom.map((n) => card(n)).join('') : ' · 等待叫分'}</div>
 <div class="pile">${c.table.length ? '上手牌 · ' + (c.lastBy + 1) + ' 号<div>' + c.table.map((n) => card(n)).join('') + '</div>' : c.landlord < 0 ? '当前叫分 ' + c.bid : '等待出牌'}</div>
 ${
   c.hand.length
     ? `<div class="hand">${c.hand.map((n) => card(n, true)).join('')}</div><div class="actions">${
         c.landlord < 0
           ? [0, 1, 2, 3]
               .filter((x) => !x || x > c.bid)
               .map((n) => button('bid', n ? n + ' 分' : '不叫', '', String(n), !mine))
               .join('')
           : button('pass', '不要', '', '', !mine || !c.table.length) +
             button('playCards', '出牌', 'primary', '', !mine || !chosen.size)
       }</div>`
     : '观战中 · 隐藏手牌'
 }</section>`
}
export function tableView(t: Table, me: Account, from: number, chosen: Set<number>) {
  const g = t.game!,
    b = t.state,
    players = t.people.filter((p) => !p.watch),
    player = players.findIndex((p) => p.id === me.id)
  const mine = !!b && !!t.match && b.turn === player && !t.settling
  const order = g === 'chess' ? ['红方', '黑方'] : g === 'cards' ? ['1 号', '2 号', '3 号'] : ['黑方', '白方']
  const turn = b && t.match ? (mine ? '轮到你了' : '等待' + order[b.turn] + '出手') : t.result || '等待入座'
  return `<div class="heading"><div>${button('leave', icon('ArrowLeft') + ' 离桌', 'quiet')}<h2>${num(t.id)} 号桌 · ${games[g]}</h2></div><b class="time">${t.match ? icon('Clock3') + '<span id="timer"></span>' : player < 0 ? '观战席' : '等候中'}</b></div>
 <section class="play"><div class="surface">
 <div class="turn ${mine ? 'mine' : ''}"><strong>${esc(t.settling ? '结算中…' : turn)}</strong> ${b?.message && t.match ? esc(b.message) : ''}</div>
 ${!b ? `<div class="waiting">${scene()}<h3>${seats(g) === t.players ? '对战席已坐满，等待房主开始' : '还需 ' + (seats(g) - t.players) + ' 位玩家入座'}</h3></div>` : b.kind === 'cards' ? cardsView(b, mine, chosen) : boardView(b, from)}
 ${g === 'go' && t.match ? button('pass', '停一手', 'soft', '', !mine) : ''}</div>
 <aside class="paper"><h3>对战席 · ${t.players}/${seats(g)}</h3>
 ${players.map((p, i) => `<div class="person">${avatar(p.look)}<div><b>${esc(p.name)}${!i ? ' ' + icon('Crown') : ''}</b><small>${order[i]}${b?.kind === 'cards' ? ' · ' + (b.landlord < 0 ? '' : b.landlord === i ? '地主' : '农民') + ' ' + b.counts[i] + ' 张' : ''} ${esc(p.badge || '')}</small></div><small>${!p.online ? '重连中' : p.id === me.id ? '我' : ''}</small></div>`).join('')}
 ${t.ai ? `<div class="person">${icon('Bot')} 白方 · ${t.aiSource || '围棋 AI'}</div>` : ''}
 <h3>观战席 · ${t.watchers}/${4 - seats(g)}</h3>
 ${t.people
   .filter((p) => p.watch)
   .map((p) => '<div class="person">' + avatar(p.look) + esc(p.name) + '</div>')
   .join('')}
 ${!t.match ? (player === 0 ? button('start', t.result ? '再来一局' : '开始游戏', 'primary wide', '', t.players < seats(g)) : '<p>等待房主开始</p>') : ''}
 <p>${rules[g]}</p><small>单局最多 60 分钟 · 断线保座 90 秒</small></aside></section>`
}
