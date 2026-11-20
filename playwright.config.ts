import { defineConfig, devices } from '@playwright/test';
import { TEST_DATABASE_URL } from './prisma/test-database.mjs';

// End-to-end tests drive a real browser against the running app: Vite and the NestJS API.
// They start their own copies on separate ports, with the API reading the workcell_test database,
// so they never reuse a development server that reads your development data.
const API_PORT = 3102;
const WEB_PORT = 5174;
export default defineConfig({
  testDir: 'e2e',
  // Baselines are recorded in Playwright's Linux image (e2e/docker.sh and CI), so no OS suffix.
  snapshotPathTemplate: '{testDir}/screenshots/{arg}{ext}',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    locale: 'en-GB',
    timezoneId: 'Asia/Singapore',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Reset the test database to prisma/test-seed.json first, so every run shows the same rows.
      command: 'npm run db:test:reset && tsx --tsconfig server/tsconfig.json server/main.ts',
      url: `http://127.0.0.1:${API_PORT}/api/commands`,
      env: { PORT: String(API_PORT), DATABASE_URL: TEST_DATABASE_URL },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `vite --config client/vite.config.mts --port ${WEB_PORT}`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      env: { API_URL: `http://127.0.0.1:${API_PORT}` },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
