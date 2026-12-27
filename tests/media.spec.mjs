import { expect, test } from '@playwright/test'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const image = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360"><rect width="600" height="360"/></svg>'

async function materials(page, failId, ids = ['1', '2']) {
  const reads = []
  await page.addInitScript(() => {
    window.activeImages = new Set()
    const create = URL.createObjectURL
    const revoke = URL.revokeObjectURL
    URL.createObjectURL = (...args) => {
      const url = create(...args)
      window.activeImages.add(url)
      return url
    }
    URL.revokeObjectURL = url => {
      window.activeImages.delete(url)
      revoke(url)
    }
  })
  await page.route('**/admin/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/auth/refresh')) return route.fulfill({ json: { access_token: 'reviewer' } })
    if (path.includes('/assets/')) {
      const id = path.split('/').at(-1)
      reads.push(id)
      if (id === failId) {
        failId = undefined
        return route.fulfill({ contentType: 'image/png', body: 'bad image' })
      }
      return route.fulfill({ contentType: 'image/svg+xml', body: image })
    }
    if (path.endsWith('/verification-requests')) return route.fulfill({ json: [] })
    return route.fulfill({ json: {
      verification: { status: 'PENDING', user_id: '21', id: '72', version: 1 },
      document: { name: '测试同学', student_no: 'D'.repeat(40) }, asset_ids: ids,
    } })
  })
  await page.goto('/admin/verification-requests/72')
  return reads
}

for (const width of [320, 1360]) {
  test('认证材料支持翻图、旋转和复位，切页释放临时图片（' + width + 'px）', async ({ page }) => {
    await page.setViewportSize({ width, height: 720 })
    const reads = await materials(page)
    const first = button(page, '预览带水印的认证材料 1')
    await expect(button(page, '预览带水印的认证材料 2')).toBeEnabled()
    await first.click()
    const dialog = page.getByRole('dialog', { name: '图片预览' })
    const picture = dialog.getByRole('img')
    await expect(picture).toHaveAttribute('alt', '带水印的认证材料 1')
    expect(await dialog.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0)
    await button(dialog, '顺时针旋转').click()
    await expect(picture).toHaveAttribute('style', /rotate\(90deg\)/)
    const frame = dialog.locator('.photo-frame')
    const fitted = await frame.boundingBox()
    const rotated = await picture.boundingBox()
    expect(Math.abs(rotated.width - fitted.width)).toBeLessThan(2)
    expect(Math.abs(rotated.height - fitted.height)).toBeLessThan(2)
    await button(dialog, '放大').click()
    await expect(dialog.getByText('150%')).toBeVisible()
    expect(await frame.evaluate(e => e.scrollWidth > e.clientWidth && e.scrollHeight > e.clientHeight)).toBe(true)
    await page.keyboard.press('ArrowRight')
    await expect(picture).toHaveAttribute('alt', '带水印的认证材料 2')
    await expect(picture).toHaveAttribute('style', /rotate\(0deg\)/)
    await expect(dialog.getByText('100%')).toBeVisible()
    await expect(button(dialog, '下一张')).toBeDisabled()
    await button(dialog, '上一张').click()
    await page.keyboard.press('r')
    await page.keyboard.press('=')
    await button(dialog, '复位').click()
    await expect(picture).toHaveAttribute('style', /rotate\(0deg\)/)
    await expect(dialog.getByText('100%')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(first).toBeFocused()
    expect(reads.sort()).toEqual(['1', '2'])
    await page.getByRole('link', { name: '返回列表' }).click()
    await expect(page.getByText('暂无符合条件的记录')).toBeVisible()
    expect(await page.evaluate(() => window.activeImages.size)).toBe(0)
  })
}

test('损坏的材料可单张重试，其他已读取的证据不重新下载', async ({ page }) => {
  const reads = await materials(page, '1')
  await expect(page.getByText('图片无法读取')).toBeVisible()
  await expect(button(page, '预览带水印的认证材料 2')).toBeEnabled()
  await button(page, '重试加载').click()
  await button(page, '预览带水印的认证材料 1').click()
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible()
  expect(reads.sort()).toEqual(['1', '1', '2'])
  expect(await page.evaluate(() => window.activeImages.size)).toBe(2)
})

test('中间一张无法读取时，预览仍能前后翻页并保留原始编号', async ({ page }) => {
  await materials(page, '2', ['1', '2', '3'])
  await expect(page.getByText('图片无法读取')).toBeVisible()
  await expect(button(page, '预览带水印的认证材料 3')).toBeEnabled()
  await button(page, '预览带水印的认证材料 1').click()
  const dialog = page.getByRole('dialog')
  await button(dialog, '下一张').click()
  await expect(dialog.getByRole('img')).toHaveAttribute('alt', '带水印的认证材料 3')
  await expect(dialog.getByRole('status')).toHaveText('3 / 3')
  await page.keyboard.press('ArrowLeft')
  await expect(dialog.getByRole('img')).toHaveAttribute('alt', '带水印的认证材料 1')
  for (let i = 0; i < 6; i++) await button(dialog, '放大').click()
  await expect(button(dialog, '放大')).toBeDisabled()
  await page.keyboard.press('-')
  await expect(dialog.getByText('350%')).toBeVisible()
})
