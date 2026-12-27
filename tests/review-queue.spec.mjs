import { expect, test } from '@playwright/test'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const verification = (id, status = 'PENDING', version = 1) => ({
  verification: { id, status, user_id: '21', version, created_at: '2026-12-20T11:00:00Z' },
  applicant_nickname: '同学' + id, document: { name: '申请人' + id, student_no: 'DEMO' + id }, asset_ids: [],
})
const feedback = (id, status = 'OPEN') => ({
  id, status, user_id: '17', message: '测试反馈' + id, asset_ids: [], created_at: '2026-12-20T11:00:00Z',
})

async function mock(page, respond) {
  await page.route('**/admin/api/v1/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname.slice('/admin/api/v1'.length)
    if (path === '/auth/refresh') return route.fulfill({ json: { access_token: 'admin' } })
    const result = await respond(path, url.searchParams, request)
    if (result === 'offline') return route.abort('failed')
    if (result === undefined) return route.fulfill({ status: 204 })
    if (result.http) return route.fulfill({ status: result.http, json: { code: result.code, request_id: 'review-test' } })
    return route.fulfill({ json: result })
  })
}

test('按原页继续审核，跳过刚处理和已失效的记录，不预读详情或自动提交', async ({ page }) => {
  const writes = [], reads = [], lists = []
  await mock(page, (path, params, req) => {
    if (req.method() === 'POST') {
      writes.push([path, req.postDataJSON()])
      return
    }
    if (path === '/verification-requests') {
      lists.push([params.get('status'), params.get('offset')])
      return (writes.length ? ['40', '43', '44'] : ['40', '41', '42', '43', '44'])
        .map(id => verification(id).verification)
    }
    const id = path.split('/').at(-1)
    reads.push(id)
    return verification(id, id === '41' && writes.length ? 'APPROVED' : 'PENDING')
  })
  await page.goto('/admin/verification-requests?status=PENDING&offset=20')
  await page.getByRole('link', { name: '查看' }).nth(1).click()
  await button(page, '通过审核').click()
  await page.getByLabel('处理说明').fill('核对通过')
  await button(page, '确认提交').click()
  await expect(button(page, '下一条待审核')).toBeVisible()
  expect(lists).toHaveLength(1)
  expect(reads).toEqual(['41', '41'])
  await button(page, '下一条待审核').click()
  await expect(page.getByRole('heading', { name: '申请单 43' })).toBeVisible()
  await expect(page).toHaveURL(/\/verification-requests\/43\?status=PENDING&offset=20$/)
  await expect(button(page, '下一条待审核')).toHaveCount(0)
  await button(page, '退回材料').click()
  await expect(page.getByLabel('处理说明')).toHaveValue('')
  expect(lists).toEqual([['PENDING', '20'], ['PENDING', '20']])
  expect(reads).toEqual(['41', '41', '43'])
  expect(writes).toEqual([['/verification-requests/41/approve', { version: 1, reason: '核对通过' }]])
})

test('版本冲突后锁住旧决定，核对仍为待审时保留说明并使用新版本', async ({ page }) => {
  const writes = []
  let reads = 0
  await mock(page, (path, params, req) => {
    if (req.method() === 'POST') {
      writes.push(req.postDataJSON())
      if (writes.length === 1) return { http: 409, code: 'version_conflict' }
      return
    }
    return verification('42', writes.length === 2 ? 'REJECTED' : 'PENDING', ++reads)
  })
  await page.goto('/admin/verification-requests/42')
  await button(page, '退回材料').click()
  await page.getByLabel('处理说明').fill('请补充校区信息')
  await button(page, '确认提交').click()
  await expect(page.getByRole('alert')).toContainText('已被修改')
  await expect(button(page, '通过审核')).toBeDisabled()
  await expect(button(page, '退回材料')).toBeDisabled()
  expect(reads).toBe(1)
  await button(page, '核对最新状态').click()
  await button(page, '退回材料').click()
  await expect(page.getByLabel('处理说明')).toHaveValue('请补充校区信息')
  await button(page, '确认提交').click()
  await expect(button(page, '下一条待审核')).toBeVisible()
  expect(writes).toEqual([{ reason: '请补充校区信息', version: 1 }, { reason: '请补充校区信息', version: 2 }])
})

test('确认成功但详情短暂落后时不重复审批，队列为空给出明确反馈', async ({ page }) => {
  let reads = 0, writes = 0
  await mock(page, (path, params, req) => {
    if (req.method() === 'POST') { writes++; return }
    if (path === '/verification-requests') return [verification('42').verification]
    return verification('42', ++reads < 3 ? 'PENDING' : 'APPROVED')
  })
  await page.goto('/admin/verification-requests/42')
  await button(page, '通过审核').click()
  await button(page, '确认提交').click()
  await expect(button(page, '核对最新状态')).toBeVisible()
  await expect(button(page, '通过审核')).toBeDisabled()
  await button(page, '核对最新状态').click()
  await button(page, '下一条待审核').click()
  await expect(page.getByText('当前队列已处理完')).toBeVisible()
  expect(writes).toBe(1)
  expect(reads).toBe(3)
})

