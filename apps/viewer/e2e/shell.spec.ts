import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await page.getByRole('heading', { name: 'No report loaded' }).waitFor();
}

test('moves between views by link and by keyboard, and moves focus with them', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: 'Findings' }).click();
  await expect(page).toHaveURL(/#\/findings$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Findings' })).toBeFocused();
  await page.keyboard.press('g');
  await page.keyboard.press('w');
  await expect(page.getByRole('heading', { level: 1, name: 'Wall' })).toBeFocused();
});

test('opens the command palette and runs a command', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('find');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/findings$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Findings' })).toBeFocused();
});

test('gives the focus back when a dialog closes', async ({ page }) => {
  await open(page);
  for (const name of ['Search and commands', 'Keyboard shortcuts']) {
    const button = page.getByRole('button', { name });
    await button.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(button).toBeFocused();
  }
});

test('lists the shortcuts and lets people turn single keys off', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Shift+?');
  const sheet = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('checkbox').uncheck();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await page.keyboard.press('g');
  await page.keyboard.press('f');
  await expect(page).not.toHaveURL(/findings/);
});

test('remembers the theme', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Use the dark theme' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('is English until somebody chooses another language, and remembers the choice', async ({
  browser,
}) => {
  // A browser set to Hindi does not decide. The page has to say what language it is in.
  const context = await browser.newContext({ locale: 'hi-IN' });
  const page = await context.newPage();
  const loaded: string[] = [];
  page.on('request', (request) => loaded.push(new URL(request.url()).pathname));
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(loaded.filter((path) => /\/(hi|ta)-/.test(path))).toEqual([]);

  await page.getByRole('button', { name: 'Language of this page' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'English' })).toBeChecked();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  await page.getByRole('menuitemradio', { name: 'தமிழ்' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta');
  await expect(page.getByRole('button', { name: 'இந்தப் பக்கத்தின் மொழி' })).toBeFocused();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('அறிக்கை எதுவும் ஏற்றப்படவில்லை');
  await page.reload();
  await expect(page.getByRole('link', { name: 'சிக்கல்கள்' })).toBeVisible();
  await context.close();
});

test('changes the language by keyboard, from the menu and from the palette', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Language of this page' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitemradio', { name: 'English' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitemradio', { name: 'हिन्दी' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');

  // The names of the languages can be typed in Latin letters too.
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('engl');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('link', { name: 'Findings' })).toBeVisible();
});

test('stays in its language when the texts of another one do not load', async ({ page }) => {
  await open(page);
  await page.route(/\/hi-[^/]*\.js$/, (route) => route.abort());
  await page.getByRole('button', { name: 'Language of this page' }).click();
  await page.getByRole('menuitemradio', { name: 'हिन्दी' }).click();
  await expect(
    page.getByText('The language did not load. Try again.', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('explains an unknown address', async ({ page }) => {
  await page.goto('/#/nowhere');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('This view does not exist');
});

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [360, 768, 1280, 1440, 2560]) {
    test(`shell is accessible and does not scroll sideways at ${width} px, ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await page.getByRole('heading', { level: 2 }).waitFor();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
    });
  }
}
