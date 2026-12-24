/**
 * Makes one picture per language of BugBazaar's planted bugs: the correct text next to the broken
 * one. Needs the built shop to run on port 4173 (pnpm --filter @akshar/bugbazaar preview).
 *
 *   tsx scripts/plant-sheets.ts <out-folder> [language ...]
 */
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import sharp from 'sharp';
import { parse } from 'yaml';
import { getLanguage } from '@akshar/script';
import { prepareFontProfile, type FontProfile } from '@akshar/capture';
import type { Plant } from '../apps/bugbazaar/src/plants/types';
import { root } from './lib';

const [out, ...only] = process.argv.slice(2);
if (!out) throw new Error('Usage: plant-sheets <out-folder> [language ...]');
await mkdir(out, { recursive: true });

const { plants } = parse(await readFile(join(root, 'apps/bugbazaar/planted.yaml'), 'utf8')) as {
  plants: Plant[];
};
const open = async (profile: FontProfile) =>
  chromium.launch({
    env: {
      ...process.env,
      ...(await prepareFontProfile(
        profile,
        join(root, 'data/cache/fonts'),
        join(root, 'data/cache/font-profiles'),
      )),
    },
  });
const [contrast, lowEnd, noto] = await Promise.all([
  open('contrast'),
  open('low-end-android'),
  open('noto'),
]);

async function picture(browser: Browser, plant: Plant, on: boolean): Promise<string> {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    deviceScaleFactor: 2,
    colorScheme: 'light',
  });
  const query = `lang=${plant.language}${on ? '' : '&plants=off'}`;
  await page.goto(`http://localhost:4173${plant.route}?${query}`);
  const element = page.locator(plant.selector).first();
  await element.waitFor();
  await page.evaluate(() => document.fonts.ready);
  await element.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  const box = (await element.boundingBox())!;
  const width = Math.min(360, Math.max(box.width + 48, 220));
  const image = await page.screenshot({
    clip: {
      x: Math.min(Math.max(0, box.x + box.width / 2 - width / 2), 360 - width),
      y: Math.max(0, box.y - 16),
      width,
      height: Math.min(box.height, 150) + 32,
    },
  });
  await page.close();
  return `<img style="width:${width}px" src="data:image/png;base64,${image.toString('base64')}">`;
}

const languages = [...new Set(plants.map((plant) => plant.language))];
for (const lang of languages.filter((code) => only.length === 0 || only.includes(code))) {
  const rows = await Promise.all(
    plants
      .filter((plant) => plant.language === lang)
      .map(async (plant) => {
        const browser = plant.profile ? lowEnd : contrast;
        const [right, broken] = [
          await picture(browser, plant, false),
          await picture(browser, plant, true),
        ];
        return `<tr><th>${plant.id}</th><td>${right}</td><td>${broken}</td><td class="text"><b>${plant.route}</b> ${plant.description}${plant.mode ? ' Shows only in stress text.' : ''}</td></tr>`;
      }),
  );
  const page = await noto.newPage({ viewport: { width: 1180, height: 800 } });
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; padding: 24px; font: 15px/1.5 'Noto Sans'; width: 1132px; background: #fff; color: #17211c }
    h1 { font-size: 22px; margin: 0 0 12px } table { border-collapse: collapse; width: 100% }
    td, th { border-top: 1px solid #ccd; padding: 10px; text-align: start; vertical-align: middle }
    img { display: block; max-width: 340px; border: 1px solid #e3e8e4 } .text { width: 300px }
  </style><h1>${getLanguage(lang)!.name}</h1><table><tr><th></th><th>Correct</th><th>Planted</th><th></th></tr>${rows.join('')}</table>`);
  const image = sharp(await page.locator('body').screenshot()).webp({ quality: 80 });
  await image.toFile(join(out, `plants-${lang}.webp`));
  await page.close();
  console.log(`plants-${lang}.webp`);
}
await Promise.all([contrast.close(), lowEnd.close(), noto.close()]);
