import { defineConfig, devices } from '@playwright/test';

const web = process.env.MK_LIFE_WEB ?? 'http://127.0.0.1:3021';

export default defineConfig({
  testDir: './e2e',
  testMatch: /life-phase(2[abc]|3)\.spec\.ts/,
  timeout: 480_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: web,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'on',
  },
  projects: [{ name: 'chromium', use: { ...devices['iPhone 12'] } }],
});
