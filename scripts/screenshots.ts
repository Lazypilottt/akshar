/**
 * Takes the pictures of the viewer for a release review, in both themes, on a phone and a desktop.
 *   tsx scripts/screenshots.ts <report folder> <folder for the pictures> [views=wall,findings,…]
 */
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { root } from './lib';

const [report, out, wanted] = process.argv.slice(2);
if (!report || !out) throw new Error('Usage: tsx scripts/screenshots.ts <report> <out> [views]');
const PORT = 4811;
const VIEWS: Record<string, string> = {
  wall: '/',
  findings: '/findings',
  inspector: '/screen/home/ta',
  microscope: '/screen/checkout/te?finding=844c8f7d080d&syllable=main&step=4',
  // Needs a report from several browsers.
  browsers: '/screen/home/ur?show=browsers',
};
const views = wanted?.split(',') ?? ['wall', 'findings', 'inspector', 'microscope'];
const SIZES = [
  { width: 360, height: 800 },
  { width: 1440, height: 900 },
];

await mkdir(out, { recursive: true });
const server = spawn(process.execPath, ['--import', 'tsx', 'scripts/serve.ts', report, `${PORT}`], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((resolve) => server.stdout.once('data', resolve));
const browser = await chromium.launch();
try {
  for (const viewport of SIZES) {
    for (const colorScheme of ['light', 'dark'] as const) {
      for (const name of views) {
        // A new page every time, so that nothing of the last view is still on the screen.
        const page = await browser.newPage({ viewport, colorScheme, deviceScaleFactor: 2 });
        await page.goto(`http://127.0.0.1:${PORT}/#${VIEWS[name]}`);
        await page.getByText(/^(\d+ findings\.|Finding \d+ of \d+)$/).waitFor();
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        const picture = await page.screenshot({ animations: 'disabled' });
        const file = `${name}-${viewport.width}-${colorScheme}.webp`;
        await sharp(picture).webp({ quality: 82 }).toFile(join(out, file));
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(`Wrote the pictures to ${out}.`);
