import * as T from 'three'
import { creature, explorer, repulsor } from './models.ts'
import { facility } from './facility.ts'
import { Effects } from './effects.ts'
import { prefs, controls } from './bunker.ts'
import { button, esc } from './views.ts'
import { icon } from './art.ts'
import {
  tile,
  plan,
  floor,
  spawn,
  gate,
  fuses,
  switchBox,
  distance,
  type Pos,
  type Cue,
  type Expedition,
  type Video,
} from '../../shared/src/lockdown.ts'
import type { Account, Action } from '../../shared/src/protocol.ts'

const prop = (state: Expedition) =>
  state.power
    ? '前往东南出口'
    : state.fuses === 7
      ? '启动北侧配电箱'
      : '搜集保险丝 · ' + [1, 2, 4].filter((b) => state.fuses & b).length + '/3'
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mm = (s: number) => [Math.floor(s / 60), s % 60].map((x) => String(x).padStart(2, '0')).join(':')
export class Dungeon {
  app: HTMLElement
  me: Account
  s: Expedition
  send: (a: Action) => void
  scene = new T.Scene()
  cam = new T.PerspectiveCamera(73, 1, 0.045, 69)
  renderer?: T.WebGLRenderer
  map: HTMLCanvasElement
  lamp = new T.SpotLight(0xfff1cc, 76, 24, 0.55, 0.5, 1.44)
  flash = new T.PointLight(0x8efde3, 0, 8)
  ambient = new T.HemisphereLight(0xc7ecf2, 0x6d6466, 0.73)
  enemy = creature()
  gun = repulsor()
  furniture: T.Group[] = []
  mates = new Map<string, T.Group>()
  effects: Effects
  actors: Pos[] = []
  data: number[] = []
  foe: Pos = { x: 12.5, z: 7.5 }
  yaw = 0
  pitch = -0.06
  autoTurn = false
  lastDrag = 0
  keys = new Set<string>()
  moving = false
  walkAt = 0
  steps = 0
  pipe = 0
  aim: Pos | null = null
  raf = 0
  last = 0
  scare = 0
  blast = 0
  expires = 0
  syncTime = 0
  v: Video
  observer = ''
  abort = new AbortController()
  constructor(app: HTMLElement, me: Account, s: Expedition, send: (a: Action) => void, audio?: AudioContext) {
    this.app = app
    this.me = me
    this.s = s
    this.send = send
    this.v = prefs(me)
    this.effects = new Effects(audio)
    app.innerHTML = `<section class="dungeon">
  <canvas class="world" aria-label="地下设施，轻点地面移动，拖动转向"></canvas>
  <div class="vignette"></div>
  <div class="task"><small>B4 • 地下封锁　<time></time></small><b></b><span></span></div>
  <div class="topactions"><button id="adjust" aria-label="探索设置">${icon('Settings')}</button>${button('depart', '离开')}</div>
  <aside id="options" hidden>${controls(this.v)}<p>点地面或地图移动，拖动转向。电脑也可使用方向键或 WASD，空格发射，F 开关灯。</p><button id="resume">继续探索</button></aside>
  <div class="team"></div><div class="cross"></div>
  <div class="hint" role="status"></div>
  <div class="radar"><canvas width="500" height="380" aria-label="设施地图，点选通道移动"></canvas><button id="scale">放大地图</button></div>
  <div class="gear"><button id="torch">手电筒</button><button id="fire">震退枪</button></div>
  <button id="observe" hidden>切换队友</button>
  </section>`
    this.map = this.el<HTMLCanvasElement>('.radar canvas')
    const canvas = this.el<HTMLCanvasElement>('.world')
    try {
      this.renderer = new T.WebGLRenderer({
        canvas,
        antialias: false,
        powerPreference: me.settings.low ? 'low-power' : 'default',
      })
    } catch {
      this.el('.radar').classList.add('expanded')
      this.message('设备无法启动 3D，已切换为平面地图', 7000)
    }
    this.scene.background = new T.Color(0x08141a)
    this.scene.fog = new T.FogExp2(0x142630, 0.064)
    this.scene.add(this.ambient, this.cam, this.enemy.body)
    this.cam.add(this.lamp, this.lamp.target, this.gun, this.flash)
    this.flash.position.set(0.2, -0.18, -0.6)
    this.lamp.position.set(0.14, -0.12, -0.1)
    this.lamp.target.position.set(0, -0.36, -7)
    this.gun.scale.setScalar(0.78)
    this.gun.position.set(0.245, -0.213, -0.43)
    this.gun.rotation.set(0.08, 0.12, 0)
    if (this.renderer) this.furniture = facility(this.scene)
    this.options(this.v)
    this.update(s, me)
    this.input(canvas)
    if (this.renderer) this.message('轻点地面移动，拖动转向。地图可选路。', 5400)
    this.raf = requestAnimationFrame(this.draw)
  }
  el<E extends HTMLElement = HTMLElement>(selector: string) {
    return this.app.querySelector<E>(selector)!
  }
  options(v: Video) {
    this.v = { ...v, quality: this.me.settings.low ? 'low' : v.quality }
    this.effects.set(this.me.settings.sound ? v.volume : 0, v.gentle)
    this.resize()
    this.el('#options').hidden = true
  }
  resize = () => {
    const w = innerWidth,
      h = innerHeight
    this.cam.aspect = w / h
    this.cam.fov = w < h ? 82 : 73
    this.cam.updateProjectionMatrix()
    this.gun.position.x = Math.min(0.225, (0.265 * w) / h)
    const budget = { low: 510000, medium: 1240000, high: 2700000 }[this.v.quality]
    this.renderer?.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(budget / (w * h))))
    this.renderer?.setSize(w, h, false)
  }
  update(s: Expedition, me: Account) {
    this.me = me
    this.s = s
    this.syncTime = s.now - Date.now()
    this.effects.set(me.settings.sound ? this.v.volume : 0, this.v.gentle)
    this.el('.task b').textContent = s.settling ? '正在结算' : prop(s)
    const mine = s.people.find((p) => p.id === me.id)
    const watch = !!mine && (mine.hits >= 3 || mine.safe)
    this.el('.task span').textContent = watch
      ? mine.safe
        ? '已撤离 · 等待队友'
        : '死亡 · 观战中'
      : '生命 ' + '♥ '.repeat(Math.max(0, 3 - (mine?.hits ?? 0))) + (mine?.late ? ' · 奖励 80%' : '')
    this.el('.team').innerHTML = s.people
      .map(
        (p) =>
          '<span><i style="background:' +
          (/^#[a-f0-9]{6}$/i.test(p.look.color) ? p.look.color : '#fff') +
          '"></i>' +
          esc(p.name) +
          (p.online ? (p.safe ? ' ✓' : p.hits === 3 ? ' ×' : '') : ' · 离线') +
          '</span>',
      )
      .join('')
    this.el('#observe').hidden = !watch
    this.el('.gear').hidden = watch
    if (!watch) this.observer = me.id
    else if (!s.people.some((p) => p.id === this.observer && p.hits < 3 && !p.safe)) this.cycle()
    for (const p of s.people)
      if (!this.mates.has(p.id)) {
        const model = explorer(p.look)
        this.mates.set(p.id, model)
        this.scene.add(model)
      }
    for (const [id, g] of this.mates)
      if (!s.people.some((p) => p.id === id)) {
        this.release(g)
        this.scene.remove(g)
        this.mates.delete(id)
      }
    this.furniture.forEach((g, i) => (g.visible = i < 3 ? !(s.fuses & (1 << i)) : i === 3 ? !s.power : true))
    this.ambient.intensity = s.power ? 1.65 : 0.76
  }
  cycle() {
    const list = this.s.people.filter((p) => p.hits < 3 && !p.safe)
    const index = list.findIndex((p) => p.id === this.observer)
    this.observer = list[(index + 1) % list.length]?.id || this.me.id
  }
  message(text: string, ms = 2400) {
    this.el('.hint').textContent = text
    this.expires = performance.now() + ms
  }
  cue(c: Cue) {
    this.effects.play(c)
    if (c === 'scare' || c === 'caught') {
      if (!this.v.gentle) this.scare = performance.now() + 830
      this.message(c === 'caught' ? '被捕！检查剩余生命' : '有东西靠近了…')
    } else if (c === 'gun') this.blast = performance.now() + 165
    else
      this.message(
        {
          danger: '它在追你！用震退枪阻止它',
          stun: '已震退 · 赶快离开',
          power: '电力恢复，前往东南出口',
          escape: '有队员到达出口',
          fuse: '已回收一枚保险丝',
        }[c],
      )
  }
  frame(data: number[]) {
    this.data = data
    this.actors = this.s.people.map((_, i) => this.actors[i] || { ...spawn })
  }
  walk(x: number, z: number, auto = true) {
    if (!floor(x, z) || !this.s.match || this.observer !== this.me.id) return
    this.autoTurn = auto
    this.aim = { x, z }
    this.send({ type: 'walk', match: this.s.match, x, z, heading: this.yaw })
  }
  press(type: 'shoot' | 'torch') {
    if (!this.s.match || this.observer !== this.me.id) return
    this.effects.unlock()
    if (type === 'torch') this.effects.play('light')
    this.send({ type, match: this.s.match })
  }
  input(canvas: HTMLCanvasElement) {
    const signal = this.abort.signal
    window.addEventListener('resize', this.resize, { signal })
    this.el('.dungeon').addEventListener('pointerdown', () => this.effects.unlock(), { signal })
    this.el('#torch').onclick = () => this.press('torch')
    this.el('#fire').onclick = () => this.press('shoot')
    this.el('#adjust').onclick = () => {
      const v = this.el('#options')
      v.hidden = !v.hidden
    }
    this.el('#resume').onclick = () => (this.el('#options').hidden = true)
    this.el('#observe').onclick = () => this.cycle()
    this.el('#scale').onclick = () => {
      const big = this.el('.radar').classList.toggle('expanded')
      this.el('#scale').textContent = big ? '收起地图' : '放大地图'
    }
    this.map.onclick = (e) => {
      const b = this.map.getBoundingClientRect(),
        x = Math.floor(((e.clientX - b.left) * 25) / b.width) + 0.5,
        z = Math.floor(((e.clientY - b.top) * 19) / b.height) + 0.5
      if (!floor(x, z)) return this.message('请点地图里的浅色通道')
      this.walk(x, z)
      if (this.renderer && this.el('.radar').classList.contains('expanded')) this.el('#scale').click()
    }
    let drag: { x: number; y: number; yaw: number; pitch: number } | null = null
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch }
    }
    canvas.onpointermove = (e) => {
      if (!drag) return
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (Math.abs(dx) + Math.abs(dy) < 5) return
      this.autoTurn = false
      this.yaw = drag.yaw + dx * 0.006
      this.pitch = T.MathUtils.clamp(drag.pitch - dy * 0.004, -1.12, 1.12)
    }
    canvas.onpointercancel = () => (drag = null)
    canvas.onpointerup = (e) => {
      const tap = drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7
      drag = null
      if (!tap) return
      const ray = new T.Raycaster()
      ray.setFromCamera(
        new T.Vector2((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight),
        this.cam,
      )
      const { origin, direction } = ray.ray
      let length = Math.min(16, 1.55 / Math.max(0.01, -direction.y))
      for (let d = 0.12; d <= length; d += 0.12) {
        if (!floor((origin.x + d * direction.x) / tile, (origin.z + d * direction.z) / tile)) {
          length = d - 0.58
          break
        }
      }
      if (length > 0.05)
        this.walk((origin.x + direction.x * length) / tile, (origin.z + direction.z * length) / tile, false)
    }
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.el('#options').hidden || e.target instanceof HTMLInputElement || e.repeat) return
        if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
        this.keys.add(e.code)
        if (e.code === 'KeyF') this.press('torch')
        if (e.code === 'Space') this.press('shoot')
      },
      { signal },
    )
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), { signal })
    window.addEventListener('blur', () => this.keys.clear(), { signal })
  }

  navigation(a: Pos, t: number) {
    if (t < this.walkAt) return
    const has = (s: string) => Number(this.keys.has(s))
    const forward = has('KeyW') + has('ArrowUp') - has('KeyS') - has('ArrowDown')
    const side = has('KeyD') + has('ArrowRight') - has('KeyA') - has('ArrowLeft')
    const length = Math.hypot(forward, side)
    if (!length) {
      if (this.moving) {
        this.walk(a.x, a.z, false)
        this.moving = false
      }
      return
    }
    this.walkAt = t + 180
    this.moving = true
    const s = (Math.sin(this.yaw) * 0.46) / length,
      c = (Math.cos(this.yaw) * 0.46) / length
    const x = a.x + forward * s + side * c,
      z = a.z - forward * c + side * s
    if (floor(x, z)) this.walk(x, z, false)
  }
  radar() {
    const c = this.map.getContext('2d')!
    c.fillStyle = '#071317'
    c.fillRect(0, 0, 500, 380)
    c.fillStyle = '#52696c'
    plan.forEach((row, z) =>
      [...row].forEach((d, x) => {
        if (d === '.') c.fillRect(x * 20, z * 20, 20, 20)
      }),
    )
    const mark = (p: Pos, col: string, r: number) => {
      c.fillStyle = col
      c.beginPath()
      c.arc(p.x * 20, p.z * 20, r, 0, Math.PI * 2)
      c.fill()
      c.lineWidth = 2
      c.strokeStyle = '#112329'
      c.stroke()
    }
    if (this.aim) mark(this.aim, '#92a9ff', 8)
    fuses.forEach((p, i) => {
      if (!(this.s.fuses & (1 << i))) mark(p, '#ffe068', 12)
    })
    if (!this.s.power) mark(switchBox, this.s.fuses === 7 ? '#ffd32d' : '#df9165', 12)
    mark(gate, this.s.power ? '#5afeb9' : '#839e92', 13)
    mark(this.foe, '#fb5138', 10)
    this.actors.forEach((a, i) => {
      const p = this.s.people[i]
      if (!p || p.hits >= 3 || p.safe) return
      if (p.id === this.observer) {
        c.save()
        c.translate(a.x * 20, a.z * 20)
        c.rotate(this.yaw)
        c.fillStyle = '#daffff'
        c.beginPath()
        c.moveTo(0, -18)
        c.lineTo(12, 11)
        c.lineTo(0, 7)
        c.lineTo(-12, 11)
        c.fill()
        c.restore()
      } else mark(a, '#6ec6fb', 9)
    })
  }
  draw = (t: number) => {
    this.raf = requestAnimationFrame(this.draw)
    const gap = t - this.last,
      cap = { low: 30, medium: 45, high: 60 }[this.v.quality]
    if (gap < 1000 / cap - 0.8 || this.data.length !== 3 + this.s.people.length * 5 || !this.actors.length)
      return
    this.last = t
    const k = 1 - Math.exp(-gap / 70),
      d = this.data
    const index = Math.max(
        0,
        this.s.people.findIndex((p) => p.id === this.observer),
      ),
      j = 3 + 5 * index
    if (!this.actors[index]) return
    this.foe.x = lerp(this.foe.x, d[0] / 100, k)
    this.foe.z = lerp(this.foe.z, d[1] / 100, k)
    for (const [i, a] of this.actors.entries()) {
      const offset = 3 + i * 5,
        x = d[offset] / 100,
        z = d[offset + 1] / 100,
        dx = x - a.x,
        dz = z - a.z
      const delta = Math.hypot(dx, dz),
        speed = delta > 1 ? 1 : k
      a.x += dx * speed
      a.z += dz * speed
      const p = this.s.people[i],
        m = this.mates.get(p.id)!
      m.visible = i !== index && !p.safe && p.hits < 3 && distance(this.actors[index], a) > 0.2
      m.position.set(a.x * tile, 0, a.z * tile)
      if (delta > 0.035) m.rotation.y = Math.atan2(dx, dz)
      if (i !== index) continue
      if (delta > 0.03) {
        if (this.autoTurn || this.observer !== this.me.id) {
          const angle = Math.atan2(dx, -dz) - this.yaw
          this.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * k * 0.44
          this.pitch = lerp(this.pitch, -0.07, k * 0.1)
        }
        if (t > this.steps) {
          this.steps = t + 455
          this.effects.play('step')
        }
      }
      if (this.aim && distance(a, this.aim) < 0.15) this.aim = null
      this.cam.position.set(
        a.x * tile,
        1.55 + (delta > 0.035 && !this.v.gentle ? 0.025 * Math.sin(t / 78) : 0),
        a.z * tile,
      )
      this.cam.rotation.set(this.pitch, -this.yaw, 0, 'YXZ')
      this.navigation(a, t)
    }
    this.lamp.visible = !!d[j + 3]
    this.flash.intensity = t < this.blast ? 7 : 0
    this.gun.position.z = t < this.blast ? -0.35 : -0.43
    const { body, head, jaw } = this.enemy,
      scare = t < this.scare && !this.v.gentle
    if (scare) {
      if (body.parent !== this.cam) this.cam.add(body)
      body.position.set(
        0.025 * Math.sin(t * 0.042),
        -1.96,
        -(this.cam.aspect < 0.7 ? 1.68 : 1.14) + Math.sin(t * 0.02) * 0.055,
      )
      body.rotation.set(0, 0, 0)
      head.rotation.z = 0.085 * Math.sin(t * 0.042)
      jaw.rotation.x = -0.5
      this.lamp.visible = false
      this.flash.intensity = this.cam.aspect < 0.7 ? 1.85 : 0.32
    } else {
      if (body.parent !== this.scene) this.scene.add(body)
      body.position.set(
        this.foe.x * tile,
        d[2] === 2 ? -0.47 : Math.sin(t * 0.006) * 0.055,
        this.foe.z * tile,
      )
      body.rotation.set(
        0,
        Math.atan2(this.cam.position.x - body.position.x, this.cam.position.z - body.position.z),
        0,
      )
      head.rotation.z = 0.15 * Math.sin(t * 0.004)
      jaw.rotation.x = -0.2 + Math.sin(t * 0.01) * 0.19
    }
    this.el('.vignette').classList.toggle('alarm', scare || d[2] === 1)
    if (t >= this.expires) this.el('.hint').textContent = ''
    if (t > this.pipe) {
      this.pipe = t + 4200 + Math.random() * 5700
      this.effects.play('pipe')
    }
    this.el('time').textContent = mm(
      Math.max(0, Math.floor((Date.now() + this.syncTime - this.s.started) / 1000)),
    )
    this.el('#torch').textContent = d[j + 3] ? '手电 · 开' : '手电 · 关'
    this.el('#fire').textContent = d[j + 4] ? (d[j + 4] / 10).toFixed(1) + ' 秒' : '震退枪'
    this.el<HTMLButtonElement>('#fire').disabled = d[j + 4] > 0
    this.radar()
    this.renderer?.render(this.scene, this.cam)
  }
  release(root: T.Object3D) {
    const unique = new Set<{ dispose: () => void }>()
    root.traverse((o) => {
      if (o instanceof T.InstancedMesh) unique.add(o)
      if (o instanceof T.Mesh || o instanceof T.Sprite) {
        unique.add(o.geometry)
        const m = o.material as T.MeshStandardMaterial
        if (m.map) unique.add(m.map)
        unique.add(m)
      }
    })
    unique.forEach((o) => o.dispose())
  }
  dispose() {
    cancelAnimationFrame(this.raf)
    this.abort.abort()
    this.effects.dispose()
    this.release(this.scene)
    this.renderer?.dispose()
    this.renderer?.forceContextLoss()
  }
}
