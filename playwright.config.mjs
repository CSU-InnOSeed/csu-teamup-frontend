import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:25933'
export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env.CI,
  use: { baseURL, launchOptions: { executablePath: process.env.TEAMUP_CHROME || undefined } },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 25933 --strictPort',
    url: baseURL + '/admin/',
  },
})
