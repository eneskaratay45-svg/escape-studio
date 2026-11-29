import {defineConfig} from '@playwright/test'

const port = Number(process.env.STUDIO_PORT || 3217)
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 120_000,
  workers: 1,
  use: {
    channel: process.env.STUDIO_BROWSER || 'chrome',
    baseURL: `http://127.0.0.1:${port}`,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npm run start -- --port ${port} --hostname 127.0.0.1`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
