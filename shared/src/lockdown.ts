import type { Person } from './protocol.ts'
export type Pos = { x: number; z: number }
export type Explorer = Person & { online: boolean; late: boolean; hits: number; safe: boolean }
export type Expedition = {
  people: Explorer[]
  match: string | null
  started: number
  now: number
  fuses: number
  power: boolean
  result: string
  settling: boolean
}
export type Controls =
  | { type: 'walk'; match: string; x: number; z: number; heading: number }
  | { type: 'torch' | 'shoot'; match: string }
export type Cue = 'gun' | 'power' | 'fuse' | 'scare' | 'caught' | 'danger' | 'escape' | 'stun'
export type Video = { quality: 'low' | 'medium' | 'high'; volume: number; gentle: boolean }
export const defaultVideo: Video = { quality: 'medium', volume: 32, gentle: false }
export const tile = 3.6
// 25 × 19 格。贯通环廊、三条维修通道与独立机房。横坐标向东，纵坐标向南。
export const plan = [
  '#########################',
  '#.......#.......#.......#',
  '#.###.#.#.#####.#.#.###.#',
  '#...#.#...#...#...#.#...#',
  '###.#.#####.#.#####.#.###',
  '#...#.......#.......#...#',
  '#.#####.###.#.###.#####.#',
  '#.....#.#.......#.#.....#',
  '#.###.#.#.#####.#.#.###.#',
  '#...#.....#...#.....#...#',
  '###.#####.#.#.#.#####.###',
  '#.....#...#.#.#...#.....#',
  '#.###.#.###.#.###.#.###.#',
  '#...#.......#.......#...#',
  '#.#.#####.#.#.#.#####.#.#',
  '#.#.......#...#.......#.#',
  '#.#########...#########.#',
  '#.......................#',
  '#########################',
]
export const fuses = [
  { x: 1.5, z: 1.5 },
  { x: 23.5, z: 3.5 },
  { x: 3.5, z: 13.5 },
]
export const switchBox = { x: 12.5, z: 3.5 },
  gate = { x: 23.5, z: 17.5 },
  spawn = { x: 12.5, z: 16.5 }
export const distance = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.z - b.z)
export const floor = (x: number, z: number) => plan[Math.floor(z)]?.[Math.floor(x)] === '.'
export function clear(a: Pos, b: Pos, r = 0.13) {
  const steps = Math.ceil(distance(a, b) * 10)
  for (let i = 1; i <= steps; i++) {
    const x = a.x + ((b.x - a.x) * i) / steps,
      z = a.z + ((b.z - a.z) * i) / steps
    if (!floor(x - r, z - r) || !floor(x + r, z - r) || !floor(x - r, z + r) || !floor(x + r, z + r))
      return false
  }
  return true
}
export function path(a: Pos, b: Pos): Pos[] {
  if (!floor(b.x, b.z) || !floor(a.x, a.z)) return []
  const width = plan[0].length,
    cell = (p: Pos) => Math.floor(p.z) * width + Math.floor(p.x)
  const origin = cell(a),
    end = cell(b),
    seen = new Map([[origin, -1]]),
    q = [origin]
  for (let i = 0; i < q.length; i++) {
    const v = q[i]
    if (v === end) break
    for (const n of [v - 1, v + 1, v - width, v + width]) {
      if (seen.has(n) || !floor(n % width, Math.floor(n / width))) continue
      seen.set(n, v)
      q.push(n)
    }
  }
  if (!seen.has(end)) return []
  const points: Pos[] = []
  for (let at = end; at !== -1; at = seen.get(at)!)
    points.unshift({ x: (at % width) + 0.5, z: Math.floor(at / width) + 0.5 })
  if (clear(points.at(-1)!, b)) points.push({ x: b.x, z: b.z })
  while (points.length > 1 && clear(a, points[1])) points.shift()
  return points
}
export const nextGoal = (n: number, lit: boolean) =>
  lit ? gate : n === 7 ? switchBox : fuses.find((_, i) => !(n & (1 << i)))!
export function reward(seconds: number, success: boolean, late: boolean) {
  return Math.round(
    (success ? Math.max(2, 30 - Math.floor(Math.max(0, seconds - 900) / 60)) : 2) * (late ? 0.8 : 1),
  )
}
