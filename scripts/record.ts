/**
 * Records the tour of the report that the README shows, as an MP4 and a GIF, in real time. A script
 * moves the mouse, and a black arrow shows where it is. Needs ffmpeg and a report of the demo shop.
 *   pnpm serve apps/bugbazaar/.akshar/report
 *   tsx scripts/record.ts docs/demo/akshar http://127.0.0.1:4800
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { chromium, type Locator } from 'playwright';

const [out, url] = process.argv.slice(2);
if (!out || !url) throw new Error('Usage: record <out> <url of the report>');
const SIZE = { width: 1280, height: 800 };
const GIF_WIDTH = 800;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: SIZE, colorScheme: 'light' });
await page.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    const arrow = document.createElement('div');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.popover = 'manual';
    arrow.innerHTML =
      '<svg width="20" height="28" viewBox="0 0 20 28"><path d="M1.5 1.5v20.6l4.8-4.6 3 7.3 3.7-1.5-3-7.1h6.7z" fill="#000" stroke="#fff" stroke-width="1.5"/></svg>';
    arrow.style.cssText =
      'position:fixed;inset:0 auto auto 0;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;translate:-40px -40px';
    document.documentElement.append(arrow);
    arrow.showPopover();
    addEventListener(
      'mousemove',
      ({ clientX, clientY }) => {
        arrow.style.translate = `${clientX - 1}px ${clientY - 1}px`;
        // What opened last lies on top, so the arrow opens again when there is a dialog.
        if (document.querySelector('[role=dialog]') && !arrow.dataset['above']) {
          arrow.dataset['above'] = 'yes';
          arrow.hidePopover();
          arrow.showPopover();
        }
      },
      true,
    );
  });
});
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);

let at = { x: 700, y: 600 };
await page.mouse.move(at.x, at.y);
const wait = (ms: number) => page.waitForTimeout(ms);
/** Moves the mouse like a hand: slowly at the start and at the end. */
async function move(to: { x: number; y: number }, ms = 900) {
  const from = at;
  const begin = Date.now();
  for (let share = 0; share < 1;) {
    share = Math.min(1, (Date.now() - begin) / ms);
    const eased = share * share * (3 - 2 * share);
    await page.mouse.move(from.x + (to.x - from.x) * eased, from.y + (to.y - from.y) * eased);
    await wait(12);
  }
  at = to;
}
/** The middle of an element, or a point nearer to its upper edge. */
async function inside(target: Locator, down = 0.5) {
  await target.waitFor();
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height * down };
}
const point = async (target: Locator, ms?: number) => move(await inside(target), ms);
async function click(target: Locator, ms?: number, down?: number) {
  await move(await inside(target, down), ms);
  await wait(250);
  await page.mouse.down();
  await wait(60);
  await page.mouse.up();
}
async function wheel(turns: number, delta: number, key?: 'Control') {
  if (key) await page.keyboard.down(key);
  for (let turn = 0; turn < turns; turn++) {
    await page.mouse.wheel(0, delta);
    await wait(40);
  }
  if (key) await page.keyboard.up(key);
}

const folder = mkdtempSync(join(tmpdir(), 'akshar-record-'));
const frames: { file: string; time: number }[] = [];
const devtools = await page.context().newCDPSession(page);
devtools.on('Page.screencastFrame', ({ data, sessionId, metadata }) => {
  const file = join(folder, `${String(frames.length).padStart(5, '0')}.png`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ file, time: metadata.timestamp! });
  void devtools.send('Page.screencastFrameAck', { sessionId });
});
await devtools.send('Page.startScreencast', { format: 'png' });

// The wall: closer to the south of India, a little to the side, and into a screen.
await wait(2500);
const screen = page.getByRole('link', { name: /^All products, Telugu/ }).first();
await wheel(12, 28);
await wait(900);
await move(await inside(screen, 0.35), 1300);
await wait(400);
await wheel(16, -21, 'Control');
await wait(1200);
await page.mouse.down();
await move({ x: at.x - 260, y: at.y - 60 }, 900);
await page.mouse.up();
await wait(1200);
await move(await inside(screen, 0.3), 900);
await wait(1800);
await click(screen, 500, 0.3);

// The inspector: the marked heading, the reason and the CSS.
await wait(2200);
await point(page.getByRole('button', { name: /is cut off/ }).first(), 1200);
await wait(2800);
await point(page.getByText('CSS that fixes it').first(), 900);
await wait(2800);
const open = page.getByRole('button', { name: 'See how the font builds the letters' });
await click(open, 1100);

// The microscope: one syllable, step by step.
await wait(1800);
await click(page.getByRole('button', { name: 'Play' }), 1000);
await page.getByRole('button', { name: 'Play' }).waitFor();
await wait(2600);
await click(page.getByRole('button', { name: 'Close' }), 1100);
await wait(900);

// The table of findings, with the critical ones only.
await click(page.getByRole('link', { name: 'Findings', exact: true }), 1200);
await wait(1500);
await click(page.getByRole('button', { name: /^Critical/ }), 1000);
await wait(4000);
await devtools.send('Page.stopScreencast');
const end = Date.now() / 1000;
await browser.close();

const list = frames.flatMap(({ file, time }, index) => [
  `file '${file}'`,
  `duration ${Math.max(0.001, (frames[index + 1]?.time ?? end) - time).toFixed(4)}`,
]);
writeFileSync(join(folder, 'frames.txt'), [...list, `file '${frames.at(-1)!.file}'`].join('\n'));
mkdirSync(dirname(out), { recursive: true });
const ffmpeg = (...options: string[]) => {
  const input = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0'];
  const { status } = spawnSync('ffmpeg', [...input, '-i', join(folder, 'frames.txt'), ...options], {
    stdio: 'inherit',
  });
  if (status !== 0) throw new Error('ffmpeg failed');
};
ffmpeg(
  ...['-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '22', '-preset', 'slow'],
  ...['-movflags', '+faststart', `${out}.mp4`],
);
const colours = 'split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]';
ffmpeg(
  '-vf',
  `fps=8,scale=${GIF_WIDTH}:-1:flags=lanczos,${colours}paletteuse=dither=none:diff_mode=rectangle`,
  `${out}.gif`,
);
rmSync(folder, { recursive: true });
console.log(`${frames.length} frames, ${(end - frames[0]!.time).toFixed(0)} seconds`);
