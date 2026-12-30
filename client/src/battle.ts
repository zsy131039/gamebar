import { BATTLE_AT } from '../../shared/src/events.ts'
import { icon } from './art.ts'
import { button, esc } from './views.ts'
import { maps, tickets, type FrontState, type Theater } from '../../shared/src/front.ts'
import type { Account, Lobby } from '../../shared/src/protocol.ts'
import './front.css'
const launch = '2027 年 1 月 1 日 08:00'
const panorama = `<svg aria-hidden="true" class="arena" viewBox="0 0 480 310" preserveAspectRatio="xMidYMid slice">
 <defs>
  <linearGradient id="dawn" x2="0" y2="1"><stop stop-color="#71bbde"/><stop offset="1" stop-color="#f6e3aa"/></linearGradient>
  <linearGradient id="sand" x2="0" y2="1"><stop stop-color="#c0c38c"/><stop offset="1" stop-color="#648569"/></linearGradient>
 </defs>
 <path fill="url(#dawn)" d="M0 0h480v310H0z"/>
 <circle cx="329" cy="105" r="67" fill="#fff6ca"/><path fill="#fff" opacity=".82" d="M-14 114q18-35 51-29a36 36 0 0 1 66 7q29-4 48 22zm325 16q24-33 58-23a32 32 0 0 1 62 5q39-7 58 18Z"/>
 <path fill="#85a1ac" d="M0 201 95 104l59 48 74-40 99 45 91-61 62 78v90H0Z"/>
 <path fill="#577878" d="M0 215 123 146l74 40 42-25 99 27 88-54 54 17v134H0Z"/>
 <path fill="url(#sand)" d="M0 204h480v106H0z"/>
 <path fill="#f6db9d" d="M190 207h60l123 103H119Z"/>
 <g fill="#597276" stroke="#324d58" stroke-width="5" stroke-linejoin="round">
 <path d="M42 212v-92h101v92m-60 0v-47h25v47"/>
 <path d="M23 108h140v21H23zM35 76h116v33H35z" fill="#b5ccc1"/>
 <path d="M23 76 43 57h101l19 19Z"/><path d="M58 87h26v11H58zm43 0h27v11h-27z"/>
 <path d="M11 220h152v14H11z"/>
 </g>
 <path fill="#44545a" d="M244 218V45h6v173Z"/>
 <path fill="#ce5a47" stroke="#843d3e" stroke-width="3" d="M249 51q22-16 55-2t55-1l-17 33 17 22q-26 18-55 5t-55 0Z"/>
 <path fill="#fff1c8" d="m292 62 7 13 14 3-12 9 1 14-12-9-14 4 5-13-8-12 14 1Z"/>
 <ellipse cx="246" cy="221" rx="50" ry="8" fill="#455452" opacity=".42"/>
 <g stroke="#3b4944" stroke-width="5" stroke-linejoin="round">
 <path fill="#637550" d="m291 206 9-37 67-17 33 18 4 36Z"/><rect x="303" y="176" width="87" height="18" rx="8" fill="#34494a"/>
 <path fill="#6b7961" d="M305 200h139a25 25 0 1 1 0 50H305a25 25 0 1 1 0-50Z"/>
 <path fill="#a1aa75" d="M314 169h106l19 34H292ZM307 139l14-25h72l12 55H302Z"/>
 <path fill="#6f8267" d="M232 141h88v14h-88zM212 137h28v22h-28Z"/>
 ${[312, 353, 394, 435].map((x) => '<circle fill="#b4bca0" cx="' + x + '" cy="225" r="16"/><circle fill="#34494a" cx="' + x + '" cy="225" r="5"/>').join('')}
 </g>
 <path fill="#425f51" d="M0 210q33-17 63 14 53-15 80 52 46-11 66 34H0ZM480 233q-26 3-44 36-66-3-86 41h130Z"/>
 <path fill="#799267" d="M0 242q54 0 81 35 50-10 67 33H0Zm480 22q-28-4-49 29-48 0-58 17h107Z"/>
 </svg>`

export function battleCard(now: number) {
  const locked = now < BATTLE_AT
  return `<button data-action="battle" class="paper mode battle${locked ? ' locked' : ''}" aria-label="多人战场，${locked ? launch + ' 开启' : '进入准备页'}">
 <span class="cover">${panorama}${locked ? '<span class="arena-lock">' + icon('LockKeyhole') + '</span>' : ''}</span>
 <span class="mode-info"><small>${locked ? '2027/01/01 · 08:00 开启' : '1 间房 · 最多 10 人'}</small><strong>多人战场</strong>
 <span>信誉要求 60 分 · 单局最多 30 分钟</span>
 <b>${locked ? icon('LockKeyhole') + ' 暂未开启' : '进入准备页 ' + icon('ArrowRight')}</b></span></button>`
}

