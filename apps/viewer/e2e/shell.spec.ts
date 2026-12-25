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
