import type { Person } from './protocol.ts'
export const CAP = 10,
  VOTE_MS = 20000,
  ROUND_MS = 1800000,
  WIDTH = 44,
  DEPTH = 32,
  RADIUS = 4
export type Side = 0 | 1
export type Point = { x: number; z: number }
export const other = (side: Side): Side => (side === 0 ? 1 : 0)
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const classes = {
  rifle: '陆军 · 步枪兵',
  auto: '陆军 · 火力手',
  tank: '陆军 · 装甲',
  gun: '陆军 · 炮组',
  boat: '海军 · 登陆艇',
  ship: '海军 · 驱逐舰',
  plane: '海军 · 舰载机',
}
export type Kind = keyof typeof classes
// 游戏中的地图单位、间隔和伤害只服务于对局平衡。
export const stats: Record<Kind, { speed: number; range: number; damage: number; delay: number }> = {
  rifle: { speed: 4.2, range: 14, damage: 34, delay: 740 },
  auto: { speed: 4.1, range: 9, damage: 15, delay: 290 },
  tank: { speed: 2.8, range: 16, damage: 56, delay: 1710 },
  gun: { speed: 2.6, range: 18, damage: 61, delay: 1680 },
  ship: { speed: 3.1, range: 19, damage: 48, delay: 1390 },
  boat: { speed: 4.8, range: 11, damage: 17, delay: 320 },
  plane: { speed: 5.8, range: 10, damage: 40, delay: 900 },
}
export const naval = (k: Kind) => k === 'ship' || k === 'boat'
export type Kit = { kind: Kind; name: string }
type Force = { name: string; size: number; units: Kit[]; base: Point }
export type Block = {
  x: number
  z: number
  w: number
  d: number
  style: 'wood' | 'rock' | 'bunker' | 'ruin' | 'factory' | 'house' | 'reef' | 'wall' | 'hedgehog'
}
export type Theater = {
  key: 'verdun' | 'volga' | 'omaha' | 'midway' | 'canal'
  name: string
  year: number
  point: string
  objective: Point
  forces: [Force, Force]
  basis: string
  terrain: string
  colors: [string, string, string]
  blocks: Block[]
}
const block = (style: Block['style'], ...items: [number, number, number, number][]) =>
  items.map(([x, z, w, d]) => ({ style, x, z, w, d }))
