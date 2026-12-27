import { avatar, icon } from './art.ts'
import { button, esc, title, rules, type Page } from './views.ts'
import { games, type Account, type Lobby, type Person, type Game } from '../../shared/src/protocol.ts'
export function help() {
  return (
    '<h2>游玩说明</h2><p>注册并登录后，选择空桌开局，或在别人的桌边入座、观战。人齐后由房主开始。围棋可以独自挑战 AI。</p>' +
    (Object.keys(games) as Game[]).map((g) => '<h3>' + games[g] + '</h3><p>' + rules[g] + '</p>').join('') +
    '<h3>地下封锁</h3><p>1–4 人合作探索。点击地面移动，靠近三枚保险丝、配电箱和出口完成互动。第三次被捕后可观战。撤离与死亡的积分规则详见房间。</p>' +
    '<h3>桌游积分与信誉</h3><p>完成一局得 10 分，真人对局胜方另加 5 分。完成加 3 信誉，最高 120。连续退出前三局不扣分，从第四局起每次扣 10，完成一局清零连续退出次数。观战不计分。</p>'
  )
}
const result: Record<string, string> = {
  exit: '退出',
  failed: '未能撤离',
  escaped: '撤离成功',
  win: '获胜',
  loss: '落败',
  complete: '完成',
  draw: '平局',
}
const delta = (n: number) => (n >= 0 ? '+' : '') + n
export function panel(page: Page, me: Account, l: Lobby, results: Person[], verified = false) {
  const heading = `<div class="heading"><h2>${title(page)}</h2>${button('refresh', icon('RefreshCw') + ' 刷新', 'quiet')}</div>`
  if (page === 'Store')
    return (
      heading +
      `<section class="shop">${me.shop
        .map((s) => {
          const look = { ...me.look, [s.kind === 'skin' ? 'color' : 'model']: s.value }
          return `<article class="paper">${avatar(look)}<h3>${esc(s.name)}</h3><p>${s.kind === 'skin' ? '皮肤' : '角色'} · ${s.price} 积分</p>
  ${s.equipped ? button('', '已装备', 'quiet', '', true) : s.owned ? button('equip', '装备', 'soft', s.id) : button('buy', icon('Coins') + ' 购买', 'primary', s.id)}</article>`
        })
        .join('')}</section>`
    )
  if (page === 'Trophy')
    return (
      heading +
      `<section class="paper list"><p>全服前 50 名 · 按累计积分排名，购物不影响名次。我的总分 ${me.score}</p>${me.ranks.map((p) => `<div class="line"><b class="rank">${p.rank}</b><strong>${esc(p.name)}</strong><b>${p.score} 分</b></div>`).join('')}</section>`
    )
  if (page === 'Users') {
    const person = (p: Person, relation: string) => {
      const op = (name: string, text: string) =>
        button('friend', text, name === 'remove' || name === 'decline' ? 'quiet' : 'soft', name + ',' + p.id)
      return `<div class="person">${avatar(p.look)}<div><b>${esc(p.name)}</b><small>${esc(p.badge || '')} ${relation === 'friend' ? (l.friends.includes(p.id) ? '在线' : '离线') : ''}</small></div>
    ${relation === 'friend' ? op('remove', '删除') : relation === 'received' ? op('accept', '同意') + op('decline', '拒绝') : relation === 'sent' ? '<small>等待同意</small>' : op('add', '加好友')}</div>`
    }
    return (
      heading +
      `<section class="paper list"><form id="search"><input name="name" placeholder="输入用户名查找岛友" maxlength="16" required><button class="primary">${icon('Search')} 搜索</button></form>
  ${results
    .filter((p) => !me.friends.some((f) => f.id === p.id))
    .map((p) => person(p, ''))
    .join('')}
  <h3>好友申请</h3>${
    me.friends
      .filter((f) => f.relation !== 'friend')
      .map((f) => person(f, f.relation))
      .join('') || '<p>暂无申请</p>'
  }
  <h3>我的好友</h3>${
    me.friends
      .filter((f) => f.relation === 'friend')
      .map((f) => person(f, f.relation))
      .join('') || '<p>用上方搜索添加你的第一位岛友。</p>'
  }</section>`
    )
  }
  if (page === 'History')
    return (
      heading +
      `<div class="columns"><section class="paper list"><h3>最近对局</h3>
 ${
   me.history
     .map(
       (
         h,
       ) => `<article><div class="line"><b>${h.game === 'horror' ? '地下封锁' : games[h.game]} · ${result[h.result]}</b><span>积分 ${delta(h.points)} · 信誉 ${delta(h.rep)}</span></div>
 <small>${new Date(h.at).toLocaleString('zh-CN')}</small>
 ${h.rivals.map((p) => button('report', icon('Flag') + (p.reported ? '已举报 ' : '举报 ') + esc(p.name), 'quiet', h.id + ',' + p.id, p.reported)).join('')}</article>`,
     )
     .join('') || '<p>还没有对局记录。</p>'
 }</section>
 <section class="paper list"><h3>信誉明细 · ${me.rep}/120</h3><p>连续退出 ${me.streak} 局 · 已警告 ${me.warnings} 次</p>${me.logs.map((r) => `<div class="line">${esc(r.reason)}<b>${delta(r.delta)} → ${r.after}</b></div>`).join('')}</section></div>`
    )
  const settings = {
    requests: '允许搜索和添加我为好友',
    sound: '操作音效',
    music: '背景音乐偏好',
    low: '低配模式，减少动效',
    touch: '触控模式，加大按钮',
  }
  return (
    heading +
    `<div class="columns"><form class="paper list" id="profile"><h3>个人资料 · 信誉 ${me.rep}</h3>
 <label>用户名<input name="name" required minlength="2" maxlength="16" value="${esc(me.name)}"></label>
 <label>性别<select name="gender">${['保密', '男', '女', '其他'].map((g) => `<option ${me.gender === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
 <label>展示成就<select name="display"><option value="">不展示</option>${me.badges.map((b) => `<option value="${esc(b.id)}" ${b.id === me.display ? 'selected' : ''} ${!b.earned ? 'disabled' : ''}>${esc(b.name)}${b.earned ? '' : ' · 未解锁'}</option>`).join('')}</select></label>
 ${Object.entries(settings)
   .map(
     ([k, name]) =>
       `<label class="toggle">${name}<input name="${k}" type="checkbox" ${me.settings[k as keyof typeof settings] ? 'checked' : ''}></label>`,
   )
   .join('')}
 <button class="primary wide">保存设置</button></form>
 <section><div class="paper list"><h3>邮箱验证 · 选填</h3>${verified ? '<p>邮箱已验证</p>' : '<p>不验证也能游玩。点击邮件中的链接即可完成验证。</p>' + button('verifyMail', '发送验证邮件', 'soft wide')}</div><form class="paper list" id="password"><h3>修改密码</h3><label>新密码<input type="password" name="pwd" autocomplete="new-password" required></label><label>再次输入新密码<input type="password" name="repeat" autocomplete="new-password" required></label>
 <button class="soft wide">更新密码</button></form><div class="paper list"><h3>我的成就</h3>
 ${me.badges.map((b) => `<div class="line">${esc(b.name)}<small>${b.earned ? '已获得' : '未解锁'}</small></div>`).join('')}
 ${button('page', '管理好友 ' + icon('ChevronRight'), 'soft wide', 'Users')}</div></section></div>`
  )
}
