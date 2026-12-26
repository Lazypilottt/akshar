import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openBrowser } from '../src/browsers';
import { notoFonts } from '../src/noto';

test('a text is as wide as its font says, and not rounded to whole pixels', async () => {
  const folder = await notoFonts(['Noto Sans Devanagari']);
  const font = await readFile(join(folder, 'NotoSansDevanagari-Regular.ttf'), 'base64');
  const browser = await openBrowser('chromium');
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html lang="hi">
      <style>@font-face { font-family: App; src: url(data:font/ttf;base64,${font}) }
      span { font-family: App; white-space: nowrap }</style>
      ${[100, 11, 13, 17].map((size) => `<p><span style="font-size:${size}px">ऐप से बाहर निकलें</span></p>`).join('')}`);
    await page.evaluate(() => document.fonts.ready);
    const [large, ...small] = await page
      .locator('span')
      .evaluateAll((all) => all.map((span) => span.getBoundingClientRect().width));
    [11, 13, 17].forEach((size, index) =>
      expect(Math.abs(small[index]! - (large! * size) / 100)).toBeLessThan(0.1),
    );
  } finally {
    await browser.close();
  }
});
