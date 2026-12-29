import { button, esc } from './views.ts'
import { avatar, icon } from './art.ts'
import type { Account, Lobby } from '../../shared/src/protocol.ts'
import type { BayState } from '../../shared/src/bay.ts'
import './bay.css'
export const postcard = `<svg class="moon-scene" viewBox="0 0 520 305" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<rect width="520" height="305" fill="#a4e8f6"/><circle fill="#fff2ba" cx="144" cy="90" r="48"/>
<path fill="#f5fffb" d="M281 59q10-18 29-12a34 33 0 0 1 63 6q22-4 28 12H281M75 94q11-16 28-12q21-31 46 1q16-6 24 11Z"/>
<path fill="#6fb6bc" d="M0 176Q46 112 77 142T132 154Q168 109 220 166Q370 176 410 146T520 154V230H0Z"/>
<path fill="#2ab5c6" d="M0 175H520V305H0Z"/>
<path stroke="#9de7df" stroke-width="5" stroke-linecap="round" d="M56 198h42m61 8h26m-78 20h41m243-30h54m-23 25h67m-79 14h27M44 244h40"/>
<path fill="#ffefca" d="M92 282q51-56 125-56q84-36 176 24l14 42Z"/>
<g stroke="#344854" stroke-width="4" stroke-linejoin="round">
<path d="M277 37V13" /><path fill="#ff6852" d="M277 16l34 9-34 6Z"/>
<path fill="#fff8da" d="M252 89h51l19 138h-90Z"/>
<path fill="#f86e56" stroke="none" d="M250 119h55l5 34h-65Zm-9 68h73l5 34h-83Z"/>
<path fill="#fbd16b" d="M253 89V60h50v29Z"/><path fill="#e74c40" d="M242 60l35-28 37 28Z"/>
<path d="M239 91h76M268 59v30m20-30v30M274 167h9" stroke-width="7"/>
<path fill="#155768" d="M266 227v-25a11 11 0 0 1 22 0v25Z"/>
<path d="M349 194v-68" /><path fill="#fff6da" stroke="none" d="M344 133v53h-35Zm11 11 26 42h-26Z"/><path fill="#ff9459" d="M309 192h76l-12 12h-50Z"/>
<path fill="none" stroke-linecap="round" d="M123 77q13-2 18 9q8-12 19-9m21-22q8-1 13 7q8-9 18-7"/>
</g>
<g transform="translate(171 222) rotate(-13)" stroke="#394752" stroke-width="4">
<path fill="#ffba60" d="M-51 10Q-53-19-38-28L-41-66-9-45Q4-50 17-45L48-63 41-23Q56 4 43 27H-48Z"/>
<path fill="#fff3ce" stroke="none" d="M-36 25Q-27-3 5 0Q38 3 36 24Z"/>
<path fill="none" stroke-linecap="round" d="M-8 4q5 9 11 0q8 8 13 0"/><g fill="#394752"><ellipse cx="-17" cy="-9" rx="3" ry="6"/><ellipse cx="24" cy="-9" rx="3" ry="6"/></g>
<path stroke="#ee8062" stroke-width="6" stroke-linecap="round" d="M-33 0h7m54 0h7"/></g>
<path fill="#59aa66" d="M0 249q45-55 95 7q21-30 69-18q28-18 57 17q24-41 76-10q44-58 89-21q15-63 86-17l48-29v128H0Z"/>
<path fill="#267d69" d="M0 207q62-27 82 47q78-16 97 38q51-46 125-10q58-59 121-34q40-35 95 0v60H0Z"/>
<g fill="#ffcc63"><circle cx="100" cy="263" r="7"/><circle cx="319" cy="256" r="7"/><circle cx="348" cy="237" r="4"/><circle cx="384" cy="268" r="5"/></g></svg>`
export function bays(me: Account, l: Lobby, s: BayState | null) {
  const last = me.history.find((r) => r.id === s?.previous)
  const host = s?.players[0]?.id === me.id
  return `<div class="heading">${button(s ? 'bayLeave' : 'page', icon('ArrowLeft') + (s ? ' 离开房间' : ' 主菜单'), 'quiet', 'House')}<span class="status">捉迷藏 · 信誉需 30 分</span></div>
 <div class="brief coast"><section class="paper"><div class="bay-art">${postcard}</div>
 <h2>海湾藏猫猫</h2><h3>先藏 30 秒，再找 270 秒</h3>
 <p>房主开局，随机一人寻找。单人时由电脑找。点地面自动绕路，或用摇杆、WASD 移动。绕到房屋、树丛和木箱后面躲起来。</p>
 <p>寻找者靠近且无遮挡就会自动抓人。全部找到则寻找方胜，时间到还有人没被抓则躲藏方胜。被抓后可观战，请留到结算。</p></section>
 <section class="paper list"><h3>${s ? s.id + ' 号房 · ' + s.count + ' / 8 人' : '选一间房 · 1–8 人'}</h3>
 ${
   s
     ? s.players
         .map(
           (p, i) =>
             '<div class="person">' +
             avatar(p.look) +
             esc(p.name) +
             (i === 0 ? ' · 房主' : '') +
             (!p.online ? ' · 断线保座' : '') +
             '</div>',
         )
         .join('') +
       (s.result ? '<b>' + esc(s.result) + '</b>' : '') +
       (last ? '<div>本局积分 +' + last.points + '　信誉 +' + last.rep + '</div>' : '') +
       button(
         'bayStart',
         host ? (s.result ? '再玩一局' : '开始游戏') : '等待房主开始',
         'primary big',
         '',
         !host,
       )
     : (l.bays || [])
         .map((b) =>
           button(
             'bayJoin',
             b.id +
               ' 号房　' +
               b.count +
               ' / 8　' +
               (b.playing ? '对局中' : b.count === 8 ? '已满' : '进入房间'),
             'primary big',
             String(b.id),
             b.playing || b.count >= 8,
           ),
         )
         .join('') || '房间服务正在更新，请稍后刷新'
 }
 ${me.rep < 30 ? '<strong>你目前有 ' + me.rep + ' 信誉分，未达到 30 分。</strong>' : ''}
 <small>正常完成 +10 积分、+3 信誉，多人获胜另加 5 积分。寻找者或最后一名躲藏者退出，其余玩家只获完成奖励。</small>
 <small>开局后仅原玩家可重连，保座 90 秒。主动离开或超时按退出处理。连续退出从第 4 局起每次扣 10 信誉。</small></section></div>`
}
