import { expect, test } from '@playwright/test'

test('群测试消息被拒绝时显示准确的 QQ 错误码并保留邮件', async ({ page }) => {
  let code = 40034105
  await page.route('**/admin/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.includes('/auth/')) return route.fulfill({ json: { access_token: 'mock-only' } })
    return route.fulfill({ json: path.endsWith('/verification-mail') ? {
      version: 2, enabled: true, recipient_count: 5, qq_enabled: false, qq_configured: true,
      qq_state: 'qq_denied_' + code,
    } : {} })
  })
  for (code of [40034105, 40034101, 40034102, 40054002, 40054003, 40054008]) {
    await page.goto('/admin/policy')
    await expect(page.getByRole('alert')).toContainText(String(code))
    await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  }
})

for (const width of [1280, 390]) {
  test(`QQ 群提醒绑定、核对和恢复邮件（${width}px）`, async ({ page }) => {
    await page.setViewportSize({ width, height: 880 })
    let phase = ''
    let version = 3
    const requests = []
    await page.route('**/admin/api/v1/**', async route => {
      const req = route.request()
      const path = new URL(req.url()).pathname
      if (path.includes('/auth/')) return route.fulfill({ json: { access_token: 'mock-only' } })
      if (path.endsWith('/policy')) return route.fulfill({ json: {
        version: 1, verification_months: 12, review_timeout_days: 3, max_capacity: 30,
        review_hours: '工作日', appeal_help: '请提交申诉',
      } })
      if (!path.includes('/policy/verification-')) return route.fulfill({ json: {} })
      if (req.method() !== 'GET') {
        const body = req.postDataJSON()
        expect(body.version).toBe(version)
        requests.push(path.split('/').at(-1))
        if (path.endsWith('/bind')) {
          phase = 'waiting'
          version++
          return route.fulfill({ status: 202, json: { version, command: '绑定 TESTONLY01' } })
        }
        if (path.endsWith('/activate')) {
          if (body.code !== 'ABCDEF') return route.fulfill({ status: 422, json: { code: 'qq_invalid_code' } })
          phase = 'active'
          version++
        } else {
          expect(body.enabled).toBe(true)
          phase = ''
          version++
        }
      }
      return route.fulfill({ json: {
        version, recipient_count: 5, enabled: phase !== 'active',
        qq_enabled: phase === 'active', qq_configured: true, qq_state: phase,
        qq_expires_at: '2027-01-01T05:14:15Z', qq_delivery: phase === 'active' ? 'sent' : '',
      } })
    })

    await page.goto('/admin/policy')
    const email = page.getByRole('switch', { name: '校园认证审核邮件' })
    const button = name => page.getByRole('button', { name, exact: true })
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect(email).toHaveAttribute('aria-checked', 'true')
    await button('开始绑定 QQ 群').click()
    await expect(page.getByText('绑定 TESTONLY01', { exact: true })).toBeVisible()
    await expect(email).toBeDisabled()
    await fits()
    phase = 'confirm'
    const code = page.getByLabel(/6 位确认码/)
    await code.fill('BAD123')
    const activate = button('启用群提醒并暂停群发邮件')
    await activate.click()
    await expect(page.getByText(/确认码不正确/)).toBeVisible()
    await expect(email).toHaveAttribute('aria-checked', 'true')
    await fits()
    if (process.env.TEAMUP_QQ_SCREENS) await page.screenshot({ path: `${process.env.TEAMUP_QQ_SCREENS}/confirm-${width}.png` })
    await code.fill('ABCDEF')
    await activate.click()
    await expect(page.getByText('仅作备用')).toBeVisible()
    await page.reload()
    await expect(page.getByText('上次群提醒已发送')).toBeVisible()
    await fits()
    if (process.env.TEAMUP_QQ_SCREENS) await page.screenshot({ path: `${process.env.TEAMUP_QQ_SCREENS}/active-${width}.png` })
    await button('切回审核邮件').click()
    await button('取消').click()
    await button('切回审核邮件').click()
    await button('确认切回邮件').click()
    await expect(email).toHaveAttribute('aria-checked', 'true')
    expect(requests).toEqual(['bind', 'activate', 'activate', 'verification-mail'])
  })
}
