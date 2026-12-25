import { existsSync, readFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright';
import { describe, expect, test } from 'vitest';
import { join } from 'node:path';
import { notoFonts } from '@akshar/capture';
import { getLanguage } from '@akshar/script';
import type { Engine } from '@akshar/capture/schema';
import { brief, fixtures } from './fixture';

/**
 * The same page in every browser. Browsers shorten and measure text in their own ways, and the
 * checkers have to say the same about it. Skipped for browsers that are not installed, except in
 * CI, where all of them have to be there.
 */
const folder = await notoFonts(['noto']);
const face = (file: string, name: string) => {
  const data = readFileSync(join(folder, `${file}-Regular.ttf`)).toString('base64');
  return `@font-face { font-family: ${name}; src: url(data:font/ttf;base64,${data}) }`;
};
const page = (language: string, body: string) => `<style>
  ${face('NotoSans', 'Latin')} ${face(getLanguage(language)!.font.replaceAll(' ', ''), 'Script')}
  p { font-family: Latin, "Script"; font-size: 20px; line-height: 60px }
  .short { width: 110px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
</style>${body}`;

const ENGINES: Engine[] = ['chromium', 'firefox', 'webkit'];
describe.for(ENGINES)('%s', (engine) => {
  const installed = existsSync({ chromium, firefox, webkit }[engine].executablePath());
  if (!installed && !process.env['CI']) return test.skip(`${engine} is not installed`, () => {});
  const check = fixtures(engine);
  const ids = async (language: string, body: string) =>
    brief(await check(language, page(language, body))).map(([id]) => id);

  test('finds where the browser shortened a text', async () => {
    const seen = async (language: string, text: string) => {
      const { layout } = await check.layout(
        language,
        page(language, `<p class="short">${text}</p>`),
      );
      return text.slice(0, layout.visibleEnd).trimEnd();
    };
    expect(await seen('hi', 'आपकी शॉपिंग कार्ट खाली है')).toBe('आपकी शॉपिं');
    expect(await seen('ta', 'உங்கள் வண்டி காலியாக உள்ளது')).toBe('உங்கள்');
    expect(await seen('hi', 'नमस्ते')).toBe('नमस्ते');
  });

  test('knows how far letters reach in a second font', async () => {
    const box = (height: number) =>
      `<p style="line-height:${height}px;overflow:hidden">خریداری کی فہرست</p>`;
    expect(await ids('ur', box(26))).toEqual(['clipping.line-height']);
    expect(await ids('ur', box(70))).toEqual([]);
    expect(await ids('hi', '<p style="line-height:18px;overflow:hidden">हिंदी में खोजें</p>')).toEqual([
      'clipping.line-height',
    ]);
  });

  test('names a list of fonts the same way', async () => {
    const css = `<style>i { font-family: Latin, "Not here", 'nor-this' }</style>`;
    const problems = await check('hi', page('hi', `${css}<i>खोजें</i>`));
    expect(problems.map(({ place }) => place)).toEqual(['fonts Latin, Not here, nor-this Deva']);
  });

  test('finds a mark without a letter', async () => {
    expect(await ids('hi', '<p>गंभीर संग्रह के िलए</p>')).toEqual(['shaping.loose-mark']);
  });
});
