import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  expect: {
    timeout: 5000
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    // Use only an isolated local test app and synthetic accounts.
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    browserName: 'firefox',
  },
  projects: [
    {
      name: 'firefox',
      use: {},
    },
  ],
});