import type { Person } from './protocol.ts'
export type Pos = { x: number; z: number }
export type Explorer = Person & { online: boolean; late: boolean; hits: number; safe: boolean }
export type Expedition = {
  people: Explorer[]
  match: string | null
  started: number
  now: number
  seed: number
  opened: number
  fuses: number
  power: boolean
  result: string
  settling: boolean
}
export type Controls =
  | { type: 'walk'; match: string; x: number; z: number; heading: number }
  | { type: 'move'; match: string; x: number; z: number; heading: number }
  | { type: 'torch' | 'shoot' | 'interact'; match: string }
export type Cue = 'gun' | 'power' | 'fuse' | 'scare' | 'caught' | 'danger' | 'escape' | 'stun'
export type Video = { quality: 'low' | 'medium' | 'high'; volume: number; gentle: boolean }
export const defaultVideo: Video = { quality: 'medium', volume: 32, gentle: false }
export const tile = 3.6
// 25 × 19 格。西侧仓库、中央泵站、东侧机房，南侧安全区。横坐标向东，纵坐标向南。
export const plan = [
  '#########################',
  '#.......#.......#.......#',
  '#.....#.#.#####.#...#...#',
  '#..#..#...#...#.....#...#',
  '#..#....###.#.###.#.##..#',
  '#....#.........#..#.....#',
  '###.###.###.#..#..###.#.#',
  '#.....#...#.......#.....#',
  '#.###.#.#.###.#.#.#.###.#',
  '#...#...#.....#...#.....#',
  '#.#.###.##..#...#...#.#.#',
  '#.#.....#.....#.###.#.#.#',
  '#...#.#...###.#.....#...#',
  '#.....#.......#..#....#.#',
  '#.#...###.#.#.##.#.##...#',
  '#.#.......#...#.......#.#',
  '#.###.#####...###.#####.#',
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
export const floor = (x: number, z: number, grid = plan) => grid[Math.floor(z)]?.[Math.floor(x)] === '.'
export type Door = Pos & { alongX: boolean }
export type Layout = { grid: string[]; doors: Door[] }
export function layout(seed: number, opened = 0): Layout {
  const grid = plan.slice(),
    doors: Door[] = []
  function next() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const set = (x: number, z: number, c: string) => {
    grid[z] = grid[z].slice(0, x) + c + grid[z].slice(x + 1)
  }
  const protectedCells = [
    ...fuses,
    switchBox,
    gate,
    spawn,
    { x: 12.5, z: 7.5 },
    { x: 21.5, z: 9.5 },
    { x: 19.5, z: 1.5 },
    { x: 4.5, z: 5.5 },
    { x: 9.5, z: 13.5 },
  ]
  const options: Pos[] = []
  for (let z = 1; z < grid.length - 1; z++)
    for (let x = 1; x < grid[0].length - 1; x++) {
      const point = { x: x + 0.5, z: z + 0.5 }
      if (protectedCells.every((p) => distance(p, point) > 1.14) && !(x >= 11 && x <= 13 && z >= 14))
        options.push(point)
    }
  for (let i = options.length - 1; i > 0; i--) {
    const n = Math.floor(next() * (i + 1))
    ;[options[n], options[i]] = [options[i], options[n]]
  }
  // 只在两边本来连通的隔墙开捷径。两端不得堆货。
  for (const p of options) {
    const x = Math.floor(p.x),
      z = Math.floor(p.z)
    if (grid[z][x] !== '#' || doors.some((d) => distance(p, d) < 3)) continue
    const east = floor(x + 1, z) && floor(x - 1, z),
      north = floor(x, z - 1) && floor(x, z + 1)
    if (east === north) continue
    doors.push({ ...p, alongX: east })
    set(x, z, 'D')
    if (doors.length === 7) break
  }
  const width = grid[0].length
  let available = grid.join('').split('.').length - 1
  function connected() {
    const queue = [16 * width + 12],
      visited = new Set(queue)
    for (let i = 0; i < queue.length; i++) {
      const v = queue[i]
      for (const n of [v - 1, v + 1, v - width, v + width]) {
        if (visited.has(n) || !floor(n % width, Math.floor(n / width), grid)) continue
        visited.add(n)
        queue.push(n)
      }
    }
    return visited.size === available - 1
  }
  let count = 0
  for (const p of options) {
    const x = Math.floor(p.x),
      z = Math.floor(p.z)
    if (!floor(x, z, grid) || doors.some((d) => distance(p, d) < 1.5)) continue
    set(x, z, 'X')
    if (!connected()) set(x, z, '.')
    else {
      available--
      if (++count >= 15) break
    }
  }
  doors.forEach((d, i) => {
    if (opened & (1 << i)) set(Math.floor(d.x), Math.floor(d.z), '.')
  })
  return { grid, doors }
}
export function nearbyDoor(p: Pos, layout: Layout) {
  return layout.doors.findIndex((d) => {
    const dx = Math.abs(p.x - d.x),
      dz = Math.abs(p.z - d.z)
    return !floor(d.x, d.z, layout.grid) && (d.alongX ? dx < 1.28 && dz < 0.52 : dz < 1.28 && dx < 0.52)
  })
}
export function clear(a: Pos, b: Pos, r = 0.13, grid = plan) {
  const steps = Math.ceil(distance(a, b) * 10)
  for (let i = 1; i <= steps; i++) {
    const x = a.x + ((b.x - a.x) * i) / steps,
      z = a.z + ((b.z - a.z) * i) / steps
    if (
      !floor(x - r, z - r, grid) ||
      !floor(x + r, z - r, grid) ||
      !floor(x - r, z + r, grid) ||
      !floor(x + r, z + r, grid)
    )
      return false
  }
  return true
}
export function path(a: Pos, b: Pos, grid = plan): Pos[] {
  if (!floor(b.x, b.z, grid) || !floor(a.x, a.z, grid)) return []
  const width = grid[0].length,
    cell = (p: Pos) => Math.floor(p.z) * width + Math.floor(p.x)
  const origin = cell(a),
    end = cell(b),
    seen = new Map([[origin, -1]]),
    q = [origin]
  for (let i = 0; i < q.length; i++) {
    const v = q[i]
    if (v === end) break
    for (const n of [v - 1, v + 1, v - width, v + width]) {
      if (seen.has(n) || !floor(n % width, Math.floor(n / width), grid)) continue
      seen.set(n, v)
      q.push(n)
    }
  }
  if (!seen.has(end)) return []
  const points: Pos[] = []
  for (let at = end; at !== -1; at = seen.get(at)!)
    points.unshift({ x: (at % width) + 0.5, z: Math.floor(at / width) + 0.5 })
  if (clear(points.at(-1)!, b, 0.13, grid)) points.push({ x: b.x, z: b.z })
  while (points.length > 1 && clear(a, points[1], 0.13, grid)) points.shift()
  return points
}
export const nextGoal = (n: number, lit: boolean) =>
  lit ? gate : n === 7 ? switchBox : fuses.find((_, i) => !(n & (1 << i)))!
export function reward(seconds: number, success: boolean, late: boolean) {
  return Math.round(
    (success ? Math.max(2, 30 - Math.floor(Math.max(0, seconds - 900) / 60)) : 2) * (late ? 0.8 : 1),
  )
}
