import type { Cue } from '../../shared/src/lockdown.ts'
// 复用点击反馈的 Web Audio 上下文。风管底噪、脚步、机械冲击和设备提示均随游戏事件触发。
export class Effects {
  ctx?: AudioContext
  out?: GainNode
  noise?: AudioBuffer
  fan?: AudioBufferSourceNode
  volume = 0
  gentle = false
  constructor(context?: AudioContext) {
    this.ctx = context
    if (context) this.unlock()
  }
  unlock() {
    if (!window.AudioContext) return
    const c = (this.ctx ??= new AudioContext())
    void c.resume().catch(() => {})
    if (this.out) return
    const limit = c.createDynamicsCompressor()
    limit.threshold.value = -20
    limit.ratio.value = 8
    limit.connect(c.destination)
    this.out = c.createGain()
    this.out.gain.value = this.volume
    this.out.connect(limit)
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const wave = this.noise.getChannelData(0)
    for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1
    const wind = c.createBiquadFilter()
    wind.type = 'lowpass'
    wind.frequency.value = 145
    this.fan = c.createBufferSource()
    this.fan.buffer = this.noise
    this.fan.loop = true
    this.fan.connect(wind).connect(this.out)
    this.fan.start()
  }
  set(level: number, gentle: boolean) {
    this.volume = level * 0.004
    this.gentle = gentle
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02)
  }
  hit(start: number, end: number, time: number, level: number, noisy = false, delay = 0) {
    const c = this.ctx
    if (!this.out || !c || !this.volume) return
    const t = c.currentTime + delay,
      gain = c.createGain()
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(level, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + time)
    gain.connect(this.out)
    const source = noisy ? c.createBufferSource() : c.createOscillator()
    let pitch: AudioParam
    if (source instanceof AudioBufferSourceNode) {
      source.buffer = this.noise!
      const f = c.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = 2
      pitch = f.frequency
      source.connect(f).connect(gain)
    } else {
      source.type = 'triangle'
      pitch = source.frequency
      source.connect(gain)
    }
    pitch.setValueAtTime(start, t)
    pitch.exponentialRampToValueAtTime(end, t + time)
    source.start(t)
    source.stop(t + time + 0.01)
  }
  play(cue: Cue | 'step' | 'pipe' | 'light') {
    if (cue === 'step') {
      this.hit(320, 77, 0.22, 0.82, true)
      this.hit(105, 52, 0.17, 0.09)
    } else if (cue === 'pipe') {
      this.hit(960, 360, 1.4, 0.43, true)
      this.hit(340, 280, 1.1, 0.058, false, 0.18)
    } else if (cue === 'gun') {
      this.hit(365, 37, 0.51, 0.64)
      this.hit(1500, 65, 0.61, 1.1, true)
    } else if (cue === 'danger') {
      for (let i = 0; i < 6; i++) this.hit(102, 42, 0.35, 0.52, false, i * 0.41)
    } else if (cue === 'scare' || cue === 'caught') {
      const scale = this.gentle ? 0.15 : 1
      this.hit(190, 28, 0.97, 0.83 * scale)
      this.hit(2780, 113, 1.35, 1.5 * scale, true)
      this.hit(940, 230, 0.65, 0.24 * scale, true, 0.15)
    } else if (cue === 'light') this.hit(1150, 160, 0.16, 0.83, true)
    else {
      this.hit(210, 620, 0.5, 0.34)
      this.hit(740, 740, 0.2, 0.11, false, 0.1)
    }
  }
  dispose() {
    this.fan?.stop()
    this.out?.disconnect()
  }
}
