/**
 * Takes review screenshots of a running page, light and dark, at the widths given.
 *   tsx scripts/shoot.ts <out-prefix> <url> [widths=360,1440] [language of the report=en]
 */
import { chromium } from 'playwright';
import sharp from 'sharp';

const [out, url, widths = '360,1440', language = 'en'] = process.argv.slice(2);
if (!out || !url) throw new Error('Usage: shoot <out-prefix> <url> [widths] [language]');
const browser = await chromium.launch();
await Promise.all(
  widths.split(',').flatMap((width) =>
    (['light', 'dark'] as const).map(async (colorScheme) => {
      const page = await browser.newPage({
        colorScheme,
        viewport: { width: Number(width), height: Number(width) < 600 ? 740 : 900 },
        deviceScaleFactor: 2,
      });
      await page.addInitScript((code) => localStorage.setItem('akshar.language', code), language);
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const image = sharp(await page.screenshot()).webp({ quality: 82 });
      await image.toFile(`${out}${width}-${colorScheme}.webp`);
    }),
  ),
);
await browser.close();
