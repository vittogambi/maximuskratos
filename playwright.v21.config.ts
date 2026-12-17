import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: 0,
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], video: 'on' }, testMatch: /experiencia-v21\.spec/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testMatch: /experiencia-v21\.spec/ },
  ],
});
