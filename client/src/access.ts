import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js'

export type Access = { allowed: boolean; verified: boolean; bannedUntil?: string }
type BackendError = { message: string; code?: string; status?: number }

export function accessError(e: BackendError) {
  if (e.code === 'over_email_send_rate_limit') return '邮件发送已达上限，请稍后再试。邮箱验证不影响游戏。'
  if (e.code === 'email_address_not_authorized') return '发信服务暂时无法向此邮箱投递。未验证也可以正常游玩。'
  if (e.status === 429 || e.code === 'over_request_rate_limit')
    return '请求过于频繁，请稍后再试。已有账号请直接登录。'
  if (e.code === 'weak_password') return '请使用更长的密码，至少 6 个字符。'
  if (e.code === 'email_address_invalid') return '请检查邮箱地址是否正确。'
  if (e.code === 'P0001' && /^(邀请码|请使用首次|登录已过期)/.test(e.message)) return e.message
  return (
    (
      {
        'Email not confirmed': '该账号尚未激活，请联系管理员。无需重复注册。',
        'User already registered': '该邮箱已注册，请用原密码和邀请码登录。',
        'Invalid login credentials': '邮箱或密码错误，请核对后重试。',
        'Failed to fetch': '暂时无法连接账号服务，请检查网络。',
        'Database error saving new user': '注册未完成，请检查邀请码名额或重新提交。',
      } as Record<string, string>
    )[e.message] ?? '暂时无法完成操作，请稍后再试。'
  )
}

export async function enter(client: SupabaseClient, ticket: string | null): Promise<Access> {
  const { data, error } = await client.rpc('game_enter', { ticket })
  if (error) throw Error(accessError(error))
  return {
    allowed: data?.allowed === true,
    verified: data?.verified === true,
    bannedUntil: data?.bannedUntil,
  }
}

export async function loginWithInvite(
  client: SupabaseClient,
  input: { email: string; password: string },
  code: string,
  register: boolean,
): Promise<{ session: Session; verified: boolean; bannedUntil?: string }> {
  if (!register && input.email.toLowerCase() === 'admin') {
    const { data, error } = await client.rpc('game_admin_address', { code: code.trim().toUpperCase() })
    if (error) throw Error(accessError(error))
    if (typeof data !== 'string' || !data) throw Error('账号或邀请码无效，请核对后重试。')
    input = { ...input, email: data }
  }
  const { data: ticket, error } = await client.rpc('game_ticket', {
    address: input.email,
    code: code.trim().toUpperCase(),
    register,
  })
  if (error) throw Error(accessError(error))
  if (typeof ticket !== 'string' || !ticket) throw Error('无法校验邀请码，请重试。')
  const result = register
    ? await client.auth.signUp({ ...input, options: { data: { game_ticket: ticket } } })
    : await client.auth.signInWithPassword(input)
  if (result.error) throw Error(accessError(result.error))
  if (!result.data.session) throw Error('注册未完成。已有账号请切换到登录。')
  try {
    const access = await enter(client, ticket)
    if (!access.allowed) throw Error('请核对邀请码并重新登录。')
    return { session: result.data.session, verified: access.verified, bannedUntil: access.bannedUntil }
  } catch (e) {
    await client.auth.signOut({ scope: 'local' })
    throw e
  }
}

// 邮件中的临时会话只用于确认邮箱，不能替换原账号或直接进入大厅。
export async function verifyCallback(url: string, key: string) {
  const fields = new URLSearchParams(location.hash.slice(1))
  const token = fields.get('access_token')
  if (!token && !fields.has('error') && !fields.has('error_code')) return ''
  history.replaceState(null, '', location.pathname)
  if (!token) return '邮件链接已过期或无效。可在设置中重新发送，不影响登录。'
  const proof = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'gamebar-mail-proof',
    },
    global: { headers: { Authorization: 'Bearer ' + token } },
  })
  const { data, error } = await proof.rpc('game_verify_mail')
  return !error && data === true ? '邮箱验证成功。' : '邮件链接未能验证邮箱，请在设置中重新发送。'
}
