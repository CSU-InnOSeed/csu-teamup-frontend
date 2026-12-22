import { test, expect, button, link } from './fixture.mjs'

async function discovery(app, user, allowed = true) {
  await app.rows("update cities set name='长沙' where id=2001")
  const page = await app.page(user, true)
  await page.context().setGeolocation({ longitude: 112.9388, latitude: 28.2282 })
  await page.context().grantPermissions(allowed ? ['geolocation'] : [])
  const feeds = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/v1/recruitments') feeds.push(Object.fromEntries(url.searchParams))
  })
  return { page, feeds }
}

test('未认证时按设备所在城市筛选，旧链接、搜索和分类不会覆盖定位', async ({ app }) => {
  const { page, feeds } = await discovery(app, 7)
  const nearby = await app.publish({ title: '球场约球', visibility: 'PUBLIC' })
  const distant = await app.publish({ title: '异地约球', visibility: 'PUBLIC' }, 6)
  await page.goto('/?scope=city&city_id=2002&q=球')
  await expect(page.locator('.school-picker')).toHaveText('长沙')
  await expect(link(page, nearby.title)).toBeVisible()
  await expect(link(page, distant.title)).toHaveCount(0)
  await button(page, '运动').click()
  await expect.poll(() => feeds).toEqual([
    { scope: 'city', city_id: '2001', q: '球' },
    { scope: 'city', city_id: '2001', q: '球', category: 'SPORT' },
  ])
  await page.locator('.school-picker').click()
  await button(page, '全国').click()
  await expect(link(page, distant.title)).toBeVisible()
  expect(feeds.at(-1)).toEqual({ scope: 'all', category: 'SPORT', q: '球' })
  await expect(page).not.toHaveURL(/city_id/)
  await page.locator('.school-picker').click()
  await button(page, '自动定位').click()
  await expect(link(page, nearby.title)).toBeVisible()
  await expect(link(page, distant.title)).toHaveCount(0)
  expect(feeds.at(-1)).toEqual({ scope: 'city', city_id: '2001', category: 'SPORT', q: '球' })
})

test('已认证时跳过设备定位，直接按认证校区所在城市筛选', async ({ app }) => {
  const { page, feeds } = await discovery(app, 6)
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = () => { window.locationRequested = true }
  })
  await page.goto('/?scope=city&city_id=2001')
  await expect(page.locator('.school-picker')).toHaveText('南江市')
  await expect(page.locator('.feed-empty')).toBeVisible()
  expect(await page.evaluate(() => window.locationRequested)).toBeUndefined()
  expect(feeds).toEqual([{ scope: 'city', city_id: '2002' }])
  await page.goto('/?scope=school&school_id=3003&campus_id=4003')
  await expect(page.locator('.feed-empty')).toBeVisible()
  await page.locator('.school-picker').click()
  await button(page, '全国').click()
  await expect(page).toHaveURL(/\?scope=all$/)
  await expect.poll(() => feeds.at(-1)).toEqual({ scope: 'all' })
  await page.locator('.school-picker').click()
  await button(page, '认证校区所在城市').click()
  await expect.poll(() => feeds.at(-1)).toEqual({ scope: 'city', city_id: '2002' })
  expect(await page.evaluate(() => window.locationRequested)).toBeUndefined()
})

test('游客手动选择全国后，切换分类、搜索和刷新均保留全国且不再定位', async ({ app }) => {
  const { page, feeds } = await discovery(app, null)
  await page.goto('/')
  await expect(page.locator('.school-picker')).toHaveText('长沙')
  await page.locator('.school-picker').click()
  await button(page, '全国').click()
  await button(page, '运动').click()
  await page.getByRole('searchbox').fill('球')
  await page.getByRole('searchbox').press('Enter')
  const expected = { scope: 'all', category: 'SPORT', q: '球' }
  await expect.poll(() => feeds.at(-1)).toEqual(expected)
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = () => { window.locationRequested = true }
  })
  await page.reload()
  await expect(page.locator('.feed-empty')).toBeVisible()
  await expect(page.locator('.school-picker')).toHaveText('全国')
  expect(feeds.at(-1)).toEqual(expected)
  expect(await page.evaluate(() => window.locationRequested)).toBeUndefined()
})

test('游客拒绝定位时浏览全国公开招募，重新授权后切换为所在城市', async ({ app }) => {
  const { page, feeds } = await discovery(app, null, false)
  await page.goto('/?scope=school&school_id=3001')
  await expect(page.locator('.school-picker')).toHaveText('全国')
  await expect(page.locator('.feed-empty')).toBeVisible()
  expect(feeds).toEqual([{ scope: 'all' }])
  await page.context().grantPermissions(['geolocation'])
  await expect(page.locator('.school-picker')).toHaveText('长沙')
  await expect.poll(() => feeds.at(-1)).toEqual({ scope: 'city', city_id: '2001' })
})
