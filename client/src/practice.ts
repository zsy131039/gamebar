import { Five, type Outcome } from '../../server/src/games/board.ts'
import { Landlord } from '../../server/src/games/cards.ts'
import { Go } from '../../server/src/games/go.ts'
import { Chess } from '../../server/src/games/chess.ts'
import { games, type Game, type Move } from '../../shared/src/protocol.ts'
import { boardView, button, cardsView, esc, rules } from './views.ts'
import { brand, icon, scene } from './art.ts'

function header(action: string, text: string) {
  return `<header><div class="wrap">${brand}${button(action, text, 'quiet')}</div></header>`
}
export function practiceHome(connected = false) {
  return (
    header(connected ? 'backLogin' : 'help', connected ? '返回联机登录' : icon('CircleHelp') + ' 游玩说明') +
    `<main class="welcome wrap">
 <section class="poster"><h1>坐一起，玩一局<span>！</span></h1><p>五子棋 · 围棋 · 象棋 · 斗地主</p>${scene()}</section>
 <section class="paper" id="practice"><h2>同机试玩</h2><p>和身边的朋友轮流操作，或独自挑战围棋 AI。</p>
 ${(Object.keys(games) as Game[]).map((game) => button('local', '<b>' + games[game] + '</b><span>' + (game === 'cards' ? '三人轮流看牌' : '双人对战') + '</span>' + icon('ChevronRight'), 'game', game)).join('')}
 ${button('local', icon('Bot') + ' 围棋 · 挑战 AI', 'primary big', 'go,ai')}
 <small>试玩不计分，刷新后清空。${connected ? '' : '联机服务正在配置中。'}</small></section></main>`
  )
}
const modes = { five: Five, go: Go, chess: Chess, cards: Landlord }
export class Practice {
  game: Game
  ai: boolean
  app: HTMLElement
  notice: (s: string) => void
  engine: Five | Go | Chess | Landlord
  selected = new Set<number>()
  from = -1
  hidden = true
  result = ''
  busy = false
  constructor(game: Game, ai: boolean, app: HTMLElement, notice: (s: string) => void) {
    this.game = game
    this.ai = ai
    this.app = app
    this.notice = notice
    this.engine = new modes[game]()
  }
  draw() {
    const b = this.engine.view(this.engine.b.turn)
    const side = this.game === 'chess' ? ['红方', '黑方'] : ['黑方', this.ai ? '白方 AI' : '白方']
    const who = b.kind === 'cards' ? b.turn + 1 + ' 号' : side[b.turn]
    const turn = this.result || (this.busy ? 'AI 正在思考…' : '轮到' + who)
    const play =
      b.kind === 'board'
        ? boardView(b, this.from)
        : this.result
          ? '<p>本局已结束</p>'
          : this.hidden
            ? `<section class="waiting">${scene()}<h3>请把屏幕交给 ${who}</h3>${button('reveal', '查看我的手牌', 'primary big')}</section>`
            : cardsView(b, true, this.selected)
    this.app.innerHTML =
      header('practiceExit', icon('ArrowLeft') + ' 返回选桌') +
      `<main class="wrap home"><div class="heading"><h2>${games[this.game]} ${this.ai ? '· AI' : ''}</h2><span>同机试玩</span></div>
    <section class="play"><div class="surface"><div class="turn mine"><strong>${esc(turn)}</strong> ${this.result ? '' : esc(b.message)}</div>
     ${play}
     ${this.game === 'go' && !this.result ? button('pass', '停一手', 'soft', '', this.busy) : ''}</div>
    <aside class="paper"><h3>玩法说明</h3><p>${rules[this.game]}</p>
    ${b.kind === 'cards' ? b.counts.map((n, i) => '<div class="line">' + (i + 1) + ' 号 ' + (b.landlord < 0 ? '' : b.landlord === i ? '地主' : '农民') + '<b>' + n + ' 张</b></div>').join('') : ''}
    ${button('restart', this.result ? '再来一局' : '重新开始', this.result ? 'primary wide' : 'soft wide')}
    <small>仅此设备可见，不计入联机战绩。</small></aside></section></main>`
  }
  finish(out?: Outcome) {
    if (out)
      this.result =
        out.reason +
        (out.winners.length && this.game !== 'cards'
          ? ' · ' +
            (this.game === 'chess' ? ['红方', '黑方'] : ['黑方', this.ai ? '白方 AI' : '白方'])[
              out.winners[0]
            ] +
            '获胜'
          : '')
  }
  async act(action: string, n: number) {
    if (this.busy) return
    if (action === 'restart') {
      if (!this.result && this.engine.b.step && !confirm('确定重新开始本局吗？')) return
      this.engine = new modes[this.game]()
      this.selected.clear()
      this.from = -1
      this.hidden = true
      this.result = ''
      this.draw()
      return
    }
    if (this.result) return
    const b = this.engine.b
    let move: Move
    if (action === 'reveal') {
      this.hidden = false
      this.draw()
      return
    }
    if (action === 'card') {
      if (this.selected.has(n)) this.selected.delete(n)
      else this.selected.add(n)
      this.draw()
      return
    }
    if (action === 'pass') move = { pass: true }
    else if (action === 'bid') move = { bid: n }
    else if (action === 'playCards') move = { cards: [...this.selected] }
    else if (action === 'point' && b.kind === 'board') {
      if (this.game === 'chess') {
        if (b.cells[n] * (b.turn ? -1 : 1) > 0) {
          this.from = this.from === n ? -1 : n
          this.draw()
          return
        }
        if (this.from < 0) return this.notice('请先选自己的棋子')
        move = { from: this.from, to: n }
      } else move = { at: n }
    } else return
    try {
      this.finish(this.engine.play(move))
      this.hidden = true
      this.from = -1
      this.selected.clear()
      if (!this.result && this.engine instanceof Go && this.ai) {
        this.busy = true
        this.draw()
        const current = this.app.firstElementChild
        await new Promise((resolve) => setTimeout(resolve, 320))
        if (this.app.firstElementChild !== current) return
        this.finish(this.engine.play(await this.engine.ai()))
        this.busy = false
      }
      this.draw()
    } catch (err) {
      this.busy = false
      this.notice((err as Error).message)
    }
  }
}
