import { avatar, icon } from './art.ts'
import { button, esc } from './views.ts'
import { human, tryOn, wardrobeURL, type Item } from './outfit.ts'
import type { Account } from '../../shared/src/protocol.ts'
import type { Studio } from './studio.ts'
import './shop.css'

const tabs: Record<string, string[]> = {
  角色: ['model'],
  套装: ['suit'],
  上衣: ['top'],
  裤装: ['pants'],
  鞋履: ['shoes'],
  配饰: ['hat', 'audio', 'scarf'],
  五官: ['eyes', 'mouth'],
  配色: ['skin'],
  我的: [],
}
const clothing = (s: Item) => s.kind !== 'model' && s.kind !== 'skin'
export function thumbnail(s: Item, model: string, me: Account) {
  if (s.kind === 'skin')
    return (
      '<span class="dye" style="background:' +
      esc(s.value) +
      '">' +
      avatar({ ...me.look, color: s.value }) +
      '</span>'
    )
  if (s.kind === 'model' && !human(s.value)) return avatar({ ...me.look, model: s.value })
  const path = s.kind === 'model' ? s.value + '/00' : model + '/' + s.value
  return '<img alt="" loading="lazy" src="' + wardrobeURL + esc(path) + '.webp">'
}
export class Shop {
  private tab = '角色'
  private selected = ''
  private removed = false
  private character = ''
  private closeUp = false
  private rev = 0
  private studio?: Studio
  private me: Account
  private root = document.createElement('section')
  private canvas = document.createElement('canvas')
  private stage = document.createElement('div')
  private info = document.createElement('div')
  private tools = document.createElement('div')
  private grid = document.createElement('div')
  private fallback = document.createElement('div')
  constructor(me: Account) {
    this.me = me
    this.character = human(me.look.model) ? me.look.model : 'F38'
    this.selected = this.character
    this.root.className = 'boutique'
    this.root.innerHTML =
      '<section class="fitting paper"></section><section class="shelves"><div class="sections"></div></section>'
    this.stage.className = 'runway'
    this.info.className = 'price-tag'
    this.tools.className = 'fitting-tools'
    this.grid.className = 'collection'
    this.fallback.className = 'flat-look'
    this.canvas.tabIndex = 0
    this.canvas.setAttribute('aria-label', '拖动或按左右方向键旋转人物')
    this.stage.append(this.canvas, this.fallback, this.tools)
    this.root.querySelector('.fitting')!.append(this.stage, this.info)
    this.root.querySelector('.shelves')!.append(this.grid)
    this.root.addEventListener('click', (e) => {
      const el = (e.target as Element).closest<HTMLButtonElement>('button')
      if (!el) return
      const v = el.dataset.value!
      switch (el.dataset.action) {
        case 'category':
          this.tab = v
          this.selected = ''
          break
        case 'inspect':
          this.selected = v
          break
        case 'fitModel':
          this.character = v
          if (this.item()?.kind === 'model') this.selected = v
          break
        case 'walkPreview':
          if (this.studio) {
            this.studio.walking = !this.studio.walking
            this.controls(this.item()!)
          }
          return
        case 'portrait':
          this.closeUp = !this.closeUp
          if (this.studio) {
            this.studio.face = this.closeUp
            this.studio.render()
          }
          this.controls(this.item()!)
          return
        default:
          return
      }
      this.removed = false
      const item = this.item()
      if (!item) return
      if (item.kind === 'model' && human(item.value)) this.character = item.value
      this.closeUp = ['eyes', 'mouth', 'audio', 'hat'].includes(item.kind)
      if (this.studio) this.studio.yaw = item.kind === 'audio' ? -0.85 : 0.16
      this.paint()
    })
  }
  mount(parent: HTMLElement, me: Account) {
    const before = this.item()
    const after = me.shop.find((x) => x.id === this.selected)
    if (before && clothing(before) && before.equipped && !after?.equipped) this.removed = true
    if (after?.equipped) this.removed = false
    this.me = me
    parent.append(this.root)
    this.paint()
  }
  private items() {
    return this.me.shop
      .filter((s) => (this.tab === '我的' ? s.owned : tabs[this.tab].includes(s.kind)))
      .sort(
        (a, b) =>
          Number(human(b.value)) - Number(human(a.value)) || a.price - b.price || a.id.localeCompare(b.id),
      )
  }
  private item() {
    const items = this.items()
    return items.find((s) => s.id === this.selected) ?? items[0]
  }
  private controls(s: Item) {
    const enabled = clothing(s) || human(s.value)
    this.tools.innerHTML = enabled
      ? '<div>' +
        this.me.shop
          .filter((x) => human(x.value))
          .map((x) => button('fitModel', esc(x.name), this.character === x.value ? 'picked' : '', x.value))
          .join('') +
        '</div>' +
        button(
          'portrait',
          icon(this.closeUp ? 'UserRound' : 'Search') + (this.closeUp ? '全身' : '近看'),
          '',
        ) +
        button('walkPreview', this.studio?.walking ? '站立' : '试走', 'walk-preview')
      : ''
  }
  private paint() {
    const me = this.me,
      s = this.item()
    if (!s) return
    this.selected = s.id
    const look = this.removed ? me.look : tryOn(me.look, s, this.character)
    const character = me.shop.find((x) => x.value === this.character)
    const mismatch = clothing(s) && me.look.model !== this.character
    const takeOff = clothing(s) && s.value !== '33' && s.equipped
    const cta = !s.owned
      ? button('buy', icon('Coins') + s.price + ' 积分购买', 'primary', s.id)
      : mismatch && character
        ? button('equip', '换上' + esc(character.name), 'primary', character.id)
        : takeOff
          ? button('equip', '脱下', 'soft', s.id)
          : s.equipped
            ? button('', icon('Check') + ' 已装备', 'soft', '', true)
            : button('equip', s.kind === 'model' ? '使用角色' : '装备', 'primary', s.id)
    const note = this.removed
      ? '已脱下 · 点选单品可再次试穿'
      : s.kind === 'model'
        ? human(s.value)
          ? '含基础穿搭 · 两款人物服饰通用'
          : '动物角色保留已购服装'
        : s.kind === 'skin'
          ? '头像底色与动物角色配色'
          : mismatch && s.owned
            ? '先使用这款人物，再装备单品'
            : s.kind === 'suit'
              ? '穿上后替换上衣和裤装'
              : ['top', 'pants'].includes(s.kind) && me.look.wear?.suit
                ? '穿上后会脱下套装'
                : s.kind === 'hat' || ['25', '27'].includes(s.value)
                  ? '头饰与头戴耳机互斥'
                  : '两款人物通用 · 购买后永久拥有'
    this.info.innerHTML = '<div><h3>' + esc(s.name) + '</h3><small>' + note + '</small></div>' + cta
    this.controls(s)
    const bar = this.root.querySelector<HTMLElement>('.sections')!
    bar.innerHTML = Object.keys(tabs)
      .map((t) => button('category', t, t === this.tab ? 'picked' : '', t))
      .join('')
    const active = bar.querySelector<HTMLElement>('.picked')!
    if (
      active.offsetLeft < bar.scrollLeft ||
      active.offsetLeft + active.offsetWidth > bar.scrollLeft + bar.clientWidth
    )
      bar.scrollLeft = active.offsetLeft - 10
    this.grid.innerHTML = this.items()
      .map((x) => {
        const wearing = x.equipped && (!clothing(x) || human(me.look.model))
        const cost = x.price === 0 ? '免费' : x.owned ? '已拥有' : icon('Coins') + ' ' + x.price
        return button(
          'inspect',
          '<span class="sample">' +
            thumbnail(x, this.character, me) +
            (wearing ? '<b>' + icon('Check') + ' 已装备</b>' : '') +
            '</span><strong>' +
            esc(x.name) +
            '</strong><span class="cost ' +
            (x.owned ? 'owned' : '') +
            '">' +
            cost +
            '</span>',
          x.id === s.id ? 'picked' : '',
          x.id,
        )
      })
      .join('')
    const rev = ++this.rev
    this.canvas.hidden = true
    this.fallback.hidden = false
    this.stage.classList.toggle('zoomed', this.closeUp)
    this.stage.classList.toggle('turntable', human(look.model) && s.kind !== 'skin')
    if (!human(look.model) || s.kind === 'skin') {
      this.fallback.innerHTML = avatar(look)
      return
    }
    this.fallback.innerHTML = thumbnail(s, this.character, me) + '<small>正在加载试穿…</small>'
    void import('./studio.ts')
      .then(async ({ Studio }) => {
        if (rev !== this.rev) return
        this.studio ??= new Studio(this.canvas)
        this.studio.face = this.closeUp
        if (!(await this.studio.show(look, me.settings.low)) || rev !== this.rev) return
        this.fallback.hidden = true
        this.canvas.hidden = false
        this.studio.render()
      })
      .catch(() => {
        if (rev === this.rev)
          this.fallback.querySelector('small')!.textContent = '暂时仅显示商品图，点击商品重试'
      })
  }
  dispose() {
    this.rev++
    this.studio?.dispose()
    this.root.remove()
  }
}
