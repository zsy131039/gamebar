import type { Person } from './protocol.ts'
// 小岛物件的占地同时用于碰撞与遮挡。格子中心 (x+.5, z+.5)。
export const baySize = 3.2
export const island = [
  '~~~~~~~~~~~~~~~~~~~~~',
  '~...................~',
  '~.L..HH...C..PP..H..~',
  '~....HH.C....PP..H..~',
  '~.BB......BB....C...~',
  '~..B..P.......B...P.~',
  '~.....P.B...C.BB....~',
  '~.CC....B.......HH..~',
  '~....BB.......C.HH..~',
  '~.P.....C...P.......~',
  '~.P..H......PP..B.C.~',
  '~....HH..BB.....B...~',
  '~.B....C.....HH...P.~',
  '~...PP....C..HH.....~',
  '~...................~',
  '~~~~~~~~~~~~~~~~~~~~~',
]
export const bayGrid = island.map((r) => r.replace(/[^.]/g, '#'))
export const HIDE_SECONDS = 300,
  HIDE_CAPACITY = 8,
  HIDE_ROOMS = 2
export const PREP_SECONDS = 30
export const pier = { x: 10.5, z: 8.5 }
export type BayInfo = { id: number; count: number; playing: boolean }
export type BayState = BayInfo & {
  match: string | null
  started: number
  now: number
  seeker: number
  result: string
  previous: string | null
  settling: boolean
  players: (Person & { slot: number; online: boolean; caught: boolean })[]
}
export type BayAction =
  | { type: 'bayJoin'; id: number }
  | { type: 'bayStart' | 'bayLeave' }
  | { type: 'bayMove' | 'bayWalk'; x: number; z: number; match: string }
