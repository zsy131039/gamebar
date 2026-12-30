import * as T from 'three'
import {
  HEAD,
  STRIDE,
  WIDTH,
  DEPTH,
  RADIUS,
  stats,
  naval,
  classes,
  distance,
  maps,
  other,
  free,
  tickets,
  type FrontState,
  type Point,
  type Kind,
} from '../../shared/src/front.ts'
import type { Account, Action } from '../../shared/src/protocol.ts'
import { button, esc } from './views.ts'
import { terrain, teams, unit, dispose, ring } from './front-models.ts'
import { prefs } from './bunker.ts'
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const zero = (n: number) => String(n).padStart(2, '0')
type Actor = ReturnType<typeof unit> & { label: HTMLButtonElement; kit: number }
type Trace = { mesh: T.Mesh; until: number }
const hp = (n: number) => (n < 0 ? '∞' : String(n))
export class FrontWorld {
  private root: HTMLElement
  private renderer: T.WebGLRenderer
  private camera = new T.OrthographicCamera(-15, 15, 12, -12, 0.1, 140)
  private scene = new T.Scene()
  private abort = new AbortController()
  private clock = 0
  private actors = new Map<number, Actor>()
  private traces: Trace[] = []
  private aura: ReturnType<typeof ring>
  private path: Point[] = []
  private cursor = ring(0.45, 0.08, '#fffac7')
  private keys = new Set<string>()
  private stick = { x: 0, z: 0 }
  private firing = false
  private target = -1
  private targetUntil = 0
  private landing = false
  private send: (a: Action) => void
  private me: Account
  private s: FrontState
  private field
  private slot: number
  private last = 0
  private inputTime = -1000
  private wasMoving = false
  private eye = new T.Vector3()
  private size = 0
  private raf = 0
  private frames = 0
  private muted = false
  private ac?: AudioContext
  private noise?: AudioBuffer
  private dom<T extends HTMLElement = HTMLElement>(q: string) {
    return this.root.querySelector<T>(q)!
  }
  private get mine() {
    return this.s.players.find((p) => p.slot === this.slot)!
  }
  private get kit() {
    return this.field.forces[this.mine.team].units[this.mine.kit]
  }
  constructor(app: HTMLElement, me: Account, s: FrontState, send: (a: Action) => void) {
    this.me = me
    this.s = s
    this.send = send
    this.field = maps[s.map]
    this.slot = s.players.find((p) => p.id === me.id)!.slot
    app.innerHTML = `<div class="front-world">
 <canvas aria-label="${this.field.name}"></canvas>
 <div class="front-labels"></div>
 <div class="front-hud"><div class="front-score"></div><div class="front-capture"><b></b><progress max="100" value="0"></progress></div></div>
 <div class="front-tip"></div>
 <div class="front-tools">${button('frontLeave', '离开', 'quiet')}</div>
 <div class="front-live" hidden><div class="front-joy" aria-label="移动摇杆"><i></i></div><div class="front-vitals"><b></b><progress max="100" value="100"></progress><small></small></div>
 <button class="front-land" hidden>靠岸换步兵</button>
 <button class="front-fire" aria-label="按住开火">开火</button></div>
 <div class="front-deploy"></div></div>`
    this.root = app.querySelector('.front-world')!
    const quality = prefs(me).quality
    this.frames = quality === 'low' ? 30 : quality === 'high' ? 60 : 45
    this.renderer = new T.WebGLRenderer({
      canvas: this.dom<HTMLCanvasElement>('canvas'),
      antialias: quality !== 'low',
      powerPreference: 'low-power',
    })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'low' ? 1 : 1.5))
    this.aura = terrain(this.scene, this.field)
    this.cursor.visible = false
    this.scene.add(this.cursor)
    this.eye.set(this.field.objective.x, 0, this.field.objective.z)
    this.resize()
    this.bind()
    this.sync(s)
    this.raf = requestAnimationFrame(this.draw)
  }
  sync(s: FrontState) {
    this.s = s
    const p = this.mine
    if (!p) return
    for (const [slot, u] of this.actors) {
      if (s.players.find((x) => x.slot === slot)?.kit === u.kit) continue
      u.figure?.dispose()
      dispose(u.root)
      u.label.remove()
      this.actors.delete(slot)
    }
    for (const q of s.players) {
      if (q.kit < 0) continue
      const kind = this.field.forces[q.team].units[q.kit].kind
      if (!this.actors.has(q.slot)) {
        const model = unit(kind, q.team, q.look, q.slot === this.slot)
        model.root.visible = false
        this.scene.add(model.root)
        const label = document.createElement('button')
        label.type = 'button'
        label.className = 'front-label'
        label.hidden = true
        label.style.setProperty('--team', teams[q.team])
        label.dataset.slot = String(q.slot)
        label.innerHTML = '<span>' + (q.slot === this.slot ? '我' : esc(q.name)) + '</span><i></i>'
        if (q.team === p.team) label.style.pointerEvents = 'none'
        this.dom('.front-labels').append(label)
        this.actors.set(q.slot, { ...model, label, kit: q.kit })
      }
    }
    const panel = this.dom('.front-deploy')
    const show = p.kit < 0 || s.phase === 'settle'
    panel.hidden = !show
    this.dom('.front-live').hidden = show
    this.dom('.front-tip').hidden = show
    if (!show) {
      panel.innerHTML = ''
      return
    }
    this.reset()
    if (s.phase === 'settle') {
      panel.innerHTML = '<div><h2>' + esc(s.result) + '</h2><p>正在结算…</p></div>'
      return
    }
    const force = this.field.forces[p.team],
      war = this.field
    panel.innerHTML = `<div><small>${war.year}　/　${war.name}　·　${p.deaths ? '重新部署' : '选择部署'}</small>
 <h2><i style="background:${teams[p.team]}"></i>${force.name}</h2>
 <p>⚑　${war.point}　·　${war.terrain}</p>
 <div class="front-kits">${force.units
   .map((k, i) => {
     const w = stats[k.kind],
       bomb = k.kind === 'plane' && i === 2
     return button(
       'deploy',
       `<small>${classes[k.kind]}</small><b>${k.name}</b><span>伤害 ${bomb ? 62 : w.damage}　射程 ${w.range}　间隔 ${(bomb ? 1550 : w.delay) / 1000} 秒</span>`,
       '',
       String(i),
     )
   })
   .join('')}</div>
 <p>点地面或拖摇杆移动，按住开火自动瞄准。电脑用 WASD 移动，空格开火，T 聊天。</p>
 <small>阵亡 ${p.deaths} 次　·　击败 ${p.kills} 人　·　初始战力 ${tickets(war)[p.team]}</small></div>`
  }
  frame(a: number[]) {
    const p = this.mine
    if (!p || a.length < HEAD) return
    const t = performance.now(),
      secs = Math.ceil(a[0] / 1000),
      atk = a[1] as 0 | 1,
      rate = a[4] / 100
    this.clock = a[0]
    const forces = this.field.forces
    const side = (i: 0 | 1) =>
      `<div style="--team:${teams[i]}"><small>${i === p.team ? '我方' : '对方'} · ${i === atk ? '进攻' : '防守'}</small><strong>${hp(a[i + 2])}</strong></div>`
    const score = this.dom('.front-score')
    const time = zero(Math.floor(secs / 60)) + ':' + zero(secs % 60)
    const id = time + '/' + a.slice(1, 4).join('/')
    if (score.dataset.id !== id) {
      score.dataset.id = id
      score.innerHTML =
        side(0) + `<div><small>${this.field.name}</small><strong>${time}</strong></div>` + side(1)
      score.title = forces[0].name + '　/　' + forces[1].name
    }
    const cap = this.dom('.front-capture')
    cap.querySelector('b')!.textContent =
      this.field.point + '　' + (p.team === atk ? '占领' : '守住') + '　' + Math.floor(rate) + '%'
    const meter = cap.querySelector('progress')!
    meter.value = rate
    meter.style.setProperty('--progress', teams[atk])
    const shots: [number, number][] = []
    let myself: Point | undefined
    let pressure = 0
    for (let i = HEAD; i < a.length; i += STRIDE) {
      const actor = this.s.players.find((v) => v.slot === a[i])
      if (
        actor?.online &&
        a[i + 4] > 0 &&
        distance({ x: a[i + 1] / 100, z: a[i + 2] / 100 }, this.field.objective) <= RADIUS
      )
        pressure += actor.team === atk ? 1 : -1
    }
    for (let i = HEAD; i < a.length; i += STRIDE) {
      const slot = a[i],
        u = this.actors.get(slot),
        x = a[i + 1] / 100,
        z = a[i + 2] / 100
      if (!u) continue
      u.label.classList.toggle('offline', this.s.players.find((q) => q.slot === slot)?.online === false)
      u.goal.set(x, 0, z)
      u.yaw = a[i + 3] / 100
      u.root.visible = !!a[i + 4]
      if (u.first) {
        u.root.position.copy(u.goal)
        u.body.rotation.y = u.yaw
        if (slot === p.slot) this.eye.copy(u.goal)
        u.first = false
      }
      u.label.querySelector('i')!.style.width = a[i + 4] + '%'
      u.halo.material.color.set(
        a[i + 5] ? '#fffcee' : teams[this.s.players.find((q) => q.slot === slot)?.team ?? 0],
      )
      if (a[i + 6] !== u.shots && u.shots >= 0) shots.push([slot, a[i + 7]])
      u.shots = a[i + 6]
      if (slot === p.slot && this.kit) {
        myself = { x, z }
        this.dom('.front-vitals b').textContent =
          '生命 ' + a[i + 4] + (a[i + 5] ? ' · 保护中' : '　击败 ' + p.kills)
        this.dom<HTMLProgressElement>('.front-vitals progress').value = a[i + 4]
        this.dom('.front-vitals small').textContent = this.kit.name
        const ship = naval(this.kit.kind) && this.field.key === 'omaha'
        const land = this.dom<HTMLButtonElement>('.front-land')
        land.hidden = !ship
        land.disabled = z < 5
        if (ship) land.textContent = z < 5 ? '向下靠岸' : '上岸换步兵'
        const fire = this.dom('.front-fire')
        fire.textContent = a[i + 8] > 0 ? (a[i + 8] / 1000).toFixed(1) + 's' : '开火'
        const goal = this.field.objective,
          dx = goal.x - x,
          dz = goal.z - z
        const arrow = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][
          (Math.round((Math.atan2(dz, dx) * 4) / Math.PI) + 8) % 8
        ]
        const dist = distance(goal, myself)
        const tip =
          dist <= RADIUS
            ? '据点内 · ' +
              (pressure === 0
                ? '双方争夺中'
                : pressure > 0
                  ? '进攻 +' + pressure + '%/秒'
                  : '防守抵消 ' + -pressure + '%/秒')
            : arrow + '  据点 ' + Math.ceil(dist) + ' 米'
        this.dom('.front-tip').textContent = tip
      }
    }
    for (const [slot, target] of shots) {
      const first = this.actors.get(slot),
        last = this.actors.get(target)
      if (!first) continue
      const from = first.goal.clone(),
        to = last?.goal.clone()
      if (!to) {
        for (let i = HEAD; i < a.length; i += STRIDE)
          if (a[i] === target) {
            this.trace(from, new T.Vector3(a[i + 1] / 100, 1, a[i + 2] / 100), t)
            break
          }
      } else {
        to.y = last!.body.position.y + 1
        from.y = first.body.position.y + 1
        this.trace(from, to, t)
      }
      if (slot === this.slot || target === this.slot) this.sound()
      if (target === this.slot)
        this.root.animate(
          [{ boxShadow: 'inset 0 0 90px #f54137' }, { boxShadow: 'inset 0 0 0 transparent' }],
          { duration: 260 },
        )
    }
  }
  private trace(a: T.Vector3, b: T.Vector3, now: number) {
    const d = b.distanceTo(a)
    const bolt = new T.Mesh(
      new T.BoxGeometry(0.07, 0.07, Math.max(0.1, d)),
      new T.MeshBasicMaterial({ color: '#fff4a9' }),
    )
    bolt.position.lerpVectors(a, b, 0.5)
    bolt.lookAt(b)
    this.scene.add(bolt)
    this.traces.push({ mesh: bolt, until: now + 145 })
    const hit = new T.Mesh(new T.IcosahedronGeometry(0.42), new T.MeshBasicMaterial({ color: '#ff9833' }))
    hit.position.copy(b)
    this.scene.add(hit)
    this.traces.push({ mesh: hit, until: now + 120 })
  }
  private unlock() {
    if (!this.me.settings.sound || !window.AudioContext || this.muted) return
    try {
      this.ac ??= new AudioContext()
      if (this.ac.state === 'suspended') void this.ac.resume().catch(() => {})
    } catch {
      this.muted = true
    }
  }
  private sound() {
    const ctx = this.ac
    if (!ctx || ctx.state !== 'running') return
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.17), ctx.sampleRate)
      const samples = this.noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++)
        samples[i] = (Math.random() * 2 - 1) * Math.exp((-6 * i) / samples.length)
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter()
    source.buffer = this.noise
    filter.frequency.value = 1350
    gain.gain.value = 0.3 * Math.min(1, prefs(this.me).volume / 100)
    source.connect(filter).connect(gain).connect(ctx.destination)
    source.start()
  }
  private resize = () => {
    const w = this.root.clientWidth,
      h = this.root.clientHeight
    this.renderer.setSize(w, h, false)
    this.size = Math.max(20, Math.min(36, (16.8 * h) / w))
    const half = this.size / 2
    this.camera.top = half
    this.camera.bottom = -half
    this.camera.right = (half * w) / h
    this.camera.left = -this.camera.right
    this.camera.updateProjectionMatrix()
  }
  private draw = (t: number) => {
    this.raf = requestAnimationFrame(this.draw)
    if (t - this.last < 1000 / this.frames - 1) return
    const dt = Math.min(0.1, (t - this.last) * 0.001)
    this.last = t
    const k = 1 - Math.exp(-dt * 19)
    if (t - this.inputTime >= 120) this.control(t)
    while (this.traces.length > 0 && this.traces[0].until < t) dispose(this.traces.shift()!.mesh)
    const mine = this.actors.get(this.slot)
    if (mine?.root.visible) this.eye.lerp(mine.goal, k)
    else this.eye.lerp(new T.Vector3(this.field.objective.x, 0, this.field.objective.z), k * 0.14)
    const cx = clamp(
      this.eye.x,
      Math.min(WIDTH / 2, this.camera.right * 0.76),
      Math.max(WIDTH / 2, WIDTH - this.camera.right * 0.76),
    )
    const cz = clamp(
      this.eye.z,
      Math.min(DEPTH / 2, this.size * 0.4),
      Math.max(DEPTH / 2, DEPTH - this.size * 0.4),
    )
    this.camera.position.set(cx, 40, cz + 25)
    this.camera.lookAt(cx, 0, cz)
    this.camera.updateMatrixWorld()
    this.aura.material.opacity = 0.14 + Math.sin(t * 0.004) * 0.053
    for (const u of this.actors.values()) {
      if (!u.root.visible) {
        u.label.hidden = true
        continue
      }
      const moving = u.root.position.distanceTo(u.goal)
      u.root.position.lerp(u.goal, k)
      const a = u.yaw - u.body.rotation.y
      u.body.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * k
      u.figure?.animate(t, Math.min(1, moving * 3))
      if (u.body.position.y > 1) u.body.rotation.z = Math.sin(t * 0.003) * 0.12
      const v = u.root.position.clone()
      v.y = 2.06 + u.body.position.y
      v.z -= 0.49
      v.project(this.camera)
      u.label.hidden = Math.abs(v.x) > 1.06 || Math.abs(v.y) > 1.03
      u.label.style.transform =
        'translate(-50%,-100%) translate(' +
        Math.round(((v.x + 1) * this.root.clientWidth) / 2) +
        'px,' +
        Math.round(((1 - v.y) * this.root.clientHeight) / 2) +
        'px)'
    }
    this.renderer.render(this.scene, this.camera)
  }
  private reset = () => {
    this.keys.clear()
    this.firing = false
    this.stick = { x: 0, z: 0 }
    this.path = []
    this.target = -1
    this.targetUntil = 0
    this.cursor.visible = false
    this.dom('.front-joy i').style.transform = ''
  }
  private control(t: number) {
    this.inputTime = t
    const p = this.actors.get(this.slot)
    if (!p || !this.clock || !this.kit) return
    const held = (key: string) => Number(this.keys.has(key))
    let x = held('KeyD') - held('KeyA') + this.stick.x,
      z = held('KeyS') - held('KeyW') + this.stick.z
    if (x || z) this.path = []
    const pos = p.goal
    while (this.path.length && distance(pos, this.path[0]) < 0.46) this.path.shift()
    if (this.path.length) {
      x = this.path[0].x - pos.x
      z = this.path[0].z - pos.z
      const len = Math.max(0.68, Math.hypot(x, z))
      x /= len
      z /= len
    } else this.cursor.visible = false
    const trigger = this.firing || this.keys.has('Space') || this.targetUntil > t
    const moving = !!(x || z || trigger || this.landing)
    if (moving || this.wasMoving)
      this.send({
        type: 'frontInput',
        match: this.s.match!,
        x,
        z,
        fire: trigger,
        target: this.targetUntil > t ? this.target : -1,
        land: this.landing,
      })
    this.landing = false
    this.wasMoving = moving
  }
  private bind() {
    const { signal } = this.abort
    window.addEventListener('resize', this.resize, { signal })
    window.addEventListener('blur', this.reset, { signal })
    window.addEventListener('game-overlay', this.reset, { signal })
    window.addEventListener(
      'keydown',
      (e) => {
        if (document.querySelector('.social-panel,dialog[open]') || !this.kit || e.altKey || e.ctrlKey) return
        if (['KeyA', 'KeyS', 'KeyD', 'KeyW', 'Space'].includes(e.code)) {
          e.preventDefault()
          this.keys.add(e.code)
          if (!e.repeat) this.unlock()
        }
      },
      { signal },
    )
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), { signal })
    this.root.addEventListener('pointerdown', () => this.unlock(), { signal })
    const fire = this.dom('.front-fire')
    fire.onpointerdown = (e) => {
      fire.setPointerCapture(e.pointerId)
      this.firing = true
      this.target = -1
      this.targetUntil = performance.now() + 180
    }
    fire.onlostpointercapture = () => (this.firing = false)
    this.dom('.front-land').onclick = () => (this.landing = true)
    const stick = this.dom('.front-joy')
    const drag = (e: PointerEvent) => {
      if (!stick.hasPointerCapture(e.pointerId)) return
      const box = stick.getBoundingClientRect()
      const dx = e.clientX - box.left - box.width / 2,
        dz = e.clientY - box.top - box.height / 2,
        scale = Math.max(31, Math.hypot(dx, dz))
      this.stick = { x: dx / scale, z: dz / scale }
      this.dom('.front-joy i').style.transform =
        'translate(' + this.stick.x * 31 + 'px,' + this.stick.z * 31 + 'px)'
    }
    stick.onpointerdown = (e) => {
      stick.setPointerCapture(e.pointerId)
      drag(e)
    }
    stick.onpointermove = drag
    stick.onlostpointercapture = () => {
      this.stick = { x: 0, z: 0 }
      this.dom('.front-joy i').style.transform = ''
    }
    this.dom('.front-labels').onpointerdown = (e) => {
      const el = (e.target as Element).closest<HTMLButtonElement>('[data-slot]')
      if (el) {
        this.target = Number(el.dataset.slot)
        this.targetUntil = performance.now() + 1300
      }
    }
    this.dom('canvas').onpointerdown = (e) => {
      const m = this.actors.get(this.slot)
      if (!m || !this.kit) return
      const v = new T.Vector2(
        (e.clientX / this.root.clientWidth) * 2 - 1,
        1 - (e.clientY / this.root.clientHeight) * 2,
      )
      const ray = new T.Raycaster()
      ray.setFromCamera(v, this.camera)
      const point = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3())
      if (!point) return
      for (const [i, u] of this.actors) {
        if (this.s.players.find((p) => p.slot === i)?.team === this.mine.team) continue
        if (distance(u.goal, point) < 1.35) {
          this.target = i
          this.targetUntil = performance.now() + 1300
          return
        }
      }
      this.path = this.route(m.goal, point, this.kit.kind)
      if (this.path.length) {
        const dest = this.path[this.path.length - 1]
        this.cursor.position.set(dest.x, 0.16, dest.z)
        this.cursor.visible = true
      }
    }
  }
  // 点击寻路只产生方向输入，服务器独立校验每一步。
  private route(start: Point, end: Point, k: Kind) {
    const grid = (p: Point) => ({ x: Math.floor(p.x) + 0.5, z: Math.floor(p.z) + 0.5 })
    const id = (p: Point) => p.z * 100 + p.x
    const queue = [grid(start)],
      from = new Map<number, Point>()
    let near = queue[0]
    from.set(id(near), near)
    for (const p of queue) {
      if (distance(p, end) < distance(near, end)) near = p
      if (distance(p, end) < 0.61) break
      for (const [x, z] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const v = { x: p.x + x, z: p.z + z }
        if (!from.has(id(v)) && free(this.field, k, v.x, v.z)) {
          from.set(id(v), p)
          queue.push(v)
        }
      }
    }
    const path = []
    for (let q = near; q !== queue[0]; q = from.get(id(q))!) path.push(q)
    return path.reverse()
  }
  dispose() {
    cancelAnimationFrame(this.raf)
    this.abort.abort()
    for (const u of this.actors.values()) u.figure?.dispose()
    dispose(this.scene)
    this.renderer.dispose()
    void this.ac?.close()
  }
}
