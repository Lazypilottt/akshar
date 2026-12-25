import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { patch } from '@akshar/capture/schema';

/** The viewer with a real report, made by "pnpm sample-report" and served by a plain file server. */
test.use({ baseURL: 'http://127.0.0.1:4804' });

const { findings } = JSON.parse(
  readFileSync(new URL('../.akshar/report/data/findings.json', import.meta.url), 'utf8'),
) as {
  findings: Record<'id' | 'class' | 'severity' | 'title' | 'language' | 'route', string>[];
};
const tooWide = (language: string) =>
  findings.find((finding) => finding.class === 'overflow' && finding.language === language)!;
const critical = findings.filter((finding) => finding.severity === 'critical');

const cell = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) });
const summary = (page: Page) => page.getByRole('region', { name: 'Filters' }).getByRole('status');

test('opens the wall with every screen and language', async ({ page }) => {
  await page.goto('/');
  await expect(summary(page)).toHaveText(`${findings.length} findings.`);
  await expect(page.getByRole('columnheader')).toHaveCount(5);
  // A small picture comes first. The sharp one takes its place.
  const picture = cell(page, 'Home, Tamil: 1 finding, critical').locator('img');
  await expect(picture.last()).toHaveAttribute('src', /thumbs\/192\//);
  await expect(picture).toHaveCount(1);
  await expect(picture).toHaveJSProperty('complete', true);
  expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test('filters by severity, language and text, and keeps the filter in the address', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Critical' }).click();
  await expect(summary(page)).toHaveText(`${critical.length} of ${findings.length} findings.`);
  await expect(page).toHaveURL(/#\/\?severity=critical$/);

  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Urdu' }).click();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/severity=critical&language=ur$/);
  await expect(page.getByRole('columnheader')).toHaveText([/English/, /Urdu/]);

  await page.reload();
  const inUrdu = critical.filter((finding) => finding.language === 'ur').length;
  await expect(summary(page)).toHaveText(`${inUrdu} of ${findings.length} findings.`);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(summary(page)).toHaveText(`${findings.length} findings.`);

  // A text without any finding, only in the captured screens.
  await page.keyboard.press('/');
  await page.keyboard.type('आपका कार्ट');
  await expect(summary(page)).toHaveText(/^0 of \d+ findings\. 1 screen shows this text\.$/);
  await expect(page.getByRole('rowheader')).toHaveText('Cart');
  await page.keyboard.press('Escape');
  await expect(summary(page)).toHaveText(`${findings.length} findings.`);
});

test('says so when nothing matches, and offers the way back', async ({ page }) => {
  await page.goto('/#/?text=xyzzy');
  await expect(
    page.getByRole('heading', { name: 'No finding matches these filters' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).last().click();
  await expect(page.getByRole('grid')).toBeVisible();
});

test('opens a screen from the wall and shows the cause at the right place', async ({ page }) => {
  await page.goto('/');
  await cell(page, 'Home, Tamil').click();
  await expect(page).toHaveURL(/#\/screen\/home\/ta\?/);
  await expect(page.getByRole('heading', { level: 1, name: 'Home in Tamil' })).toBeFocused();
  const [finding] = critical.filter((item) => item.language === 'ta');
  await expect(page.getByRole('button', { name: `Critical: ${finding!.title}` })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(page.getByRole('heading', { name: 'How to fix it' })).toBeVisible();
  // Both close-ups are there once the captures are loaded.
  await expect(page.getByRole('img', { name: /^Close-up/ })).toHaveCount(2);

  const mark = page.getByRole('button', { name: `1. ${finding!.title}` });
  const picture = page.getByRole('img', { name: 'Picture of Home in Tamil' });
  const [area, frame] = [await mark.boundingBox(), await picture.boundingBox()];
  expect(area!.x).toBeGreaterThan(frame!.x);
  expect(area!.x + area!.width).toBeLessThan(frame!.x + frame!.width);
});

test('copies the selector', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/screen/home/ta');
  await page.getByRole('button', { name: 'Copy the selector' }).click();
  await expect(page.getByText('Selector copied', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '[data-i18n="home.title"]',
  );
});

test('copies the CSS that fixes a finding', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(`/#/screen/profile/hi?finding=${tooWide('hi').id}`);
  await page.getByRole('button', { name: 'Copy the CSS' }).click();
  await expect(page.getByText('CSS copied', { exact: true })).toBeVisible();
  const css = await page.evaluate(() => navigator.clipboard.readText());
  expect(css).toMatch(/^\[data-i18n="profile\.signOut"\] \{\n {2}width: fit-content;\n/);
});

test('chooses a shorter translation by keyboard and saves it as a patch', async ({ page }) => {
  const address = `/#/screen/profile/hi?finding=${tooWide('hi').id}`;
  await page.goto(address);
  const options = page.getByRole('radiogroup', { name: 'Shorter translations' });
  const now = options.getByRole('radio', { name: /साइन आउट करें/ });
  const shorter = options.getByRole('radio', { name: /लॉग आउट/ });
  await expect(now).toBeChecked();
  await expect(page.getByRole('button', { name: 'Download the patch' })).toHaveCount(0);
  await now.focus();
  await page.keyboard.press('ArrowDown');
  await expect(shorter).toBeChecked();

  // The choice is still there after a reload.
  await page.reload();
  await expect(shorter).toBeChecked();
  await expect(page.getByText('1 translation chosen')).toBeVisible();
  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download the patch' }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe('akshar-translations.json');
  const saved = patch.parse(JSON.parse(readFileSync(await file.path(), 'utf8')));
  expect(saved.changes).toEqual([
    { language: 'hi', key: 'profile.signOut', from: 'साइन आउट करें', to: 'लॉग आउट' },
  ]);

  await now.check();
  await expect(page.getByRole('button', { name: 'Download the patch' })).toHaveCount(0);
});

test('says so when no shorter translation fits', async ({ page }) => {
  await page.goto(`/#/screen/cart/te?finding=${tooWide('te').id}`);
  await expect(page.getByText(/None of the suggestions fits/)).toBeVisible();
  await expect(page.getByText('Left out: 2 too wide.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy the CSS' })).toBeVisible();
});

test('walks through the findings and languages by keyboard', async ({ page }) => {
  await page.goto('/#/screen/home/ta');
  const position = page.getByText(/^Finding \d+ of \d+$/);
  await expect(position).toHaveText(`Finding 1 of ${findings.length}`);
  await page.keyboard.press('j');
  await expect(position).toHaveText(`Finding 2 of ${findings.length}`);
  await expect(page).toHaveURL(
    new RegExp(`/screen/${findings[1]!.route}/${findings[1]!.language}`),
  );
  await page.keyboard.press('k');
  await expect(position).toHaveText(`Finding 1 of ${findings.length}`);
  await page.keyboard.press(']');
  await expect(page).toHaveURL(/\/screen\/home\/te/);
  await page.keyboard.press('[');
  await expect(page).toHaveURL(/\/screen\/home\/ta/);
});

test('moves over the wall with the arrow keys and comes back to the same place', async ({
  page,
}) => {
  await page.goto('/');
  await cell(page, 'Home, English').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  const focused = page.locator(':focus');
  await expect(focused).toHaveAccessibleName(/Urdu/);
  await page.keyboard.press('Home');
  await expect(focused).toHaveAccessibleName(/English/);
  const name = await focused.getAttribute('aria-label');
  await page.keyboard.press('Enter');
  await page.getByRole('link', { name: 'Back to the wall' }).click();
  await expect(page.locator('[data-cell][tabindex="0"]')).toHaveAttribute('aria-label', name!);
});

test('zooms with the keyboard', async ({ page }) => {
  await page.goto('/');
  const picture = cell(page, 'Home, Tamil');
  const before = (await picture.boundingBox())!.width;
  await page.keyboard.press('+');
  await expect(page).toHaveURL(/zoom=\d+/);
  expect((await picture.boundingBox())!.width).toBeCloseTo(before * 1.4, 0);
  await page.keyboard.press('-');
  await expect(page).not.toHaveURL(/zoom/);
  expect((await picture.boundingBox())!.width).toBeCloseTo(before, 0);
});

test('previews the findings of a screen', async ({ page }) => {
  await page.goto('/');
  await cell(page, 'Home, Tamil').hover();
  await expect(page.getByRole('img', { name: /^Close-up/ })).toBeVisible();
});

test('shows findings of the code that no screen shows, with their place', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/findings');
  const summary = page.locator('summary', { hasText: 'findings are only in the code' });
  const first = page.getByRole('listitem').filter({ hasText: 'Order number {number}' });
  await expect(first).toBeHidden();
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(first).toContainText('src/screens/Account.tsx:');
  await first.getByRole('button', { name: 'Copy the place in the code' }).click();
  await expect(page.getByText('Place copied').first()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/Account\.tsx:\d+$/);
  // They belong to no screen.
  await page.goto('/#/findings?route=cart');
  await expect(summary).toHaveCount(0);
});

test('lists the same findings as a table and links to them', async ({ page }) => {
  await page.goto('/#/findings');
  const rows = page.getByRole('table').getByRole('row');
  await expect(rows).toHaveCount(findings.length + 1);
  await page.getByRole('link', { name: findings.at(-1)!.title }).click();
  await expect(page.getByText(`Finding ${findings.length} of ${findings.length}`)).toBeVisible();
});

test('shows the frame of the inspector while its code is loading', async ({ page }) => {
  await page.route('**/assets/Inspector-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await page.goto('/');
  await cell(page, 'Home, Tamil').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Inspector' })).toBeFocused();
  await expect(page.getByRole('heading', { level: 1, name: 'Home in Tamil' })).toBeFocused();
});

test('refuses a report of another major version', async ({ page }) => {
  await page.route('**/data/run.json', async (route) => {
    const run = (await (await route.fetch()).json()) as object;
    await route.fulfill({ json: { ...run, schemaVersion: '2.0' } });
  });
  await page.goto('/');
  await expect(page.getByText('Format of the run: 2.0.')).toBeVisible();
});

const VIEWS = { Wall: '/', Findings: '/findings', 'Home in Tamil': '/screen/home/ta' };
for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [360, 768, 1280, 1440, 2560]) {
    test(`every view is accessible and does not scroll sideways at ${width} px, ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 800 });
      for (const [name, at] of Object.entries(VIEWS)) {
        await page.goto(`/#${at}`);
        await page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
        await expect(page.getByRole('status').first()).toHaveText(/\d/);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${name} ${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, name).toBe(0);
      }
    });
  }
}
