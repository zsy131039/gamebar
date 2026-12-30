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
const events = process.argv.includes('--events')
const moderation = process.argv.includes('--admin') || events
if (moderation) {
  await f.db.query('insert into gamebar_private.staff values ($1)', [f.ids[0]])
  await f.db.query("update public.profiles set username='admin' where user_id=$1", [f.ids[0]])
}
const browser = await chromium.launch({ channel: 'chrome', headless: !demo }).catch(async (error) => {
  if (!String(error).includes('not found') && !String(error).includes("doesn't exist")) throw error
  return chromium.launch({ channel: 'msedge', headless: !demo })
})
try {
  await mkdir('.test-output', { recursive: true })
  const errors: string[] = []
  async function player(i: number, width: number) {
    const create = i === 1 && !demo && !smoke
    if (create) f.ids[i] = crypto.randomUUID()
    const email = (create ? 'new' : 'seat') + i + '@example.invalid'
    const context = await browser.newContext({
      viewport: demo ? null : { width, height: 900 },
      timezoneId: events ? (i ? 'America/New_York' : 'Europe/London') : undefined,
      hasTouch: i === 1 && process.argv.includes('--bay'),
      ignoreHTTPSErrors: true,
    })
    await context.route('**/*', async (route) => {
      const dest = new URL(route.request().url())
      if (dest.hostname === '127.0.0.1') return route.continue()
      if (dest.hostname !== 'auth.invalid') return route.abort()
      const user = {
        id: f.ids[i],
        email,
        app_metadata: {},
        user_metadata: {},
        aud: 'authenticated',
        created_at: new Date().toISOString(),
      }
      if (dest.pathname.endsWith('/rpc/game_admin_address')) {
        const code = route.request().postDataJSON().code
        const r = await f.db.query<{ address: string }>('select public.game_admin_address($1) as address', [
          code,
        ])
        return route.fulfill({ status: 200, json: r.rows[0].address })
      }
      if (dest.pathname.endsWith('/rpc/game_ticket')) {
        const req = route.request().postDataJSON()
        if (req.code !== 'LAB-000-DEV')
          return route.fulfill({ status: 400, json: { code: 'P0001', message: '邀请码无效，请核对后重试' } })
        const r = await f.db.query<{ t: string }>('select public.game_ticket($1,$2,$3) t', [
          req.address,
          req.code,
          req.register,
        ])
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(r.rows[0].t),
        })
      }
      if (dest.pathname.endsWith('/signup')) {
        const req = route.request().postDataJSON()
        assert.equal(req.email, email)
        assert.deepEqual(Object.keys(req.data), ['game_ticket'])
        await f.db.query('insert into auth.users values($1,$2,$3)', [
          user.id,
          user.email,
          JSON.stringify(req.data),
        ])
        await f.db.query('insert into auth.sessions values($1,$1)', [user.id])
      }
      if (dest.pathname.endsWith('/rpc/game_enter')) {
        const ticket = route.request().postDataJSON().ticket
        const r = await f.db.transaction(async (tx) => {
          await tx.query(
            "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
            [
              user.id,
              JSON.stringify({ session_id: user.id, email: user.email, amr: [{ method: 'password' }] }),
            ],
          )
          return tx.query<{ permit: object }>('select public.game_enter($1) permit', [ticket])
        })
        return route.fulfill({ status: 200, json: r.rows[0].permit })
      }
      await route.fulfill({
        status: 200,
        json:
          dest.pathname.includes('token') || dest.pathname.endsWith('/signup')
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
    assert.equal(new URL(p.url()).pathname, '/gamebar/login')
    if (!demo && !smoke) await p.screenshot({ path: '.test-output/login' + i + '.png', fullPage: true })
    if (create) await p.click('[data-action=signup]')
    await p.fill('[name=email]', moderation && i === 0 ? 'admin' : email)
    await p.fill('[name=password]', 'fake-only')
    if (i === 0 && !demo && !smoke) {
      await p.click('#auth .big')
      assert(await p.locator('[name=invite]:invalid').count())
      await p.fill('[name=invite]', 'BAD-000-KEY')
      await p.click('#auth .big')
      await p
        .getByText(moderation ? '账号或邀请码无效，请核对后重试。' : '邀请码无效，请核对后重试')
        .waitFor()
    }
    await p.fill('[name=invite]', 'lab-000-dev')
    await p.click('#auth .big')
    await p.locator('[data-action=tables]').waitFor()
    assert.equal(new URL(p.url()).pathname, '/gamebar/')
    if (!demo && !smoke) await p.screenshot({ path: '.test-output/menu' + i + '.png', fullPage: true })
    if (demo || smoke) return p
    await p.click('[data-action=tables]')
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
    if (process.argv.includes('--front')) {
      const real = Date.now
      const extra = Math.max(0, Date.parse('2027-01-01T00:01:00Z') - real())
      Date.now = () => real() + extra
      try {
        f.hall.lobby()
        const room = f.hall.front
        for (const p of [a, b]) {
          await p.click('nav [data-value=House]')
          await p.click('.battle:not(.locked)')
          await p.click('[data-action=frontJoin]')
          await p.locator('[data-action=frontLeave]').waitFor()
        }
        for (const i of [1, 3, 2, 4, 0]) {
          await a.click('[data-action=frontVote]')
          for (const p of [a, b]) {
            await p.click('[data-action=ballot][data-value="' + i + '"]')
            await p.locator('.picked').waitFor()
            assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
          }
          if (i === 1) {
            await a.screenshot({ path: '.test-output/vote.png', fullPage: true })
            await b.screenshot({ path: '.test-output/vote-mobile.png', fullPage: true })
          }
          await room.step(room.until)
          assert.equal(room.map, i)
          for (const [j, p] of [a, b].entries()) {
            await p.locator('.front-kits').waitFor()
            const side = room.players[j].team
            const kit = i === 1 && j === 0 ? 2 : i === 3 && j === 1 ? 1 : i === 2 && side === 0 ? 3 : 0
            if (i === 1) await p.screenshot({ path: '.test-output/front-kit' + j + '.png' })
            await p.click('[data-action=deploy][data-value="' + kit + '"]')
            await p.locator('.front-label:visible').first().waitFor()
          }
          await a.waitForTimeout(400)
          if (i === 1) {
            const unit = room.players[0],
              prev = unit.x
            await a.keyboard.down('KeyD')
            await a.waitForTimeout(620)
            await a.keyboard.up('KeyD')
            assert(unit.x > prev)
            const box = (await b.locator('.front-joy').boundingBox())!,
              mobile = room.players[1],
              before = mobile.z
            await b.mouse.move(box.x + 42, box.y + 42)
            await b.mouse.down()
            await b.mouse.move(box.x + 42, box.y + 78)
            await b.waitForTimeout(550)
            await b.mouse.up()
            assert(mobile.z > before)
            await a.waitForTimeout(510)
          }
          const point = room.field.objective
          if (i !== 2) {
            room.players.forEach((p, j) =>
              Object.assign(p, {
                x: point.x + (j ? 2 : -2),
                z: point.z + (j ? -1 : 1),
                shield: 0,
                expires: 0,
              }),
            )
          } else {
            const k = room.players.findIndex((p) => !p.team)
            room.players[k].z = 6
            await [a, b][k].click('.front-land:enabled')
            await [a, b][k].locator('.front-land').waitFor({ state: 'hidden' })
            assert.equal(room.players[k].kit, 0)
          }
          await a.waitForTimeout(750)
          await a.screenshot({ path: '.test-output/front-map' + i + '.png' })
          if (i === 1) {
            await b.screenshot({ path: '.test-output/front-mobile.png' })
            await a.keyboard.down('Space')
            await b.locator('.front-kits').waitFor()
            await a.keyboard.up('Space')
            assert.equal(room.players[1].hp, 0)
            await b.click('[data-action=deploy][data-value="1"]')
            await b.locator('.front-joy').waitFor()
            await b.keyboard.press('KeyT')
            await b.locator('.compose input').waitFor()
            await b.keyboard.press('Escape')
          }
          await room.step(room.until)
          await a.locator('.front-result').waitFor()
          await a.locator('[data-action=frontVote]').waitFor()
          assert.deepEqual(errors, [])
        }
        console.log('战场双端投票、五图部署、摇杆、键鼠交战、上岸、重部署、结算及复用通过')
      } finally {
        Date.now = real
      }
    } else if (events) {
      const jump = async (ms: number) => {
        const real = Date.now
        try {
          Date.now = () => ms
          f.hall.lobby()
        } finally {
          Date.now = real
        }
        await b.click('nav [data-value=House]')
      }
      for (const p of [a, b]) {
        p.setDefaultTimeout(18000)
        assert.equal(await p.locator('.me [data-value=Events]+[data-action=logout]').count(), 1)
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      }
      await jump(Date.parse('2026-12-31T00:00:00Z'))
      await b.click('.battle.locked')
      await b.locator('#toast').getByText(/2027/).waitFor()
      await jump(Date.parse('2027-01-01T00:01:00Z'))
      await b.locator('.battle:not(.locked)').waitFor()
      const real = Date.now
      try {
        Date.now = () => Date.parse('2027-01-01T00:01:00Z')
        await b.click('.battle:not(.locked)')
        await b.locator('.front-lobby').waitFor()
        await b.screenshot({ path: '.test-output/battle-ready.png', fullPage: true })
        await b.click('.front-lobby [data-value=House]')
      } finally {
        Date.now = real
      }
      await b.click('.me [data-value=Events]')
      await b.locator('.evt-empty').waitFor()
      assert.equal(await b.locator('[data-action=evt-new]').count(), 0)
      await a.click('nav [data-value=Admin]')
      await a.getByText('活动管理', { exact: true }).click()
      const save = async () => {
        await a.click('#evt-editor .primary')
        await a.locator('#evt-editor').waitFor({ state: 'hidden' })
      }
      await a.click('[data-action=evt-new][data-value=task]')
      await a.fill('#evt-editor [name=title]', '暖冬签到')
      await a.fill('#evt-editor [name=description]', '和朋友一起登岛，签到领取礼物。')
      await a.fill('#evt-editor [name=points]', '30')
      await a.click('#evt-editor summary')
      await a.check('#evt-editor [name=items][value=wear01]')
      await a.click('#evt-editor summary')
      await a.selectOption('[name=metric]', 'checkin')
      await a.click('[data-action=evt-add]')
      await a.locator('[name=metric]').last().selectOption('win')
      await a.locator('[data-action=evt-remove]').last().click()
      const china = (ms: number) => new Date(Date.now() + 8 * 3600000 + ms).toISOString().slice(0, 19)
      await a.fill('[name=starts]', china(13000))
      await a.locator('dialog').evaluate((el) => (el.scrollTop = 0))
      await a.screenshot({ path: '.test-output/event-edit.png' })
      await save()
      const countdown = b.locator('[data-countdown]')
      const first = await countdown.innerText()
      await b.screenshot({ path: '.test-output/event-locked.png', fullPage: true })
      await b.waitForTimeout(1300)
      assert.notEqual(await countdown.innerText(), first)
      await b.locator('[data-action=evt-checkin]').waitFor()
      await b.click('[data-action=evt-checkin]')
      await b.click('[data-action=evt-claim]:enabled')
      await b.locator('.evt-state').getByText('已领取', { exact: true }).waitFor()
      assert.equal((await f.store.account(f.ids[1])).balance, 30)
      assert((await f.store.account(f.ids[1])).shop.some((s) => s.id === 'wear01' && s.owned))
      await a.click('[data-action=evt-edit]')
      await a.fill('[name=title]', '暖冬签到 · 第二天')
      await a.click('[data-action=evt-add]')
      await save()
      await b.getByText('暖冬签到 · 第二天').waitFor()
      await a.click('[data-action=evt-new][data-value=code]')
      await a.fill('#evt-editor [name=title]', '兑换测试')
      await a.fill('[name=code]', 'SNOW-TEST')
      await a.fill('[name=capacity]', '1')
      await a.fill('#evt-editor [name=points]', '27')
      await save()
      await b.fill('[name=voucher]', 'snow-test')
      await b.click('#evt-redeem button')
      await b.locator('.strip b').getByText('57', { exact: true }).waitFor()
      await b.click('[data-action=evt-tab][data-value=history]')
      await b.getByText('兑换测试').waitFor()
      await a.click('[data-action=evt-tab][data-value=task]')
      await a.screenshot({ path: '.test-output/events.png', fullPage: true })
      for (const w of [320, 390, 760, 851, 900, 1050, 1100, 1250]) {
        await a.setViewportSize({ width: w, height: 900 })
        assert(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '活动页溢出 ' + w)
      }
      assert.deepEqual(errors, [])
      console.log('活动管理、倒计时、在线开场、签到、发奖、修改与兑换、战场入口和响应式布局通过')
    } else if (moderation) {
      assert.equal(await b.locator('nav [data-value=Admin]').count(), 0)
      await a.click('nav [data-value=Admin]')
      const target = f.ids[1]
      const playerRow = a.locator('[data-action=manage][data-value="' + target + '"]')
      await playerRow.waitFor()
      a.on('dialog', (d) => d.accept())
      await a.screenshot({ path: '.test-output/admin.png', fullPage: true })
      await a.setViewportSize({ width: 390, height: 860 })
      assert(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await a.screenshot({ path: '.test-output/admin-mobile.png', fullPage: true })
      const manage = async (op: string, amount?: number) => {
        await playerRow.click()
        await a.selectOption('#moderate select[name=op]', op)
        if (amount) await a.fill('#moderate [name=amount]', String(amount))
        await a.fill('#moderate textarea', '临时测试')
        await a.click('#moderate button')
      }
      await manage('balance', 123)
      await a.getByText(/积分 123/).waitFor()
      await b.click('nav [data-value=House]')
      await b.click('[data-action=hide]')
      await b.click('[data-action=bayJoin][data-value="1"]')
      await b.click('[data-action=bayStart]')
      await b.locator('.bay-tag:visible').first().waitFor()
      await manage('ban', 1)
      await b.locator('.suspended').waitFor()
      assert.match(
        await b.locator('.suspended p').innerText(),
        /^你的账号已被封禁，\d{4}-\d\d-\d\d \d\d-\d\d-\d\d解封$/,
      )
      await b.screenshot({ path: '.test-output/banned.png' })
      await b.reload()
      await b.locator('.suspended').waitFor()
      assert.equal(await b.locator('button:visible').count(), 1)
      await manage('unban')
      await a.getByText('已解除封禁', { exact: true }).waitFor()
      await b.click('.suspended button')
      await b.fill('[name=email]', 'new1@example.invalid')
      await b.fill('[name=password]', 'fake-only')
      await b.fill('[name=invite]', 'lab-000-dev')
      await b.click('#auth .big')
      await b.locator('[data-action=tables]').waitFor()
      assert.deepEqual(errors, [])
      console.log('管理员入口、积分修改、海湾局中封禁、刷新锁屏、解封后登录通过')
    } else if (process.argv.includes('--bay')) {
      for (const [i, p] of [a, b].entries()) {
        await p.click('nav [data-value=House]')
        await p.click('[data-action=hide]')
        assert.equal(await p.locator('[data-action=bayJoin]').count(), 2)
        await p.click('[data-action=bayJoin][data-value="1"]')
        await p.locator('[data-action=bayStart]').waitFor()
      }
      await a.click('[data-action=bayStart]')
      for (const p of [a, b]) await p.locator('.bay-tag:visible').first().waitFor()
      const game = f.hall.bays[0]
      const finder = game.seeker === game.players[0] ? a : b
      assert.equal(await finder.locator('.bay-tag:visible').count(), 1)
      await a.keyboard.press('KeyT')
      await a.fill('.compose input', '小岛集合')
      await a.press('.compose input', 'Enter')
      await b.keyboard.press('KeyT')
      await b.getByText('小岛集合').waitFor()
      for (const p of [a, b]) await p.keyboard.press('Escape')
      game.started -= 31000
      await b.locator('#stick:visible').waitFor()
      const stick = (await b.locator('#stick').boundingBox())!
      const before = game.players[1].x
      await b.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2)
      await b.mouse.down()
      await b.mouse.move(stick.x + stick.width / 2 + 32, stick.y + stick.height / 2)
      await b.waitForTimeout(570)
      await b.mouse.up()
      assert(game.players[1].x > before)
      await a.keyboard.down('KeyA')
      await a.waitForTimeout(640)
      await a.keyboard.up('KeyA')
      await a.screenshot({ path: '.test-output/bay.png' })
      await b.screenshot({ path: '.test-output/bay-mobile.png' })
      await a.reload()
      await a.locator('.bay-tag:visible').first().waitFor()
      assert.equal(game.players.length, 2)
      game.started -= 270000
      for (const p of [a, b]) await p.getByText('时间到，躲藏方胜利', { exact: true }).waitFor()
      const gains = await Promise.all(
        f.ids.slice(0, 2).map(async (id) => (await f.store.account(id)).balance),
      )
      assert.deepEqual(gains.sort(), [10, 15])
      await a.click('[data-action=bayLeave]')
      await b.click('[data-action=bayStart]')
      await b.locator('.bay-tag:visible').first().waitFor()
      assert(game.bot)
      game.started -= 31000
      Object.assign(game.players[0], { x: game.seeker.x, z: game.seeker.z })
      await b.getByText('全部找到，寻找方胜利', { exact: true }).waitFor()
      assert.equal((await f.store.account(f.ids[1])).balance, gains[finder === b ? 0 : 1] + 10)
      assert.deepEqual(errors, [])
      console.log('海湾双端准备、搜寻、房间聊天、摇杆、刷新重连、胜负结算与单人复用通过')
    } else {
      if (!process.argv.includes('--horror')) {
        for (const p of [a, b]) {
          await p.click('nav [data-value=House]')
          await p.click('[data-social=chat]')
        }
        await a.fill('.compose input', '大家好 <hello>')
        await a.press('.compose input', 'Enter')
        await b.getByText('大家好 <hello>').waitFor()
        await b.screenshot({ path: '.test-output/lobby-chat.png' })
        await b.click('[data-social=line]')
        await b.fill('.complaint textarea', '本地测试举报')
        await b.click('.complaint .primary')
        await b.getByText('举报已提交，等待人工核实').waitFor()
        for (const p of [a, b]) {
          await p.keyboard.press('Escape')
          await p.click('[data-action=tables]')
        }
        await a.keyboard.press('Tab')
        await a.click('[data-social=friend]')
        await a.getByText('已申请').waitFor()
        await a.keyboard.press('Tab')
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
        await a.locator('.runway canvas:visible').waitFor()
        await a.screenshot({ path: '.test-output/wardrobe.png', fullPage: true })
        await a.click('[data-action=inspect][data-value=cat]')
        await a.click('[data-action=buy][data-value=cat]')
        await a.click('[data-action=equip][data-value=cat]')
        await a.getByText('已换上新装扮').waitFor()
        assert.equal((await f.store.account(f.ids[0])).look.model, 'cat')
        await a.click('[data-action=inspect][data-value=F38]')
        await a.click('[data-action=equip][data-value=F38]')
        await a.locator('.strip img[data-look]').waitFor()
        await a.click('[data-action=category][data-value=套装]')
        await a.click('[data-action=inspect][data-value=wear01]')
        await a.locator('.runway canvas:visible').waitFor()
        await a.click('[data-action=walkPreview]')
        await a.getByText('站立', { exact: true }).waitFor()
        await a.screenshot({ path: '.test-output/suits.png', fullPage: true })
        await a.click('[data-action=walkPreview]')
        await a.getByText('试走', { exact: true }).waitFor()
        await a.click('[data-action=buy][data-value=wear01]')
        await a.getByText('积分不足，完成对局可获得积分').waitFor()
        await f.db.query('update player_points set balance=500 where user_id=$1', [f.ids[0]])
        await a.click('[data-action=refresh]')
        await a.locator('.strip').getByText('500').waitFor()
        await a.click('[data-action=buy][data-value=wear01]')
        await a.click('[data-action=equip][data-value=wear01]')
        await a.locator('.price-tag').getByText('脱下').waitFor()
        await a.click('[data-action=fitModel][data-value=M39]')
        await a.click('[data-action=equip][data-value=M39]')
        await a.locator('.price-tag').getByText('脱下').waitFor()
        const dressed = await f.store.account(f.ids[0])
        assert.equal(dressed.look.model, 'M39')
        assert.equal(dressed.look.wear?.suit, '01')
        assert.equal(dressed.balance, 20)
        await a.click('[data-action=equip][data-value=wear01]')
        await a.getByText('已脱下 · 点选单品可再次试穿').waitFor()
        await a.click('[data-action=equip][data-value=wear01]')
        await a.locator('.price-tag').getByText('脱下').waitFor()
        await a.setViewportSize({ width: 390, height: 844 })
        await a.locator('.runway canvas:visible').waitFor()
        await a.screenshot({ path: '.test-output/shop-mobile.png', fullPage: true })
        assert(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        await a.click('[data-action=category][data-value=五官]')
        await a.locator('.runway canvas:visible').waitFor()
        await a.screenshot({ path: '.test-output/faces.png', fullPage: true })
        await a.setViewportSize({ width: 1366, height: 900 })
        await a.click('nav [data-value=Settings]')
        await a.fill('[name=name]', '新岛友')
        await a.click('#profile .primary')
        await a.getByText('资料与偏好已保存').waitFor()
        await a.reload()
        await a.click('[data-action=tables]')
        await a.locator('.desk').first().waitFor()
        assert.equal(await a.locator('.strip strong').innerText(), '新岛友')
        await a.locator('.strip img[src^="data:image/"]').waitFor()
        await a.click('[data-action=open][data-value="2"]')
        await a.click('[data-value="2,go,ai"]')
        await a.click('[data-action=start]')
        await a.click('[data-action=point][data-value="40"]')
        await a.locator('.board .white').waitFor()
        for (let i = 0; i < 82; i++) {
          await a.locator('[data-action=pass]:enabled,[data-action=start]').first().waitFor()
          if (await a.locator('[data-action=start]').count()) break
          const step = f.hall.desks[1].engine!.b.step
          await a.locator('[data-action=pass]:enabled').evaluate((el) => (el as HTMLButtonElement).click())
          for (let i = 0; i < 150 && f.hall.desks[1].engine!.b.step === step; i++) await a.waitForTimeout(15)
          await a.waitForTimeout(65)
        }
        await a.getByText('再来一局').waitFor()
        assert.equal((await f.store.account(f.ids[0])).history[0].points, 10)
        await a.getByText('数子结束', { exact: false }).waitFor()
        await a.screenshot({ path: '.test-output/go.png', fullPage: true })
        await a.click('[data-action=leave]')
        await b.click('[data-action=leave]')
      } else a.on('dialog', (d) => d.accept())
      for (const p of [a, b]) {
        await p.click('nav [data-value=House]')
        await p.click('[data-action=horror]')
      }
      await a.click('[data-action=underground]')
      await a.click('[data-action=begin]')
      await a.locator('.world').waitFor()
      await a.locator('#torch').getByText('手电 · 开').waitFor()
      await a.waitForTimeout(800)
      await a.screenshot({ path: '.test-output/dungeon.png' })
      await a.click('#torch')
      await a.getByText('手电 · 关').waitFor()
      await a.click('#torch')
      const mate = !process.argv.includes('--horror')
      await b.click('[data-action=underground]')
      if (mate) assert.equal(f.hall.underground.people[0].m.account.look.wear?.suit, '01')
      await b.locator('.world').waitFor()
      await b.getByText('奖励 80%', { exact: false }).first().waitFor()
      await b.screenshot({ path: '.test-output/dungeon-mobile.png' })
      await a.keyboard.press('t')
      await b.click('[data-social=chat]')
      await a.fill('.compose input', '向北走！')
      await a.keyboard.press('Enter')
      await b.getByText('向北走！').waitFor()
      await b.screenshot({ path: '.test-output/room-chat.png' })
      await b.click('[data-social=close]')
      await a.keyboard.press('Escape')
      await a.keyboard.press('Tab')
      await a.locator('.player-line').nth(1).waitFor()
      await a.keyboard.press('Tab')
      await a.locator('.world').click()
      await a.locator('#fire:disabled').waitFor()
      await a.click('#adjust')
      await a.selectOption('#video select', 'low')
      await a.locator('#video [name=gentle]').check()
      await a.click('#video button')
      await a.getByText('游戏设置已保存').waitFor()
      await b.reload()
      await b.locator('.world').waitFor()
      assert.equal(f.hall.underground.people.length, 2)
      const u = f.hall.underground
      for (const p of [a, b]) {
        assert.equal(await p.locator('.dungeon canvas').count(), 1)
        assert.equal(await p.getByText(/地图/).count(), 0)
      }
      await a.locator('.world').click({ button: 'right' })
      await a.getByText('手电 · 关').waitFor()
      await a.locator('.world').click({ button: 'right' })
      await a.keyboard.down('w')
      for (let i = 0; i < 50 && u.people[0].z >= 16.5; i++) await a.waitForTimeout(70)
      await a.keyboard.up('w')
      assert(u.people[0].z < 16.5)
      const pad = await b.locator('#stick').boundingBox()
      assert.ok(pad)
      await b.mouse.move(pad.x + pad.width * 0.5, pad.y + pad.height * 0.18)
      await b.mouse.down()
      await b.waitForTimeout(380)
      await b.mouse.up()
      assert(u.people[1].z < 16.5)
      if (mate) {
        await b.waitForTimeout(650)
        await b.screenshot({ path: '.test-output/teammate.png' })
      }
      const door = u.map.doors[0]
      Object.assign(u.people[0], {
        x: door.x - Number(door.alongX),
        z: door.z - Number(!door.alongX),
        until: 0,
      })
      await a.getByText('开启捷径 · E').waitFor()
      await a.keyboard.press('e')
      await a.getByText('隔离门已开启，队友也能通过').waitFor()
      assert.equal(u.opened & 1, 1)
      Object.assign(u.people[1], { x: 1.5, z: 1.5, until: 0 })
      await b.locator('#use').getByText('拾取保险丝').waitFor()
      await b.click('#use')
      await a.getByText('搜集保险丝 · 1/3').waitFor()
      u.fright = Date.now()
      u.people[1].immune = 0
      await b.getByText('有东西靠近了…').waitFor()
      await b.locator('.vignette.alarm').waitFor()
      await b.screenshot({ path: '.test-output/scare.png' })
      b.on('dialog', (d) => d.accept())
      await b.click('[data-action=depart]')
      await b.locator('[data-action=tables]').waitFor()
      await a.click('[data-action=depart]')
      await a.locator('[data-action=tables]').waitFor()
      await a.click('[data-action=logout]')
      await a.locator('#auth').waitFor()
      assert.equal(new URL(a.url()).pathname, '/gamebar/login')
      assert.equal(errors.length, 0)
      console.log(
        '界面验证通过：登录、十桌、手机对局、结算、购买装备、资料保存、刷新重连、围棋 AI、地下封锁双端联机、键盘与摇杆、突脸、画质和登出跳转',
      )
    }
  }
} finally {
  await browser.close()
  await vite.close()
  await f.close()
}
