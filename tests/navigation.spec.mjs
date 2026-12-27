import { expect, test } from '@playwright/test'

const rows = Array.from({ length: 20 }, (_, i) => ({
  id: String(i + 41), user_id: String(i + 70), status: 'PENDING', version: 1,
  applicant_nickname: i ? '同学' + i : '测试长昵称' + 'abc'.repeat(18),
  school_name: '某校区名称较长的测试大学', campus_name: '新校区',
  created_at: '2020-02-02T00:00:00Z', review_by: '2020-02-04T00:00:00Z',
}))
const button = (page, name) => page.getByRole('button', { name, exact: true })

async function routes(page) {
  await page.route('**/admin/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/refresh')) return route.fulfill({ json: { access_token: 'reviewer' } })
    if (path.endsWith('/verification-requests')) return route.fulfill({ json: rows })
    if (path.includes('/verification-requests/')) {
      return route.fulfill({ json: {
        verification: rows.find(row => path.endsWith('/' + row.id)), document: {}, asset_ids: [],
      } })
    }
    if (path.endsWith('/users')) return route.fulfill({ json: [{
      id: '1', username: 'long-name-'.repeat(9), email: 'x'.repeat(80), nickname: '用户',
      pending_username: '重命名'.repeat(11), username_request_id: '21', status: 'ACTIVE',
    }] })
    return route.fulfill({ json: [] })
  })
}

for (const width of [320, 390, 820, 1024, 1360]) {
  test('队列和长用户名在视口内可读可操作（' + width + 'px）', async ({ page }) => {
    await routes(page)
    await page.setViewportSize({ width, height: 768 })
    await page.goto('/admin/verification-requests')
    const first = page.getByRole('link', { name: '查看' }).first()
    await expect(first).toBeVisible()
    await expect(page.getByText('等待超 24 小时').first()).toBeVisible()
    await expect(page.getByRole('table', { name: '校园认证' })).toBeVisible()
    const rect = await first.boundingBox()
    expect(rect.x + rect.width).toBeLessThanOrEqual(width)
    expect(rect.height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.goto('/admin/users')
    await expect(button(page, '禁用')).toBeVisible()
    const outside = await page.locator('main button').evaluateAll(nodes =>
      nodes.filter(node => node.getBoundingClientRect().right > innerWidth + 1).map(node => node.textContent))
    expect(outside).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

test('手机导航保留全部入口、当前栏目和键盘退出焦点', async ({ page }) => {
  await routes(page)
  await page.setViewportSize({ width: 320, height: 620 })
  await page.goto('/admin/verification-requests/41')
  const menu = button(page, '导航')
  await menu.click()
  const dialog = page.getByRole('dialog', { name: '运营导航' })
  await expect(dialog.getByRole('navigation').getByRole('link')).toHaveCount(13)
  await expect(dialog.getByRole('link', { name: '校园认证' })).toHaveAttribute('aria-current', 'page')
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0)
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await menu.click()
  await dialog.getByRole('link', { name: '用户管理' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveTitle('用户管理 · 麓伴运营后台')
  await expect(button(page, '禁用')).toBeVisible()
})

test('长列表进入详情后从页首阅读，返回原行继续处理', async ({ page }) => {
  await routes(page)
  await page.setViewportSize({ width: 1360, height: 650 })
  await page.goto('/admin/verification-requests?status=PENDING')
  const link = page.getByRole('link', { name: '查看' }).last()
  await link.click()
  await expect(page.getByRole('heading', { name: '申请单 60' })).toBeInViewport()
  await page.getByRole('link', { name: '返回列表' }).click()
  await expect(link).toBeFocused()
  await expect(link).toBeInViewport()
  await expect(page).toHaveURL(/verification-requests\?status=PENDING$/)
})

test('登录页显示和隐藏密码只改变当前输入框，不提交表单', async ({ page }) => {
  let attempts = 0
  await page.route('**/admin/api/v1/**', route => {
    if (route.request().url().endsWith('/auth/login')) attempts++
    return route.fulfill({ status: 401, json: {} })
  })
  await page.goto('/admin/')
  const password = page.getByLabel('密码')
  await password.fill('test-password')
  await button(page, '显示密码').click()
  await expect(password).toHaveAttribute('type', 'text')
  await button(page, '隐藏密码').click()
  await expect(password).toHaveAttribute('type', 'password')
  await expect(password).toHaveValue('test-password')
  expect(attempts).toBe(0)
})
