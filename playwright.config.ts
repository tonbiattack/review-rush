import { defineConfig, devices } from '@playwright/test';

/**
 * E2E は成果物（dist）を preview で配信して確認する。
 * 開発サーバ（vite dev）は Windows で file watch が不安定なため使わない。
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4879',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
  },
  webServer: {
    command: 'npx vite build && npx vite preview --port 4879 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4879',
    reuseExistingServer: false,
    timeout: 180_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 820 } },
    },
  ],
});
