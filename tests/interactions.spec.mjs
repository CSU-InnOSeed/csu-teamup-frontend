import { expect, test } from '@playwright/test'

const button = (page, name) => page.getByRole('button', { name, exact: true })

async function mockAdmin(page, respond) {
  await page.route('**/admin/api/v1/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname.slice('/admin/api/v1'.length)
    const json = path === '/auth/refresh'
      ? { access_token: 'test-admin' }
      : await respond(path, url.searchParams, route.request())
    return route.fulfill(json === undefined ? { status: 204 } : { json })
  })
}

test('认证列表区分默认待审与显式全部，详情返回保留页码和筛选', async ({ page }) => {
  const filters = []
  await mockAdmin(page, (path, params) => {
    if (path.endsWith('/42')) return { verification: { id: '42', status: 'PENDING' }, document: {} }
    filters.push([params.get('status'), params.get('offset'), params.get('limit')])
    return [{ id: '42', status: 'PENDING' }]
  })
  await page.goto('/admin/verification-requests?offset=21&status=unknown')
  await expect(page.getByRole('link', { name: '查看' })).toBeVisible()
  await page.goto('/admin/verification-requests?status=&offset=20')
  await page.getByRole('link', { name: '查看' }).click()
  await page.getByRole('link', { name: '返回列表' }).click()
  await expect(page.getByLabel('状态')).toHaveValue('')
  await expect(page.getByRole('link', { name: '查看' })).toBeVisible()
  expect(filters).toEqual([['PENDING', '0', '21'], [null, '20', '21'], [null, '20', '21']])
})

test('招募切换状态同时应用学校、城市和分类，重置后清除条件', async ({ page }) => {
  await mockAdmin(page, path => {
    if (path === '/schools') return [{ id: '7', name: '测试学校' }]
    if (path === '/cities') return [{ id: '3', name: '测试城市' }]
    return []
  })
  await page.goto('/admin/recruitments?offset=20')
  await page.getByLabel('学校').selectOption('7')
  await page.getByLabel('城市').selectOption('3')
  await page.getByLabel('分类').selectOption('SPORT')
  const query = page.waitForRequest(req => req.url().includes('/recruitments?status=OPEN'))
  await page.getByLabel('状态').selectOption('OPEN')
  expect(Object.fromEntries(new URL((await query).url()).searchParams)).toMatchObject({
    category: 'SPORT', school_id: '7', city_id: '3', offset: '0',
  })
  await button(page, '重置筛选').click()
  await expect(page).toHaveURL(/\/admin\/recruitments$/)
  await expect(page.getByLabel('学校')).toHaveValue('')
})

test('审计范围和条件刷新后保留，切回本人时清除全局操作人', async ({ page }) => {
  await mockAdmin(page, () => [])
  await page.goto('/admin/audit')
  await page.getByLabel('可查询范围').selectOption('all')
  await page.getByLabel('操作人编号').fill('12')
  await page.getByLabel('对象编号').fill('34')
  await page.getByLabel('动作').fill('  review  ')
  await button(page, '查询').click()
  await expect(page).toHaveURL(/actor_id=12/)
  await page.reload()
  await expect(page.getByLabel('操作人编号')).toHaveValue('12')
  await expect(page.getByLabel('对象编号')).toHaveValue('34')
  await expect(page.getByLabel('动作')).toHaveValue('review')
  await page.getByLabel('可查询范围').selectOption('mine')
  await expect(page).toHaveURL(/\/admin\/audit$/)
  await expect(page.getByLabel('操作人编号')).toHaveCount(0)
})

