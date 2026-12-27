import './style.css'
import { brand } from './art.ts'
import { briefing, prefs } from './bunker.ts'
import type { Expedition, Cue } from '../../shared/src/lockdown.ts'
import type { Dungeon } from './dungeon.ts'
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
const auth = url?.startsWith('https://') && key ? createClient(url, key).auth : null
type Mode = 'menu' | 'tables' | 'horror'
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
  const t = document.getElementById('timer')
  if (t && table) {
    const left = Math.max(0, Math.ceil((table.until - Date.now() - skew) / 1000))
    t.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  }
}
window.setInterval(tick, 1000)
function draw() {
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

  const v = document.getElementById('view')!
  v.innerHTML =
    table && page === 'House'
      ? tableView(table, me, from, chosen)
      : page === 'House'
        ? mode === 'tables'
          ? button('page', icon('ArrowLeft') + ' 主菜单', 'quiet', 'House') + hall(lobby)
          : mode === 'horror'
            ? briefing(me, lobby, expedition)
            : menu(lobby)
        : panel(page, me, lobby, results)
  if (table && page !== 'House')
    v.insertAdjacentHTML(
      'afterbegin',
      button('page', icon('ArrowLeft') + ' 返回牌桌 · 对局不会暂停', 'soft', 'House'),
    )
  tick()
}
function act(a: Action) {
  if (!online || !room) return notice('正在连接，请稍候')
  room.send('act', a)
}
function play(move: Move) {
  if (!table?.match || !table.state) return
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
      sessionId: r.sessionId,
      token: r.reconnectionToken,
    }),
  )
}
function reconnect(epoch: number) {
  if (epoch !== generation || !session) return
  online = false
  const ms = Math.min(12000, 650 * 2 ** retry++)
  state('连接中断，' + Math.ceil(ms / 1000) + ' 秒后重试…')
  setTimeout(() => {
    if (epoch === generation) void connect()
  }, ms)
}
async function connect() {
  if (!session || !configured) return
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
    r.onMessage('account', (v: Account) => {
      me = v
      if (lobby) {
        const focused = document.activeElement
        if (focused instanceof HTMLInputElement && focused.closest('#profile,#password,#search')) return
        draw()
      }
    })
    r.onMessage('lobby', (v: Lobby) => {
      const first = !lobby
      lobby = v
      if (
        me &&
        (first ||
          (page === 'House' && !table && !document.activeElement?.closest('#video')) ||
          (page === 'Users' && document.activeElement?.tagName !== 'INPUT'))
      )
        draw()
    })
    r.onMessage('table', (v: (Table & { now: number }) | null) => {
      if (v) skew = v.now - Date.now()
      if (v?.match !== table?.match || v?.state?.step !== table?.state?.step) {
        chosen.clear()
        from = -1
      }
      if (v) mode = 'tables'
      table = v
      remember(r!)
      if (me && lobby && page === 'House') draw()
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
      if (me && lobby) draw()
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
    r.onMessage('notice', notice)
    r.onMessage('results', (v: Person[]) => {
      results = v
      if (!v.length) notice('没找到可添加的岛友')
      draw()
    })
    r.onDrop(() => {
      if (epoch === generation) {
        online = false
        state('连接中断，正在恢复原座位…')
      }
    })
    r.onReconnect(() => {
      online = true
      state()
      remember(r!)
      act({ type: 'refresh' })
    })
    r.onLeave(() => reconnect(epoch))
    r.onError(() => notice('连接异常，请稍候'))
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
  expedition = null
  frame = []
  page = 'House'
  mode = 'menu'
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
function authError(message: string) {
  return (
    (
      {
        'Invalid login credentials': '邮箱或密码错误',
        'Email not confirmed': '请先在邮箱确认注册',
        'User already registered': '该邮箱已注册',
        'Failed to fetch': '无法连接账号服务，请稍后重试',
      } as Record<string, string>
    )[message] ?? message
  )
}
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  const form = e.target as HTMLFormElement
  const data = new FormData(form),
    val = (k: string) => String(data.get(k) || '')
  const submit = form.querySelector<HTMLButtonElement>('button:not([type=button])')!
  submit.disabled = true
  try {
    if (form.id === 'auth') {
      if (session && !online) return connect()
      if (!auth) return note('请先配置 Supabase 和 WSS 连接信息，再登录。')
      const input = { email: val('email').trim(), password: val('password') }
      note(signup ? '正在注册…' : '正在登录…')
      const { data, error } = signup
        ? await auth.signUp({ ...input, options: { emailRedirectTo: location.origin + root } })
        : await auth.signInWithPassword(input)
      if (error) return note(authError(error.message))
      if (!data.session) {
        signup = false
        draw()
        return note('请按邮箱提示完成确认，再登录。')
      }
      session = data.session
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
      notice(error ? authError(error.message) : '密码已更新')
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
document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest<HTMLButtonElement>('button[data-action]')
  if (!el) return
  const a = el.dataset.action,
    v = el.dataset.value || '',
    n = Number(v),
    [x, y, z] = v.split(',')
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
    case 'signup':
      signup = !signup
      draw()
      break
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
    case 'horror':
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
      if (v === 'House' && !table) mode = expedition ? 'horror' : 'menu'
      page = v as Page
      draw()
      if (page !== 'House') act({ type: 'refresh' })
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
        draw()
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
      draw()
      break
    case 'playCards':
      play({ cards: [...chosen] })
      break
  }
})
if (auth) {
  auth.onAuthStateChange((event, next) => {
    if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') session = next
    if (event === 'SIGNED_IN' && next && session?.user.id !== next.user.id) {
      setTimeout(() => {
        if (session?.user.id === next.user.id) return
        if (session) {
          location.reload()
          return
        }
        session = next
        practice = null
        route(true)
        draw()
        void connect()
      }, 0)
    }
    if (event === 'SIGNED_OUT' && session) {
      session = null
      queueMicrotask(() => void logout())
    }
  })
  const initial = await auth.getSession()
  session = initial.data.session
}
route(!!session)
draw()
if (session) await connect()
