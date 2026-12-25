import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { parse } from 'yaml';
import type { Plant } from '../src/plants/types';

const { plants } = parse(readFileSync('apps/bugbazaar/planted.yaml', 'utf8')) as {
  plants: Plant[];
};
const LANGUAGES = [...new Set(plants.map((plant) => plant.language))];
const ROUTES = [
  '/',
  '/search',
  '/search/none',
  '/product',
  '/cart',
  '/cart/empty',
  '/checkout',
  '/done',
  '/profile',
  '/orders',
  '/order',
  '/settings',
];

async function open(page: Page, route: string, query: string) {
  await page.goto(`${route}?${query}`);
  await page.locator('main h1').waitFor();
}

/** Text and inline style of every message on the page. */
const texts = (page: Page) =>
  page
    .locator('[data-i18n]')
    .evaluateAll((elements) =>
      elements.map((element) => [
        element.getAttribute('data-i18n')!,
        `${element.textContent} ${element.getAttribute('style') ?? ''}`,
      ]),
    );

for (const lang of LANGUAGES) {
  test(`${lang}: the planted places differ from the fixed shop, and nothing else does`, async ({
    page,
  }) => {
    for (const route of ROUTES) {
      await open(page, route, `lang=${lang}`);
      const broken = await texts(page);
      await open(page, route, `lang=${lang}&plants=off`);
      const fixed = await texts(page);
      const changed = new Set(
        broken.filter(([, text], index) => text !== fixed[index]![1]).map(([id]) => id),
      );
      const planted = plants.filter((p) => p.language === lang && p.route === route);
      expect([...changed].map((id) => `[data-i18n="${id}"]`).toSorted(), route).toEqual(
        planted.map((plant) => plant.selector).toSorted(),
      );
    }
  });
}

for (const lang of ['en', 'ta', 'ur']) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`${lang}, ${colorScheme}: the fixed shop is accessible`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      for (const route of ROUTES) {
        await open(page, route, `lang=${lang}&plants=off`);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations, route).toEqual([]);
      }
    });
  }
}

test('the CSS mistakes sleep in the English shop until the page gets another language', async ({
  page,
}) => {
  await open(page, '/profile', 'lang=en');
  const button = page.locator('[data-i18n="profile.edit"]');
  const width = () => button.evaluate((element) => getComputedStyle(element).width);
  const before = await width();
  await page.evaluate(() => (document.documentElement.lang = 'hi'));
  expect(await width()).toBe('106px');
  expect(before).not.toBe('106px');
  await open(page, '/profile', 'lang=en&plants=off');
  await page.evaluate(() => (document.documentElement.lang = 'hi'));
  expect(await width()).toBe(before);
});

test('no screen scrolls sideways at any width', async ({ page }) => {
  for (const width of [360, 768, 1280, 1440, 2560]) {
    await page.setViewportSize({ width, height: 800 });
    for (const route of ROUTES) {
      await open(page, route, 'lang=ml&plants=off');
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(extra, `${route} at ${width} px`).toBeLessThanOrEqual(0);
    }
  }
});

test('a customer can shop with the keyboard and change the language', async ({ page }) => {
  await open(page, '/product', 'lang=en');
  await page.getByRole('button', { name: 'Add to cart' }).press('Enter');
  await expect(page).toHaveTitle('Your cart | BugBazaar');
  await expect(page.locator('main')).toBeFocused();
  await page.getByRole('link', { name: 'Go to checkout' }).press('Enter');
  await page.getByRole('button', { name: 'Place order' }).press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Thank you, your order is placed',
  );
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'தமிழ்' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
});
