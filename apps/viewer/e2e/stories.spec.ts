import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** Every story, in both themes: no accessibility violation and no visual change. */
interface Entry {
  id: string;
  type: string;
}
const index = JSON.parse(
  readFileSync(new URL('../storybook-static/index.json', import.meta.url), 'utf8'),
) as { entries: Record<string, Entry> };

for (const story of Object.values(index.entries).filter((entry) => entry.type === 'story')) {
  test(story.id, async ({ page }) => {
    await page.goto(`/iframe.html?id=${story.id}&viewMode=story`);
    await page.locator('#storybook-root > *, [role=dialog]').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('[data-pending]')).toHaveCount(0);
    // A loaded picture is painted only once it is decoded. Those below the visible part load later.
    await page.waitForFunction(async () => {
      const visible = [...document.images].filter(
        (image) => image.getBoundingClientRect().top <= innerHeight,
      );
      if (!visible.every((image) => image.complete)) return false;
      await Promise.all(visible.map((image) => image.decode().catch(() => undefined)));
      return true;
    });
    await expect(page.locator('.sb-show-errordisplay')).toHaveCount(0);
    for (const theme of ['light', 'dark']) {
      await page.evaluate((name) => (document.documentElement.dataset['theme'] = name), theme);
      const { violations } = await new AxeBuilder({ page })
        .disableRules(['region', 'page-has-heading-one', 'landmark-one-main'])
        .analyze();
      expect.soft(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      await expect.soft(page).toHaveScreenshot(`${story.id}-${theme}.png`);
    }
  });
}
