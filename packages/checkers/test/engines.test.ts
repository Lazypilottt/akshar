import { existsSync, readFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright';
import { describe, expect, test } from 'vitest';
import { join } from 'node:path';
import { FONT_PROFILES, notoFonts } from '@akshar/capture';
import { getLanguage } from '@akshar/script';
import { Font, textWidth } from '@akshar/script/shape';
import type { Engine } from '@akshar/capture/schema';
import { brief, fixtures } from './fixture';

/**
 * The same page in every browser. Browsers shorten and measure text in their own ways, and the
 * checkers have to say the same about it. Skipped for browsers that are not installed, except in
 * CI, where all of them have to be there.
 */
const folder = await notoFonts(FONT_PROFILES.noto);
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
  const phone = fixtures(engine, 'low-end-android');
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

  test('keeps Urdu and numbers on one line together', async () => {
    const lines = async (style: string) => {
      const text = '<p>اس آرڈر پر آپ ₹1,250 بچاتے ہیں</p>';
      const css = `<style>p { font-family: Latin, Script; ${style} }</style>`;
      const { capture } = await check.inspect('ur', page('ur', css + text));
      return capture.texts[0]!.lines.map(({ box }) => box);
    };
    const [one, ...more] = await lines('line-height: 2.4');
    expect(more).toEqual([]);
    // As tall as the first font, with its baseline.
    expect(one!.height).toBeCloseTo(27, 0);
    // Also where the lines are as close as in English.
    for (const height of [2.4, 1.5, 1.2]) {
      const several = await lines(`line-height: ${height}; width: 90px`);
      expect(several.length).toBeGreaterThan(1);
      several.slice(1).forEach(({ y }, index) => {
        expect(Math.abs(y - several[index]!.y - height * 20)).toBeLessThan(1.5);
      });
    }
  });

  test('names a list of fonts the same way', async () => {
    const css = `<style>i { font-family: Latin, "Not here", 'nor-this' }</style>`;
    const problems = await check('hi', page('hi', `${css}<i>खोजें</i>`));
    expect(problems.map(({ place }) => place)).toEqual(['fonts Latin, Not here, nor-this Deva']);
  });

  test('draws with the fonts of the profile and no others', async () => {
    const text = 'లక్ష్మి';
    const html = `<p><span style="font-family:system-ui">${text}</span></p>`;
    const drawn = async (fonts: typeof check) =>
      (await fonts.layout('te', html)).layout.text.box.width;
    const font = new Font(readFileSync(join(folder, 'NotoSansTelugu-Regular.ttf')));
    const width = textWidth(text, [font], 'te')! * 20;
    // Firefox rounds the width of every glyph.
    expect(Math.abs((await drawn(check)) - width)).toBeLessThan(1.5);
    // One syllable is much narrower than a box for each of its characters.
    expect(await drawn(phone)).toBeGreaterThan(width + 20);
  });

  test('finds letters that a phone without the fonts cannot show', async () => {
    const found = async (language: string, body: string) => {
      const problems = brief(await phone(language, page(language, body)));
      return problems.map(([id, severity]) => [id, severity]);
    };
    const system = (text: string) => `<p style="font-family:system-ui">${text}</p>`;
    // The same page is fine where the system has the fonts, and where the page brings its own.
    expect(await found('ta', system('அமைப்புகள்'))).toEqual([['missing-glyphs.boxes', 'critical']]);
    expect(await ids('ta', system('அமைப்புகள்'))).toEqual([]);
    expect(await found('ta', '<p>அமைப்புகள்</p>')).toEqual([]);
    // The boxes are too wide for this place, but the letters would not be.
    const long = system('క్ష్మి'.repeat(6));
    expect(await ids('te', long)).toEqual([]);
    expect(await found('te', long)).toEqual([['missing-glyphs.boxes', 'critical']]);
    // Such a phone has Latin and Devanagari, and every phone has symbols and emoji.
    expect(await found('hi', system('सेटिंग – ₹499 ✓'))).toEqual([]);
    expect(await found('ta', '<p>பரிசு 🎁 ↵ ⋮</p>')).toEqual([]);
    // Each of these letters is in Noto Sans Math as well, which no phone uses for Urdu.
    expect(await found('ur', system('سب حد'))).toEqual([['missing-glyphs.boxes', 'critical']]);
    expect(await found('ta', '<p>பரிசு \uE001</p>')).toEqual([
      ['missing-glyphs.symbol', 'serious'],
    ]);
  });

  test('finds a mark without a letter', async () => {
    expect(await ids('hi', '<p>गंभीर संग्रह के िलए</p>')).toEqual(['shaping.loose-mark']);
  });
});
