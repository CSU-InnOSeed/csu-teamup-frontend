import { expect, test } from '@playwright/test'

test('管理端仅恢复管理员会话，支持登录、审核页刷新和退出', async ({ page }) => {
  const studentRequests = []
  let loggedIn = false
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/admin/api/v1/')) studentRequests.push(path)
    if (path.endsWith('/auth/login')) loggedIn = true
    if (path.endsWith('/auth/logout')) {
      loggedIn = false
      return route.fulfill({ status: 204 })
    }
    if (!loggedIn) return route.fulfill({ status: 401, json: {} })
    if (path.includes('/auth/')) return route.fulfill({ json: { access_token: 'test-admin' } })
    return route.fulfill({ json: path.endsWith('/verification-requests') ? [] : {} })
  })
  await page.goto('/')
  await expect(page).toHaveURL(/\/admin\/$/)
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/$/)
  await page.getByLabel('管理员账号').fill('reviewer')
  await page.getByLabel('密码').fill('test-password')
  await page.getByRole('button', { name: '登录后台' }).click()
  await expect(page.getByRole('heading', { name: '工作概览' })).toBeVisible()
  await page.getByRole('link', { name: '校园认证' }).click()
  await page.reload()
  await expect(page).toHaveURL(/\/admin\/verification-requests$/)
  await expect(page.getByRole('navigation', { name: '运营导航' })).toBeVisible()
  await page.getByRole('button', { name: '退出' }).click()
  await expect(page.getByLabel('管理员账号')).toBeVisible()
  expect(studentRequests).toEqual([])
})
