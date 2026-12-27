import { cardRank, type Cards, type Move } from '../../../shared/src/protocol.ts'
import { requireRule, type Outcome } from './board.ts'
// 浏览器同机试玩与 Node 服务端共用发牌规则。
function randomInt(upper: number) {
  const value = new Uint32Array(1)
  const bound = Math.floor(2 ** 32 / upper) * upper
  do {
    crypto.getRandomValues(value)
  } while (value[0] >= bound)
  return value[0] % upper
}
type Combo = { name: string; power: number; size: number }
export function combo(cards: number[]): Combo | undefined {
  const n = cards.length,
    groups = Array<number>(15).fill(0)
  for (const id of cards) groups[cardRank(id)]++
  const used = groups.flatMap((v, i) => (v ? [i] : []))
  const make = (name: string, power = used.at(-1)!): Combo => ({ name, power, size: n })
  if (n === 2 && groups[13] && groups[14]) return make('火箭')
  if (used.length === 1) return make(['', '单张', '对子', '三张', '炸弹'][n])
  const triple = groups.indexOf(3),
    quad = groups.indexOf(4)
  if (triple >= 0 && n === 4) return make('三带一', triple)
  if (triple >= 0 && n === 5 && groups.includes(2)) return make('三带二', triple)
  if (quad >= 0 && n === 6) return make('四带二', quad)
  if (quad >= 0 && n === 8 && groups.filter((x) => x === 2).length === 2) return make('四带两对', quad)
  if (used.at(-1)! < 12 && used.at(-1)! - used[0] + 1 === used.length) {
    if (n >= 5 && used.length === n) return make('顺子')
    if (n >= 6 && used.every((x) => groups[x] === 2)) return make('连对')
    if (n >= 6 && used.every((x) => groups[x] === 3)) return make('飞机')
  }
  for (const wing of [1, 2]) {
    const count = n / (3 + wing)
    if (count < 2 || !Number.isInteger(count)) continue
    for (let high = 11; high >= count - 1; high--) {
      if (!groups.slice(high - count + 1, high + 1).every((x) => x === 3)) continue
      if (wing === 1 || groups.filter((x) => x === 2).length === count)
        return make(wing === 1 ? '飞机带单' : '飞机带对', high)
    }
  }
}
export function beats(a: Combo, b: Combo) {
  if (b.name === '火箭') return false
  if (a.name === '火箭' || (a.name === '炸弹' && b.name !== '炸弹')) return true
  return a.name === b.name && a.size === b.size && a.power > b.power
}
export class Landlord {
  hands: number[][] = []
  bottom: number[] = []
  leader = -1
  calls = 0
  passes = 0
  b: Omit<Cards, 'hand' | 'counts' | 'bottom'> = {
    kind: 'cards',
    turn: 0,
    step: 0,
    landlord: -1,
    bid: 0,
    table: [],
    lastBy: -1,
    message: '开始叫分',
  }
  constructor() {
    this.deal()
  }
  deal() {
    const d = Array.from({ length: 54 }, (_, i) => i)
    for (let i = 53; i > 0; i--) {
      const j = randomInt(i + 1)
      ;[d[i], d[j]] = [d[j], d[i]]
    }
    this.hands = [d.slice(0, 17), d.slice(17, 34), d.slice(34, 51)]
    this.bottom = d.slice(51)
    this.calls = 0
    this.leader = -1
    this.b.turn = randomInt(3)
  }
  view(seat: number): Cards {
    return {
      ...this.b,
      hand: [...(this.hands[seat] ?? [])].sort((a, b) => a - b),
      counts: this.hands.map((h) => h.length),
      bottom: this.b.landlord < 0 ? [] : this.bottom,
    }
  }
  play(m: Move): Outcome | undefined {
    const b = this.b,
      p = b.turn,
      next = (p + 1) % 3
    if (b.landlord < 0) {
      requireRule(
        'bid' in m && Number.isInteger(m.bid) && (m.bid === 0 || (m.bid > b.bid && m.bid <= 3)),
        '请选择更高的分数，或不叫',
      )
      b.step++
      this.calls++
      b.turn = next
      if (m.bid) {
        b.bid = m.bid
        this.leader = p
      }
      b.message = p + 1 + ' 号' + (m.bid ? '叫 ' + m.bid + ' 分' : '不叫')
      if (this.calls === 3 || m.bid === 3) {
        if (this.leader < 0) {
          this.deal()
          b.message = '无人叫分，重新发牌'
          return
        }
        b.landlord = b.turn = this.leader
        this.hands[this.leader].push(...this.bottom)
        b.message = this.leader + 1 + ' 号是地主，先出牌'
      }
      return
    }
    if ('pass' in m && m.pass === true) {
      requireRule(b.table.length, '本轮由你领出，不能过牌')
      b.message = p + 1 + ' 号不要'
      if (++this.passes === 2) {
        b.table = []
        b.message = '新一轮，请自由出牌'
        this.passes = 0
      }
    } else {
      requireRule(
        'cards' in m &&
          Array.isArray(m.cards) &&
          m.cards.length > 0 &&
          m.cards.length <= 20 &&
          new Set(m.cards).size === m.cards.length &&
          m.cards.every((id) => this.hands[p].includes(id)),
        '请选择手里的牌',
      )
      const shape = combo(m.cards)
      requireRule(shape, '这组牌不能一起出')
      requireRule(
        !b.table.length || beats(shape, combo(b.table)!),
        '需要相同牌型且点数更大，或使用炸弹、火箭',
      )
      this.hands[p] = this.hands[p].filter((id) => !m.cards.includes(id))
      b.table = m.cards.slice().sort((a, b) => a - b)
      b.lastBy = p
      this.passes = 0
      b.message = p + 1 + ' 号打出' + shape.name
    }
    b.step++
    b.turn = next
    if (!this.hands[p].length)
      return {
        winners: p === b.landlord ? [p] : [0, 1, 2].filter((i) => i !== b.landlord),
        reason: p === b.landlord ? '地主获胜' : '农民获胜',
      }
  }
}
