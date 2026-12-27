import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Five } from '../server/src/games/board.ts'
import { Go, area } from '../server/src/games/go.ts'
import { Chess, checked, legal } from '../server/src/games/chess.ts'
import { combo, beats, Landlord } from '../server/src/games/cards.ts'
import { checkReputation } from '../shared/src/protocol.ts'
test('五子棋四方向和边界', () => {
  for (const stride of [1, 15, 16, 14]) {
    const g = new Five()
    for (let i = 0; i < 4; i++) {
      g.play({ at: 6 + i * stride })
      g.play({ at: 150 + i })
    }
    assert.deepEqual(g.play({ at: 6 + 4 * stride })?.winners, [0])
  }
  const g = new Five()
  g.b.cells.splice(12, 4, 1, 1, 1, 1)
  assert.equal(g.play({ at: 16 }), undefined)
  assert.throws(() => g.play({ at: 16 }))
})
test('围棋提子、禁入、重复、贴目和连续停一手', async () => {
  const g = new Go()
  g.play({ at: 1 })
  g.play({ at: 0 })
  g.play({ at: 9 })
  assert.equal(g.b.cells[0], 0)
  assert.throws(() => g.play({ at: 0 }), /禁入/)
  const c = g.trial(80)
  g.seen.add(c.join(''))
  assert.throws(() => g.play({ at: 80 }), /重复/)
  assert.deepEqual(area(g.b.cells), [81, 3.5])
  g.play({ pass: true })
  assert.deepEqual(g.play({ pass: true })?.winners, [0])
  const h = new Go()
  h.play({ at: 40 })
  h.play(await h.ai())
  assert.equal(h.b.step, 2)
})
test('象棋马腿、蹩象眼、炮架、兵过河、照面、将军', () => {
  const g = new Chess(),
    c = g.b.cells
  assert(legal(c, 1, 82, 63))
  c[73] = 7
  assert(!legal(c, 1, 82, 63))
  assert(!legal(c, 1, 83, 63))
  c[73] = 0
  assert(legal(c, 1, 83, 63))
  assert(legal(c, 1, 64, 1))
  assert(!legal(c, 1, 64, 19))
  assert(!legal(c, 1, 54, 55))
  c.fill(0)
  c[4] = -1
  c[85] = 1
  c[40] = 5
  assert(checked(c, -1))
  assert(!legal(c, 1, 40, 41))
  c[39] = 7
  assert(legal(c, 1, 39, 38))
})
test('斗地主牌型、比较与保密，叫分后出完获胜', () => {
  const parse = (text: string) => {
    const n = Array(15).fill(0)
    return combo(
      [...text].map((ch) => {
        const i = '3456789TJQKA2xy'.indexOf(ch)
        return i > 12 ? i + 39 : i * 4 + n[i]++
      }),
    )
  }
  for (const [text, name] of Object.entries({
    '33': '对子',
    '3334': '三带一',
    '33344': '三带二',
    '333344': '四带二',
    '33334455': '四带两对',
    '334455': '连对',
    '333444': '飞机',
    '33344456': '飞机带单',
    '3334445566': '飞机带对',
    TJQKA: '顺子',
    xy: '火箭',
  }))
    assert.equal(parse(text)?.name, name)
  assert.equal(parse('JQKA2'), undefined)
  assert(beats(parse('xy')!, parse('2222')!))
  assert(!beats(parse('444')!, parse('33')!))
  const g = new Landlord()
  assert.deepEqual(g.view(-1).hand, [])
  assert.equal(g.view(0).bottom.length, 0)
  assert.equal(new Set([...g.hands.flat(), ...g.bottom]).size, 54)
  g.play({ bid: 3 })
  const l = g.b.turn
  assert.equal(g.view(l).hand.length, 20)
  assert.equal(g.view(-1).bottom.length, 3)
  assert.throws(() => g.play({ cards: [g.hands[(l + 1) % 3][0]] }))
  g.play({ cards: [g.hands[l][0]] })
  g.play({ pass: true })
  g.play({ pass: true })
  assert.equal(g.b.turn, l)
  g.hands[l] = [0]
  assert.deepEqual(g.play({ cards: [0] })?.winners, [l])
})
test('信誉准入边界，桌游不限制', () => {
  assert.throws(() => checkReputation('battle', 59))
  checkReputation('battle', 60)
  assert.throws(() => checkReputation('hide', 29))
  checkReputation('hide', 30)
  checkReputation('five', 0)
})
