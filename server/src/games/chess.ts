import type { Move } from '../../../shared/src/protocol.ts'
import { board, place, requireRule, type Outcome } from './board.ts'
// 正数为红方。1 帅，2 仕，3 相，4 马，5 车，6 炮，7 兵。
function attacks(c: number[], f: number, t: number) {
  const p = c[f],
    v = Math.sign(p)
  if (!p || c[t] === undefined || c[t] * v > 0 || f === t) return false
  const x = f % 9,
    y = Math.floor(f / 9),
    u = t % 9,
    z = Math.floor(t / 9)
  const a = Math.abs(x - u),
    b = Math.abs(y - z)
  const palace = u >= 3 && u <= 5 && (v > 0 ? z >= 7 : z <= 2)
  switch (Math.abs(p)) {
    case 1:
      if (a === 0 && Math.abs(c[t]) === 1) break
      return palace && a + b === 1
    case 2:
      return palace && a === 1 && b === 1
    case 3:
      return a === 2 && b === 2 && (v > 0 ? z >= 5 : z <= 4) && !c[(f + t) / 2]
    case 4:
      return a * b === 2 && !c[f + (a === 2 ? Math.sign(u - x) : 9 * Math.sign(z - y))]
    case 7:
      return (a === 0 && y - z === v) || (b === 0 && a === 1 && (v > 0 ? y < 5 : y >= 5))
  }
  if (a && b) return false
  let obstacles = 0
  const step = Math.sign(t - f) * (a ? 1 : 9)
  for (let k = f + step; k !== t; k += step) if (c[k]) obstacles++
  return obstacles === (Math.abs(p) === 6 && c[t] ? 1 : 0)
}
export function checked(c: number[], v: number) {
  const king = c.indexOf(v)
  return king === -1 || c.some((p, i) => p * v < 0 && attacks(c, i, king))
}
export function legal(c: number[], v: number, from: number, to: number) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || !(c[from] * v > 0) || !attacks(c, from, to))
    return false
  const next = c.slice()
  next[to] = c[from]
  next[from] = 0
  return !checked(next, v)
}
export class Chess {
  b = board(9, 10)
  history: { key: string; check: boolean; actor: number }[] = []
  constructor() {
    const c = this.b.cells
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8]) c[i] = -[5, 4, 3, 2, 1, 2, 3, 4, 5][i]
    c[19] = c[25] = -6
    for (let i = 27; i <= 35; i += 2) c[i] = -7
    for (let i = 0; i < 45; i++) if (c[i]) c[89 - i] = -c[i]
    this.history.push({ key: '0/' + c.join(','), check: false, actor: -1 })
  }
  view(_seat: number) {
    return this.b
  }
  play(m: Move): Outcome | undefined {
    const b = this.b,
      c = b.cells,
      v = b.turn ? -1 : 1,
      actor = b.turn
    requireRule('from' in m && legal(c, v, m.from, m.to), '这步不能走，请检查走法、将军和将帅照面')
    c[m.to] = c[m.from]
    c[m.from] = 0
    place(b, m.to)
    const check = checked(c, -v)
    b.message = check ? '将军，请先应将' : ''
    if (!c.some((p, i) => p * v < 0 && c.some((_, j) => legal(c, -v, i, j))))
      return { winners: [actor], reason: check ? '将死' : '困毙' }
    const key = b.turn + '/' + c.join(',')
    this.history.push({ key, check, actor })
    const repeats = this.history.flatMap((h, i) => (h.key === key ? [i] : []))
    if (repeats.length >= 3) {
      const cycle = this.history.slice(repeats.at(-3)! + 1)
      const perpetual = [0, 1].filter((s) => cycle.filter((h) => h.actor === s).every((h) => h.check))
      if (perpetual.length === 1) return { winners: [1 - perpetual[0]], reason: '单方长将判负' }
      return { winners: [], reason: '三次重复局面，和棋' }
    }
  }
}
