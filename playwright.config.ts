import { defineConfig, devices } from '@playwright/test';

// End-to-end tests in real browsers (npm run test:e2e). The unit tests (npm test) run in jsdom.
const port = 5175; // 5174 is the dev server in .claude/launch.json
const ci = !!process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  // Screenshot baselines (e2e/visual.spec.ts) are taken on one platform only, so their names carry none.
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    url: `http://localhost:${port}/e2e/fixture.html`,
    reuseExistingServer: !ci,
  },
});
