import { clear, distance, type Pos } from '../../shared/src/lockdown.ts'

// 只预测本人的显示位置。发给服务器的仍是输入方向，抓捕、拾取等使用服务器实际坐标。
export class LocalMotion {
  private position?: Pos
  private target?: Pos
  private at = 0
  private received = 0
  private lastInput = -Infinity
  private velocity = { x: 0, z: 0 }
  reset() {
    this.position = this.target = undefined
    this.velocity = { x: 0, z: 0 }
    this.lastInput = -Infinity
  }
  sample(x: number, z: number, now: number) {
    if (!this.position || distance(this.position, { x, z }) > 0.85 || now - this.received > 650) {
      this.position = { x, z }
      this.at = now
      this.lastInput = -Infinity
    }
    this.target = { x, z }
    this.received = now
  }
  drive(x: number, z: number, speed: number) {
    const scale = speed / Math.max(1, Math.hypot(x, z))
    this.velocity = { x: x * scale, z: z * scale }
  }
  draw(t: number, grid: string[]) {
    const p = this.position,
      server = this.target
    if (!p || !server) return
    const dt = Math.min(0.05, Math.max(0, t - this.at) / 1000)
    this.at = t
    const v = this.velocity
    const active = !!(v.x || v.z) && t - this.received < 230
    if (active) {
      this.lastInput = t
      for (const key of ['x', 'z'] as const) {
        const next = { ...p, [key]: p[key] + dt * v[key] }
        if (distance(next, server) < 0.34 && clear(p, next, 0.13, grid)) p[key] = next[key]
      }
    }
    // 给松键前已在途的网络帧留出时间，随后平滑收敛；失联时不继续移动。
    const delta = distance(p, server)
    const gain = 1 - Math.exp(-dt * (active ? 4 : t - this.lastInput < 135 ? 0 : 17))
    if (delta > 0.0001 && gain > 0) {
      const f = delta < 0.001 ? 1 : gain
      const next = { x: p.x + (server.x - p.x) * f, z: p.z + (server.z - p.z) * f }
      if (clear(p, next, 0.122, grid)) Object.assign(p, next)
      else if (!active) Object.assign(p, server)
    }
    return p
  }
}

// 首次方向立即发送，连续输入合并到约 10 Hz，停止时不等下个同步包。
export class Drive {
  private x = 0
  private z = 0
  private last = -Infinity
  private timeout?: ReturnType<typeof setTimeout>
  private transmit: (x: number, z: number) => void
  constructor(send: (x: number, z: number) => void) {
    this.transmit = send
  }
  set(x: number, z: number) {
    const stopping = !x && !z && !!(this.x || this.z)
    this.x = x
    this.z = z
    if (stopping && this.timeout) this.dispose()
    if (!this.timeout) this.flush()
  }
  private flush = () => {
    this.timeout = undefined
    const wait = this.last + (this.x || this.z ? 94 : 48) - performance.now()
    if (wait > 1) {
      this.timeout = setTimeout(this.flush, wait)
      return
    }
    this.last = performance.now()
    this.transmit(this.x, this.z)
    if (this.x || this.z) this.timeout = setTimeout(this.flush, 100)
  }
  dispose() {
    clearTimeout(this.timeout)
    this.timeout = undefined
  }
}