function chart(f: Theater) {
  const [land, shadow, light] = f.colors
  const { x, z } = f.objective
  const sea = '#4599b4'
  const water =
    f.key === 'canal'
      ? '<path d="M0 29h44v3H0z"/>'
      : f.key === 'volga'
        ? '<path d="M40.5 0H44v32h-3.5z"/>'
        : f.key === 'omaha'
          ? '<path d="M0 0h44v7H0z"/>'
          : ''
  return `<svg class="front-chart" viewBox="0 0 44 32" aria-hidden="true">
 <rect width="44" height="32" fill="${land}"/>
 <g fill="${sea}">${water}</g>
 <g stroke="#ffffff4a" stroke-width=".11" fill="none">${Array.from({ length: 10 }, (_, i) => '<path d="M' + (i + 1) * 4 + ' 0v32M0 ' + (i + 1) * 4 + 'h44"/>').join('')}</g>
 ${f.blocks.map((b) => `<rect x="${b.x - b.w / 2}" y="${b.z - b.d / 2}" width="${b.w}" height="${b.d}" rx=".3" fill="${b.style === 'reef' ? '#b7d77f' : shadow}" stroke="${light}" stroke-width=".15"/>`).join('')}
 ${f.forces.map((u, i) => `<path d="M${u.base.x} ${u.base.z} L${x} ${z}" stroke="white" stroke-dasharray=".8 .8" stroke-width=".3"/><circle cx="${u.base.x}" cy="${u.base.z}" r="1.25" fill="${i ? '#176fbe' : '#ce522f'}" stroke="white" stroke-width=".4"/>`).join('')}
 <g transform="translate(${x} ${z})"><circle r="4" fill="#ffe58166" stroke="#ffe789" stroke-width=".42"/><path d="M-.9 2v-4l2.9.9-2.9 1" fill="#ffe068" stroke="#382e1e" stroke-width=".26"/></g></svg>`
}
export function battleLanding(me: Account, lobby: Lobby, state: FrontState | null) {
  const s = state || lobby.front,
    voting = state?.phase === 'vote',
    host = state?.players[0]?.id === me.id
  const roster = state?.players || [],
    mine = roster.find((p) => p.id === me.id)
  const top = state
    ? button('frontLeave', '离开房间', 'soft')
    : button('page', icon('ArrowLeft') + ' 主菜单', 'quiet', 'House')
  const status =
    s?.phase === 'fight'
      ? '对战中'
      : s?.phase === 'settle'
        ? '结算中'
        : s?.phase === 'vote'
          ? '正在投票'
          : '等待中'
  const action = state
    ? voting
      ? '<b class="front-time" role="timer" id="ballotTime"></b>'
      : host
        ? button('frontVote', '发起投票', 'primary', '', roster.length < 2)
        : '<b>等待房主发起投票</b>'
    : button(
        'frontJoin',
        status === '等待中' ? ((s?.count || 0) >= 10 ? '房间已满' : '进入房间') : status,
        'primary',
        '',
        status !== '等待中' || (s?.count || 0) >= 10,
      )
  return `<section class="front-lobby"><div class="heading">${top}<b>战场 01　·　${s?.count ?? 0} / 10 人</b></div>
 <section class="paper front-bar"><div><h2>${voting ? '投票选择地图' : '多人战场'}</h2><p>${voting ? '可改票，得票最高的地图胜出。平票随机选取。' : '2–10 人 · 信誉 60 分起 · 最多 30 分钟'}</p></div>${action}</section>
 ${state?.result ? '<div class="paper front-result">' + esc(state.result) + '</div>' : ''}
 ${roster.length ? '<div class="front-people">' + roster.map((p, i) => '<span>' + (i === 0 ? '房主 · ' : '') + esc(p.name) + (p.online ? (voting && p.vote >= 0 ? ' ✓' : '') : ' · 重连中') + '</span>').join('') + '</div>' : ''}
 <div class="front-options">${maps
   .map((f, i) => {
     const picked = mine?.vote === i,
       count = roster.filter((p) => p.vote === i).length
     return `<article class="paper front-option${picked ? ' picked' : ''}">
 <div class="front-thumb">${chart(f)}<small>${f.year}</small></div>
 <section><h3>${f.name}</h3><strong>⚑　${f.point}</strong>
 ${f.forces.map((team, j) => `<div class="front-side"><i>${j ? '守' : '攻'}</i><span>${team.name}</span><b>${tickets(f)[j]}</b></div>`).join('')}
 <p>${f.terrain}</p>
 <small>${f.basis}</small>
 ${voting ? button('ballot', (picked ? '已选' : '投票') + '　' + count + ' 票', picked ? 'primary' : 'soft', String(i)) : ''}
 </section></article>`
   })
   .join('')}</div>
 <section class="paper front-rules"><b>占点与战力</b>
 <p>随机分队，单数多出的一人加入防守方。每人 100 生命，阵亡后重新部署，全队战力减 1。战力归零立即失败。</p>
 <p>每位进攻方玩家在圈内每秒推进 1%，守方每人每秒抵消 1%。占满即攻守互换，新守方战力无限，新攻方战力为本图初始进攻战力的两倍。时间到时守方获胜。</p>
 <small>地形按史料缩绘。战力按双方规模比的平方根折算，最低 70。完成 +10 积分、信誉 +3，胜方另得 5 积分。</small></section></section>`
}

export function shake(el: HTMLButtonElement) {
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
    el.getAnimations().forEach((a) => a.cancel())
    el.animate(
      [0, -4, 4, -3, 3, -1, 0].map((x) => ({ transform: 'translateX(' + x + 'px)' })),
      { duration: 310, easing: 'ease-in-out' },
    )
  }
}
