import { Drive, LocalMotion } from './motion.ts'
import { bayGrid } from '../../shared/src/bay.ts'
import * as T from 'three'
import { island, baySize as size, HIDE_SECONDS, PREP_SECONDS, type BayState } from '../../shared/src/bay.ts'
import type { Account, Action, Look } from '../../shared/src/protocol.ts'
import { Figure } from './figure.ts'
import { human } from './outfit.ts'
import { explorer } from './models.ts'
import { coastline } from './coast.ts'
import { prefs } from './bunker.ts'
import { button } from './views.ts'

function actor(look: Look, seeker: boolean, lite: boolean) {
  const root = new T.Group()
  const fallback = explorer(look)
  root.add(fallback)
  const figure = human(look.model) ? new Figure() : undefined
  if (figure) {
    root.add(figure)
    void figure
      .dress(look, lite)
      .then((ok) => {
        if (ok) fallback.visible = false
      })
      .catch(() => {})
  }
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.47, 18),
    new T.MeshBasicMaterial({ color: '#164044', transparent: true, opacity: 0.23 }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.045
  root.add(shadow)
  const ring = new T.Mesh(
    new T.RingGeometry(0.47, 0.54, 32),
    new T.MeshBasicMaterial({ color: seeker ? '#ff532d' : '#f7fffe' }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.05
  root.add(ring)
  const label = document.createElement('span')
  label.className = 'bay-tag' + (seeker ? ' hunter' : '')
  root.visible = false
  return { root, figure, label, point: new T.Vector3(), facing: 0, seen: false }
}

export class Seaside {
  private canvas: HTMLCanvasElement
  private camera = new T.PerspectiveCamera(49, 1, 0.08, 120)
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private covers = coastline(this.scene)
  private markers = new Map<number, ReturnType<typeof actor>>()
  private target = new T.Mesh(
    new T.RingGeometry(0.34, 0.41, 26),
    new T.MeshBasicMaterial({ color: '#fff9b1' }),
  )
  private state: BayState
  private me: Account
  private send: (a: Action) => void
  private root: HTMLElement
  private abort = new AbortController()
  private keys = new Set<string>()
  private stickX = 0
  private stickZ = 0
  private raf = 0
  private motion = new LocalMotion()
  private inputStream = new Drive((x, z) => {
    if (!this.locked) this.send({ type: 'bayMove', match: this.state.match!, x, z })
  })
  private last = 0
  private directed = false
  private elapsed = 0

  private focus = -1
  private slot = -1
  private fps: number
  private aim = new T.Vector3()
  private projected = new T.Vector3()
  private tapUntil = 0
  private lastTap = 0
  constructor(app: HTMLElement, me: Account, s: BayState, send: (a: Action) => void) {
    this.state = s
    this.me = me
    this.send = send
    app.innerHTML =
      '<div class="bay-world"><canvas aria-label="海湾藏猫猫"></canvas><div class="bay-hud"><b></b><strong></strong><span></span></div><div class="bay-hint"></div><div class="bay-exit">' +
      button('bayLeave', '离开', 'quiet') +
      '</div><div id="stick" aria-label="移动摇杆"><i></i></div></div>'
    this.root = app.querySelector('.bay-world')!
    this.canvas = this.root.querySelector('canvas')!
    const quality = prefs(me).quality
    this.fps = { low: 30, medium: 45, high: 60 }[quality]
    this.renderer = new T.WebGLRenderer({
      canvas: this.canvas,
      antialias: quality !== 'low',
      powerPreference: quality === 'low' ? 'low-power' : 'default',
    })
    this.target.rotation.x = -Math.PI / 2
    this.target.visible = false
    this.scene.add(this.target)
    this.bind()
    this.resize()
    this.sync(s)
    this.raf = requestAnimationFrame(this.draw)
  }
  sync(s: BayState) {
    this.state = s
    this.slot = s.players.find((p) => p.id === this.me.id)!.slot
    const spec = s.players.find((p) => p.slot === this.slot)!.caught
    this.focus = spec ? s.seeker : this.slot
    const seek = this.slot === s.seeker
    const roster = s.players.map((p) => ({ ...p, label: p.name }))
    if (s.seeker === 8)
      roster.push({
        ...roster[0],
        slot: 8,
        label: '巡岛员',
        look: { model: 'cat', color: '#f97047' },
        caught: false,
      })
    for (const p of roster) {
      if (!this.markers.has(p.slot)) {
        const unit = actor(p.look, p.slot === s.seeker, this.fps !== 60 || p.slot !== this.slot)
        this.scene.add(unit.root)
        this.root.append(unit.label)
        this.markers.set(p.slot, unit)
      }
      const unit = this.markers.get(p.slot)!
      unit.label.textContent =
        (p.slot === s.seeker ? '寻找 · ' : '') +
        (p.slot === this.slot ? '我' : p.label) +
        (!p.online ? ' · 离线' : '')
    }
    this.root.querySelector('.bay-hud b')!.textContent = spec ? '被抓 · 观战' : seek ? '你来找' : '你来藏'
    this.root.querySelector('.bay-hud span')!.textContent =
      '未找到 ' + s.players.filter((p) => p.slot !== s.seeker && !p.caught).length + ' 人'
    this.root.classList.toggle('seeking', seek)
    if (s.settling || spec) this.stop()
    this.hud()
  }
  frame(data: number[]) {
    if (!data.length) return
    this.elapsed = data[0]
    for (const actor of this.markers.values()) actor.seen = false
    for (let i = 1; i < data.length; i += 4) {
      const unit = this.markers.get(data[i])
      if (!unit) continue
      unit.point.set((data[i + 1] * size) / 1000, 0.024, (data[i + 2] * size) / 1000)
      unit.facing = data[i + 3] / 100
      if (data[i] === this.slot) this.motion.sample(data[i + 1] / 1000, data[i + 2] / 1000, performance.now())
      unit.seen = true
      if (!unit.root.visible) {
        unit.root.position.copy(unit.point)
        unit.root.rotation.y = unit.facing
      }
    }
    this.hud()
  }
  private get locked() {
    return (
      this.state.settling ||
      this.focus !== this.slot ||
      (this.slot === this.state.seeker && this.elapsed < PREP_SECONDS * 1000)
    )
  }
  private hud() {
    const prep = this.elapsed < PREP_SECONDS * 1000,
      seeker = this.slot === this.state.seeker
    const seconds = Math.max(0, Math.ceil((prep ? PREP_SECONDS : HIDE_SECONDS) - this.elapsed / 1000))
    const msg = this.state.settling
      ? this.state.result + ' · 结算中'
      : this.slot !== this.focus
        ? '跟随寻找者观战 · 留到结算可获奖励'
        : prep
          ? seeker
            ? '准备中，倒计时结束后出发'
            : '快藏到屋后！点地面或用摇杆移动'
          : seeker
            ? '靠近目标，无遮挡时自动抓人'
            : '绕开寻找者，利用树丛和房屋挡住视线'
    const status = this.root.querySelector('.bay-hint')!,
      time = this.root.querySelector('.bay-hud strong')!
    const clock =
      (prep ? '准备 ' : '搜寻 ') + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
    if (status.textContent !== msg) status.textContent = msg
    if (time.textContent !== clock) time.textContent = clock
    this.root.querySelector<HTMLElement>('#stick')!.hidden = this.locked
  }
  private draw = (t: number) => {
    this.raf = requestAnimationFrame(this.draw)
    if (document.hidden || t - this.last < 1000 / this.fps - 1) return
    const dt = Math.min(90, t - this.last)
    this.last = t
    const factor = 1 - Math.exp(-dt / 58)
    const prediction = this.focus === this.slot ? this.motion.draw(t, bayGrid) : undefined
    for (const [slot, u] of this.markers) {
      u.root.visible = u.seen
      u.label.hidden = !u.seen
      if (!u.seen) continue
      const v = u.root.position.distanceTo(u.point)
      if (slot === this.slot && prediction)
        u.root.position.set(prediction.x * size, 0.024, prediction.z * size)
      else u.root.position.lerp(u.point, factor)
      const dy = u.facing - u.root.rotation.y
      u.root.rotation.y += Math.atan2(Math.sin(dy), Math.cos(dy)) * factor
      u.figure?.animate(t, Math.min(1, v * 4))
    }
    const current = this.markers.get(this.focus)
    if (!current?.seen) return
    const p = current.root.position
    this.aim.copy(p)
    this.aim.y = 0.58
    const zoom = this.camera.aspect < 0.8 ? 1.27 : 1
    this.camera.position.set(p.x, 8.6 * zoom, p.z + 7.8 * zoom)
    this.camera.lookAt(this.aim)
    this.camera.updateMatrixWorld()
    for (const cover of this.covers) {
      const dz = cover.position.z - p.z
      const ghost =
        Math.abs(cover.position.x - p.x) < 2.06 &&
        dz > 0 &&
        dz < (cover.position.x === 2.5 * size && cover.position.z === 2.5 * size ? 8 : 5.36)
      if (cover.material.transparent !== ghost) {
        cover.material.transparent = ghost
        cover.material.opacity = ghost ? 0.21 : 1
        cover.material.depthWrite = !ghost
        cover.material.needsUpdate = true
      }
    }
    for (const u of this.markers.values()) {
      if (!u.seen) continue
      const q = this.projected.copy(u.root.position)
      q.y += 2.21
      q.project(this.camera)
      u.label.hidden = q.z > 1 || q.z < -1 || Math.abs(q.x) > 1.1 || Math.abs(q.y) > 1.1
      u.label.style.left = (q.x + 1) * 50 + '%'
      u.label.style.top = 'max(var(--tag-floor), ' + (1 - q.y) * 50 + '%)'
    }
    this.target.visible = t < this.tapUntil
    this.renderer.render(this.scene, this.camera)
  }
  private resize = () => {
    const w = this.root.clientWidth,
      h = this.root.clientHeight
    this.renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        this.fps === 60 ? 2 : 1.45,
        Math.sqrt((this.fps === 30 ? 560000 : 1500000) / (w * h)),
      ),
    )
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  private input() {
    if (this.locked || document.hidden || document.querySelector('.social-panel')) return
    const down = (key: string) => Number(this.keys.has('Key' + key))
    const x = this.stickX + down('D') - down('A'),
      z = this.stickZ + down('S') - down('W')
    this.motion.drive(x, z, this.state.seeker === this.slot ? 1.58 : 1.28)
    if (x || z || this.directed) this.inputStream.set(x, z)
    this.directed = !!(x || z)
  }
  private stop = () => {
    this.keys.clear()
    this.stickX = this.stickZ = 0
    this.root.querySelector<HTMLElement>('#stick i')!.style.transform = ''
    this.motion.drive(0, 0, 0)
    if (this.directed) this.inputStream.set(0, 0)
    this.directed = false
  }
  private bind() {
    const opts = { signal: this.abort.signal }
    const stick = this.root.querySelector<HTMLElement>('#stick')!
    window.addEventListener('resize', this.resize, opts)
    window.addEventListener('blur', this.stop, opts)
    window.addEventListener('game-overlay', this.stop, opts)
    document.addEventListener('visibilitychange', this.stop, opts)
    window.addEventListener(
      'keydown',
      (e) => {
        if (
          e.ctrlKey ||
          e.metaKey ||
          e.altKey ||
          e.repeat ||
          this.locked ||
          document.querySelector('.social-panel') ||
          !['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)
        )
          return
        this.keys.add(e.code)
        this.input()
      },
      opts,
    )
    window.addEventListener(
      'keyup',
      (e) => {
        if (this.keys.delete(e.code)) this.input()
      },
      opts,
    )
    const drag = (e: PointerEvent) => {
      if (!stick.hasPointerCapture(e.pointerId)) return
      const rect = stick.getBoundingClientRect(),
        x = e.clientX - rect.left - rect.width / 2,
        z = e.clientY - rect.top - rect.height / 2
      const mag = Math.max(31, Math.hypot(x, z))
      this.stickX = x / mag
      this.stickZ = z / mag
      this.input()
      stick.querySelector('i')!.style.transform =
        'translate(' + this.stickX * 32 + 'px,' + this.stickZ * 32 + 'px)'
    }
    stick.addEventListener(
      'pointerdown',
      (e) => {
        stick.setPointerCapture(e.pointerId)
        drag(e)
      },
      opts,
    )
    stick.addEventListener('pointermove', drag, opts)
    stick.addEventListener('lostpointercapture', this.stop, opts)
    this.canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (
          this.locked ||
          e.button !== 0 ||
          document.querySelector('.social-panel') ||
          performance.now() - this.lastTap < 185
        )
          return
        this.lastTap = performance.now()
        const ray = new T.Raycaster()
        ray.setFromCamera(
          new T.Vector2(
            (e.clientX / this.canvas.clientWidth) * 2 - 1,
            1 - (2 * e.clientY) / this.canvas.clientHeight,
          ),
          this.camera,
        )
        const pt = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3())
        if (!pt) return
        let x = pt.x / size,
          z = pt.z / size
        if (island[Math.floor(z)]?.[Math.floor(x)] !== '.') {
          // 触摸房顶时就近走到周边的可行走格。
          const cells = []
          for (let i = -1; i <= 1; i++)
            for (let j = -1; j <= 1; j++) {
              const a = Math.floor(x) + i,
                b = Math.floor(z) + j
              if (island[b]?.[a] === '.')
                cells.push({ x: a + 0.5, z: b + 0.5, d: Math.hypot(a + 0.5 - x, b + 0.5 - z) })
            }
          if (!cells.length) return
          const best = cells.sort((a, b) => a.d - b.d)[0]
          x = best.x
          z = best.z
        }
        this.target.position.set(x * size, 0.067, z * size)
        this.tapUntil = performance.now() + 1350
        this.inputStream.dispose()
        this.directed = false
        this.motion.drive(0, 0, 0)
        this.send({ type: 'bayWalk', x, z, match: this.state.match! })
      },
      opts,
    )
  }
  dispose() {
    cancelAnimationFrame(this.raf)
    this.inputStream.dispose()
    this.abort.abort()
    for (const u of this.markers.values()) u.figure?.dispose()
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        for (const m of [o.material].flat()) m.dispose()
      }
    })
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
