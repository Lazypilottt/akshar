import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { PAGES } from '../src/lib/site';

const ADDRESSES = ['/', '/404.html', ...PAGES.map(({ id }) => `/${id}/`)];

/** Pictures load only when they are near, so this asks for all of them. */
const loadPictures = (page: Page) =>
  page.evaluate(async () => {
    const pictures = [...document.images].filter((image) => image.checkVisibility());
    for (const image of pictures) image.loading = 'eager';
    await Promise.all(pictures.map((image) => image.decode()));
    await document.fonts.ready;
  });

for (const address of ADDRESSES) {
  test(`${address} is accessible, complete and quiet`, async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() !== 'log') problems.push(message.text());
    });
    page.on('pageerror', (error) => problems.push(String(error)));
    page.on('response', (response) => {
      if (!response.ok()) problems.push(`${response.status()} ${response.url()}`);
    });
    await page.goto(address);
    await loadPictures(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations, colorScheme).toEqual([]);
    }
    expect(problems).toEqual([]);
  });

  test(`${address} fits every width`, async ({ page }) => {
    await page.goto(address);
    for (const width of [360, 768, 1024, 1440, 2560]) {
      await page.setViewportSize({ width, height: 800 });
      const wide = await page.evaluate(() => {
        const bar = document.querySelector('header nav')!;
        return {
          page: document.documentElement.scrollWidth - innerWidth,
          bar: bar.scrollWidth - bar.clientWidth,
          // Code wraps, so nothing in it hides behind an edge.
          code: [...document.querySelectorAll('pre')].filter(
            (pre) => pre.scrollWidth > pre.clientWidth,
          ).length,
        };
      });
      expect(wide, `at ${width}`).toEqual({ page: 0, bar: 0, code: 0 });
    }
  });
}

test('every link inside the site leads to a page and a place that are there', async ({ page }) => {
  test.setTimeout(60_000);
  const links = new Set<string>();
  const places = new Map<string, string[]>();
  for (const address of ADDRESSES) {
    await page.goto(address);
    places.set(
      address,
      await page.evaluate(() => [...document.querySelectorAll('[id]')].map(({ id }) => id)),
    );
    const found = await page.evaluate(() =>
      [...document.querySelectorAll('a')]
        .filter(({ origin }) => origin === location.origin)
        .map(({ pathname, hash }) => pathname + hash),
    );
    for (const link of found) links.add(link);
  }
  const broken = [...links].filter((link) => {
    const [address = '', hash] = link.split('#');
    // The report has its own test, because the site is built without it.
    if (address === '/demo/') return false;
    const ids = places.get(address);
    return !ids || (hash !== undefined && !ids.includes(decodeURIComponent(hash)));
  });
  expect(links.size).toBeGreaterThan(80);
  expect(broken).toEqual([]);
});

test('the search finds pages and sections, and opens them', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', { name: 'Search' });
  await expect(search.getByRole('textbox')).toBeFocused();
  await expect(search.getByRole('link')).toHaveCount(PAGES.length);
  await search.getByRole('textbox').fill('step by step');
  await expect(search.getByRole('link')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/script/#follow-the-font-step-by-step');

  await page.keyboard.press('/');
  await search.getByRole('textbox').fill('qqq');
  await expect(search.getByText('Nothing has all of these words')).toBeVisible();
  await search.getByRole('textbox').fill('glued');
  await page.keyboard.press('ArrowDown');
  await expect(search.getByRole('link', { name: 'Glued sentence What it finds' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(search.getByRole('textbox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
});

test('gives the focus back when a dialog closes', async ({ page }) => {
  await page.goto('/bugs/');
  for (const name of ['Search', 'Keyboard shortcuts']) {
    const button = page.getByRole('button', { name });
    await button.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(button).toBeFocused();
  }
});

test('the dialogs are accessible', async ({ page }) => {
  await page.goto('/');
  for (const key of ['/', '?']) {
    await page.keyboard.press(key);
    await expect(page.getByRole('dialog')).toBeVisible();
    // Colours are measured when the dialog has faded in.
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map(({ finished }) => finished)),
    );
    expect((await new AxeBuilder({ page }).include('dialog[open]').analyze()).violations).toEqual(
      [],
    );
    await page.keyboard.press('Escape');
  }
});

test('single keys can be turned off, and stay off', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('?');
  await page.getByRole('checkbox').uncheck();
  await page.keyboard.press('Escape');
  await page.goto('/accuracy/');
  await page.keyboard.press('/');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('remembers the theme and shares it with the report', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Change between light and dark' }).click();
  await page.goto('/script/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('akshar.theme'))).toBe('dark');
});

test('copies code without the button', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/quick-start/');
  await page.getByRole('button', { name: 'Copy the code' }).nth(2).click();
  await expect(page.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('pnpm build');
});

test('on a phone the menu opens above the page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/bugs/format/');
  await page.getByText('Number or date format').first().click();
  await page.getByRole('navigation', { name: 'All pages' }).getByText('Glued sentence').click();
  await expect(page).toHaveURL('/bugs/concatenated/');
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('everything can be read, and nothing is there that does not work', async ({ page }) => {
    await page.goto('/bugs/clipping/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button')).toHaveCount(0);
    await page.getByRole('link', { name: 'Next Broken shaping' }).click();
    await expect(page).toHaveURL('/bugs/shaping/');
  });
});

for (const [name, address] of [
  ['home', '/'],
  ['kind', '/bugs/shaping/'],
  ['settings', '/configuration/'],
  ['engine', '/script/#follow-the-font-step-by-step'],
] as const) {
  for (const [width, colorScheme] of [
    [1280, 'light'],
    [360, 'dark'],
  ] as const) {
    test(`${name} looks right at ${width} px, ${colorScheme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.goto(address);
      await loadPictures(page);
      await expect(page).toHaveScreenshot(`${name}-${width}-${colorScheme}.png`);
    });
  }
}
