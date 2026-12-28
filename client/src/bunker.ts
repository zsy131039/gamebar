import type { Account, Lobby } from '../../shared/src/protocol.ts'
import { defaultVideo, type Expedition, type Video } from '../../shared/src/lockdown.ts'
import { button, esc } from './views.ts'
import { avatar, icon } from './art.ts'
import './bunker.css'

export function prefs(me: Account): Video {
  const s = me.settings
  return {
    quality: s.low ? 'low' : (s.quality ?? defaultVideo.quality),
    volume: s.volume ?? 32,
    gentle: s.gentle ?? false,
  }
}
export function controls(v: Video) {
  return `<form id="video"><label>画质<select name="quality">${[
    ['low', '低 · 30 帧'],
    ['medium', '中 · 45 帧'],
    ['high', '高 · 60 帧'],
  ]
    .map(
      ([k, n]) => '<option value="' + k + '" ' + (k === v.quality ? 'selected' : '') + '>' + n + '</option>',
    )
    .join('')}</select></label>
 <label>音效音量<input name="volume" type="range" min="0" max="100" value="${v.volume}"></label>
 <label>减弱惊吓<input type="checkbox" name="gentle" ${v.gentle ? 'checked' : ''}></label>
 <button class="soft">保存</button></form>`
}
export function briefing(me: Account, l: Lobby, s: Expedition | null) {
  const n = l.underground?.count ?? 0,
    live = l.underground?.playing
  const final = me.history.find((r) => r.game === 'horror' && Date.parse(r.at) >= (s?.started || Infinity))
  return `<div class="heading">${button(s ? 'depart' : 'page', icon('ArrowLeft') + (s ? ' 离开房间' : ' 主菜单'), 'quiet', 'House')}<span class="status">地下设施 · ${n} / 4 人</span></div>
 <div class="brief">
 <section class="paper"><small>B4　/　隔离区</small><h2>地下封锁</h2>
 <h3>找到三枚保险丝，恢复供电。</h3><p>与所有存活队员一起赶到出口。前两次被抓会送回安全区，第三次死亡后可以观战。</p>
 <p>摇杆或 WASD 移动，拖动转向。接近保险丝、捷径门或出口，点互动或按 E。电脑左键发射、右键开关灯、T 聊天、Tab 查看队员。</p>
 <p class="warn">含频繁突脸与突发音效。可开启减弱惊吓，音量调到零即可静音。</p>
 ${controls(prefs(me))}
 ${me.settings.low ? '<small>账号已开启低配模式，将优先使用低画质。</small>' : ''}
 ${!me.settings.sound ? '<small>账号音效已关闭，可到设置页开启。</small>' : ''}</section>
 <section class="paper list"><h3>${s ? '队员名单' : live ? '正在探索 · 可中途加入' : '准备出发'}</h3>
 ${s ? s.people.map((p, i) => '<div class="person">' + avatar(p.look) + esc(p.name) + (i === 0 ? ' · 房主' : '') + (!p.online ? ' · 断线保座' : '') + '</div>').join('') : '<p>1–4 人，房主可以直接开始。朋友也可以在开局后加入。</p>'}
 ${s?.result ? '<b>' + esc(s.result) + '</b>' + (final ? '<p>本局积分 +' + final.points + '　信誉 ' + (final.rep >= 0 ? '+' : '') + final.rep + '</p>' : '') : ''}
 ${s ? button('begin', s.people[0]?.id === me.id ? '开始探索' : '等待房主开始', 'primary big', '', s.people[0]?.id !== me.id) : button('underground', n >= 4 ? '房间已满' : live ? '中途加入 · 奖励 80%' : '进入房间', 'primary big', '', n >= 4)}
 <small>15 分钟内撤离得 30 积分，之后每满一分钟少 1 分，最低 2 分。成功信誉 +3。死亡或到达两小时上限得 2 分，信誉不变。中途加入按整局时间的奖励乘 0.8 四舍五入。</small>
 <small>保险丝分布在西北、东北和西南区域。恢复北侧供电后，从东南出口撤离。</small>
 <small>单人无操作 180 秒会被移出。断线保座 90 秒，超时或主动离开未完成的探索计退出。</small></section></div>`
}