test('字典整页无多余翻页，存在第 21 条时再开放下一页', async ({ page }) => {
  let total = 20
  await mockAdmin(page, (_, params) => {
    const offset = Number(params.get('offset'))
    return Array.from({ length: total }, (_, i) => ({ id: String(i + 1), name: '城市' + (i + 1) }))
      .slice(offset, offset + Number(params.get('limit')))
  })
  await page.goto('/admin/dictionary')
  await expect(page.getByText('城市20')).toBeVisible()
  await expect(button(page, '下一页')).toHaveCount(0)
  total++
  await page.reload()
  await button(page, '下一页').click()
  await expect(page.getByText('城市21')).toBeVisible()
  await expect(button(page, '下一页')).toBeDisabled()
})

test('退回认证拒绝空白，改选通过后清除错误，提交时不能误关', async ({ page }) => {
  let release
  const pending = new Promise(resolve => { release = resolve })
  let submissions = 0
  await mockAdmin(page, async (path, _, req) => {
    if (req.method() === 'POST') {
      submissions++
      await pending
      return
    }
    return {
      verification: { id: '42', user_id: '1', status: submissions ? 'APPROVED' : 'PENDING', version: 1 },
      document: { name: '测试申请人', student_no: '123' }, asset_ids: [],
    }
  })
  await page.goto('/admin/verification-requests/42')
  await button(page, '退回材料').click()
  await page.getByLabel('处理说明').fill('   ')
  await button(page, '确认提交').click()
  await expect(page.getByRole('alert')).toContainText('空格')
  await button(page, '关闭').click()
  await button(page, '通过审核').click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await button(page, '确认提交').click()
  await expect(button(page, '关闭')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  release()
  await expect(button(page, '撤销用户认证')).toBeVisible()
  expect(submissions).toBe(1)
})

test('核对日期后取消更正不会影响普通通过，清空日期必须说明原因', async ({ page }) => {
  const submissions = []
  await mockAdmin(page, (path, _, req) => {
    if (req.method() === 'POST') {
      submissions.push(req.postDataJSON())
      return
    }
    return {
      verification: {
        id: '42', user_id: '1', status: submissions.length ? 'APPROVED' : 'PENDING', version: 1,
        card_expires_at: '2099-01-01T15:59:59Z',
      },
      document: { name: '测试申请人', student_no: '123' }, asset_ids: [],
    }
  })
  await page.goto('/admin/verification-requests/42')
  await button(page, '通过审核').click()
  await page.getByRole('radio', { name: '清空日期' }).check()
  await page.getByLabel('更正原因').fill('   ')
  await button(page, '清空日期并通过').click()
  await expect(page.getByRole('alert')).toContainText('更正原因')
  await button(page, '关闭').click()
  await button(page, '通过审核').click()
  await expect(page.getByRole('radio', { name: '保留原值' })).toBeChecked()
  await button(page, '确认提交').click()
  await expect(button(page, '撤销用户认证')).toBeVisible()
  expect(submissions).toEqual([{ version: 1, reason: '' }])
})

test('变更管理员角色前显示对象，取消不提交，确认后更新角色', async ({ page }) => {
  let granted = false
  await mockAdmin(page, (path, _, req) => {
    if (req.method() === 'PUT') {
      granted = path === '/admins/52/roles/VERIFIER'
      return
    }
    return { assigned: granted ? [{ role: 'VERIFIER' }] : [], definitions: { VERIFIER: ['verify'] } }
  })
  await page.goto('/admin/admins/52')
  await button(page, '授予角色').click()
  await expect(page.getByRole('dialog')).toContainText('管理员 52 的 VERIFIER')
  await button(page, '关闭').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(granted).toBe(false)
  await button(page, '授予角色').click()
  await button(page, '确认授予').click()
  await expect(button(page, '撤销角色')).toBeVisible()
})

test('举报图片可放大，点击遮罩关闭预览', async ({ page }) => {
  await mockAdmin(page, () => ({ report: { id: '1', status: 'OPEN' }, asset_ids: ['11'] }))
  await page.route('**/reports/1/assets/11', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="45"/></svg>',
  }))
  await page.goto('/admin/reports/1')
  await button(page, '预览举报证据').click()
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