const force = (name: string, size: number, x: number, z: number, ...units: [Kind, string][]): Force => ({
  name,
  size,
  base: { x, z },
  units: units.map(([kind, name]) => ({ kind, name })),
})
export const maps: Theater[] = [
  {
    key: 'verdun',
    name: '凡尔登战役',
    year: 1916,
    point: '杜奥蒙堡外垒',
    objective: { x: 22, z: 17 },
    basis: '默兹河右岸开战部署 · 72 与 34 个营',
    terrain: '穿过炮坑和残林，争夺壕沟后的堡垒入口。',
    colors: ['#a4a572', '#5c633d', '#ebe0ac'],
    forces: [
      force(
        '德意志帝国',
        72,
        22,
        2,
        ['rifle', 'Gewehr 98 步枪'],
        ['auto', 'MG 08 机枪'],
        ['gun', '77 毫米野战炮'],
      ),
      force(
        '法兰西第三共和国',
        34,
        22,
        30,
        ['rifle', '勒贝尔 1886/93 步枪'],
        ['auto', '哈奇开斯 M1914 机枪'],
        ['gun', '75 毫米野战炮'],
      ),
    ],
    blocks: [
      ...block('wood', [6, 6, 6, 4], [33, 8, 5, 3], [9, 23, 5, 4], [39, 26, 4, 3], [12, 13, 3, 3]),
      ...block('rock', [19, 8, 4, 2], [5, 16, 4, 3], [31, 25, 3, 2], [37, 16, 3, 3]),
      ...block('bunker', [15, 18, 4, 6], [29, 18, 4, 6], [18, 23, 5, 2], [26, 23, 5, 2]),
      ...block('wall', [16, 11, 5, 1], [27, 11, 6, 1], [7, 27, 7, 1], [36, 21, 6, 1]),
    ],
  },
  {
    key: 'volga',
    name: '斯大林格勒战役',
    year: 1942,
    point: '马马耶夫岗',
    objective: { x: 22, z: 15 },
    basis: '会战初期方向兵力 · 约 27 万与 16 万',
    terrain: '西侧厂房废墟与东侧伏尔加河之间是争夺制高点的街区。',
    colors: ['#aa9385', '#614c46', '#ffd295'],
    forces: [
      force(
        '纳粹德国第六集团军',
        27,
        2,
        15,
        ['rifle', 'Kar 98k 步枪'],
        ['auto', 'MP 40 冲锋枪'],
        ['tank', '三号坦克 · 50 毫米炮'],
      ),
      force(
        '苏联红军',
        16,
        38,
        15,
        ['rifle', '莫辛 1891/30 步枪'],
        ['auto', 'PPSh-41 冲锋枪'],
        ['tank', 'T-34 · 76 毫米炮'],
      ),
    ],
    blocks: [
      ...block('factory', [9, 5, 10, 5], [22, 4, 6, 4], [33, 6, 6, 5], [25, 27, 8, 5]),
      ...block(
        'ruin',
        [9, 13, 3, 5],
        [7, 24, 6, 6],
        [15, 20, 5, 3],
        [15, 10, 3, 4],
        [32, 14, 3, 5],
        [29, 20, 4, 3],
        [36, 26, 4, 5],
        [14, 28, 3, 3],
      ),
      ...block('wall', [22, 9, 5, 1], [23, 21, 4, 1], [6, 19, 4, 1], [35, 19, 3, 1]),
    ],
  },
  {
    key: 'omaha',
    name: '诺曼底登陆',
    year: 1944,
    point: '奥马哈滩头 E-1 谷口',
    objective: { x: 22, z: 18 },
    basis: '奥马哈主攻两师与德军第 352 师 · 2 比 1',
    terrain: '由海面向南越过反登陆障碍。舰艇可掩护，靠岸后换步兵占领谷口。',
    colors: ['#d5bd86', '#66754b', '#e7f5f0'],
    forces: [
      force(
        '盟军',
        2,
        22,
        8.5,
        ['rifle', 'M1 加兰德步枪'],
        ['auto', '汤普森冲锋枪'],
        ['tank', 'M4 DD 谢尔曼 · 75 毫米炮'],
        ['boat', 'LCVP 登陆艇 · 机枪'],
        ['ship', '驱逐舰 · 5 英寸舰炮'],
      ),
      force(
        '纳粹德国',
        1,
        22,
        29,
        ['rifle', 'Kar 98k 步枪'],
        ['auto', 'MG 42 机枪'],
        ['gun', '反坦克炮组 · 75 毫米炮'],
      ),
    ],
    blocks: [
      ...block('rock', [6, 19, 10, 5], [15, 18, 4, 4], [29, 18, 4, 4], [38, 19, 10, 5]),
      ...block('bunker', [12, 15, 3, 2], [32, 15, 3, 2], [17, 23, 4, 2], [27, 23, 4, 2]),
      ...block('house', [6, 27, 5, 4], [36, 27, 4, 4]),
      ...block(
        'hedgehog',
        ...[3, 8, 14, 19, 25, 30, 36, 41].map((x, i): [number, number, number, number] => [
          x,
          11 + (i % 2),
          1.45,
          1.45,
        ]),
      ),
    ],
  },
  {
    key: 'midway',
    name: '中途岛海战',
    year: 1942,
    point: '沙岛与东岛间水道',
    objective: { x: 22, z: 17 },
    basis: '主力航空母舰 · 4 艘与 3 艘',
    terrain: '环礁间争夺水道，舰艇需要绕岛，舰载机可越过陆地。',
    colors: ['#318caa', '#174c74', '#a5f6df'],
    forces: [
      force(
        '大日本帝国联合舰队',
        4,
        3,
        7,
        ['ship', '驱逐舰 · 12.7 厘米舰炮'],
        ['plane', '零式舰上战斗机 · 机炮'],
        ['plane', '九九式舰爆 · 航空炸弹'],
      ),
      force(
        '美国太平洋舰队',
        3,
        41,
        7,
        ['ship', '驱逐舰 · 5 英寸舰炮'],
        ['plane', 'F4F 野猫 · 机枪'],
        ['plane', 'SBD 无畏 · 航空炸弹'],
      ),
    ],
    blocks: block(
      'reef',
      [12, 18, 9, 5],
      [15, 22, 5, 3],
      [32, 19, 9, 5],
      [35, 16, 4, 2],
      [3, 14, 3, 3],
      [24, 27, 6, 2],
      [10, 7, 3, 2],
      [31, 8, 5, 2],
    ),
  },
  {
    key: 'canal',
    name: '台儿庄战役',
    year: 1938,
    point: '台儿庄北门',
    objective: { x: 22, z: 14 },
    basis: '台儿庄方向 · 日军约 3 万余人，中国军队约 6 万人',
    terrain: '沿铁路线穿过城墙缺口，争夺大运河北岸的巷道。',
    colors: ['#bba376', '#625140', '#fff0c6'],
    forces: [
      force(
        '日军',
        3,
        22,
        2,
        ['rifle', '三八式步枪'],
        ['auto', '十一年式轻机枪'],
        ['tank', '日军战车 · 车载炮'],
      ),
      force(
        '中国军队',
        6,
        22,
        27,
        ['rifle', '汉阳造步枪'],
        ['auto', '捷克式轻机枪'],
        ['gun', '82 毫米迫击炮'],
      ),
    ],
    blocks: [
      ...block(
        'house',
        [8, 6, 6, 3],
        [16, 7, 4, 4],
        [32, 6, 6, 4],
        [6, 19, 4, 6],
        [14, 19, 5, 5],
        [14, 26, 5, 3],
        [31, 19, 5, 5],
        [30, 26, 6, 3],
        [39, 22, 4, 7],
        [23, 21, 4, 2],
      ),
      ...block('wall', [4, 13, 8, 1.5], [14, 13, 7, 1.5], [30, 13, 7, 1.5], [40, 13, 8, 1.5]),
      ...block('ruin', [36, 10, 3, 2], [9, 25, 3, 2]),
    ],
  },
]
export function tickets(map: Theater): [number, number] {
  const [a, b] = map.forces.map((f) => f.size),
    base = Math.min(a, b)
  return [Math.round(70 * Math.sqrt(a / base)), Math.round(70 * Math.sqrt(b / base))]
}
export function deployment(m: Theater, base: Point, k: Kind, index: number): Point {
  const offset = [0, -2, 2, -4, 4][index]
  const horizontal = m.key === 'volga' || m.key === 'midway'
  return {
    x: base.x + (horizontal ? 0 : offset),
    z: m.key === 'omaha' && naval(k) ? 3 : base.z + (horizontal ? offset : 0),
  }
}
export function ground(m: Theater, x: number, z: number) {
  if ((m.key === 'volga' && x >= 40.5) || (m.key === 'canal' && z >= 29)) return 'water'
  if (m.key === 'midway' || (m.key === 'omaha' && z < 7)) return 'sea'
  return 'land'
}
export function free(m: Theater, k: Kind, x: number, z: number) {
  const r = k === 'tank' || naval(k) ? 0.68 : 0.36
  if (x < r || z < r || x > WIDTH - r || z > DEPTH - r) return false
  if (k === 'plane') return true
  if (ground(m, x, z) !== (naval(k) ? 'sea' : 'land')) return false
  return !m.blocks.some((b) => Math.abs(b.x - x) < b.w / 2 + r && Math.abs(b.z - z) < b.d / 2 + r)
}
export function clearShot(m: Theater, a: Point, b: Point) {
  const n = Math.ceil(distance(a, b) * 3)
  for (let i = 1; i < n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n,
      z = a.z + ((b.z - a.z) * i) / n
    if (
      m.blocks.some(
        (o) => o.style !== 'hedgehog' && Math.abs(o.x - x) < o.w / 2 && Math.abs(o.z - z) < o.d / 2,
      )
    )
      return false
  }
  return true
}
export type FrontPlayer = Person & {
  slot: number
  team: Side
  vote: number
  online: boolean
  kit: number
  kills: number
  deaths: number
}
export type FrontInfo = { count: number; phase: 'wait' | 'vote' | 'fight' | 'settle' }
export type FrontState = FrontInfo & {
  now: number
  until: number
  map: number
  match: string | null
  poll: string
  players: FrontPlayer[]
  result: string
}
export type FrontInput = {
  type: 'frontInput'
  match: string
  x: number
  z: number
  fire: boolean
  target: number
  land?: boolean
}
export type FrontAction =
  | FrontInput
  | { type: 'frontJoin' | 'frontLeave' | 'frontVote' }
  | { type: 'ballot'; map: number; poll: string }
  | { type: 'deploy'; kit: number; match: string }
// 8 Hz 数组帧头，随后每名玩家占 9 个整数。战力 -1 表示无限。
export const HEAD = 7,
  STRIDE = 9
