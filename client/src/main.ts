import './style.css'
import './aero.css'
import { Activities } from './events.ts'
import { BATTLE_AT, type EventStatus, type EventBoard } from '../../shared/src/events.ts'
import { battleLanding, shake } from './battle.ts'
import type { FrontState } from '../../shared/src/front.ts'
import type { FrontWorld } from './front-world.ts'
import { adminView, adminDialog, modFields, submitModeration, chinaTime } from './admin.ts'
import type { Dashboard } from '../../shared/src/protocol.ts'
import { SocialPanel } from './social.ts'
import { Shop } from './shop.ts'
import { drawPortraits } from './portraits.ts'
import { accessError, enter, loginWithInvite, verifyCallback } from './access.ts'
import { brand } from './art.ts'
import { briefing, prefs } from './bunker.ts'
import type { Expedition, Cue } from '../../shared/src/lockdown.ts'
import type { Dungeon } from './dungeon.ts'
import { bays } from './bay-lobby.ts'
import type { BayState } from '../../shared/src/bay.ts'
import type { Seaside } from './seaside.ts'
import { menu } from './menu.ts'
import { practiceHome, Practice } from './practice.ts'
import { createClient, type Session } from '@supabase/supabase-js'
import { Client, type Room } from '@colyseus/sdk'
import {
  type Account,
  type Action,
  type Game,
  type Lobby,
  type Move,
  type Person,
  type Table,
} from '../../shared/src/protocol.ts'
import { icon } from './art.ts'
import { button, choose, hall, login, shell, tableView, type Page } from './views.ts'
import { help, panel } from './panels.ts'

const endpoint = import.meta.env.VITE_GAME_WSS as string
const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string
const root = import.meta.env.BASE_URL
const loginPath = root + 'login'
const configured = endpoint?.startsWith('wss://') && url?.startsWith('https://') && !!key
const client =
  url?.startsWith('https://') && key ? createClient(url, key, { auth: { detectSessionInUrl: false } }) : null
const auth = client?.auth
let verified = false,
  authPending = false,
  mailUntil = 0
type Mode = 'hide' | 'menu' | 'tables' | 'horror' | 'battle'
const activities = new Activities()
let mode: Mode = 'menu'
function route(signed: boolean) {
  const path = signed ? root : loginPath
  if (location.pathname !== path || location.hash || location.search) history.replaceState(null, '', path)
  document.title = signed ? '同桌岛 · 多人游戏' : '登录或注册 · 同桌岛'
}
const app = document.querySelector<HTMLElement>('#app')!
const dialog = document.querySelector('dialog')!
const toast = document.querySelector<HTMLElement>('#toast')!
const status = document.querySelector<HTMLElement>('#status')!
let session: Session | null = null,
  room: Room | undefined,
  me: Account | null = null,
  lobby: Lobby | null = null,
  table: Table | null = null
let expedition: Expedition | null = null
let front: FrontState | null = null,
  frontWorld: FrontWorld | undefined,
  frontFrame: number[] = [],
  loadingFront = false
let bay: BayState | null = null,
  coast: Seaside | undefined,
  bayFrame: number[] = [],
  loadingBay = false
let world: Dungeon | undefined,
  loadingWorld = false,
  frame: number[] = []
let practice: Practice | null = null
let signup = false,
  page: Page = 'House',
  results: Person[] = [],
  from = -1,
  chosen = new Set<number>()
let retry = 0,
  generation = 0,
  online = false,
  timer = 0,
  skew = 0
let dashboard: Dashboard | null = null,
  reportTab = false,
  bannedUntil: string | undefined
