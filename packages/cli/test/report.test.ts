import { mkdir, mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, test } from 'vitest';
import { THUMBNAIL_GUTTER } from '@akshar/capture/kinds';
import { writeThumbnails } from '../src/report';

const COLOURS = { en: '#ff0000', hi: '#00ff00', ta: '#0000ff', ur: '#ffff00' };

test('joins the small pictures of a row in the order of the languages', async () => {
  const run = await mkdtemp(join(tmpdir(), 'akshar-thumbs-'));
  await mkdir(join(run, 'screenshots'));
  // Urdu could not be captured, and the others come in another order than on the wall.
  const screens = await Promise.all(
    (['ta', 'en', 'hi'] as const).map(async (language) => {
      const screenshot = `screenshots/${language}.png`;
      const size = { width: 360, height: 1200, channels: 3 as const };
      await sharp({ create: { ...size, background: COLOURS[language] } })
        .png()
        .toFile(join(run, screenshot));
      return {
        ...{ id: `home--${language}--phone--chromium--app`, route: 'home', language, screenshot },
        ...{ viewport: 'phone', engine: 'chromium', fonts: 'app', status: 'ok' },
      };
    }),
  );
  const out = join(run, 'thumbs');
  const info = {
    ...{ screens, sourceLanguage: 'en', languages: ['hi', 'ur', 'ta'] },
    viewports: [{ name: 'phone', width: 360, height: 800 }],
  };
  await writeThumbnails(info as unknown as Parameters<typeof writeThumbnails>[0], run, out);

  expect(await readdir(join(out, '96'))).toEqual(['home--phone--chromium--app.webp']);
  expect((await readdir(join(out, '320'))).toSorted()).toEqual(
    screens.map(({ id }) => `${id}.webp`).toSorted(),
  );
  const { data, info: size } = await sharp(join(out, '96/home--phone--chromium--app.webp'))
    .raw()
    .toBuffer({ resolveWithObject: true });
  const step = 96 + 2 * THUMBNAIL_GUTTER;
  expect(size).toMatchObject({ width: 4 * step, height: 128 });
  const colourAt = (x: number) => {
    const at = (64 * size.width + x) * size.channels;
    return [...data.subarray(at, at + 3)].map((part) => (part > 128 ? 'f' : '0')).join('');
  };
  const columns = ['f00', '0f0', 'fff', '00f'];
  columns.forEach((colour, column) => {
    // The edges are repeated, so that neighbours do not mix when the wall is zoomed.
    for (const x of [1, step / 2, step - 2]) expect(colourAt(column * step + x)).toBe(colour);
  });
});
