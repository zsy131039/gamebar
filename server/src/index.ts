import { createClient } from '@supabase/supabase-js'
import pg from 'pg'
import { launch } from './network.ts'
import { Hall } from './hall.ts'
import { Store } from './store.ts'
function required(name: string) {
  const value = process.env[name]
  if (!value) throw Error('缺少环境变量 ' + name)
  return value
}
const url = new URL(required('SUPABASE_URL'))
const pooler = new URL(required('DATABASE_URL'))
if (
  url.protocol !== 'https:' ||
  !['postgresql:', 'postgres:'].includes(pooler.protocol) ||
  !/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(pooler.hostname) ||
  pooler.port !== '5432' ||
  !pooler.username.endsWith('.' + url.hostname.split('.')[0]) ||
  !pooler.password
)
  throw Error('请核对 Supabase 项目和 Shared Pooler Session mode IPv4 地址（5432）')
if (process.env.GO_AI_URL && new URL(process.env.GO_AI_URL).protocol !== 'https:')
  throw Error('外部 AI 必须使用 HTTPS')
const max = Number(process.env.MAX_ONLINE ?? 50)
if (!Number.isSafeInteger(max) || max < 1) throw Error('MAX_ONLINE 必须是正整数')
const pool = new pg.Pool({
  host: pooler.hostname,
  port: 5432,
  user: decodeURIComponent(pooler.username),
  password: decodeURIComponent(pooler.password),
  database: pooler.pathname.slice(1) || 'postgres',
  max: 4,
  idleTimeoutMillis: 15000,
  connectionTimeoutMillis: 8000,
  statement_timeout: 10000,
  ssl: {
    rejectUnauthorized: true,
    ...(process.env.SUPABASE_DB_CA ? { ca: process.env.SUPABASE_DB_CA.replaceAll('\\n', '\n') } : {}),
  },
})
pool.on('error', () => console.error('数据库连接中断，连接池将重新连接'))
const auth = createClient(url.origin, required('SUPABASE_ANON_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}).auth
const store = new Store((q, params) => pool.query(q, params))
await pool.query('select 1 from public.player_reputation limit 1')
const hall = new Hall(store, max)
const app = await launch(
  hall,
  async (token) => {
    const { data, error } = await auth.getUser(token)
    if (error || !data.user) return null
    // getUser 已向 Auth 核实同一个令牌。只使用该令牌的会话编号，与数据库中的入场授权匹配。
    let sid: unknown
    try {
      sid = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).session_id
    } catch {
      return null
    }
    if (typeof sid !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(sid)) return null
    const result = await pool.query('select gamebar_private.admitted($1,$2) as allowed', [data.user.id, sid])
    return result.rows[0]?.allowed === true ? data.user.id : null
  },
  Number(process.env.PORT ?? 10000),
)
// Session pooler 允许保留会话，通知只携带被处理用户的编号。
let stopping = false
let releaseListener: (() => void) | undefined
async function reviews() {
  if (stopping) return
  let connection: pg.PoolClient | undefined,
    closed = false
  const retry = () => {
    if (closed) return
    closed = true
    connection?.release(true)
    releaseListener = undefined
    if (!stopping) setTimeout(() => void reviews(), 15000).unref()
  }
  try {
    connection = await pool.connect()
    if (stopping) {
      retry()
      return
    }
    releaseListener = retry
    connection.once('error', retry)
    connection.once('end', retry)
    connection.on('notification', (n) => {
      if (n.channel === 'gamebar_review' && n.payload) void hall.reviewChanged(n.payload)
    })
    await connection.query('listen gamebar_review')
  } catch {
    retry()
  }
}
void reviews()
app.onShutdown(async () => {
  stopping = true
  releaseListener?.()
  await pool.end()
})
console.log('同桌岛联机服务已就绪')
