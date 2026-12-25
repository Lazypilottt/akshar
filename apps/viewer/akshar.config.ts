import { readFileSync } from 'node:fs';
import type { Page } from 'playwright';
import { defineConfig, type RouteConfig } from '@akshar/capture';
import type { Findings } from '@akshar/capture/schema';

/** Akshar checks its own report in Hindi and Tamil. "pnpm sample-report" makes the reports. */

const press = (key: string) => async (page: Page) => {
  await page.keyboard.press(key);
  await page.getByRole('dialog').waitFor();
};
/** Opens the page again with another answer for the file that describes the run. */
const withRun = (answer: { status?: number; body?: string }) => async (page: Page) => {
  await page.route('**/data/run.json', (route) => route.fulfill(answer));
  await page.reload();
  await page.locator('main h2').waitFor();
};

const { findings } = JSON.parse(
  readFileSync(new URL('.akshar/run/findings.json', import.meta.url), 'utf8'),
) as Findings;
/** One finding of each sentence that the shop leads to, and the same in the Microscope. */
const inspected = [...Map.groupBy(findings, ({ message }) => message.id).values()].flatMap(
  ([first]): RouteConfig[] => {
    const { id, route, language, message } = first!;
    const path = `/report/#/screen/${route}/${language}?finding=${id}`;
    return [{ path, name: message.id }];
  },
);
const microscope = ['hi', 'ta', 'te', 'ur'].flatMap((code): RouteConfig[] => {
  const finding = findings.find(
    ({ class: kind, language }) => language === code && /shaping|syllable/.test(kind),
  );
  if (!finding) return [];
  const path = `/report/#/screen/${finding.route}/${code}?finding=${finding.id}&syllable=main`;
  return [{ path, name: `Microscope, ${code}` }];
});

export default defineConfig({
  name: 'Akshar report',
  baseURL: 'http://localhost:4808',
  server: { command: 'pnpm exec tsx ../../scripts/serve.ts .akshar 4808' },
  routes: [
    {
      path: '/report/#/',
      name: 'Wall',
      states: [
        { name: 'Commands', steps: press('Control+k') },
        { name: 'Shortcuts', steps: press('?') },
        { name: 'Languages', steps: (page) => page.locator('[aria-haspopup=menu]').click() },
        { name: 'Filters', steps: (page) => page.locator('[aria-haspopup=dialog]').click() },
        { name: 'No report', steps: withRun({ status: 404 }) },
        { name: 'Broken report', steps: withRun({ body: '{' }) },
        { name: 'Other version', steps: withRun({ body: '{"schemaVersion":"9.0"}' }) },
      ],
    },
    { path: '/report/#/?text=nothing', name: 'Wall without matches' },
    { path: '/report/#/findings', name: 'Findings' },
    { path: '/report/#/screen/home/en', name: 'Source language' },
    { path: '/report/#/screen/none/hi', name: 'Unknown screen' },
    { path: '/report/#/none', name: 'Unknown view' },
    ...inspected,
    ...microscope,
    { path: '/browsers/report/#/', name: 'Wall with three browsers' },
    { path: '/browsers/report/#/screen/home/hi?show=browsers', name: 'Three browsers' },
    ...['new', 'fixed', 'same', 'accepted'].map((group) => ({
      path: `/compare/report/#/compare?show=${group}`,
      name: `Compare, ${group}`,
    })),
    { path: '/report/#/compare', name: 'Compare without an earlier run' },
  ],
  languages: ['hi', 'ta'],
  switchLanguage: { by: 'localStorage', key: 'akshar.language' },
  viewports: [
    { name: 'phone', width: 360, height: 800 },
    { name: 'tablet', width: 820, height: 1180 },
    // Tall, so that the pictures show all that scrolls inside the views.
    { name: 'desktop', width: 1440, height: 2000 },
  ],
  code: ['src'],
  ready: 'main section',
  allowWords: [
    ...['Akshar', 'Android', 'Chrome', 'Chromium', 'Firefox', 'Noto Sans', 'Noto Serif', 'WebKit'],
    // Code that the texts name.
    ...['akshar run', 'akshar report', 'allowWords', 'min-height', 'min-width', 'select'],
    ...['text-overflow: ellipsis', 'word-break: break-all', '@font-face', 'Intl.NumberFormat'],
  ],
  out: '.akshar/self',
});
