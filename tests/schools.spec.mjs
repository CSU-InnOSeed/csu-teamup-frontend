import { expect, test } from '@playwright/test'

const button = (page, name) => page.getByRole('button', { name, exact: true })

async function directory(page) {
  const requests = [], filters = [], campuses = []
  const schools = Array.from({ length: 3000 }, (_, i) => ({
    id: String(i + 1), name: '学校名称' + (i + 1), enabled: true,
  }))
  await page.route('**/admin/api/v1/**', route => {
    const url = new URL(route.request().url())
    const path = url.pathname.split('/').at(-1)
    const params = url.searchParams
    if (path === 'refresh') return route.fulfill({ json: { access_token: 'reviewer' } })
    if (path === 'schools') {
      const offset = Number(params.get('offset'))
      const limit = Number(params.get('limit'))
      const q = params.get('q') || ''
      requests.push({ q, offset, limit })
      return route.fulfill({ json: schools.filter(entry => entry.name.includes(q)).slice(offset, offset + limit) })
    }
    if (path === 'cities') return route.fulfill({ json: [{ id: '1', name: '示例城市' }] })
    if (path === 'recruitments') filters.push(params.get('school_id'))
    if (path === 'campuses') {
      campuses.push(url.pathname)
      return route.fulfill({ json: [{ id: '2', name: '新校区', city_id: '1', enabled: true }] })
    }
    return route.fulfill({ json: [] })
  })
  return { requests, filters, campuses }
}

test('三千所学校首屏只读一页，搜索长尾学校后可提交、刷新和重置', async ({ page }) => {
  const { requests, filters } = await directory(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/admin/recruitments')
  await button(page, '查找学校').click()
  const dialog = page.getByRole('dialog', { name: '查找学校' })
  expect(requests).toEqual([{ q: '', offset: 0, limit: 50 }])
  await dialog.getByLabel('学校名称').fill('名称3000')
  await dialog.getByLabel('学校名称').press('Enter')
  await dialog.getByRole('button', { name: /学校名称3000/ }).click()
  expect(filters).toEqual([null])
  expect(requests).toEqual([{ q: '', offset: 0, limit: 50 }, { q: '名称3000', offset: 0, limit: 21 }])
  await button(page, '查询').click()
  await expect(page).toHaveURL(/school_id=3000/)
  await expect(page.getByRole('combobox', { name: '学校', exact: true })).toHaveValue('3000')
  await expect.poll(() => filters.at(-1)).toBe('3000')
  await page.reload()
  await expect(page.getByRole('combobox', { name: '学校', exact: true })).toHaveValue('3000')
  await button(page, '重置筛选').click()
  await expect(page.getByRole('combobox', { name: '学校', exact: true })).toHaveValue('')
  await expect.poll(() => filters.at(-1)).toBeNull()
})

test('校区字典可翻页选择学校，编辑前保留正确的归属城市', async ({ page }) => {
  const { requests, campuses } = await directory(page)
  await page.goto('/admin/dictionary')
  await page.getByLabel('字典').selectOption('campuses')
  await button(page, '查找学校').click()
  const dialog = page.getByRole('dialog')
  await button(dialog, '下一页').click()
  await dialog.getByRole('button', { name: /学校名称21 / }).click()
  await expect(page.getByText('新校区', { exact: true })).toBeVisible()
  await expect(page.getByText('示例城市', { exact: true })).toBeVisible()
  expect(requests).toEqual([{ q: '', offset: 0, limit: 50 }, { q: '', offset: 20, limit: 21 }])
  expect(campuses).toEqual(['/admin/api/v1/schools/21/campuses'])
  await button(page, '编辑').click()
  await expect(page.getByLabel('归属城市')).toHaveValue('1')
  await page.getByRole('textbox', { name: '名称', exact: true }).fill('   ')
  await button(page, '保存字典').click()
  await expect(page.getByRole('alert')).toContainText('名称不能只包含空格')
})

test('字典快速输入只查最后的关键词，旧结果不会被误选', async ({ page }) => {
  const { requests } = await directory(page)
  await page.clock.install()
  await page.goto('/admin/dictionary')
  await page.getByLabel('字典').selectOption('schools')
  await expect(page.getByText('学校名称1', { exact: true })).toBeVisible()
  await page.getByLabel('搜索学校').pressSequentially('2999')
  await expect(button(page, '编辑')).toHaveCount(0)
  await page.clock.fastForward(350)
  await expect(page.getByText('学校名称2999')).toBeVisible()
  expect(requests.map(r => r.q)).toEqual(['', '2999'])
})
