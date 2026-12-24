import { defineConfig } from '@playwright/test';

const PORTS = { stories: 4801, viewer: 4802 };
const serve = (folder: string, port: number) => ({
  command: `tsx scripts/serve.ts ${folder} ${port}`,
  port,
  reuseExistingServer: !process.env['CI'],
});

export default defineConfig({
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  workers: 4,
  timeout: 15_000,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'line',
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.005, animations: 'disabled' } },
  use: {
    browserName: 'chromium',
    viewport: { width: 1000, height: 600 },
    trace: 'off',
    actionTimeout: 5_000,
  },
  projects: [
    {
      name: 'stories',
      testDir: 'apps/viewer/e2e',
      testMatch: 'stories.spec.ts',
      use: { baseURL: `http://127.0.0.1:${PORTS.stories}` },
    },
    {
      name: 'viewer',
      testDir: 'apps/viewer/e2e',
      testIgnore: 'stories.spec.ts',
      use: { baseURL: `http://127.0.0.1:${PORTS.viewer}`, viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: [
    serve('apps/viewer/storybook-static', PORTS.stories),
    serve('apps/viewer/dist', PORTS.viewer),
  ],
});
