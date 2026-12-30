export const games = { five: '五子棋', go: '围棋', chess: '象棋', cards: '斗地主' } as const
export type Game = keyof typeof games
export const TABLES = 10,
  LIMIT_SECONDS = 3600,
  GRACE_SECONDS = 90
export const seats = (game: Game) => (game === 'cards' ? 3 : 2)
export function checkReputation(mode: Game | 'battle' | 'hide' | 'horror', score: number) {
  const min = mode === 'battle' ? 60 : mode === 'hide' ? 30 : 0
  if (score < min)
    throw Error(
      '信誉分不足，' +
        (mode === 'battle' ? '多人战场' : '捉迷藏') +
        '需要至少 ' +
        min +
        ' 分，你目前有 ' +
        score +
        ' 分。',
    )
}
export type Move =
  { at: number } | { pass: true } | { from: number; to: number } | { bid: number } | { cards: number[] }
export type ChatLine = { id: string; author: string; name: string; at: number; body: string }
export type ChatState = { channel: string; messages: ChatLine[] }
export type Online = Pick<Person, 'id' | 'name' | 'look'>
export type Moderation = {
  type: 'moderate'
  target: string
  op: 'ban' | 'unban' | 'mute' | 'unmute' | 'rep' | 'balance' | 'warn' | 'verify' | 'reject'
  amount?: number
  reason: string
  report?: string
}
export type AccessState = { admin?: boolean; bannedUntil?: string; mutedUntil?: string }
export type Dashboard = {
  players: (AccessState & {
    id: string
    name: string
    balance: number
    rep: number
    warnings: number
    online: boolean
  })[]
  reports: {
    id: string
    target: string
    author: string
    at: string
    reason: string
    excerpt: string | null
    channel: string
    match: string | null
    status: 'pending' | 'verified' | 'rejected'
    action: string | null
  }[]
}
export type Action =
  | { type: 'events' | 'battleEntry' }
  | import('./events.ts').EventWrite
  | { type: 'dashboard' }
  | Moderation
  | { type: 'roster' | 'messages' }
  | { type: 'say'; channel: string; body: string }
  | { type: 'flag'; target: string; message?: string; reason: string; channel: string }
  | import('./bay.ts').BayAction
  | import('./front.ts').FrontAction
  | import('./lockdown.ts').Controls
  | { type: 'underground' | 'begin' | 'depart' }
  | { type: 'video'; settings: import('./lockdown.ts').Video }
  | { type: 'join'; id: number; game?: Game; ai?: boolean; watch?: boolean }
  | { type: 'leave' | 'start' | 'refresh' }
  | { type: 'play'; move: Move; match: string; step: number }
  | { type: 'search'; name: string }
  | { type: 'profile'; name: string; gender: string; display: string | null; settings: Settings }
  | { type: 'buy' | 'equip'; item: string }
  | { type: 'friend'; op: 'add' | 'accept' | 'decline' | 'remove'; target: string }
  | { type: 'report'; match: string; target: string; reason: string }
export type Settings = {
  sound: boolean
  music: boolean
  low: boolean
  touch: boolean
  requests: boolean
  quality?: import('./lockdown.ts').Video['quality']
  volume?: number
  gentle?: boolean
}
export type Garment = 'suit' | 'top' | 'pants' | 'shoes' | 'hat' | 'audio' | 'scarf' | 'eyes' | 'mouth'
export type Look = { color: string; model: string; wear?: Partial<Record<Garment, string>> }
export type Person = { id: string; name: string; badge: string | null; look: Look }
export type Seat = Person & { online: boolean; watch: boolean }
export type Summary = {
  id: number
  game: Game | null
  ai: boolean
  playing: boolean
  players: number
  watchers: number
  host?: string
}
export type Board = {
  kind: 'board'
  cells: number[]
  size: number
  turn: number
  step: number
  last: number
  message: string
}
export type Cards = {
  kind: 'cards'
  hand: number[]
  counts: number[]
  turn: number
  step: number
  landlord: number
  bid: number
  bottom: number[]
  table: number[]
  lastBy: number
  message: string
}
export type Table = Summary & {
  people: Seat[]
  state: Board | Cards | null
  match: string | null
  until: number
  settling: boolean
  result: string
  aiSource: string
}
export type Account = Person &
  AccessState & {
    gender: string
    display: string | null
    settings: Settings
    balance: number
    score: number
    rep: number
    streak: number
    warnings: number
    shop: {
      id: string
      name: string
      kind: 'skin' | 'model' | Garment
      price: number
      value: string
      owned: boolean
      equipped: boolean
    }[]
    badges: { id: string; name: string; earned: boolean }[]
    ranks: { name: string; score: number; rank: number }[]
    friends: (Person & { relation: 'friend' | 'sent' | 'received' })[]
    history: {
      id: string
      game: Game | 'horror' | 'hide' | 'battle'
      result: string
      points: number
      rep: number
      at: string
      rivals: { id: string; name: string; reported: boolean }[]
    }[]
    logs: { reason: string; delta: number; after: number }[]
  }
export type Lobby = {
  serverNow?: number
  bays?: import('./bay.ts').BayInfo[]
  front?: import('./front.ts').FrontInfo
  underground?: { count: number; playing: boolean }
  rooms: Summary[]
  online: number
  max: number
  friends: string[]
}
export const cardRank = (id: number) => (id < 52 ? Math.floor(id / 4) : id - 39)
export const ranks = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王']
export const cardLabel = (id: number) => ranks[cardRank(id)] + (id < 52 ? ['♠', '♥', '♣', '♦'][id % 4] : '')
