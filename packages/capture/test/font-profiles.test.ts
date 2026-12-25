import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { charactersOf, FONT_PROFILES, notoFonts, prepareFonts } from '../src';

const phone = FONT_PROFILES['low-end-android'];
const folder = await notoFonts(phone);

test('a folder of fonts follows the list, also when the list changes', async () => {
  const work = await mkdtemp(join(tmpdir(), 'akshar-profile-'));
  const files = () => readdir(join(work, 'fonts'));
  const { env } = await prepareFonts(phone, folder, work);
  expect(await files()).toEqual([
    'NotoColorEmoji.ttf',
    'NotoSans-Bold.ttf',
    'NotoSans-Regular.ttf',
    'NotoSansDevanagari-Bold.ttf',
    'NotoSansDevanagari-Regular.ttf',
    'NotoSansMono-Regular.ttf',
    'NotoSansSymbols-Regular.ttf',
    'NotoSansSymbols2-Regular.ttf',
  ]);
  expect(await readFile(env['FONTCONFIG_FILE']!, 'utf8')).toContain(
    `<dir>${join(work, 'fonts')}</dir>`,
  );
  await prepareFonts(['Noto Sans Mono'], folder, work);
  expect(await files()).toEqual(['NotoSansMono-Regular.ttf']);
});

test('knows the characters of a set of fonts', async () => {
  const ranges = await charactersOf(phone, folder);
  expect(ranges.split(', ')).toContain('U+900-97F');
  const pairs = Array.from(ranges.matchAll(/U\+(\w+)(?:-(\w+))?/g), ([, from, to = from]) =>
    [from!, to!].map((hex) => parseInt(hex, 16)),
  );
  const has = (letter: string) =>
    pairs.some(([from, to]) => letter.codePointAt(0)! >= from! && letter.codePointAt(0)! <= to!);
  expect([...'Aa₹क✓🎁'].every(has)).toBe(true);
  expect([...'কகఅ'].some(has)).toBe(false);
});
