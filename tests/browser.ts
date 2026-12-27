import { chromium } from 'playwright-core'
import { createServer } from '../client/test-vite.ts'
import { fixture } from './fixture.ts'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
// 只在隔离的浏览器测试中替换 Auth，开发、生产前端均无模拟身份入口。
console.log('同桌岛 · 正在准备本地临时数据库和房间服务…')
const f = await fixture()
const root = new URL('../client/', import.meta.url)
const { fileURLToPath } = await import('node:url')
const vite = await createServer({
  root: fileURLToPath(root),
  server: { host: '127.0.0.1', hmr: false, port: 0 },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://auth.invalid'),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('fake-test-key'),
    'import.meta.env.VITE_GAME_WSS': JSON.stringify('wss://127.0.0.1:' + f.port),
  },
})
await vite.listen()
const smoke = process.argv.includes('--demo-check') || process.argv.includes('--check')
const demo = !smoke && process.argv.includes('--demo')
const browser = await chromium.launch({ channel: 'chrome', headless: !demo }).catch(async (error) => {
  if (!String(error).includes('not found') && !String(error).includes("doesn't exist")) throw error
  return chromium.launch({ channel: 'msedge', headless: !demo })
})
try {
  await mkdir('.test-output', { recursive: true })
  const errors: string[] = []
  async function player(i: number, width: number) {
    const context = await browser.newContext({
      viewport: demo ? null : { width, height: 900 },
      ignoreHTTPSErrors: true,
    })
    await context.route('**/*', async (route) => {
      const dest = new URL(route.request().url())
      if (dest.hostname === '127.0.0.1') return route.continue()
      if (dest.hostname !== 'auth.invalid') return route.abort()
      const user = {
        id: f.ids[i],
        email: 'seat' + i + '@example.invalid',
        app_metadata: {},
        user_metadata: {},
        aud: 'authenticated',
        created_at: new Date().toISOString(),
      }
      await route.fulfill({
        status: 200,
        json: dest.pathname.includes('token')
          ? { access_token: user.id, refresh_token: 'fake', token_type: 'bearer', expires_in: 3600, user }
          : user,
      })
    })
    const p = await context.newPage()
    p.setDefaultTimeout(45000)
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 160))
    })
    await p.goto(vite.resolvedUrls!.local[0])
    await p.locator('#auth').waitFor()
    if (!demo && !smoke) await p.screenshot({ path: '.test-output/login' + i + '.png', fullPage: true })
    await p.fill('[name=email]', 'seat' + i + '@example.invalid')
    await p.fill('[name=password]', 'fake-only')
    await p.click('#auth .big')
    await p.locator('.desk').first().waitFor()
    assert.equal(await p.locator('.desk').count(), 10)
    if (!demo && !smoke) await p.screenshot({ path: '.test-output/lobby' + i + '.png', fullPage: true })
    if (!demo) assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    return p
  }
  if (demo || smoke) {
    const pages = []
    for (let i = 0; i < 4; i++) {
      await f.db.query('update profiles set username=$1 where user_id=$2', ['试玩岛友' + (i + 1), f.ids[i]])
      const p = await player(i, 1050)
      await p.evaluate((n) => {
        document.title = '试玩 ' + n + ' · 临时数据 · 同桌岛'
      }, i + 1)
      pages.push(p)
    }
    assert.equal(f.hall.members.size, 4)
    console.log('四个临时账号已就绪。关掉全部试玩窗口即可结束，数据只在本次试玩期间保留。')
    if (demo)
      await Promise.all(
        pages.map((p) =>
          p.isClosed() ? undefined : new Promise<void>((resolve) => p.once('close', () => resolve())),
        ),
      )
  } else {
    const a = await player(0, 1366),
      b = await player(1, 390)
    await a.locator('[data-action=open]').first().click()
    await a.click('[data-value="1,five"]')
    await b.click('[data-action=join]')
    await a.click('[data-action=start]')
    await b.locator('.board').waitFor()
    await b.screenshot({ path: '.test-output/mobile-game.png', fullPage: true })
    for (const [i, n] of [0, 15, 1, 16, 2, 17, 3, 18, 4].entries()) {
      const p = i % 2 ? b : a
      await p.waitForSelector('.mine')
      await p.click('[data-action=point][data-value="' + n + '"]')
    }
    await a.getByText('再来一局').waitFor()
    await a.click('[data-action=leave]')
    await a.click('nav [data-value=Store]')
    a.on('dialog', (d) => d.accept())
    await a.click('[data-action=buy][data-value=cat]')
    await a.click('[data-action=equip][data-value=cat]')
    await a.getByText('已换上新装扮').waitFor()
    assert.equal((await f.store.account(f.ids[0])).look.model, 'cat')
    await a.click('nav [data-value=Settings]')
    await a.fill('[name=name]', '新岛友')
    await a.click('#profile .primary')
    await a.getByText('资料与偏好已保存').waitFor()
    await a.reload()
    await a.locator('.desk').first().waitFor()
    assert.equal(await a.locator('.strip strong').innerText(), '新岛友')
    await a.click('[data-action=open][data-value="2"]')
    await a.click('[data-value="2,go,ai"]')
    await a.click('[data-action=start]')
    await a.click('[data-action=point][data-value="40"]')
    await a.locator('.board .white').waitFor()
    for (let i = 0; i < 82; i++) {
      await a.locator('[data-action=pass]:enabled,[data-action=start]').first().waitFor()
      if (await a.locator('[data-action=start]').count()) break
      await a.click('[data-action=pass]')
    }
    await a.getByText('再来一局').waitFor()
    assert.equal((await f.store.account(f.ids[0])).history[0].points, 10)
    await a.getByText('数子结束', { exact: false }).waitFor()
    await a.screenshot({ path: '.test-output/go.png', fullPage: true })
    assert.equal(errors.length, 0)
    console.log('界面验证通过：登录、十桌、手机对局、结算、购买装备、资料保存、刷新重连和围棋 AI 结算')
  }
} finally {
  await browser.close()
  await vite.close()
  await f.close()
}