test('反馈发送中断后只读核对，保留当前草稿，继续下一条时清空', async ({ page }) => {
  let writes = 0, lists = 0
  await mock(page, (path, params, req) => {
    if (req.method() === 'POST') {
      if (++writes === 1) return 'offline'
      return
    }
    if (path === '/feedback') {
      if (++lists === 1) return { http: 503 }
      return params.get('offset') === '20' ? [] : [feedback('31')]
    }
    if (path === '/feedback/31') return feedback('31')
    return feedback('32', writes === 2 ? 'RESOLVED' : 'OPEN')
  })
  await page.goto('/admin/feedback/32?offset=20')
  await page.getByLabel('回复用户').fill('回复仅针对 32')
  const send = button(page, '回复并标记已处理')
  await send.click()
  await expect(page.getByRole('alert')).toContainText('无法确认')
  await expect(send).toBeDisabled()
  await button(page, '核对最新状态').click()
  await expect(page.getByLabel('回复用户')).toHaveValue('回复仅针对 32')
  expect(writes).toBe(1)
  await send.click()
  await button(page, '下一条待处理反馈').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await button(page, '下一条待处理反馈').click()
  await expect(page.getByText('测试反馈31')).toBeVisible()
  await expect(page.getByLabel('回复用户')).toHaveValue('')
  await expect(page).toHaveURL(/\/feedback\/31$/)
  expect(lists).toBe(3)
  expect(writes).toBe(2)
})

test('举报开始处理后仍可结案，只有终态才提供下一条未结工单', async ({ page }) => {
  const decisions = []
  let queueStatus = ''
  await mock(page, (path, params, req) => {
    if (req.method() === 'POST') {
      decisions.push(req.postDataJSON())
      return
    }
    if (path === '/reports') {
      queueStatus = params.get('status')
      return [{ id: '1', status: 'RESOLVED' }, { id: '2', status: 'IN_REVIEW' }]
    }
    const id = path.split('/').at(-1)
    const status = id === '1' ? decisions.at(-1)?.status || 'OPEN' : 'IN_REVIEW'
    return { report: { id, status, object_type: 'USER' }, asset_ids: [] }
  })
  await page.goto('/admin/reports/1?status=UNRESOLVED')
  await button(page, '开始处理').click()
  await button(page, '确认提交').click()
  await expect(page.getByText('工单已开始处理。')).toBeVisible()
  await expect(button(page, '下一条未结举报')).toHaveCount(0)
  await button(page, '结案').click()
  await page.getByLabel(/处理结论/).fill('已核实')
  await button(page, '确认提交').click()
  await button(page, '下一条未结举报').click()
  await expect(page.getByRole('heading', { name: '工单 2' })).toBeVisible()
  expect(queueStatus).toBe('UNRESOLVED')
  expect(decisions).toEqual([{ status: 'IN_REVIEW', resolution: '' }, { status: 'RESOLVED', resolution: '已核实' }])
})

test('撤销绑定正在核对的申请，遇到新认证时不重发，历史记录仅供查看', async ({ page }) => {
  const writes = []
  await mock(page, (path, params, req) => {
    if (req.method() === 'POST') {
      writes.push([path, req.postDataJSON()])
      return { http: 409, code: 'version_conflict' }
    }
    const item = verification('42', 'APPROVED', 2)
    if (path === '/verification-requests') return [{ ...item.verification, current_identity: false }]
    return { ...item, current_identity: writes.length === 0 }
  })
  await page.goto('/admin/verification-requests/42?status=APPROVED')
  await button(page, '撤销用户认证').click()
  await page.getByLabel('处理说明').fill('核对申请材料')
  await button(page, '确认提交').click()
  await expect(page.getByRole('alert')).toContainText('该用户的认证已更新')
  await expect(button(page, '撤销用户认证')).toBeDisabled()
  await button(page, '核对最新状态').click()
  await expect(page.getByText(/历史认证记录/)).toBeVisible()
  await expect(button(page, '撤销用户认证')).toHaveCount(0)
  await page.getByRole('link', { name: '返回列表' }).click()
  await expect(page.getByText('历史记录')).toBeVisible()
  expect(writes).toEqual([['/users/21/revoke-verification', { reason: '核对申请材料', verification_id: '42' }]])
})

test('旧版接口未提供认证来源时保留历史信息，避免无条件撤销', async ({ page }) => {
  await mock(page, () => verification('42', 'APPROVED'))
  await page.goto('/admin/verification-requests/42')
  await expect(button(page, '撤销用户认证')).toBeDisabled()
  await expect(page.getByText(/当前服务无法核对认证来源/)).toBeVisible()
})

test('明确的表单错误允许原地修改，不丢失内容或重复读取详情', async ({ page }) => {
  let reads = 0
  await mock(page, (path, params, req) => {
    if (req.method() === 'POST') return { http: 422, code: 'verification_card_expired' }
    reads++
    return verification('24')
  })
  await page.goto('/admin/verification-requests/24')
  await button(page, '通过审核').click()
  await page.getByLabel('处理说明').fill('按当前材料核对')
  await button(page, '确认提交').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('证件到期日期已过')
  await expect(dialog.getByLabel('处理说明')).toHaveValue('按当前材料核对')
  await expect(button(dialog, '确认提交')).toBeEnabled()
  expect(reads).toBe(1)
})
