import { expect, test } from '@playwright/test'

const button = (page, name) => page.getByRole('button', { name, exact: true })

function routes(page, respond) {
  return page.route('**/admin/api/v1/**', route => {
    const req = route.request()
    const path = new URL(req.url()).pathname.slice('/admin/api/v1'.length)
    if (path === '/auth/refresh') return route.fulfill({ json: { access_token: 'operator' } })
    return respond(route, path, req.method())
  })
}

test('禁用用户时连接中断，关闭弹窗也会重新查询，不重发写入', async ({ page }) => {
  let writes = 0, reads = 0
  await routes(page, (route, path, method) => {
    if (method === 'POST') {
      writes++
      return route.abort('failed')
    }
    reads++
    return route.fulfill({ json: [{ id: '77', username: 'tester', status: writes ? 'DISABLED' : 'ACTIVE' }] })
  })
  await page.goto('/admin/users')
  await button(page, '禁用').click()
  await page.getByLabel('原因').fill('测试原因')
  await button(page, '确认禁用').click()
  await expect(button(page, '核对最新状态')).toBeVisible()
  await expect(button(page, '确认禁用')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(button(page, '恢复')).toBeVisible()
  expect(writes).toBe(1)
  expect(reads).toBe(2)
})

test('响应头成功但响应正文中断，写入仍需先核对', async ({ page }) => {
  await page.addInitScript(() => {
    const request = window.fetch
    window.fetch = async (url, options) => {
      const response = await request(url, options)
      if (String(url).endsWith('/disable')) {
        response.json = async () => { throw new TypeError('Failed to fetch') }
      }
      return response
    }
  })
  let writes = 0
  await routes(page, (route, path, method) => {
    if (method === 'POST') {
      writes++
      return route.fulfill({ json: { status: 'DISABLED' } })
    }
    return route.fulfill({ json: [{ id: '77', username: 'tester', status: writes ? 'DISABLED' : 'ACTIVE' }] })
  })
  await page.goto('/admin/users')
  await button(page, '禁用').click()
  await page.getByLabel('原因').fill('测试原因')
  await button(page, '确认禁用').click()
  await expect(page.getByRole('alert')).toContainText('无法确认')
  await expect(button(page, '确认禁用')).toBeDisabled()
  await button(page, '核对最新状态').click()
  await expect(button(page, '恢复')).toBeVisible()
  expect(writes).toBe(1)
})

test('角色授权冲突后查询并呈现实际角色，不重复赋权', async ({ page }) => {
  let writes = 0
  await routes(page, (route, path, method) => {
    if (method === 'PUT') {
      writes++
      return route.fulfill({ status: 409, json: { code: 'version_conflict' } })
    }
    return route.fulfill({ json: {
      assigned: writes ? [{ role: 'reader' }] : [], definitions: { reader: ['verification:read'] },
    } })
  })
  await page.goto('/admin/admins/2')
  await button(page, '授予角色').click()
  await button(page, '确认授予').click()
  await expect(button(page, '确认授予')).toBeDisabled()
  await button(page, '核对最新状态').click()
  await expect(button(page, '撤销角色')).toBeVisible()
  expect(writes).toBe(1)
})

test('配置并发编辑时核对服务器版本，保留未确认输入，重新编辑清除已保存提示', async ({ page }) => {
  const sent = []
  const policy = {
    version: 4, verification_months: 12, review_timeout_days: 2,
    max_capacity: 50, review_hours: '工作日', appeal_help: '申请复核',
  }
  await routes(page, (route, path, method) => {
    if (path !== '/policy') return route.fulfill({ json: { enabled: false, recipient_count: 0, version: 1 } })
    if (method === 'PUT') {
      sent.push(route.request().postDataJSON())
      if (sent.length === 1) {
        policy.version = 5
        policy.review_hours = '其他管理员的更改'
        return route.fulfill({ status: 409, json: { code: 'version_conflict' } })
      }
      Object.assign(policy, sent.at(-1), { version: 6 })
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: policy })
  })
  await page.goto('/admin/policy')
  const hours = page.getByLabel('审核时段')
  await hours.fill('周二下午')
  await button(page, '保存配置').click()
  await expect(button(page, '保存配置')).toBeDisabled()
  await button(page, '核对最新状态').click()
  await expect(page.getByText('周二下午', { exact: true })).toBeVisible()
  await expect(hours).toHaveValue('其他管理员的更改')
  expect(sent).toHaveLength(1)
  await hours.fill('周一和周二')
  await button(page, '保存配置').click()
  await expect(page.getByText('运营配置已保存。')).toBeVisible()
  await expect(page.getByText('周二下午', { exact: true })).toHaveCount(0)
  await expect(hours).toBeEnabled()
  await hours.fill('周三')
  await expect(page.getByText('运营配置已保存。')).toHaveCount(0)
  expect(sent.map(item => item.version)).toEqual([4, 5])
})
