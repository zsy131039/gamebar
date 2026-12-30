import { BATTLE_AT } from '../../shared/src/events.ts'
import { icon } from './art.ts'
import { button } from './views.ts'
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
export function battleLanding() {
  return (
    button('page', icon('ArrowLeft') + ' 主菜单', 'quiet', 'House') +
    `<section class="paper arena-info"><div>${panorama}</div>
 <section><h2>多人战场</h2><p>准备页已开放，对战玩法尚未上线。</p><p>1 间房 · 最多 10 人 · 单局最多 30 分钟</p><p>入场和开局均需信誉 60 分。</p>
 ${button('page', '返回主菜单', 'primary', 'House')}</section></section>`
  )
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
