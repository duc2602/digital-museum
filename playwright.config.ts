import { defineConfig } from '@playwright/test'

try { process.loadEnvFile('.env') } catch { /* CI can supply credentials directly. */ }

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: process.env.WEB_TEST_URL ?? 'http://localhost:8080', trace: 'retain-on-failure' },
  projects: [
    { name: 'chrome-desktop', use: { browserName: 'chromium', viewport: { width: 1366, height: 900 } } },
    { name: 'chrome-mobile', use: { browserName: 'chromium', viewport: { width: 360, height: 800 } } },
    ...(process.platform === 'win32' ? [
      { name: 'edge-desktop', use: { browserName: 'chromium' as const, channel: 'msedge', viewport: { width: 1366, height: 900 } } },
      { name: 'edge-mobile', use: { browserName: 'chromium' as const, channel: 'msedge', viewport: { width: 360, height: 800 } } },
    ] : []),
  ],
})
