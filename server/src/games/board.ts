import type { Board, Move } from '../../../shared/src/protocol.ts'
export type Outcome = { winners: number[]; reason: string }
export function requireRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message)
}
export function board(size: number, height = size): Board {
  return {
    kind: 'board',
    cells: Array<number>(size * height).fill(0),
    size,
    turn: 0,
    step: 0,
    last: -1,
    message: '',
  }
}
export function point(b: Board, m: Move) {
  requireRule('at' in m && Number.isInteger(m.at) && b.cells[m.at] === 0, '请点空的交叉点')
  return m.at
}
export function place(b: Board, n: number) {
  b.last = n
  b.turn = 1 - b.turn
  b.step++
}
export class Five {
  b = board(15)
  view(_seat: number) {
    return this.b
  }
  play(move: Move): Outcome | undefined {
    const b = this.b,
      i = point(b, move),
      p = b.turn,
      c = p + 1
    b.cells[i] = c
    place(b, i)
    for (const [dx, dy] of [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ]) {
      let n = 1
      for (const dir of [-1, 1]) {
        let x = i % 15,
          y = Math.floor(i / 15)
        while (true) {
          x += dx * dir
          y += dy * dir
          if (x < 0 || x >= 15 || b.cells[y * 15 + x] !== c) break
          n++
        }
      }
      if (n >= 5) return { winners: [p], reason: '五子连珠' }
    }
    if (!b.cells.includes(0)) return { winners: [], reason: '棋盘已满，平局' }
  }
}
