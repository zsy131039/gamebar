import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from './local-db.ts'

test('邀请码 · 注册和登录分开校验，限 50 个账号，验证邮件不能用来免码进房', async (t) => {
  const { db, ids } = await localDb()
  t.after(() => db.close())
  const code = 'LAB-000-DEV'
  const ticket = async (address: string, signup: boolean, value = code) =>
    (await db.query<{ t: string }>('select public.game_ticket($1,$2,$3) t', [address, value, signup])).rows[0]
      .t
  const register = (id: string, email: string, ticket?: string) =>
    db.query('insert into auth.users values($1,$2,$3)', [id, email, JSON.stringify({ game_ticket: ticket })])
  const claim = async (uid: string, sid: string, email: string, method: string) => {
    await db.query(
      "select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",
      [uid, JSON.stringify({ session_id: sid, email, amr: [{ method }] })],
    )
  }
  const enter = async (ticket: string | null) =>
    (
      await db.query<{ result: { allowed: boolean; verified: boolean } }>(
        'select public.game_enter($1) result',
        [ticket],
      )
    ).rows[0].result
  const used = async () =>
    (await db.query<{ used: number }>('select used from gamebar_private.invites')).rows[0].used
  const email = 'seat0@example.invalid',
    uid = ids[0],
    sid = crypto.randomUUID()
  await db.exec('set role anon')
  await assert.rejects(db.query('select * from gamebar_private.invites'))
  await assert.rejects(ticket(email, false, 'BAD-000-KEY'), /邀请码无效/)
  await assert.rejects(ticket(email, true, ''), /格式/)
  await assert.rejects(enter(null), /permission denied/)
  const forSignup = await ticket('test@example.invalid', true)
  await db.exec('reset role')
  await assert.rejects(register(crypto.randomUUID(), 'a@example.invalid'), /缺少有效/)
  await assert.rejects(register(crypto.randomUUID(), 'b@example.invalid', forSignup), /缺少有效/)
  await register(crypto.randomUUID(), 'test@example.invalid', forSignup)
  await assert.rejects(register(crypto.randomUUID(), 'test@example.invalid', forSignup), /缺少有效/)
  assert.equal(await used(), 7)

  // 模拟规则启用前已注册、还没用过邀请码的旧账号。
  await db.query('delete from gamebar_private.activations where user_id=$1', [uid])
  await db.query('update gamebar_private.invites set used=6')
  await db.query('insert into auth.sessions values($1,$2)', [sid, uid])
  await claim(uid, sid, email, 'password')
  await db.exec('set role authenticated')
  assert.equal((await enter(null)).allowed, false)
  assert.equal((await db.query('select * from profiles')).rows.length, 0)
  await assert.rejects(enter(await ticket('other@example.invalid', false)), /已过期/)
  const pass = await ticket(email, false, code.toLowerCase())
  assert.deepEqual(await enter(pass), { allowed: true, verified: false })
  await assert.rejects(enter(pass), /已过期/)
  assert.equal((await enter(null)).allowed, true)
  assert.equal((await db.query('select * from profiles')).rows.length, 1)
  assert.equal((await db.query<{ ok: boolean }>('select public.game_verify_mail() ok')).rows[0].ok, false)
  await db.exec('reset role;set role gamebar_server')
  assert.equal(
    (await db.query<{ ok: boolean }>('select gamebar_private.admitted($1,$2) ok', [uid, sid])).rows[0].ok,
    true,
  )
  assert.equal(
    (await db.query<{ ok: boolean }>('select gamebar_private.admitted($1,$2) ok', [ids[1], sid])).rows[0].ok,
    false,
  )
  await db.exec('reset role')
  assert.equal(await used(), 7)

  const mailSid = crypto.randomUUID()
  await db.query('insert into auth.sessions values($1,$2)', [mailSid, uid])
  await claim(uid, mailSid, email, 'magiclink')
  await db.exec('set role authenticated')
  assert.equal((await db.query<{ ok: boolean }>('select public.game_verify_mail() ok')).rows[0].ok, true)
  assert.deepEqual(await enter(null), { allowed: false, verified: true })
  await assert.rejects(enter(await ticket(email, false)), /已过期/)
  await db.exec('reset role')
  await claim(uid, sid, email, 'password')
  assert.deepEqual(await enter(null), { allowed: true, verified: true })

  for (let i = 7; i < 49; i++) {
    const address = 'seat' + i + '@example.invalid'
    await register(crypto.randomUUID(), address, await ticket(address, true))
  }
  const last = await ticket('last@example.invalid', true),
    extra = await ticket('extra@example.invalid', true)
  await register(crypto.randomUUID(), 'last@example.invalid', last)
  await assert.rejects(register(crypto.randomUUID(), 'extra@example.invalid', extra), /名额已满/)
  await assert.rejects(ticket('another@example.invalid', true), /名额已满/)
  for (let i = 0; i < 3; i++) assert.equal((await enter(await ticket(email, false))).allowed, true)
  assert.equal(await used(), 50)
  await db.query('delete from auth.sessions where id=$1', [sid])
  await assert.rejects(enter(null), /登录已过期/)
})
