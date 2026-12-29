import { Drive, LocalMotion } from './motion.ts'
import * as T from 'three'
import { Figure } from './figure.ts'
import { human } from './outfit.ts'
import { creature, explorer, repulsor } from './models.ts'
import { facility } from './facility.ts'
import { Effects } from './effects.ts'
import { prefs, controls } from './bunker.ts'
import { button, esc } from './views.ts'
import { icon } from './art.ts'
import {
  tile,
  layout,
  nearbyDoor,
  gate,
  switchBox,
  fuses,
  type Layout,
  spawn,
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
  lamp = new T.SpotLight(0xffedcc, 58, 19, 0.39, 0.67, 1.52)
  flash = new T.PointLight(0x8efde3, 0, 8)
  ambient = new T.HemisphereLight(0x93b5cd, 0x655054, 0.16)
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
  encounter = new T.Scene()
  closeUp = new T.PerspectiveCamera(73, 1, 0.045, 6)
  keys = new Set<string>()
  moving = false
  map: Layout
  stick = { x: 0, y: 0 }
  private motion = new LocalMotion()
  private inputStream = new Drive((x, z) => {
    if (this.s.match && this.observer === this.me.id)
      this.send({ type: 'move', match: this.s.match, x, z, heading: this.yaw })
  })
  private previewLight?: { on: boolean; until: number }
  private text(selector: string, value: string) {
    const el = this.el(selector)
    if (el.textContent !== value) el.textContent = value
  }
  steps = 0
  pipe = 0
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
    this.map = layout(s.seed, s.opened)
    this.app = app
    this.me = me
    this.s = s
    this.send = send
    this.v = prefs(me)
    this.effects = new Effects(audio)
    app.innerHTML = `<section class="dungeon">
  <canvas class="world" aria-label="地下设施，摇杆或 WASD 移动，拖动转向"></canvas>
  <div class="vignette"></div>
  <div class="task"><small>B4 • <em class="bearing"></em>　<time></time></small><b></b><span></span></div>
  <div class="topactions"><button id="adjust" aria-label="探索设置">${icon('Settings')}</button>${button('depart', '离开')}</div>
  <aside id="options" hidden>${controls(this.v)}<p>左摇杆移动，右侧滑动转向，靠近目标点「互动」。电脑使用 WASD 移动，拖动转向，E 互动，T 聊天，鼠标左键发射，右键开关灯。</p><button id="resume">继续探索</button></aside>
  <div class="team"></div><div class="cross"></div>
  <div class="hint" role="status"></div>
  <div id="stick" role="group" aria-label="移动摇杆"><i></i></div>
  <div class="gear"><button id="use">互动 · E</button><button id="torch">手电筒</button><button id="fire">震退枪</button></div>
  <button id="observe" hidden>切换队友</button>
  </section>`
    const canvas = this.el<HTMLCanvasElement>('.world')
    try {
      this.renderer = new T.WebGLRenderer({
        canvas,
        antialias: false,
        powerPreference: me.settings.low ? 'low-power' : 'default',
      })
    } catch {
      this.message('设备无法启动 3D，请开启浏览器硬件加速后重新加载', Infinity)
    }
    const rim = new T.DirectionalLight(0xff7149, 2.6)
    rim.position.set(-3, 1, 2)
    this.encounter.add(rim, new T.HemisphereLight(0xc8e9ff, 0xad8284, 1.45))
    this.scene.background = new T.Color(0x020406)
    this.scene.fog = new T.FogExp2(0x03070b, 0.102)
    this.scene.add(this.ambient, this.cam, this.enemy.body)
    this.cam.add(this.lamp, this.lamp.target, this.gun, this.flash)
    this.flash.position.set(0.2, -0.18, -0.6)
    this.lamp.position.set(0.14, -0.12, -0.1)
    this.lamp.target.position.set(0, -0.36, -7)
    this.gun.scale.setScalar(0.78)
    this.gun.position.set(0.245, -0.213, -0.43)
    this.gun.rotation.set(0.08, 0.12, 0)
    if (this.renderer) this.furniture = facility(this.scene, this.map)
    this.options(this.v)
    this.update(s, me)
    this.input(canvas)
    if (this.renderer) this.message('摇杆或 WASD 移动，拖动转向，靠近目标后互动。', 5400)
    this.raf = requestAnimationFrame(this.draw)
  }
  el<E extends HTMLElement = HTMLElement>(selector: string) {
    return this.app.querySelector<E>(selector)!
  }
  options(v: Video) {
    this.v = { ...v, quality: this.me.settings.low ? 'low' : v.quality }
    this.updateMates()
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
    this.closeUp.aspect = this.cam.aspect
    this.closeUp.fov = this.cam.fov
    this.closeUp.updateProjectionMatrix()
    this.gun.position.x = Math.min(0.225, (0.265 * w) / h)
    const budget = { low: 510000, medium: 1240000, high: 2700000 }[this.v.quality]
    this.renderer?.setPixelRatio(Math.min(devicePixelRatio, Math.sqrt(budget / (w * h))))
    this.renderer?.setSize(w, h, false)
  }
  update(s: Expedition, me: Account) {
    this.me = me
    if (s.opened !== this.s.opened) this.map = layout(s.seed, s.opened)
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
    this.el('#stick').hidden = watch
    if (watch) {
      this.motion.reset()
      this.inputStream.dispose()
      this.moving = false
    }
    if (!watch) this.observer = me.id
    else if (!s.people.some((p) => p.id === this.observer && p.hits < 3 && !p.safe)) this.cycle()
    this.updateMates()
    this.furniture.forEach(
      (g, i) =>
        (g.visible =
          i < 3 ? !(s.fuses & (1 << i)) : i === 3 ? !s.power : i === 4 || !(s.opened & (1 << (i - 5)))),
    )
    this.ambient.intensity = s.power ? 0.49 : 0.16
  }
  // 第一人称视角不加载自己的身体。中低画质使用游戏轻量模型。
  private updateMates() {
    const lite = this.v.quality !== 'high'
    const wanted = new Map(this.s.people.map((p) => [p.id, JSON.stringify([p.look, lite])]))
    for (const [id, model] of this.mates) {
      if (model.userData.key === wanted.get(id)) continue
      this.scene.remove(model)
      if (model instanceof Figure) model.dispose()
      else this.release(model)
      this.mates.delete(id)
    }
    for (const p of this.s.people) {
      if (this.mates.has(p.id)) continue
      const key = wanted.get(p.id)
      const placeholder = p.id === this.me.id ? new T.Group() : explorer(p.look)
      placeholder.visible = false
      placeholder.userData.key = key
      this.mates.set(p.id, placeholder)
      this.scene.add(placeholder)
      if (!human(p.look.model) || p.id === this.me.id || !this.renderer) continue
      const model = new Figure()
      void model
        .dress(p.look, lite)
        .then(() => {
          if (this.mates.get(p.id) !== placeholder) {
            model.dispose()
            return
          }
          model.userData.key = key
          model.visible = false
          model.rotation.copy(placeholder.rotation)
          this.scene.remove(placeholder)
          this.release(placeholder)
          this.mates.set(p.id, model)
          this.scene.add(model)
        })
        .catch(() => model.dispose())
    }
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
    const i = this.s.people.findIndex((p) => p.id === this.me.id)
    if (i >= 0 && data.length === 3 + 5 * this.s.people.length)
      this.motion.sample(data[3 + i * 5] / 100, data[4 + i * 5] / 100, performance.now())
    this.actors = this.s.people.map((_, i) => this.actors[i] || { ...spawn })
  }
  press(type: 'shoot' | 'torch' | 'interact') {
    if (!this.s.match || this.observer !== this.me.id) return
    this.effects.unlock()
    if (type === 'torch') {
      this.effects.play('light')
      this.previewLight = {
        on: !(this.previewLight?.on ?? this.lamp.visible),
        until: performance.now() + 420,
      }
    }
    this.send({ type, match: this.s.match })
  }
  input(canvas: HTMLCanvasElement) {
    const signal = this.abort.signal
    window.addEventListener('resize', this.resize, { signal })
    this.el('.dungeon').addEventListener('pointerdown', () => this.effects.unlock(), { signal })
    const stick = this.el('#stick'),
      knob = this.el('#stick i')
    let stickId = -1
    const reset = () => {
      this.stick = { x: 0, y: 0 }
      stickId = -1
      knob.style.transform = ''
      this.keys.clear()
      if (this.moving) this.drive(0, 0)
      this.moving = false
    }
    const slide = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return
      const b = stick.getBoundingClientRect(),
        dx = e.clientX - b.x - b.width / 2,
        dy = e.clientY - b.y - b.height / 2
      const scale = Math.max(Math.hypot(dx, dy), b.width * 0.32)
      this.stick = { x: dx / scale, y: dy / scale }
      knob.style.transform =
        'translate(' + this.stick.x * b.width * 0.32 + 'px,' + this.stick.y * b.height * 0.32 + 'px)'
    }
    stick.onpointerdown = (e) => {
      if (stickId >= 0) return
      stickId = e.pointerId
      stick.setPointerCapture(stickId)
      slide(e)
    }
    stick.onpointermove = slide
    stick.onlostpointercapture =
      stick.onpointercancel =
      stick.onpointerup =
        (e) => {
          if (stickId === e.pointerId) reset()
        }
    window.addEventListener('blur', reset, { signal })
    document.addEventListener('visibilitychange', reset, { signal })
    window.addEventListener('game-overlay', reset, { signal })
    this.el('#use').onclick = () => this.press('interact')
    this.el('#torch').onclick = () => this.press('torch')
    this.el('#fire').onclick = () => this.press('shoot')
    this.el('#adjust').onclick = () => {
      const v = this.el('#options')
      reset()
      v.hidden = !v.hidden
    }
    this.el('#resume').onclick = () => (this.el('#options').hidden = true)
    this.el('#observe').onclick = () => this.cycle()
    canvas.oncontextmenu = (e) => e.preventDefault()
    let drag: { id: number; x: number; y: number; yaw: number; pitch: number } | null = null
    canvas.onpointerdown = (e) => {
      if (!this.el('#options').hidden) return
      if (e.button === 2) {
        this.press('torch')
        return
      }
      if (drag || e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch }
    }
    canvas.onpointermove = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (Math.abs(dx) + Math.abs(dy) < 5) return
      this.yaw = drag.yaw + dx * 0.006
      this.pitch = T.MathUtils.clamp(drag.pitch - dy * 0.004, -1.12, 1.12)
    }
    canvas.onpointercancel = () => (drag = null)
    canvas.onpointerup = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      const tap = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7
      drag = null
      if (tap && e.pointerType === 'mouse') this.press('shoot')
    }
    window.addEventListener(
      'keydown',
      (e) => {
        if (
          document.querySelector('dialog[open],.social-panel') ||
          !this.el('#options').hidden ||
          (e.target instanceof Element && e.target.closest('input,textarea,select')) ||
          e.repeat
        )
          return
        if (e.code === 'KeyE') this.press('interact')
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

  drive(x: number, z: number) {
    this.motion.drive(x, z, 1.05)
    this.inputStream.set(x, z)
  }
  navigation(a: Pos, t: number) {
    const use = this.el('#use')
    const target =
      nearbyDoor(a, this.map) >= 0
        ? '开启捷径'
        : fuses.some((f, i) => !(this.s.fuses & (1 << i)) && distance(a, f) < 0.88)
          ? '拾取保险丝'
          : this.s.fuses === 7 && !this.s.power && distance(a, switchBox) < 0.88
            ? '恢复供电'
            : this.s.power && distance(a, gate) < 0.88
              ? '撤离'
              : '互动'
    use.classList.toggle('near', target !== '互动')
    this.text('#use', target + (innerWidth > 760 ? ' · E' : ''))
    if (document.querySelector('dialog[open],.social-panel') || !this.el('#options').hidden) return
    const has = (s: string) => Number(this.keys.has(s))
    const forward = has('KeyW') + has('ArrowUp') - has('KeyS') - has('ArrowDown') - this.stick.y
    const side = has('KeyD') + has('ArrowRight') - has('KeyA') - has('ArrowLeft') + this.stick.x
    const len = Math.hypot(side, forward)
    if (len < 0.09) {
      if (this.moving) {
        this.drive(0, 0)
        this.moving = false
      }
      return
    }

    this.moving = true
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw)
    this.drive(forward * s + side * c, -forward * c + side * s)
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
      if (m instanceof Figure && m.visible) {
        m.animate(t, Math.min(1, delta * 12))
        const origin = this.actors[index],
          range = distance(origin, a)
        const facing = ((a.x - origin.x) * Math.sin(this.yaw) - (a.z - origin.z) * Math.cos(this.yaw)) / range
        const beam = this.lamp.visible
          ? (T.MathUtils.smoothstep(facing, 0.77, 0.96) * 0.58) / (1 + range * range * 0.13)
          : 0
        m.shade((this.s.power ? 0.24 : 0.051) + beam + (t < this.blast ? 0.27 : 0))
      }
      if (delta > 0.035) m.rotation.y = Math.atan2(dx, dz)
      if (i !== index) continue
      if (delta > 0.03) {
        if (this.observer !== this.me.id) {
          const angle = Math.atan2(dx, -dz) - this.yaw
          this.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * k * 0.44
          this.pitch = lerp(this.pitch, -0.07, k * 0.1)
        }
        if (t > this.steps) {
          this.steps = t + 455
          this.effects.play('step')
        }
      }
      this.navigation(a, t)
      const view = this.observer === this.me.id ? (this.motion.draw(t, this.map.grid) ?? a) : a
      this.cam.position.set(
        view.x * tile,
        1.55 + (delta > 0.035 && !this.v.gentle ? 0.025 * Math.sin(t / 78) : 0),
        view.z * tile,
      )
      this.cam.rotation.set(this.pitch, -this.yaw, 0, 'YXZ')
    }
    if (
      this.previewLight &&
      (this.observer !== this.me.id || this.previewLight.until < t || this.previewLight.on === !!d[j + 3])
    )
      this.previewLight = undefined
    this.lamp.visible = this.previewLight?.on ?? !!d[j + 3]
    this.flash.intensity = t < this.blast ? 7 : 0
    this.gun.position.z = t < this.blast ? -0.35 : -0.43
    const { body, head, jaw } = this.enemy,
      scare = t < this.scare && !this.v.gentle
    if (scare) {
      if (body.parent !== this.encounter) this.encounter.add(body)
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
    if (t >= this.expires) this.text('.hint', '')
    if (t > this.pipe) {
      this.pipe = t + 4200 + Math.random() * 5700
      this.effects.play('pipe')
    }
    this.text(
      '.bearing',
      ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][
        ((Math.round((this.yaw * 4) / Math.PI) % 8) + 8) % 8
      ],
    )
    this.text('time', mm(Math.max(0, Math.floor((Date.now() + this.syncTime - this.s.started) / 1000))))
    this.text('#torch', (this.previewLight?.on ?? !!d[j + 3]) ? '手电 · 开' : '手电 · 关')
    this.text('#fire', d[j + 4] ? (d[j + 4] / 10).toFixed(1) + ' 秒' : '震退枪')
    const fire = this.el<HTMLButtonElement>('#fire')
    if (fire.disabled !== d[j + 4] > 0) fire.disabled = d[j + 4] > 0
    this.renderer?.render(this.scene, this.cam)
    if (scare && this.renderer) {
      this.renderer.autoClear = false
      this.renderer.clearDepth()
      this.renderer.render(this.encounter, this.closeUp)
      this.renderer.autoClear = true
    }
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
    this.inputStream.dispose()
    this.abort.abort()
    this.effects.dispose()
    for (const m of this.mates.values()) if (m instanceof Figure) m.dispose()
    this.mates.clear()
    this.release(this.scene)
    this.release(this.encounter)
    this.renderer?.dispose()
    this.renderer?.forceContextLoss()
  }
}
