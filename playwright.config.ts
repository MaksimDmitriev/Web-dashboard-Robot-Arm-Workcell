import { defineConfig, devices } from '@playwright/test';

// End-to-end tests drive a real browser against the running app: Vite and the NestJS API.
export default defineConfig({
  testDir: 'e2e',
  // Baselines are recorded in Playwright's Linux image (e2e/docker.sh and CI), so no OS suffix.
  snapshotPathTemplate: '{testDir}/screenshots/{arg}{ext}',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    locale: 'en-GB',
    timezoneId: 'Asia/Singapore', // The sample times then read 14:31–15:04, as in the Figma mockups.
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'npm run dev:server', url: 'http://127.0.0.1:3001/api/commands', reuseExistingServer: !process.env.CI },
    { command: 'npm run dev:client', url: 'http://127.0.0.1:5173', reuseExistingServer: !process.env.CI },
  ],
});
