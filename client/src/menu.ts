import { icon, scene } from './art.ts'
import { button } from './views.ts'
import type { Lobby } from '../../shared/src/protocol.ts'
import './menu.css'
import { postcard } from './bay-lobby.ts'
import { battleCard } from './battle.ts'

function night() {
  const pine = '<path d="M0 -146 -37 -79 -19 -83 -51 -32 -30 -36 -68 24 65 24 31 -36 52 -31 17 -82 35 -79Z"/>'
  const ghost =
    '<path d="M-51 44V-3a51 51 0 0 1 102 0V44q-13 20-25 3T0 47t-26 0T-51 44" fill="#fffbeb" stroke="#292d53" stroke-width="5"/><g fill="#262845"><ellipse cx="-15" cy="-10" rx="5" ry="9"/><ellipse cx="15" cy="-10" rx="5" ry="9"/></g><ellipse cy="6" rx="6" ry="8" fill="#694564"/><g fill="#ffc5ac"><ellipse cx="-29" cy="4" rx="9" ry="5"/><ellipse cx="29" cy="4" rx="9" ry="5"/></g>'
  return `<svg class="moon-scene" aria-hidden="true" viewBox="0 0 520 305" preserveAspectRatio="xMidYMax slice">
 <defs><linearGradient id="evening" x2="0" y2="1"><stop stop-color="#343864"/><stop offset="1" stop-color="#a490bb"/></linearGradient></defs>
 <path fill="url(#evening)" d="M0 0h520v305H0z"/><circle fill="#fde7ad" opacity=".12" cx="370" cy="104" r="94"/><circle fill="#fff0c5" cx="370" cy="104" r="72"/>
 ${Array.from({ length: 32 }, (_, i) => '<path transform="translate(' + ((i * 129 + 21) % 520) + ' ' + ((i * 37) % 180) + ') scale(' + (i % 5 === 0 ? 1 : 0.35) + ')" fill="#ffecba" d="M0 -8 2 -2 7 0 2 2 0 9 -2 2 -7 0 -2 -2Z"/>').join('')}
 <path fill="#776993" d="M0 174Q150 128 288 205T520 155V305H0Z"/>
 <g fill="#4b4e76">${[8, 73, 122, 179, 251, 370, 420, 457, 520].map((x, i) => '<g transform="translate(' + x + ' 243)scale(' + (0.68 + ((i * 9) % 5) / 10) + ')">' + pine + '</g>').join('')}</g>
 <path fill="#383d67" d="M0 249Q190 202 298 241Q418 200 520 220V305H0Z"/>
 <g fill="#292f53"><g transform="translate(9 266)scale(1.65)">${pine}</g><g transform="translate(506 289)scale(1.63)">${pine}</g></g>
 <g transform="translate(319 131)rotate(13)scale(.78)">${ghost}</g><g transform="translate(188 184)rotate(-13)scale(1.17)">${ghost}</g>
 <path d="M-5 251Q97 234 160 288Q242 269 290 292Q359 237 398 265Q475 195 530 241V310H-5Z" fill="#242a4a"/>
 <g fill="#fdc86c">${[89, 130, 240, 300, 360, 410, 490].map((x, i) => '<circle cx="' + x + '" cy="' + (209 + ((i * 29) % 86)) + '" r="3"/>').join('')}</g></svg>`
}
export function menu(l: Lobby, now: number) {
  const free = l.rooms.filter((d) => !d.game).length
  return `<div class="heading"><div><h2>今天玩什么？</h2><span class="status">${l.online} 人在线</span></div>${button('help', icon('CircleHelp') + ' 玩法说明', 'quiet')}</div>
 <section class="modes">
 <button class="paper mode" data-action="tables"><span class="cover">${scene()}</span><span class="mode-info"><small>${l.rooms.length} 张牌桌 · 空闲 ${free} 桌</small><strong>桌游大厅</strong><span>五子棋、围棋、象棋、斗地主</span><b>挑一张桌 ${icon('ArrowRight')}</b></span></button>
 <button class="paper mode bay-card" data-action="hide"><span class="cover">${postcard}</span><span class="mode-info"><small>2 间房 · 每房 1–8 人</small><strong>海湾藏猫猫</strong><span>捉迷藏 · 在灯塔和小巷间躲猫猫</span><b>选择房间 ${icon('ArrowRight')}</b></span></button>
 <button class="paper mode night" data-action="horror"><span class="cover">${night()}</span><span class="mode-info"><small>${l.underground?.count ?? 0} / 4 人 · 频繁突脸与音效</small><strong>地下封锁</strong><span>多人恐怖 · 恢复供电，逃离地下设施</span><b>查看房间 ${icon('ArrowRight')}</b></span></button>
 ${battleCard(now)}
 </section>`
}
