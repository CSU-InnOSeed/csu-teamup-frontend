import { expect, test } from '@playwright/test'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const summary = page => page.getByRole('region', { name: '用户概况' })
const counts = {
  pending_verifications: 12, overdue_verifications: 3, open_reports: 2, open_feedback: 4,
  deletion_requests: 1, active_recruitments: 37, asset_cleanup_failures: 0,
}

function users(empty = false) {
  const daily = Array.from({ length: 30 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 11, 3 + i)).toISOString().slice(0, 10),
    count: empty ? 0 : i,
  }))
  const period = (days, previous) => ({
    count: daily.slice(-days).reduce((sum, day) => sum + day.count, 0),
    previous: empty ? 0 : previous,
  })
  return {
    as_of: '2027-01-01T00:05:00+08:00',
    total: empty ? 0 : 10382, verified: empty ? 0 : 7651,
    today: period(1, 0), last_7d: period(7, 200), last_30d: period(30, 435), daily,
  }
}

async function mockDashboard(page, respond) {
  const paths = []
  await page.route('**/admin/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.slice('/admin/api/v1'.length)
    paths.push(path)
    if (path === '/auth/refresh') return route.fulfill({ json: { access_token: 'test-admin' } })
    if (path === '/overview') return route.fulfill({ json: counts })
    if (path === '/stats/users') return route.fulfill(respond())
    return route.fulfill({ json: [] })
  })
  await page.goto('/admin/')
  return paths
}

