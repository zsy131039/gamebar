import type { Account, Action, Game, Person, Dashboard, Moderation } from '../../shared/src/protocol.ts'
import { requireRule } from './games/board.ts'
import type { EventBoard, EventWrite } from '../../shared/src/events.ts'
export type Settlement = {
  id: string
  room: number
  game: Game
  ai: boolean
  start: number
  reason: string
  players: { uid: string; outcome: string }[]
}
export type RunResult = {
  id: string
  start: number
  end: number
  reason: string
  players: { uid: string; outcome: 'exit' | 'failed' | 'escaped'; late: boolean }[]
}
export type Sql = (q: string, args?: unknown[]) => Promise<{ rows: any[] }>
export class Store {
  sql: Sql
  constructor(sql: Sql) {
    this.sql = sql
  }
  async account(id: string): Promise<Account> {
    const row = (
      await this.sql('select gamebar_private.account($1) || gamebar_private.access_state($1) data', [id])
    ).rows[0]
    requireRule(row?.data, '账号尚未初始化，请检查建表脚本')
    return row.data
  }
  async dashboard(id: string): Promise<Dashboard> {
    return (await this.sql('select gamebar_private.dashboard($1) data', [id])).rows[0].data
  }
  async moderate(id: string, a: Moderation): Promise<{ message: string; deadline: string | null }> {
    requireRule(
      typeof a.reason === 'string' && a.reason.trim().length >= 2 && a.reason.length <= 160,
      '请填写 2–160 字处理原因',
    )
    requireRule(
      typeof a.target === 'string' &&
        typeof a.op === 'string' &&
        (!a.report || typeof a.report === 'string') &&
        (a.amount === undefined || Number.isSafeInteger(a.amount)),
      '管理参数有误',
    )
    return (
      await this.sql('select gamebar_private.moderate($1,$2,$3,$4,$5,$6) result', [
        id,
        a.target,
        a.op,
        a.amount ?? null,
        a.reason.trim(),
        a.report ?? null,
      ])
    ).rows[0].result
  }
  async events(id: string): Promise<EventBoard> {
    return (await this.sql('select gamebar_private.event_board($1) data', [id])).rows[0].data
  }
  async eventAction(id: string, a: EventWrite): Promise<string> {
    if (a.type === 'saveEvent') {
      const d = a.draft
      requireRule(
        d &&
          typeof d.title === 'string' &&
          typeof d.description === 'string' &&
          Number.isSafeInteger(d.points) &&
          typeof d.enabled === 'boolean' &&
          (d.capacity === null || Number.isSafeInteger(d.capacity)) &&
          typeof d.starts === 'string' &&
          Number.isFinite(Date.parse(d.starts)) &&
          (d.ends === null || (typeof d.ends === 'string' && Number.isFinite(Date.parse(d.ends)))) &&
          Array.isArray(d.items) &&
          d.items.every((i) => typeof i === 'string') &&
          Array.isArray(d.tasks) &&
          d.tasks.every((t) => t && typeof t.label === 'string' && Number.isSafeInteger(t.goal)),
        '请检查活动时间、奖品和任务',
      )
      await this.sql('select gamebar_private.save_event($1,$2)', [id, JSON.stringify(d)])
      return d.kind === 'code' ? '兑换码已保存' : '活动已保存'
    }
    const redeem = a.type === 'redeem'
    requireRule(
      redeem
        ? typeof a.code === 'string' && a.code.length <= 40
        : typeof a.id === 'string' && Number.isSafeInteger(a.revision),
      '请检查活动信息或兑换码',
    )
    return (
      await this.sql('select gamebar_private.event_action($1,$2,$3,$4,$5) result', [
        id,
        a.type,
        redeem ? null : a.id,
        redeem ? a.code : null,
        redeem ? null : a.revision,
      ])
    ).rows[0].result
  }
  async reputation(id: string): Promise<number> {
    const r = (await this.sql('select reputation from public.player_reputation where user_id=$1', [id]))
      .rows[0]
    requireRule(r, '未能读取信誉分')
    return r.reputation
  }
  async settle(m: Settlement) {
    await this.sql('select gamebar_private.settle($1,$2,$3,$4,$5,$6,$7)', [
      m.id,
      m.room,
      m.game,
      m.ai,
      new Date(m.start).toISOString(),
      m.reason,
      JSON.stringify(m.players),
    ])
  }
  async bay(run: Omit<Settlement, 'game'> & { end: number }) {
    await this.sql('select gamebar_private.bay($1,$2,$3,$4,$5,$6,$7)', [
      run.id,
      run.room,
      run.ai,
      new Date(run.start).toISOString(),
      new Date(run.end).toISOString(),
      run.reason,
      JSON.stringify(run.players),
    ])
  }
  async battle(run: Omit<Settlement, 'game'> & { end: number }) {
    await this.sql('select gamebar_private.battle($1,$2,$3,$4,$5)', [
      run.id,
      new Date(run.start).toISOString(),
      new Date(run.end).toISOString(),
      run.reason,
      JSON.stringify(run.players),
    ])
  }
  async lockdown(r: RunResult) {
    await this.sql('select gamebar_private.lockdown($1,$2,$3,$4,$5)', [
      r.id,
      new Date(r.start).toISOString(),
      new Date(r.end).toISOString(),
      r.reason,
      JSON.stringify(r.players),
    ])
  }
  async search(id: string, name: string): Promise<Person[]> {
    requireRule(typeof name === 'string' && name.trim().length > 0 && name.length <= 16, '请输入用户名')
    return (
      await this.sql(
        'select c.* from gamebar_private.cards c join public.player_settings s on c.id=s.user_id where c.id<>$1 and s.requests and strpos(lower(c.name),lower($2))>0 order by c.name limit 12',
        [id, name.trim()],
      )
    ).rows
  }
  async change(id: string, a: Action) {
    switch (a.type) {
      case 'video': {
        const { quality, volume, gentle } = a.settings
        requireRule(
          ['low', 'medium', 'high'].includes(quality) &&
            Number.isInteger(volume) &&
            volume >= 0 &&
            volume <= 100 &&
            typeof gentle === 'boolean',
          '不支持的画面或音量选项',
        )
        await this.sql('select gamebar_private.video($1,$2,$3,$4)', [id, quality, volume, gentle])
        return '游戏设置已保存'
      }
      case 'profile': {
        requireRule(
          typeof a.name === 'string' &&
            /^[a-zA-Z0-9_一-鿿]{2,16}$/u.test(a.name) &&
            ['男', '女', '保密', '其他'].includes(a.gender),
          '用户名须为 2–16 位中文、字母、数字或下划线',
        )
        requireRule(
          a.settings &&
            ['music', 'sound', 'requests', 'low', 'touch'].every(
              (k) => typeof a.settings[k as keyof typeof a.settings] === 'boolean',
            ),
          '设置格式有误',
        )
        await this.sql('select gamebar_private.profile($1,$2,$3,$4,$5)', [
          id,
          a.name,
          a.gender,
          a.display,
          JSON.stringify(a.settings),
        ])
        return '资料与偏好已保存'
      }
      case 'buy':
      case 'equip':
        await this.sql('select gamebar_private.shop($1,$2,$3)', [id, a.item, a.type === 'buy'])
        return a.type === 'buy' ? '购买成功，可立即装备' : '已换上新装扮'
      case 'friend':
        await this.sql('select gamebar_private.friend($1,$2,$3)', [id, a.target, a.op])
        return '好友状态已更新'
      case 'report':
        requireRule(
          typeof a.reason === 'string' && a.reason.trim().length >= 2 && a.reason.length <= 200,
          '请填写 2–200 字举报原因',
        )
        await this.sql('insert into public.reports(match_id,user_id,target,reason) values($1,$2,$3,$4)', [
          a.match,
          id,
          a.target,
          a.reason.trim(),
        ])
        return '已提交，等待人工核实'
      default:
        throw Error('操作无效')
    }
  }
}
export function friendly(e: unknown) {
  const err = e as { code?: string; message?: string }
  if (err?.code === '23505') return '用户名已被使用，或该记录已提交'
  if ((!err?.code || err.code === 'P0001') && /^[\u4e00-\u9fff]/.test(err?.message ?? '')) return err.message!
  return '操作未完成，请检查输入或稍后重试'
}
