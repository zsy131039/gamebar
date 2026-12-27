import type { Move } from '../../../shared/src/protocol.ts'
import { board, place, point, requireRule, type Outcome } from './board.ts'
function near(n: number) {
  return [n - 9, n + 9, n % 9 ? n - 1 : -1, n % 9 < 8 ? n + 1 : -1].filter((i) => i >= 0 && i < 81)
}
function group(c: number[], i: number) {
  const stones = new Set([i]),
    edge = new Set<number>()
  for (const k of stones)
    for (const n of near(k)) {
      if (c[n] === c[i]) stones.add(n)
      else edge.add(n)
    }
  return { stones, edge, alive: [...edge].some((k) => !c[k]) }
}
export function area(c: number[]) {
  const score = [0, 3.5],
    done = new Set<number>()
  for (let i = 0; i < 81; i++) {
    if (c[i]) score[c[i] - 1]++
    else if (!done.has(i)) {
      const { stones, edge } = group(c, i)
      const colors = new Set([...edge].map((n) => c[n]))
      if (colors.size === 1) score[[...colors][0] - 1] += stones.size
      stones.forEach((k) => done.add(k))
    }
  }
  return score
}
export class Go {
  b = board(9)
  seen = new Set([this.b.cells.join('')])
  passes = 0
  moves: number[] = []
  source = '内置轻量 AI'
  view(_seat: number) {
    return this.b
  }
  trial(n: number) {
    const color = this.b.turn + 1,
      c = this.b.cells.slice()
    requireRule(Number.isInteger(n) && c[n] === 0, '请选择空位')
    c[n] = color
    for (const k of near(n))
      if (c[k] === 3 - color) {
        const g = group(c, k)
        if (!g.alive) g.stones.forEach((i) => (c[i] = 0))
      }
    requireRule(group(c, n).alive, '禁入点，落子后没有气')
    requireRule(!this.seen.has(c.join('')), '不能重复之前的局面，请先在别处落子')
    return c
  }
  play(move: Move): Outcome | undefined {
    const b = this.b
    if ('pass' in move && move.pass === true) {
      this.passes++
      this.moves.push(-1)
      b.message = (b.turn ? '白方' : '黑方') + '停一手'
      place(b, -1)
      if (this.passes === 2) {
        const [a, w] = area(b.cells)
        return { winners: [a > w ? 0 : 1], reason: '数子结束，黑 ' + a + '，白 ' + w + '（含贴目）' }
      }
      return
    }
    const n = point(b, move),
      c = this.trial(n)
    this.seen.add(c.join(''))
    this.moves.push(n)
    const captured = c.filter((x) => !x).length - b.cells.filter((x) => !x).length + 1
    this.passes = 0
    b.cells = c
    b.message = captured ? '提走 ' + captured + ' 子' : ''
    place(b, n)
  }
  async ai(url?: string, key?: string): Promise<Move> {
    if (url) {
      try {
        const r = await fetch(url, {
          method: 'POST',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
          signal: AbortSignal.timeout(3500),
          body: JSON.stringify({
            size: 9,
            komi: 3.5,
            rules: 'chinese',
            moves: this.moves,
            board: this.b.cells,
            player: this.b.turn + 1,
          }),
        })
        if (!r.ok) throw Error()
        const answer = (await r.json()) as { at: number }
        if (answer.at !== -1) this.trial(answer.at)
        this.source = '外部 AI 引擎'
        return answer.at === -1 ? { pass: true } : { at: answer.at }
      } catch {
        this.source = '外部引擎不可用，已切换内置 AI'
      }
    }
    const cells = this.b.cells
    // 对手停手后，若按当前局面数子已经领先，可直接应停。避免反复填自己的空。
    if (this.passes) {
      const [black, white] = area(cells)
      if (white > black) return { pass: true }
    }
    let best = -Infinity,
      choice = -1
    for (let i = 0; i < 81; i++) {
      if (cells[i] || near(i).every((j) => cells[j] === 2)) continue
      try {
        const c = this.trial(i),
          g = group(c, i),
          libs = [...g.edge].filter((k) => !c[k]).length
        const captures = c.filter((s, n) => !s && cells[n] === 1).length
        const opponents = near(i).filter((n) => cells[n] === 1).length
        const value = 10 * captures + (libs === 1 ? -6 : Math.min(libs, 4)) + opponents * 1.5 + Math.random()
        if (value > best) {
          best = value
          choice = i
        }
      } catch {
        /* 禁入点和重复局面 */
      }
    }
    if (choice < 0 || (this.passes && (best < 5 || this.b.step > 100)) || this.b.step > 155)
      return { pass: true }
    return { at: choice }
  }
}
