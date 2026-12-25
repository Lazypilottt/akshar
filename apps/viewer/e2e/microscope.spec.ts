import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** The Microscope with the shapes of a real report, made by "pnpm sample-report". */
test.use({ baseURL: 'http://127.0.0.1:4804' });

interface Finding {
  id: string;
  language: string;
  route: string;
  text: string;
  title: string;
  message: { id: string };
}
const { findings } = JSON.parse(
  readFileSync(new URL('../.akshar/report/data/findings.json', import.meta.url), 'utf8'),
) as { findings: Finding[] };
const finding = (language: string, message: string) =>
  findings.find((item) => item.language === language && item.message.id === message)!;
const telugu = finding('te', 'broken-syllable.code');

const address = ({ id, route, language }: Finding, more = '') =>
  `/#/screen/${route}/${language}?finding=${id}${more}`;
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Microscope' });
const slider = (page: Page) => page.getByRole('slider', { name: 'Step' });
const caption = (page: Page) => dialog(page).getByRole('status').getByRole('heading');

test('opens from a finding on the syllable that is broken, and closes again', async ({ page }) => {
  await page.goto(address(telugu));
  const open = page.getByRole('button', { name: 'See how the font builds the letters' });
  await open.click();
  await expect(dialog(page)).toBeVisible();
  await expect(page.getByRole('radio', { name: 'స్తా' })).toBeChecked();
  await expect(caption(page)).toHaveText('Step 1 of 6: Characters');
  await expect(dialog(page).getByText('U+0C38')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(open).toBeFocused();
  await expect(page).not.toHaveURL(/syllable|step/);
});

test('moves through the steps by keyboard, and keeps the place in the address', async ({
  page,
}) => {
  await page.goto(address(telugu, '&syllable=main'));
  await slider(page).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(caption(page)).toHaveText('Step 3 of 6: Change the order');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Step 3 of 6: Change the order');
  await expect(page).toHaveURL(/step=3/);
  await page.reload();
  await expect(caption(page)).toHaveText('Step 3 of 6: Change the order');
  await slider(page).focus();
  await page.keyboard.press('End');
  await expect(caption(page)).toHaveText('Step 6 of 6: Put in place');
  await expect(page.getByRole('button', { name: 'Next step' })).toBeDisabled();
  await page.getByRole('button', { name: 'Previous step' }).click();
  await expect(caption(page)).toHaveText('Step 5 of 6: Fit above');
  await page.getByRole('button', { name: '4 Shape below' }).click();
  await expect(page.getByRole('button', { name: '4 Shape below' })).toHaveAttribute(
    'aria-current',
    'step',
  );
  await expect(dialog(page).getByText('blwf')).toBeVisible();
});

test('lets a shape glide to its new place, and joins the others', async ({ page }) => {
  await page.goto(address(telugu, '&syllable=main&step=2'));
  const stage = page.getByRole('img', { name: /^Step/ });
  // The vowel sign is the fourth character. In the next step it stands second.
  const sign = stage.locator('g').nth(3);
  const lefts = async () => {
    const all = await stage.locator('g:not([class*=hidden]) path').all();
    return Promise.all(all.map(async (path) => (await path.boundingBox())!.x));
  };
  await expect.poll(async () => (await lefts()).length).toBe(4);
  const before = (await sign.locator('path').boundingBox())!.x;
  await slider(page).press('ArrowRight');
  await expect.poll(async () => (await sign.locator('path').boundingBox())!.x).toBeLessThan(before);
  await expect(stage).toHaveAccessibleName(/^Step 3 of 6, Change the order: స, ◌ా, ◌్, త$/);
  await slider(page).press('ArrowRight');
  await expect.poll(async () => (await lefts()).length).toBe(3);
});

test('plays all steps and stops at the end', async ({ page }) => {
  await page.clock.install();
  await page.goto(address(telugu, '&syllable=main'));
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  for (const step of [2, 3, 4, 5, 6]) {
    await page.clock.runFor(2400);
    await expect(caption(page)).toHaveText(new RegExp(`^Step ${step} of 6`));
  }
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  // Playing from the end starts again, and touching the slider pauses.
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(caption(page)).toHaveText(/^Step 1 of 6/);
  await slider(page).press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
});

test('shows any other syllable of the text, from its first step', async ({ page }) => {
  await page.goto(address(telugu, '&syllable=main&step=5'));
  await page.getByRole('radio', { name: 'ద్వా' }).click();
  await expect(page).toHaveURL(/syllable=6&step=1/);
  await expect(caption(page)).toHaveText(/^Step 1 of \d: Characters$/);
  await expect(dialog(page).getByText('U+0C26')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio').nth(7)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/syllable=7/);
});

test('does not move anything for people who asked for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(address(telugu, '&syllable=main'));
  const shape = page.getByRole('img', { name: /^Step/ }).locator('g').first();
  await expect(shape).toHaveCSS('transition-duration', /^0s(, 0s)*$/);
  await slider(page).press('End');
  await expect(caption(page)).toHaveText('Step 6 of 6: Put in place');
});

test('is not offered for texts without Indian letters', async ({ page }) => {
  await page.goto(address(finding('te', 'untranslated.source')));
  await expect(page.getByRole('heading', { name: 'How to fix it' })).toBeVisible();
  await expect(page.getByRole('button', { name: /See how the font/ })).toHaveCount(0);
});

test('an address with a wrong syllable or step still opens', async ({ page }) => {
  await page.goto(address(telugu, '&syllable=99&step=xyz'));
  await expect(caption(page)).toHaveText('Step 1 of 6: Characters');
  await page.goto(address(telugu, '&syllable=main&step=99'));
  await expect(caption(page)).toHaveText('Step 6 of 6: Put in place');
});

test('says so when the report has no shapes', async ({ page }) => {
  await page.route('**/shaping/te.json', (route) => route.fulfill({ status: 404 }));
  await page.goto(address(telugu, '&syllable=main'));
  await expect(
    dialog(page).getByRole('heading', { name: 'The report has no shapes for this finding' }),
  ).toBeVisible();
});

for (const { width, height } of [
  { width: 360, height: 740 },
  { width: 1280, height: 800 },
]) {
  test(`is accessible and fits at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const item of [telugu, finding('ur', 'broken-syllable.code')]) {
      await page.goto(address(item, '&syllable=main&step=4'));
      await page.reload();
      await expect(caption(page)).toHaveText(/^Step 4/);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      const box = dialog(page);
      expect(await box.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    }
  });
}
