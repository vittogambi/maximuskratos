import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: 0,
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], video: 'off' },
      testMatch: /experiencia-v32\.spec/,
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], video: 'off' },
      testMatch: /experiencia-v32\.spec/,
    },
  ],
});
