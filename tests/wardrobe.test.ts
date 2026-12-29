import assert from 'node:assert/strict'
import test from 'node:test'
import { localDb } from './local-db.ts'
import { access } from 'node:fs/promises'
test('免费角色、跨角色衣柜、套装互斥、积分交易和权限', async (t) => {
  const {
    db,
    store,
    ids: [a, b],
  } = await localDb()
  t.after(() => db.close())
  const get = () => store.account(a)
  const equip = (item: string) => store.change(a, { type: 'equip', item })
  const buy = (item: string) => store.change(a, { type: 'buy', item })
  const initial = await get()
  const clothes = initial.shop.filter((x) => !['skin', 'model'].includes(x.kind))
  assert.equal(clothes.length, 36)
  for (const model of ['F38', 'M39']) {
    assert(
      initial.shop.some(
        (s) => s.id === model && s.owned && s.price === 0 && s.equipped === (model === 'M39'),
      ),
    )
    for (const part of ['00', 'head', ...clothes.map((x) => x.value)])
      await access('client/public/wardrobe/' + model + '/' + part + '.webp')
    for (const part of ['07', '25', '26', '27', '29']) {
      for (const lod of ['', 'lite/'])
        await access('client/public/wardrobe/' + model + '/' + lod + part + '.glb')
    }
  }
  assert(clothes.every((s) => s.price >= 0 && s.price <= 600))
  assert.equal(initial.look.wear?.shoes, '33')
  await assert.rejects(buy('wear01'))
  await assert.rejects(equip('wear01'))
  await db.query('update player_points set balance=3000 where user_id=$1', [a])
  await equip('bunny')
  await buy('wear01')
  await assert.rejects(buy('wear01'))
  await assert.rejects(equip('wear01'))
  await equip('F38')
  await equip('wear01')
  await equip('M39')
  assert.deepEqual((await get()).look.wear, { shoes: '33', suit: '01' })
  assert.equal((await get()).gender, initial.gender)
  assert.equal((await get()).balance, 3000 - clothes.find((s) => s.id === 'wear01')!.price)
  assert.equal((await get()).score, 0)
  for (const n of ['08', '12', '22', '25', '07']) {
    await buy('wear' + n)
    await equip('wear' + n)
  }
  assert.deepEqual((await get()).look.wear, { top: '08', pants: '12', shoes: '22', hat: '07' })
  await equip('wear01')
  await equip('wear25')
  assert.deepEqual((await get()).look.wear, { suit: '01', shoes: '22', audio: '25' })
  for (const n of ['01', '22', '25']) await equip('wear' + n)
  assert.deepEqual((await get()).look.wear, { shoes: '33' })
  assert(!(await store.account(b)).shop.some((x) => x.id === 'wear01' && x.owned))
  await assert.rejects(db.exec("update shop_items set price=601 where id='wear01'"))
  await db.exec('set role authenticated')
  await assert.rejects(db.query("select gamebar_private.shop($1,'wear08',false)", [a]))
  await assert.rejects(db.exec('update player_inventory set equipped=false'))
})
