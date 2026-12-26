import { defineConfig } from '@playwright/test';
import { CHROMIUM_ARGS } from './packages/capture/src/browsers';

const PORTS = {
  ...{ stories: 4801, viewer: 4802, bugbazaar: 4803 },
  ...{ report: 4804, browsers: 4805, large: 4806, compare: 4807, docs: 4809 },
};
const serve = (folder: string, port: number, flags = '') => ({
  command: `tsx scripts/serve.ts ${folder} ${port} ${flags}`,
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
  expect: {
    // Strict, because one changed word is only a few hundred pixels.
    toHaveScreenshot: { maxDiffPixels: 100, animations: 'disabled' },
  },
  use: {
    browserName: 'chromium',
    viewport: { width: 1000, height: 600 },
    launchOptions: { args: CHROMIUM_ARGS },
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
      testIgnore: ['stories.spec.ts', 'speed.spec.ts'],
      use: { baseURL: `http://127.0.0.1:${PORTS.viewer}`, viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'speed',
      testDir: 'apps/viewer/e2e',
      testMatch: 'speed.spec.ts',
      use: { viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'bugbazaar',
      testDir: 'apps/bugbazaar/e2e',
      use: { baseURL: `http://127.0.0.1:${PORTS.bugbazaar}` },
    },
    {
      name: 'docs',
      testDir: 'apps/docs/e2e',
      use: { baseURL: `http://127.0.0.1:${PORTS.docs}`, viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: [
    serve('apps/viewer/storybook-static', PORTS.stories),
    serve('apps/viewer/dist', PORTS.viewer),
    serve('apps/viewer/.akshar/report', PORTS.report),
    serve('apps/viewer/.akshar/browsers/report', PORTS.browsers),
    serve('apps/viewer/.akshar/compare/report', PORTS.compare),
    serve('apps/viewer/.akshar/large', PORTS.large),
    serve('apps/bugbazaar/dist', PORTS.bugbazaar, '--spa'),
    serve('apps/docs/dist', PORTS.docs),
  ],
});
