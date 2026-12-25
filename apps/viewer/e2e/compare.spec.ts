import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Two builds of the demo shop, compared by "pnpm sample-report". */
test.use({ baseURL: 'http://127.0.0.1:4807' });

const group = (page: Page, name: RegExp) =>
  page
    .getByRole('radiogroup', { name: 'What happened to the findings' })
    .getByRole('radio', { name });
const entries = (page: Page) => page.getByRole('region', { name: 'Findings of both runs' });
const line = (page: Page) => page.getByRole('slider', { name: 'Line between before and after' });

test('shows new, fixed, unchanged and accepted findings', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: 'Compare' }).click();
  await expect(group(page, /^New 2$/)).toBeChecked();
  await expect(entries(page).getByRole('heading')).toHaveCount(2);
  await expect(entries(page).getByText('runs over its box')).toBeVisible();

  await group(page, /^Fixed 3$/).click();
  await expect(page).toHaveURL(/show=fixed/);
  await expect(entries(page).getByRole('heading')).toHaveCount(3);
  await expect(entries(page).getByRole('button', { expanded: true })).toContainText('One letter');
  // A fixed finding is on no screen of the last run, so there is nothing to open.
  await expect(entries(page).getByRole('link', { name: 'Open the screen' })).toHaveCount(0);

  await group(page, /^Accepted 1$/).click();
  await expect(entries(page).getByText('The shop changes all dates in March.')).toBeVisible();
  await expect(group(page, /^Unchanged 18$/)).toBeVisible();
});

test('moves the line between the two pictures', async ({ page }) => {
  await page.goto('/#/compare?finding=d1e29c25f7ec');
  const before = page.getByRole('img', { name: 'Cart in Telugu, before' });
  const after = page.getByRole('img', { name: 'Cart in Telugu, after' });
  await expect(before).toBeVisible();
  await expect(after).toBeVisible();
  const visible = () =>
    after.evaluate((image) => {
      const { clipPath } = getComputedStyle(image.parentElement!);
      return Number(/([\d.]+)%\)$/.exec(clipPath)?.[1]);
    });
  // The line starts just before the finding, so that both states can be seen.
  const start = Number(await line(page).inputValue());
  expect(start).toBeGreaterThan(30);
  expect(await visible()).toBe(start);

  await line(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(line(page)).toHaveValue(String(start + 1));
  await page.keyboard.press('End');
  expect(await visible()).toBe(100);
  await page.keyboard.press('Home');
  expect(await visible()).toBe(0);
  await expect(line(page)).toHaveAttribute('aria-valuetext', '0 % of the picture is from before');

  const box = (await line(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + 100);
  expect(Math.abs((await visible()) - 50)).toBeLessThanOrEqual(1);
});

test('is quick to use by keyboard, and keeps the finding in the address', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Compare' })).toBeVisible();
  await page.keyboard.press('g');
  await page.keyboard.press('c');
  await expect(page).toHaveURL(/#\/compare/);
  await expect(entries(page).getByRole('button', { expanded: true })).toContainText('Cart, Telugu');
  await page.keyboard.press('j');
  await expect(page).toHaveURL(/finding=9a376f67af74/);
  await expect(page.getByRole('img', { name: 'Profile in Hindi, after' })).toBeVisible();
  await page.keyboard.press('k');
  await expect(page.getByRole('img', { name: 'Cart in Telugu, after' })).toBeVisible();

  await entries(page).getByRole('link', { name: 'Open the screen' }).click();
  await expect(page).toHaveURL(/screen\/cart\/te\?.*finding=d1e29c25f7ec/);
  await page.goBack();
  await expect(page.getByRole('img', { name: 'Cart in Telugu, after' })).toBeVisible();
});

test('filters the findings of both runs', async ({ page }) => {
  await page.goto('/#/compare');
  await expect(page.getByRole('status')).toHaveText('24 findings.');
  await page.getByRole('searchbox').fill('Edit profile');
  await expect(page.getByRole('status')).toHaveText('1 of 24 findings.');
  await expect(group(page, /^Fixed 1$/)).toBeChecked();
  await expect(entries(page).getByRole('heading')).toHaveCount(1);
  await page.getByRole('searchbox').fill('nothing has this text');
  await expect(page.getByText('No finding in this group matches the filters.')).toBeVisible();
});

test('says so when a screen is missing in the earlier run', async ({ page }) => {
  await page.route('**/data/before/run.json', async (route) => {
    const response = await route.fetch();
    const run = (await response.json()) as { screens: { route: string }[] };
    run.screens = run.screens.filter((screen) => screen.route !== 'cart');
    await route.fulfill({ response, json: run });
  });
  await page.goto('/#/compare?finding=d1e29c25f7ec');
  await expect(page.getByText('The earlier run has no picture of this screen.')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Cart in Telugu, after' })).toBeVisible();
  await expect(line(page)).toHaveCount(0);
});

for (const width of [360, 1280]) {
  test(`has no accessibility violation and no sideways scroll at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const show of ['new', 'fixed', 'same', 'accepted']) {
      await page.goto(`/#/compare?show=${show}`);
      await expect(entries(page)).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${show} ${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(wide).toBeLessThanOrEqual(0);
    }
  });
}

test('has no Compare view in the menu without a comparison', async ({ page }) => {
  await page.goto('http://127.0.0.1:4804/');
  await expect(page.getByRole('link', { name: 'Findings' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Compare' })).toHaveCount(0);
  await page.goto('http://127.0.0.1:4804/#/compare');
  await expect(page.getByRole('heading', { name: 'Nothing to compare yet' })).toBeVisible();
});
