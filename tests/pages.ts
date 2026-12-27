import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const service = createServer(async (req, res) => {
  const path = /^\/gamebar\/login\/?$/.test(req.url || '')
    ? 'login/index.html'
    : req.url === '/gamebar/'
      ? 'index.html'
      : req.url?.match(/^\/gamebar\/(assets\/[\w.-]+)$/)?.[1]
  if (!path) {
    res.writeHead(404).end()
    return
  }
  res.setHeader(
    'content-type',
    path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html;charset=utf-8',
  )
  res.end(await readFile('client/dist/' + path))
})
await new Promise<void>((ready) => service.listen(0, '127.0.0.1', ready))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  await mkdir('.test-output', { recursive: true })
  const port = (service.address() as { port: number }).port
  for (const width of [390, 1366]) {
    const p = await browser.newPage({ viewport: { width, height: 875 } })
    const failures: string[] = []
    p.on('pageerror', (e) => failures.push(e.message))
    await p.goto('http://127.0.0.1:' + port + '/gamebar/')
    await p.locator('#auth').waitFor()
    assert.equal(new URL(p.url()).pathname, '/gamebar/login')
    await p.reload()
    await p.click('[data-action=signup]')
    await p.getByText('加入同桌岛').waitFor()
    await p.click('[data-action=signup]')
    await p.click('[data-action=practice]')
    await p.locator('#practice').waitFor()
    await p.screenshot({ path: '.test-output/pages-' + width + '.png', fullPage: true })
    const click = async (a: string, v?: string) =>
      p.click('[data-action="' + a + '"]' + (v ? '[data-value="' + v + '"]' : ''))
    await click('local', 'five')
    for (const index of [0, 15, 1, 16, 2, 17, 3, 18, 4]) await click('point', String(index))
    await p.getByText('五子连珠', { exact: false }).waitFor()
    await click('practiceExit')
    await click('local', 'go,ai')
    await click('point', '40')
    await p.locator('.board .white').waitFor()
    await click('practiceExit')
    await click('local', 'chess')
    await click('point', '54')
    await click('point', '45')
    await p.getByText('轮到黑方').waitFor()
    await click('practiceExit')
    await click('local', 'cards')
    await click('reveal')
    assert.equal(await p.locator('.hand .card').count(), 17)
    await click('bid', '3')
    assert.equal(await p.locator('.hand').count(), 0)
    await click('reveal')
    assert.equal(await p.locator('.hand .card').count(), 20)
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(failures, [])
    await p.close()
  }
  console.log('静态成品在 /gamebar/ 子目录内通过电脑、手机四种玩法验证')
} finally {
  await browser.close()
  service.close()
}