function suspend(until: string) {
  activities.reset()
  bannedUntil = until
  generation++
  sessionStorage.removeItem(slot)
  const old = room
  room = undefined
  online = false
  me = null
  lobby = null
  table = null
  front = null
  bay = null
  expedition = null
  practice = null
  dashboard = null
  dialog.close()
  toast.hidden = true
  state()
  draw()
  if (old) {
    old.reconnection.enabled = false
    void old.leave()
  }
}
const slot = 'gamebar-seat'
function notice(text: string) {
  toast.textContent = text
  toast.hidden = false
  window.clearTimeout(timer)
  timer = window.setTimeout(() => (toast.hidden = true), 4600)
}
function state(text = '') {
  status.textContent = text
  status.hidden = !text
}
function modal(content: string) {
  dialog.innerHTML = button('close', icon('X'), 'quiet close') + content
  dialog.showModal()
}
function tick() {
  const clock = document.getElementById('ballotTime')
  if (front && clock)
    clock.textContent = Math.max(0, Math.ceil((front.until - activities.now()) / 1000)) + ' 秒'
  if (page === 'Events' && online && me) activities.tick()
  if (
    mode === 'menu' &&
    page === 'House' &&
    online &&
    me &&
    activities.now() >= BATTLE_AT &&
    document.querySelector('.battle.locked')
  )
    scheduleDraw()
  const t = document.getElementById('timer')
  if (t && table) {
    const left = Math.max(0, Math.ceil((table.until - Date.now() - skew) / 1000))
    t.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  }
}
window.setInterval(tick, 1000)
let shop: Shop | undefined
const social = new SocialPanel(act)
// 同一帧的房间、在线状态、账号消息只绘制一次，按钮本地操作依然立即生效。
let renderRequest = 0
function scheduleDraw() {
  if (!renderRequest)
    renderRequest = requestAnimationFrame(() => {
      renderRequest = 0
      draw()
    })
}
function draw() {
  if (renderRequest) {
    cancelAnimationFrame(renderRequest)
    renderRequest = 0
  }
  social.sync(
    session && lobby ? me : null,
    front ? 'battle' : bay ? 'hide-' + bay.id : table ? 'table-' + table.id : expedition ? 'horror' : 'lobby',
    front?.match || bay?.match || expedition?.match
      ? 'game'
      : page === 'House' && mode === 'menu' && !table
        ? 'menu'
        : 'panel',
  )
  if (shop && (!session || !me || page !== 'Store' || front?.match || bay?.match || expedition?.match)) {
    shop.dispose()
    shop = undefined
  }
  if (session && me && front?.match) {
    if (frontWorld) {
      frontWorld.sync(front)
      return
    }
    if (!loadingFront) {
      loadingFront = true
      app.innerHTML = '<main class="loading3d">正在准备战场…</main>'
      import('./front-world.ts')
        .then(({ FrontWorld }) => {
          if (!me || !session || !front?.match) return
          frontWorld = new FrontWorld(app, me, front, act)
          if (frontFrame.length) frontWorld.frame(frontFrame)
        })
        .catch(() => {
          if (front?.match)
            app.innerHTML =
              '<main class="loading3d">载入失败，请检查浏览器 3D 支持 ' +
              button('reload', '重新载入', 'primary') +
              button('frontLeave', '离开', 'soft') +
              '</main>'
        })
        .finally(() => (loadingFront = false))
    }
    return
  }
  if (frontWorld) {
    frontWorld.dispose()
    frontWorld = undefined
    frontFrame = []
  }
  if (session && me && bay?.match) {
    if (coast) {
      coast.sync(bay)
      return
    }
    if (!loadingBay) {
      loadingBay = true
      app.innerHTML = '<main class="loading3d">正在驶向海湾…</main>'
      import('./seaside.ts')
        .then(({ Seaside }) => {
          if (!me || !session || !bay?.match) return
          coast = new Seaside(app, me, bay, act)
          coast.frame(bayFrame)
        })
        .catch(() => {
          if (bay?.match)
            app.innerHTML =
              '<main class="loading3d">海湾加载失败 ' +
              button('reload', '重新载入', 'primary') +
              button('bayLeave', '离开', 'soft') +
              '</main>'
        })
        .finally(() => (loadingBay = false))
    }
    return
  }
  if (coast) {
    coast.dispose()
    coast = undefined
    bayFrame = []
  }
  if (session && me && expedition?.match) {
    const run = expedition
    if (world) {
      world.update(run, me)
      return
    }
    if (!loadingWorld) {
      loadingWorld = true
      app.innerHTML = '<main class="loading3d">正在进入地下设施…</main>'
      import('./dungeon.ts')
        .then(({ Dungeon }) => {
          if (!me || !expedition?.match || !session) return
          world = new Dungeon(app, me, expedition, act, audio)
          world.frame(frame)
        })
        .catch(() => {
          app.innerHTML =
            '<main class="loading3d">场景加载失败 ' +
            button('reload', '重新载入', 'primary') +
            button('depart', '离开', 'soft') +
            '</main>'
        })
        .finally(() => {
          loadingWorld = false
        })
    }
    return
  }
  if (world) {
    world.dispose()
    world = undefined
    frame = []
  }
  if (session && bannedUntil) {
    app.innerHTML =
      '<main class="wrap"><section class="paper list suspended"><h2>账号已封禁</h2><p>你的账号已被封禁，<span>' +
      chinaTime(bannedUntil) +
      '解封</span></p><small>北京时间</small><br><br>' +
      button('logout', '退出登录', 'primary') +
      '</section></main>'
    return
  }
  if (!session) {
    route(false)
    app.innerHTML = login(signup)
    if (!auth) {
      app.querySelectorAll<HTMLInputElement>('#auth input,#auth .big').forEach((el) => (el.disabled = true))
      note('账号服务尚未连接，暂不能登录或注册。')
    }
    if (!signup)
      document
        .querySelector('#auth')
        ?.insertAdjacentHTML('beforeend', button('practice', '同机试玩', 'soft wide'))
    return
  }
  if (!me || !lobby) {
    app.innerHTML =
      '<header><div class="wrap">' +
      brand +
      button('logout', '退出登录', 'quiet') +
      '</div></header><main class="home wrap"><section class="paper list"><h2>欢迎来到同桌岛</h2><p>' +
      (configured ? '正在连接实时大厅…' : '已登录，联机服务正在配置。') +
      '</p>' +
      button('practice', '同机试玩', 'soft') +
      '</section></main>'
    return
  }
  document.body.className = (me.settings.low ? 'low ' : '') + (me.settings.touch ? 'touch' : '')
  app.innerHTML = shell(me, page, lobby)
  social.attach()

  const v = document.getElementById('view')!
  v.innerHTML =
    page === 'Events'
      ? activities.view(me, act)
      : page === 'Admin' && me.admin
        ? adminView(dashboard, reportTab)
        : table && page === 'House'
          ? tableView(table, me, from, chosen)
          : page === 'House'
            ? mode === 'tables'
              ? button('page', icon('ArrowLeft') + ' 主菜单', 'quiet', 'House') + hall(lobby)
              : mode === 'horror'
                ? briefing(me, lobby, expedition)
                : mode === 'hide'
                  ? bays(me, lobby, bay)
                  : mode === 'battle'
                    ? battleLanding(me, lobby, front)
                    : menu(lobby, activities.now())
            : panel(page, me, lobby, results, verified)
  if (page === 'Store') {
    shop ??= new Shop(me)
    shop.mount(v, me)
  }
  if (table && page !== 'House')
    v.insertAdjacentHTML(
      'afterbegin',
      button('page', icon('ArrowLeft') + ' 返回牌桌 · 对局不会暂停', 'soft', 'House'),
    )
  void drawPortraits()
  tick()
}
function act(a: Action) {
  if (!online || !room) return notice('正在连接，请稍候')
  room.send('act', a)
}
let pending = 0
function endPending() {
  window.clearTimeout(pending)
  pending = 0
  document.querySelector('.await-turn')?.classList.remove('await-turn')
  document.querySelector('.await-point')?.classList.remove('await-point')
}
function play(move: Move) {
  if (!table?.match || !table.state) return
  if (!online || !room) return notice('正在连接，请稍候')
  if (pending) return
  document.querySelector('.mine')?.classList.add('await-turn')
  const point = 'at' in move ? move.at : 'to' in move ? move.to : null
  if (point !== null)
    document.querySelector('[data-action="point"][data-value="' + point + '"]')?.classList.add('await-point')
  pending = window.setTimeout(endPending, 4000)
  act({ type: 'play', move, match: table.match, step: table.state.step })
}
function remember(r: Room) {
  sessionStorage.setItem(
    slot,
    JSON.stringify({
      uid: session?.user.id,
      roomId: r.roomId,
      tableId: table?.id,
      underground: expedition?.match,
      front: front?.match,
      bay: bay?.id,
      sessionId: r.sessionId,
      token: r.reconnectionToken,
    }),
  )
}
function reconnect(epoch: number) {
  if (epoch !== generation || !session || bannedUntil) return
  online = false
  const ms = Math.min(12000, 650 * 2 ** retry++)
  state('连接中断，' + Math.ceil(ms / 1000) + ' 秒后重试…')
  setTimeout(() => {
    if (epoch === generation) void connect()
  }, ms)
}
async function connect() {
  if (!session || !configured || bannedUntil) return
  const epoch = ++generation
  state('服务器唤醒中… 首次连接可能需要约一分钟')
  const client = new Client(endpoint)
  let r: Room | undefined
  try {
    const saved = JSON.parse(sessionStorage.getItem(slot) || 'null')
    if (saved?.uid === session.user.id && saved.roomId === 'gamebar' && saved.sessionId && saved.token) {
      try {
        r = await client.reconnect(saved.token)
      } catch {
        /* 旧实例过期时，服务端仍会校验同一账号只能在线一次。 */
      }
    }
    r ??= await client.joinById('gamebar', { access: session.access_token })
    if (epoch !== generation) {
      void r.leave()
      return
    }
    room = r
    route(true)
    online = true
    retry = 0
    state()
    remember(r)
    Object.assign(r.reconnection, {
      enabled: true,
      minUptime: 0,
      delay: 600,
      minDelay: 600,
      maxDelay: 8000,
      maxRetries: 16,
      backoff: (attempt: number, d: number) => d * 2 ** attempt,
    })
    r.onMessage('banned', (until: string) => {
      if (epoch === generation) suspend(until)
    })
    r.onMessage('events', (data: EventBoard) => {
      if (epoch === generation && me) activities.receive(data, me)
    })
    r.onMessage('eventsChanged', () => {
      if (epoch === generation && page === 'Events') activities.refresh()
      else if (epoch === generation) activities.board = undefined
    })
    r.onMessage('eventStatus', (status: EventStatus) => {
      if (epoch !== generation) return
      activities.feedback(status, dialog, notice)
      if (page === 'Events' && status.op === 'saveEvent' && status.ok) scheduleDraw()
    })
    r.onMessage('battleReady', () => {
      if (epoch !== generation || page !== 'House' || mode !== 'menu' || table) return
      mode = 'battle'
      draw()
    })
    r.onMessage('dashboard', (v: Dashboard) => {
      if (epoch !== generation || !me?.admin) return
      dashboard = v
      if (page === 'Admin') scheduleDraw()
    })
    r.onMessage('account', (v: Account) => {
      if (epoch !== generation) return
      if (page === 'Events' && me?.history[0]?.id !== v.history[0]?.id) activities.refresh()
      const unchanged = me && JSON.stringify(me) === JSON.stringify(v)
      me = v
      if (unchanged) return
      if (lobby) {
        const focused = document.activeElement
        if (focused instanceof HTMLInputElement && focused.closest('#profile,#password,#search')) return
        scheduleDraw()
      }
    })
    r.onMessage('lobby', ({ serverNow, ...v }: Lobby) => {
      if (epoch !== generation) return
      if (serverNow) activities.sync(serverNow)
      if (lobby && JSON.stringify(lobby) === JSON.stringify(v)) return
      const first = !lobby
      lobby = v
      if (
        me &&
        (first ||
          (page === 'House' &&
            !expedition?.match &&
            !front?.match &&
            !bay?.match &&
            !table &&
            !document.activeElement?.closest('#video')) ||
          (page === 'Users' && document.activeElement?.tagName !== 'INPUT'))
      )
        scheduleDraw()
    })
    r.onMessage('table', (v: (Table & { now: number }) | null) => {
      if (epoch !== generation) return
      endPending()
      if (v) skew = v.now - Date.now()
      if (v?.match !== table?.match || v?.state?.step !== table?.state?.step) {
        chosen.clear()
        from = -1
      }
      if (v) mode = 'tables'
      table = v
      remember(r!)
      if (me && lobby && page === 'House') scheduleDraw()
    })
    r.onMessage('front', (v: FrontState | null) => {
      if (epoch !== generation) return
      if (front?.match !== v?.match) frontFrame = []
      if (v) {
        activities.sync(v.now)
        mode = 'battle'
        if (v.phase !== 'wait') page = 'House'
      }
      front = v
      remember(r!)
      if (me && lobby) scheduleDraw()
    })
    r.onMessage('frontFrame', (data: number[]) => {
      if (epoch !== generation || !front?.match) return
      frontFrame = data
      frontWorld?.frame(data)
    })
    r.onMessage('bay', (v: BayState | null) => {
      if (epoch !== generation) return
      if (v?.match !== bay?.match) bayFrame = []
      if (v) {
        mode = 'hide'
        if (v.match) page = 'House'
      }
      bay = v
      remember(r!)
      if (me && lobby) scheduleDraw()
    })
    r.onMessage('bayFrame', (data: number[]) => {
      if (epoch !== generation) return
      bayFrame = data
      coast?.frame(data)
    })
    r.onMessage('expedition', (v: Expedition | null) => {
      if (epoch !== generation) return
      if (v) {
        mode = 'horror'
        if (v.match) page = 'House'
      }
      if (!v && expedition) mode = 'menu'
      expedition = v
      remember(r!)
      if (me && lobby) scheduleDraw()
    })
    r.onMessage('frame', (data: number[]) => {
      if (epoch === generation) {
        frame = data
        world?.frame(data)
      }
    })
    r.onMessage('cue', (cue: Cue) => {
      if (epoch === generation) world?.cue(cue)
    })
    r.onMessage('roster', (v) => {
      if (epoch === generation) social.receivePeople(v)
    })
    r.onMessage('line', (v) => {
      if (epoch === generation) social.receiveLine(v)
    })
    r.onMessage('messages', (v) => {
      if (epoch === generation) social.receive(v)
    })
    r.onMessage('notice', (message: string) => {
      if (epoch === generation) {
        endPending()
        notice(message)
      }
    })
    r.onMessage('results', (v: Person[]) => {
      results = v
      if (!v.length) notice('没找到可添加的岛友')
      scheduleDraw()
    })
    r.onDrop(() => {
      endPending()
      if (epoch === generation) {
        online = false
        state('连接中断，正在恢复原座位…')
      }
    })
    r.onReconnect(() => {
      if (epoch !== generation) return
      online = true
      if (page === 'Admin' && me?.admin) act({ type: 'dashboard' })
      if (page === 'Events') activities.refresh()
      social.reconnected()
      state()
      remember(r!)
    })
    r.onLeave(() => reconnect(epoch))
    r.onError(() => notice('连接异常，请稍候'))
    if (page === 'Events') activities.refresh()
  } catch (e) {
    if (epoch !== generation) return
    const error = e as { code?: number; message?: string }
    if (error.code === 409 && sessionStorage.getItem(slot) && error.message?.includes('保座') && retry < 10) {
      reconnect(epoch)
      return
    }
    if (error.code === 401) {
      await logout()
      note('登录已过期，请重新登录。')
      return
    }
    if (error.code === 409) {
      state()
      modal(
        '<h2>暂时无法入场</h2><p id="why"></p>' +
          button('retry', '重试', 'primary') +
          button('logout', '退出登录', 'quiet'),
      )
      dialog.querySelector('#why')!.textContent = error.message || '登录失效，请重试'
    } else reconnect(epoch)
  }
}
async function logout() {
  activities.reset()
  bannedUntil = undefined
  reportTab = false
  dashboard = null
  generation++
  sessionStorage.removeItem(slot)
  const signOut = !!session
  session = null
  online = false
  const old = room
  room = undefined
  me = null
  lobby = null
  table = null
  front = null
  frontFrame = []
  bay = null
  bayFrame = []
  expedition = null
  frame = []
  page = 'House'
  mode = 'menu'
  verified = false
  practice = null
  signup = false
  from = -1
  chosen.clear()
  results = []
  state()
  dialog.close()
  draw()
  if (old) void old.leave()
  if (signOut) await auth?.signOut({ scope: 'local' })
}
function note(text: string) {
  const n = document.querySelector('#authNote')
  if (n) n.textContent = text
  else notice(text)
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && online && page === 'Events') activities.refresh()
})
document.addEventListener('input', (e) => {
  const input = e.target
  if (page === 'Events' && (input instanceof HTMLInputElement || input instanceof HTMLSelectElement))
    activities.input(input)
  if (!(input instanceof HTMLInputElement) || input.id !== 'mod-search') return
  let count = 0
  document.querySelectorAll<HTMLElement>('.mod-row[data-user]').forEach((row) => {
    row.hidden = !row.dataset.user?.includes(input.value.trim().toLowerCase())
    if (!row.hidden) count++
  })
  document.getElementById('mod-empty')!.hidden = count !== 0
})
document.addEventListener('change', (e) => {
  const el = e.target
  if (el instanceof HTMLSelectElement && el.form?.id === 'moderate' && dashboard)
    modFields(dashboard, el.form)
})
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  const form = e.target as HTMLFormElement
  const data = new FormData(form),
    val = (k: string) => String(data.get(k) || '')
  const submit = form.querySelector<HTMLButtonElement>('button:not([type=button])')!
  submit.disabled = true
  try {
    if (bannedUntil) return
    if (form.id === 'evt-redeem' || form.id === 'evt-editor') {
      if (!online || !me) return notice('正在连接，请稍候')
      activities.submit(form, me)
      return
    }
    if (form.id === 'moderate' && me?.admin && dashboard) {
      const action = submitModeration(form)
      if (action) {
        act(action)
        dialog.close()
      }
    } else if (form.id === 'auth') {
      if (session && !online) return connect()
      if (!client) return note('账号服务尚未连接。')
      if (authPending) return
      const input = { email: val('email').trim(), password: val('password') }
      const register = signup
      authPending = true
      note(register ? '正在验证邀请码并注册…' : '正在验证邀请码并登录…')
      try {
        const login = await loginWithInvite(client, input, val('invite'), register)
        session = login.session
        bannedUntil = login.bannedUntil
        verified = login.verified
        signup = false
      } catch (err) {
        note(err instanceof Error ? err.message : '登录未完成，请重试。')
        return
      } finally {
        authPending = false
      }
      route(true)
      draw()
      await connect()
    } else if (form.id === 'video' && me) {
      const v = {
        ...prefs(me),
        quality: val('quality') as 'low' | 'medium' | 'high',
        volume: Number(val('volume')),
        gentle: data.has('gentle'),
      }
      act({ type: 'video', settings: v })
      world?.options(v)
    } else if (form.id === 'search') act({ type: 'search', name: val('name') })
    else if (form.id === 'profile')
      act({
        type: 'profile',
        name: val('name').trim(),
        gender: val('gender'),
        display: val('display') || null,
        settings: {
          low: data.has('low'),
          music: data.has('music'),
          sound: data.has('sound'),
          touch: data.has('touch'),
          requests: data.has('requests'),
        },
      })
    else if (form.id === 'password' && auth) {
      if (val('pwd') !== val('repeat')) return notice('两次密码不一致')
      const { error } = await auth.updateUser({ password: val('pwd') })
      if (!error) form.reset()
      notice(error ? accessError(error) : '密码已更新')
    } else if (form.id === 'report') {
      act({ type: 'report', match: val('match'), target: val('target'), reason: val('reason') })
      dialog.close()
    }
  } catch {
    note('请求未完成，请检查网络后重试')
  } finally {
    submit.disabled = false
  }
})
let audio: AudioContext | undefined
function tap() {
  if (world) return
  if (!me?.settings.sound || !window.AudioContext) return
  audio ??= new AudioContext()
  const osc = audio.createOscillator(),
    gain = audio.createGain()
  osc.frequency.value = 470
  gain.gain.value = 0.038
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.048)
  osc.connect(gain).connect(audio.destination)
  osc.start()
  osc.stop(audio.currentTime + 0.05)
}
document.addEventListener('click', async (e) => {
  const el = (e.target as Element).closest<HTMLButtonElement>('button[data-action]')
  if (!el) return
  const a = el.dataset.action,
    v = el.dataset.value || '',
    n = Number(v),
    [x, y, z] = v.split(',')
  if (bannedUntil && a !== 'logout') return
  if (a?.startsWith('evt-') && me && page === 'Events') {
    if (!online) return notice('正在连接，请稍候')
    activities.click(el, me, modal, draw)
    return
  }
  if (me?.admin && page === 'Admin') {
    if (a === 'adminReload') {
      act({ type: 'dashboard' })
      return
    }
    if (a === 'adminTab') {
      reportTab = v === 'reports'
      draw()
      act({ type: 'dashboard' })
      return
    }
    if ((a === 'case' || a === 'manage') && dashboard) {
      const report = a === 'case' ? dashboard.reports.find((q) => q.id === y) : undefined
      const target = report?.target || v
      if (!dashboard.players.some((p) => p.id === target)) return
      modal(
        adminDialog(
          dashboard,
          target,
          report?.id,
          report ? (x === 'verify' ? 'verify' : 'reject') : undefined,
        ),
      )
      modFields(dashboard, document.querySelector<HTMLFormElement>('#moderate')!)
      return
    }
  }
  const active = table?.match && table.people.some((p) => p.id === me?.id && !p.watch)
  if (a === 'practice') {
    dialog.close()
    app.innerHTML = practiceHome(true)
    return
  }
  if (a === 'backLogin') {
    draw()
    return
  }
  if (a === 'local') {
    practice = new Practice(x as Game, y === 'ai', app, notice)
    practice.draw()
    return
  }
  if (a === 'practiceExit') {
    practice = null
    app.innerHTML = practiceHome(true)
    return
  }
  if (practice && a !== 'help' && a !== 'close') {
    void practice.act(a || '', n)
    return
  }
  tap()
  switch (a) {
    case 'frontJoin':
      if (!document.createElement('canvas').getContext('webgl2')) return notice('请开启硬件加速后再进入战场')
      act({ type: 'frontJoin' })
      break
    case 'frontVote':
      act({ type: a })
      break
    case 'frontLeave':
      if (front?.phase !== 'fight' || confirm('本局未结束，离开将计为退出。确定离开吗？'))
        act({ type: 'frontLeave' })
      break
    case 'ballot':
      if (front?.poll) act({ type: 'ballot', map: n, poll: front.poll })
      break
    case 'deploy':
      if (front?.match) act({ type: 'deploy', kit: n, match: front.match })
      break
    case 'battle':
      shake(el)
      if (activities.now() < BATTLE_AT) notice('多人战场将于北京时间 2027 年 1 月 1 日 08:00 开启')
      else act({ type: 'battleEntry' })
      break
    case 'help':
      modal(help())
      break
    case 'close':
      dialog.close()
      break
    case 'show': {
      const pwd = document.querySelector<HTMLInputElement>('[name=password]')!
      pwd.type = pwd.type === 'password' ? 'text' : 'password'
      el.innerHTML = icon(pwd.type === 'password' ? 'Eye' : 'EyeOff')
      break
    }
    case 'signup': {
      if (authPending) break
      const email = document.querySelector<HTMLInputElement>('#auth [name=email]')?.value || ''
      signup = !signup
      draw()
      const input = document.querySelector<HTMLInputElement>('#auth [name=email]')
      if (input) input.value = email
      break
    }
    case 'verifyMail': {
      if (!session?.user.email || !auth || verified) return
      if (Date.now() < mailUntil) return notice('请稍后再发送，记得检查垃圾邮件。')
      el.disabled = true
      try {
        const { error } = await auth.signInWithOtp({
          email: session.user.email,
          options: { shouldCreateUser: false, emailRedirectTo: location.origin + root },
        })
        if (error) return notice(accessError(error))
        mailUntil = Date.now() + 60000
        notice('已请求发送验证邮件。请点击最新邮件中的链接，游戏可继续。')
      } catch {
        notice('验证邮件发送失败，稍后可重试。')
      } finally {
        el.disabled = false
      }
      break
    }
    case 'logout':
      if (!active || confirm('正在对局，退出登录将计为中途退出。确定吗？')) void logout()
      break
    case 'retry':
      dialog.close()
      void connect()
      break
    case 'reload':
      location.reload()
      break
    case 'hide':
      void import('./seaside.ts').catch(() => {})
      mode = 'hide'
      page = 'House'
      draw()
      break
    case 'bayJoin': {
      const check = document.createElement('canvas').getContext('webgl2')
      if (!check) return notice('请开启硬件加速后再进入海湾')
      check.getExtension('WEBGL_lose_context')?.loseContext()
      act({ type: 'bayJoin', id: n })
      break
    }
    case 'bayStart':
      act({ type: 'bayStart' })
      break
    case 'bayLeave':
      if (!bay?.match || bay.settling || confirm('本局未结束，离开将计为退出。确定离开吗？'))
        act({ type: 'bayLeave' })
      break
    case 'horror':
      void import('./dungeon.ts').catch(() => {})
      mode = 'horror'
      page = 'House'
      draw()
      break
    case 'underground':
    case 'begin':
      if (a === 'underground') {
        const check = document.createElement('canvas').getContext('webgl2')
        if (!check) return notice('无法启动 3D，请开启浏览器硬件加速后再进入。')
        check.getExtension('WEBGL_lose_context')?.loseContext()
      }
      if (window.AudioContext) {
        audio ??= new AudioContext()
        void audio.resume()
      }
      act({ type: a })
      break
    case 'depart': {
      const mine = expedition?.people.find((p) => p.id === me?.id)
      if (
        !expedition?.match ||
        !mine ||
        mine.hits >= 3 ||
        expedition.settling ||
        confirm('离开本局会记为退出。确定离开吗？')
      )
        act({ type: 'depart' })
      break
    }
    case 'tables':
      mode = 'tables'
      page = 'House'
      draw()
      break
    case 'page':
      if (toast.textContent?.startsWith('多人战场将于')) toast.hidden = true
      if (v === 'House' && !table) mode = front ? 'battle' : bay ? 'hide' : expedition ? 'horror' : 'menu'
      if (v === 'Admin') {
        if (!me?.admin) return
        act({ type: 'dashboard' })
      }
      page = v as Page
      draw()
      if (page === 'Events') activities.refresh()
      if (page === 'Trophy' || page === 'History' || page === 'Users') act({ type: 'refresh' })
      break
    case 'open':
      modal(choose(v))
      break
    case 'create':
      dialog.close()
      act({ type: 'join', id: +x, game: y as Game, ai: z === 'ai' })
      break
    case 'join':
    case 'watch':
      act({ type: 'join', id: n, watch: a === 'watch' })
      break
    case 'start':
    case 'refresh':
      act({ type: a })
      break
    case 'leave':
      if (!active || confirm('现在离桌会计为退出，其他玩家获得完成奖励。确定离桌吗？')) act({ type: 'leave' })
      break
    case 'buy': {
      const item = me!.shop.find((s) => s.id === v)!
      if (me!.balance < item.price) return notice('积分不足，完成对局可获得积分')
      if (confirm('花费 ' + item.price + ' 积分购买「' + item.name + '」？')) act({ type: 'buy', item: v })
      break
    }
    case 'equip':
      act({ type: 'equip', item: v })
      break
    case 'friend':
      if (x !== 'remove' || confirm('确定删除这位好友吗？'))
        act({ type: 'friend', op: x as 'accept' | 'decline' | 'add' | 'remove', target: y })
      break
    case 'report': {
      modal(
        '<form id="report"><h2>举报本局玩家</h2><label>举报原因<textarea name="reason" placeholder="请说明作弊或不文明行为" required minlength="2" maxlength="200"></textarea></label><input type="hidden" name="match"><input type="hidden" name="target"><button class="primary wide">提交人工核实</button></form>',
      )
      dialog.querySelector<HTMLInputElement>('[name=match]')!.value = x
      dialog.querySelector<HTMLInputElement>('[name=target]')!.value = y
      break
    }
    case 'point': {
      const b = table?.state
      if (!table?.match || b?.kind !== 'board') break
      if (table.people.filter((p) => !p.watch)[b.turn]?.id !== me?.id) return notice('现在不是你的回合')
      if (table.game !== 'chess') {
        play({ at: n })
        break
      }
      if (b.cells[n] * (b.turn ? -1 : 1) > 0) {
        from = from === n ? -1 : n
        document.querySelector('.board .selected')?.classList.remove('selected')
        el.classList.toggle('selected', from !== -1)
      } else if (from !== -1) play({ from, to: n })
      else notice('请先选择自己的棋子')
      break
    }
    case 'bid':
      play({ bid: n })
      break
    case 'pass':
      play({ pass: true })
      break
    case 'card':
      if (chosen.has(n)) chosen.delete(n)
      else chosen.add(n)
      el.classList.toggle('chosen', chosen.has(n))
      {
        const playButton = document.querySelector<HTMLButtonElement>('[data-action="playCards"]')
        if (playButton) playButton.disabled = !document.querySelector('.mine') || !chosen.size
      }
      break
    case 'playCards':
      play({ cards: [...chosen] })
      break
  }
})
let initialMessage = ''
if (client && auth) {
  try {
    initialMessage = await verifyCallback(url, key)
    const { data } = await auth.getSession()
    if (data.session) {
      const access = await enter(client, null)
      if (access.allowed) {
        session = data.session
        bannedUntil = access.bannedUntil
        verified = access.verified
      } else initialMessage = initialMessage || '请使用邮箱、密码和邀请码登录。'
    }
  } catch {
    initialMessage = '暂时无法检查登录状态，请重试。'
  }
  auth.onAuthStateChange((event, next) => {
    if (
      (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') &&
      session &&
      next?.user.id === session.user.id
    )
      session = next
    if (event === 'SIGNED_OUT' && session) {
      session = null
      queueMicrotask(() => void logout())
    }
    if (event === 'SIGNED_IN' && session && next && session.user.id !== next.user.id) location.reload()
  })
  window.addEventListener('focus', async () => {
    if (!session || verified || page !== 'Settings') return
    const current = session.user.id
    try {
      const status = await enter(client, null)
      if (session?.user.id === current && status.verified) {
        verified = true
        if (page === 'Settings' && !document.activeElement?.closest('form')) draw()
      }
    } catch {
      /* 下次打开设置时再检查。 */
    }
  })
}
route(!!session)
draw()
if (initialMessage) note(initialMessage)
if (session) await connect()
