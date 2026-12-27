import { expect, test } from '@playwright/test'

const api = '**/admin/api/v1/**'
const detail = { id: '31', user_id: '52', status: 'OPEN', message: '测试反馈', asset_ids: [] }

test('反馈列表慢于轮询周期时保持原请求，切回前台也不叠加读取', async ({ page }) => {
  const slow = Promise.withResolvers()
  let reads = 0
  await page.clock.install()
  await page.route(api, async route => {
    if (route.request().url().endsWith('/auth/refresh')) {
      return route.fulfill({ json: { access_token: 'admin' } })
    }
    reads++
    if (reads === 1) await slow.promise
    return route.fulfill({ json: [detail] })
  })
  await page.goto('/admin/feedback')
  await expect.poll(() => reads).toBe(1)
  await page.clock.fastForward(31000)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  slow.resolve()
  await expect(page.getByText(detail.message)).toBeVisible()
  expect(reads).toBe(1)
  await page.clock.fastForward(31000)
  await expect.poll(() => reads).toBe(2)
})

test('回复长时间没有响应时解除等待，只允许核对，迟到的结果不会覆盖已核对状态', async ({ page }) => {
  const delayed = Promise.withResolvers()
  let writes = 0
  await page.clock.install()
  await page.route(api, async route => {
    const url = route.request().url()
    if (url.endsWith('/auth/refresh')) return route.fulfill({ json: { access_token: 'admin' } })
    if (url.endsWith('/resolve')) {
      writes++
      await delayed.promise
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: detail })
  })
  try {
    await page.goto('/admin/feedback/31')
    await page.getByLabel('回复用户').fill('保留这次输入')
    await page.getByRole('button', { name: '回复并标记已处理' }).click()
    await expect.poll(() => writes).toBe(1)
    await page.clock.fastForward(61000)
    await expect(page.getByRole('alert')).toContainText('超时')
    await expect(page.getByRole('button', { name: '回复并标记已处理' })).toBeDisabled()
    await page.getByRole('button', { name: '核对最新状态' }).click()
    await expect(page.getByLabel('回复用户')).toBeEnabled()
    delayed.resolve()
    await page.clock.fastForward(1000)
    await expect(page.getByLabel('回复用户')).toHaveValue('保留这次输入')
    await expect(page.getByRole('button', { name: '下一条待处理反馈' })).toHaveCount(0)
    expect(writes).toBe(1)
  } finally {
    delayed.resolve()
  }
})

test('关闭再展开联系证据，等待本次权限校验完成才显示内容', async ({ page }) => {
  const slow = Promise.withResolvers()
  let checks = 0
  await page.route(api, async route => {
    if (route.request().url().endsWith('/auth/refresh')) {
      return route.fulfill({ json: { access_token: 'admin' } })
    }
    if (route.request().url().endsWith('/contact')) {
      if (++checks === 1) return route.fulfill({ json: [{ type: 'QQ', value: '首次读取结果' }] })
      await slow.promise
      return route.fulfill({ status: 403, json: { code: 'forbidden' } })
    }
    return route.fulfill({ json: { report: { id: '31', status: 'OPEN', object_type: 'CONTACT' } } })
  })
  await page.goto('/admin/reports/31')
  const show = page.getByRole('button', { name: '专项查看联系证据' })
  const old = page.getByText(/首次读取结果/)
  await show.click()
  await expect(old).toBeVisible()
  await page.getByRole('button', { name: '收起联系证据' }).click()
  await expect(old).toHaveCount(0)
  await show.click()
  await expect.poll(() => checks).toBe(2)
  expect(await old.count()).toBe(0)
  slow.resolve()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(old).toHaveCount(0)
})

test('换号登录后收到旧回复的 401，不以新账号重发操作', async ({ page }) => {
  const slow = Promise.withResolvers()
  const writes = []
  await page.addInitScript(() => {
    const request = window.fetch
    window.replyAttempts = 0
    window.fetch = async (url, options) => {
      if (!String(url).endsWith('/resolve')) return request(url, options)
      window.replyAttempts++
      const response = await request(url, options)
      if (response.status === 401) window.oldReplyReceived = true
      return response
    }
  })
  await page.route(api, async route => {
    const req = route.request()
    if (req.url().endsWith('/auth/refresh')) return route.fulfill({ json: { access_token: 'first' } })
    if (req.url().endsWith('/auth/login')) return route.fulfill({ json: { access_token: 'second' } })
    if (req.url().endsWith('/resolve')) {
      writes.push(req.headers().authorization)
      if (writes.length > 1) return route.fulfill({ status: 204 })
      await slow.promise
      return route.fulfill({ status: 401, json: {} })
    }
    return route.fulfill({ json: detail })
  })
  await page.goto('/admin/feedback/31')
  await page.getByLabel('回复用户').fill('仅第一个账号提交')
  await page.getByRole('button', { name: '回复并标记已处理' }).click()
  await expect.poll(() => writes.length).toBe(1)
  await page.evaluate(() => {
    const channel = new BroadcastChannel('teamup.admin')
    channel.postMessage('logout')
    channel.close()
  })
  await page.getByLabel('管理员账号').fill('second')
  await page.locator('[name=password]').fill('test-password')
  await page.getByRole('button', { name: '登录后台' }).click()
  await expect(page.getByLabel('回复用户')).toHaveValue('')
  slow.resolve()
  await page.waitForFunction(() => window.oldReplyReceived)
  expect(await page.evaluate(() => window.replyAttempts)).toBe(1)
  expect(writes).toEqual(['Bearer first'])
  await expect(page.getByLabel('回复用户')).toBeVisible()
})

test('同一会话的并发 401 只刷新一次并使用续期后的凭证', async ({ page }) => {
  let refreshes = 0
  const retried = []
  await page.route(api, async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname.split('/').at(-1)
    if (path === 'refresh') return route.fulfill({ json: { access_token: ++refreshes === 1 ? 'expired' : 'valid' } })
    if (req.headers().authorization === 'Bearer expired') return route.fulfill({ status: 401, json: {} })
    retried.push(path)
    return route.fulfill({ json: [] })
  })
  await page.goto('/admin/recruitments')
  await expect(page.getByText('暂无符合条件的记录')).toBeVisible()
  await expect.poll(() => retried.sort()).toEqual(['cities', 'recruitments', 'schools'])
  expect(refreshes).toBe(2)
})