test('首页展示北京时间、同期差和连续注册趋势，只有展开后才请求详细分析', async ({ page }) => {
  const paths = await mockDashboard(page, () => ({ json: users() }))
  await expect(page.getByRole('link', { name: '工作概览' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByText(/更新于.*1月1日 00:05:00/)).toBeVisible()
  const kpis = summary(page)
  await expect(kpis).toContainText('10,382')
  await expect(kpis).toContainText('有效认证 7,651 人')
  await expect(kpis).toContainText('较昨日同期 +29 人')
  await expect(kpis).toContainText('较前 7 天同期 -18 人')
  await expect(kpis).toContainText('较前 30 天同期 持平')
  const chart = page.getByRole('slider')
  await expect(chart).toHaveAttribute('aria-valuetext', '2027-01-01 新增 29 人')
  await chart.press('ArrowLeft')
  await expect(chart).toHaveAttribute('aria-valuetext', '2026-12-31 新增 28 人')
  await button(page, '近 30 天').click()
  await chart.press('Home')
  await expect(chart).toHaveAttribute('aria-valuetext', '2026-12-03 新增 0 人')
  await chart.press('End')
  await expect(chart).toHaveAttribute('aria-valuenow', '30')
  expect(paths).not.toContain('/stats')
  expect(paths).not.toContain('/stats/weekly')
  expect(paths.filter(path => path === '/stats/users')).toHaveLength(1)
  await button(page, '统计口径').click()
  await expect(page.getByText(/之后注销不扣减/)).toBeVisible()
  await expect(page.getByRole('link', { name: /待审认证/ })).toContainText('超 24 小时 3 条')
  await page.getByRole('link', { name: /待处理反馈/ }).click()
  await expect(page.getByLabel('状态')).toHaveValue('OPEN')
})

test('返回后台时焦点和可见性事件共用一次刷新，手动刷新仍能取新数据', async ({ page }) => {
  let total = 11000
  await mockDashboard(page, () => ({ json: { ...users(), total } }))
  await expect(summary(page)).toContainText('11,000')
  total = 11001
  const requests = await page.evaluate(() => {
    // 在浏览器发起请求时计数，被后一次刷新取消的请求可能到不了服务端。
    const original = window.fetch
    const calls = []
    window.fetch = (input, options) => {
      calls.push(new URL(input, location.href).pathname)
      return original(input, options)
    }
    try {
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('focus'))
    } finally {
      window.fetch = original
    }
    return calls
  })
  expect(requests.filter(path => path.endsWith('/stats/users'))).toHaveLength(1)
  expect(requests.filter(path => path.endsWith('/overview'))).toHaveLength(1)
  await expect(summary(page)).toContainText('11,001')
  total = 11002
  await button(page, '刷新').click()
  await expect(summary(page)).toContainText('11,002')
})

test('展开明细按加入方式展示首次响应，审核时长和待审数量分开计算', async ({ page }) => {
  await mockDashboard(page, () => ({ json: users() }))
  let reviews = 14
  const distribution = sample => ({ sample, median_seconds: 90, p90_seconds: 3600 })
  await page.route('**/admin/api/v1/stats', route => route.fulfill({ json: {
    category: [],
    first_response: { APPLICATION: distribution(92), DIRECT: distribution(11) },
    application_wait: distribution(84), verification_wait: distribution(reviews),
    pending_applications: { count: 4, oldest_seconds: 600 },
    contact_usage_7d: { used: 0, eligible: 0 },
    application_acceptance_7d: { accepted: 8, eligible: 10 },
    organizer_reuse_30d: { reused: 1, eligible: 2 },
    verification_decisions: { reviewed: reviews, rejected: 3 },
  } }))
  await button(page, '查看明细').click()
  const row = label => page.getByRole('row').filter({ hasText: label })
  await expect(row('申请制首次响应')).toContainText('92')
  await expect(row('直接加入首次响应')).toContainText('11')
  await expect(row('校园认证审核')).toContainText('14')
  await expect(row('7 日内查看或复制联系方式')).toContainText('无样本')
  await expect(row('7 日内申请通过')).toContainText('80.0%')
  await expect(page.getByText('待处理加入申请 4 条，最长等待 10 分钟。')).toBeVisible()
  reviews = 15
  await button(page, '刷新').click()
  await expect(row('校园认证审核')).toContainText('15')
  await button(page, '收起明细').click()
  await expect(row('校园认证审核')).toHaveCount(0)
})

test('未更新服务时待办仍可用，重试、零数据和刷新失败分别显示', async ({ page }) => {
  let result = { status: 404, json: {} }
  await mockDashboard(page, () => result)
  await expect(page.getByRole('alert')).toContainText('暂未提供用户统计')
  await expect(summary(page)).toHaveCount(0)
  await expect(page.getByRole('link', { name: /待注销账号/ })).toBeVisible()
  result = { json: users(true) }
  await button(page, '重试').click()
  await expect(page.getByText('近 7 天暂无新增用户')).toBeVisible()
  await expect(summary(page)).toContainText('有效认证 0 人')
  await button(page, '近 30 天').click()
  await expect(page.getByText('近 30 天暂无新增用户')).toBeVisible()
  result = { json: users() }
  await button(page, '刷新').click()
  await expect(summary(page)).toContainText('10,382')
  result = { status: 500, json: {} }
  await button(page, '刷新').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByText(/上次更新/)).toBeVisible()
  await expect(summary(page)).toContainText('10,382')
  result = { status: 403, json: {} }
  await button(page, '重试').click()
  await expect(summary(page)).toHaveCount(0)
})

test('窄屏触摸选择日期，切换 7 天和 30 天不撑宽页面', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 320, height: 760 }, hasTouch: true, isMobile: true })
  try {
    await mockDashboard(page, () => ({ json: users() }))
    await expect(page.getByRole('link', { name: /待审认证/ })).toBeInViewport()
    const chart = page.getByRole('slider')
    for (const [range, date] of [[7, '2026-12-26'], [30, '2026-12-03']]) {
      await button(page, `近 ${range} 天`).tap()
      await chart.tap({ position: { x: 2, y: 20 } })
      await expect(chart).toHaveAttribute('aria-valuetext', new RegExp('^' + date))
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    }
  } finally {
    await page.close()
  }
})
