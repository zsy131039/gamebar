export const BATTLE_AT = Date.parse('2027-01-01T08:00:00+08:00')
export const targets = {
  all: '全部游戏',
  five: '五子棋',
  go: '围棋',
  chess: '象棋',
  cards: '斗地主',
  hide: '海湾藏猫猫',
  horror: '地下封锁',
  battle: '多人战场',
}
export const metrics = { play: '完成对局', win: '胜利或通关', earn: '获得对局积分', checkin: '累计签到' }
export type Task = { metric: keyof typeof metrics; game: keyof typeof targets; goal: number; label: string }
export type Prize = { title: string; points: number; items: string[] }
export type Schedule = Prize & {
  id?: string
  revision?: number
  kind: 'task' | 'code'
  description: string
  starts: string
  ends: string | null
  enabled: boolean
  tasks: Task[]
  code?: string
  capacity: number | null
}
export type Entry = Omit<Schedule, 'code' | 'tasks'> & {
  id: string
  revision: number
  tasks: (Task & { progress: number })[]
  claimed: boolean
  checked: boolean
  hint?: string
  used?: number
}
export type EventBoard = { now: number; entries: Entry[]; history: (Prize & { at: string })[] }
export type EventWrite =
  | { type: 'saveEvent'; draft: Schedule }
  | { type: 'redeem'; code: string }
  | { type: 'claim' | 'checkin'; id: string; revision: number }
export type EventStatus = { op: EventWrite['type'] | 'events'; ok: boolean; message: string }
