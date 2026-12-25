import { expect, test, type Page } from '@playwright/test';

/** A real run in three browsers, made by "pnpm sample-report". */
test.use({ baseURL: 'http://127.0.0.1:4805' });

const shots = (page: Page) => page.getByRole('img', { name: /^Picture of/ });
const findingOne = (page: Page) => page.getByRole('button', { name: /^1\. / });

test('shows one screen in all browsers side by side', async ({ page }) => {
  await page.goto('/#/screen/search/ur');
  await expect(shots(page)).toHaveCount(2);
  const browsers = page.getByRole('radiogroup', { name: 'Browser' });
  await browsers.getByRole('radio', { name: 'Compare all' }).click();
  await expect(page).toHaveURL(/show=browsers/);
  await expect(shots(page)).toHaveCount(3);
  await expect(shots(page).last()).toHaveAccessibleName('Picture of All products in Urdu, WebKit');
  await expect(page.getByText('All browsers have the same findings on this screen.')).toBeVisible();
  // Every picture has the outline, and choosing it in one chooses it in all.
  await expect(findingOne(page)).toHaveCount(3);
  await findingOne(page).nth(1).click();
  await expect(page.getByRole('button', { name: /^1\. /, pressed: true })).toHaveCount(3);

  await browsers.getByRole('radio', { name: 'Firefox' }).click();
  await expect(shots(page)).toHaveCount(2);
  await expect(page).toHaveURL(/variant=phone--firefox/);
  await expect(page).not.toHaveURL(/show=/);
});

test('says which browsers have a finding that others do not have', async ({ page }) => {
  await page.route('**/data/findings.json', async (route) => {
    const response = await route.fetch();
    const data = (await response.json()) as {
      findings: { class: string; occurrences: { screen: string }[] }[];
    };
    for (const finding of data.findings) {
      if (finding.class !== 'untranslated') continue;
      finding.occurrences = finding.occurrences.filter((item) => !item.screen.includes('webkit'));
    }
    await route.fulfill({ response, json: data });
  });
  await page.goto('/#/screen/search/ur?show=browsers');
  await expect(page.getByText('1 finding is not the same in all browsers.')).toBeVisible();
  const panel = page.getByRole('region', { name: 'Findings on this screen' });
  await expect(panel.getByText('Only in Chromium and Firefox')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^2\. / })).toHaveCount(2);
});
