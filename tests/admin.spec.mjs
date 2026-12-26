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

test('登录后才下载业务页面，加载中断后可以在原地址重试', async ({ page }) => {
  let signedIn = false
  await page.route('**/admin/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/login')) signedIn = true
    if (!signedIn) return route.fulfill({ status: 401, json: {} })
    if (path.includes('/auth/')) return route.fulfill({ json: { access_token: 'test-admin' } })
    return route.fulfill({ json: {} })
  })
  await page.goto('/admin/')
  await page.getByLabel('管理员账号').fill('reviewer')
  await page.getByLabel('密码').fill('test-password')
  await page.route('**/*.js', route => route.abort())
  await page.getByRole('button', { name: '登录后台' }).click()
  await expect(page.getByRole('alert')).toContainText('后台页面加载失败')
  await page.unroute('**/*.js')
  await page.getByRole('button', { name: '重试' }).click()
  await expect(page.getByRole('heading', { name: '工作概览' })).toBeVisible()
  await expect(page).toHaveURL(/\/admin\/$/)
})

for (const first of [false, true]) {
  test(first ? '首次改密、刷新并重登后回到原申请' : '从邮件登录直达原申请，保留筛选和锚点', async ({ page }) => {
    let mustChange = first
    let signedIn = false
    const detail = '/admin/verification-requests/42?status=PENDING&offset=20#document'
    await page.route('**/admin/api/v1/**', route => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/auth/login')) signedIn = true
      if (!signedIn) return route.fulfill({ status: 401, json: {} })
      if (path.endsWith('/auth/password')) {
        mustChange = false
        signedIn = false
        return route.fulfill({ status: 204 })
      }
      if (path.includes('/auth/')) {
        return route.fulfill({ json: { access_token: 'test-only', must_change_password: mustChange } })
      }
      if (mustChange || !path.endsWith('/verification-requests/42')) return route.fulfill({ status: 403 })
      return route.fulfill({ json: {
        verification: { id: '42', status: 'PENDING', version: 1 },
        document: { name: '测试申请人', student_no: '123' }, asset_ids: [],
      } })
    })
    async function login(password) {
      await page.getByLabel('管理员账号').fill('reviewer')
      await page.locator('input[name=password]').fill(password)
      await page.getByRole('button', { name: '登录后台' }).click()
    }
    await page.goto(detail)
    await login('test-password')
    if (first) {
      await page.locator('[name=current_password]').fill('test-password')
      await page.locator('[name=new_password]').fill('changed-password')
      await page.locator('[name=confirmation]').fill('changed-password')
      await page.getByRole('button', { name: '更新密码并重新登录' }).click()
      await expect(page.getByLabel('管理员账号')).toBeVisible()
      await expect(page).toHaveURL(detail)
      await page.reload()
      await login('changed-password')
    }
    await expect(page.getByRole('heading', { name: '申请单 42' })).toBeVisible()
    await expect(page).toHaveURL(detail)
    await page.reload()
    await expect(page.getByRole('heading', { name: '申请单 42' })).toBeVisible()
    await expect(page).toHaveURL(detail)
  })
}

test('返回学生端进行整页跳转，不触发后台兜底路由', async ({ page }) => {
  await page.route('**/admin/api/v1/**', route => route.fulfill({ status: 401, json: {} }))
  await page.goto('/admin/')
  const back = page.getByRole('link', { name: '返回学生端' })
  const student = new URL(await back.getAttribute('href'), page.url())
  expect(student.pathname).toBe('/')
  if (process.env.VITE_STUDENT_URL) expect(student.origin).toBe(new URL(process.env.VITE_STUDENT_URL).origin)
  await page.route(student.href, route => route.fulfill({ contentType: 'text/html', body: '<main>Student</main>' }))
  await back.click()
  await expect(page.locator('main')).toHaveText('Student')
  await expect(page).toHaveURL(student.href)
})
