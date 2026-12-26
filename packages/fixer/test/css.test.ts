import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Finding } from '@akshar/capture/schema';
import { renderReason } from '@akshar/checkers';
import { fixtures } from '../../checkers/test/fixture';
import { cssFix, printRule } from '../src';

const check = fixtures();

/** Adds the suggested CSS to the page, and tells what is wrong before and after. */
async function repair(language: string, html: string, english?: string) {
  const { problems, capture, screen, shelf } = await check.inspect(language, html, english);
  const ids = problems.map(({ message }) => message.id);
  const [problem] = problems;
  if (!problem) throw new Error('There is nothing to repair.');
  const { text, message } = problem;
  const place = { text, capture, screen, message };
  const finding = { id: 'one', language, message } as Finding;
  const fix = cssFix(finding, [place], (...args) => shelf.typeset(...args));
  const css = fix?.rules.map(printRule).join('\n');
  const reasons = fix?.reasons.map((reason) => renderReason(reason));
  // The page has its mistakes in style attributes.
  const sheet = `<style>${css?.replaceAll(';\n', '!important;\n')}</style>`;
  const after = await check(language, html + sheet, english && english + sheet);
  return { ids, css, reasons, after: after.map((item) => item.message.id) };
}
const button = (text: string, css: string) =>
  `<div style="width:300px"><button data-key="go" style="font:20px 'Noto Sans';line-height:2.6;padding:0 8px;border:1px solid;${css}">${text}</button></div>`;

test('a fixed width becomes the smallest width', async () => {
  const css = 'width:90px;white-space:nowrap;overflow:hidden';
  const result = await repair('hi', button('साइन आउट करें', css), button('Go', css));
  expect(result).toMatchObject({ ids: ['overflow.cut'], after: [] });
  expect(result.css).toBe(`[data-key="go"] {
  width: fit-content;
  min-width: 90px;
  max-width: 100%;
  white-space: normal;
}`);
  expect(result.reasons).toEqual([
    'The box has a fixed width of 90\u00a0px. With min-width it keeps that size for short texts and grows with longer ones. The text wraps when there is no more room.',
  ]);
});

test('a text that is longer than the whole page wraps, and the box grows with it', async () => {
  const css = 'width:90px;height:52px;white-space:nowrap;overflow:hidden';
  const long = 'पसंदीदा चीज़ों की सूची में यह चीज़ अभी जोड़ें';
  const result = await repair('hi', button(long, css), button('Go', css));
  expect(result).toMatchObject({ ids: ['overflow.cut'], after: [] });
  expect(result.css).toContain('min-height: 52px;');
});

test('a largest width gives way, and a text that may not wrap may', async () => {
  const css = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  const line = (text: string, more: string) =>
    `<p data-key="line" style="${css};${more}">${text}</p>`;
  const text = 'इस ऑर्डर के लिए मदद पाएँ और हमें सब कुछ बताएँ';
  const limited = await repair(
    'hi',
    line(text, 'max-width:120px'),
    line('Help', 'max-width:120px'),
  );
  expect(limited).toMatchObject({ ids: ['overflow.ellipsis'], after: [] });
  expect(limited.css).toContain('max-width: 100%;');
  const free = await repair('hi', line(text, ''), line('Help', ''));
  expect(free).toMatchObject({ ids: ['overflow.ellipsis'], after: [] });
  expect(free.css).toBe('[data-key="line"] {\n  white-space: normal;\n}');
});

test('a limit of lines is raised to what the text needs', async () => {
  const css =
    'width:200px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden';
  const line = (text: string) => `<p data-key="text" style="${css}">${text}</p>`;
  const long = 'गंभीर संग्रह के लिए चालीस दराज़, जिनमें हर चीज़ की अपनी जगह है और सब कुछ मिल जाता है';
  const result = await repair('hi', line(long), line('Forty drawers'));
  expect(result).toMatchObject({ ids: ['overflow.clamped'], after: [] });
  expect(result.css).toMatch(/-webkit-line-clamp: [3-9];/);
});

test('a line height and a height that both cut marks off', async () => {
  // Not bold, because builds of Chromium choose different fonts of the system for bold letters.
  const heading = (text: string, css: string) =>
    `<h1 data-key="title" style="font-size:30px;font-weight:400;overflow:hidden;${css}">${text}</h1>`;
  const both = await repair('te', heading('క్ష్మ స్త్రీ', 'line-height:1;max-height:30px'));
  expect(both).toMatchObject({ ids: ['clipping.line-height'], after: [] });
  expect(both.css).toBe(
    '[data-key="title"]:lang(te) {\n  line-height: 1.8;\n}\n[data-key="title"] {\n  max-height: none;\n}',
  );
  expect(both.reasons![0]).toContain('The rule is only for Telugu, so other languages stay');
  // The box hides the second line, and behind that the lines are too close.
  const text = 'کیڑوں نے بنایا، آپ کے لیے بنایا گیا ہے اور آپ کے گھر کے لیے';
  const lines = await repair('ur', heading(text, 'line-height:1.6;height:48px'));
  expect(lines).toMatchObject({ ids: ['clipping.lines'], after: [] });
  expect(lines.css).toContain('line-height: 2.7;');
  const height = await repair('te', heading('క్ష్మ స్త్రీ', 'line-height:2;height:36px'));
  expect(height).toMatchObject({ ids: ['clipping.height'], after: [] });
  expect(height.css).toBe('[data-key="title"] {\n  height: auto;\n  min-height: 36px;\n}');
});

test('syllables stay whole in a browser that may break everywhere', async () => {
  const css = 'width:60px;word-break:break-all;line-height:3';
  const html = `<p data-key="list" style="${css}">خریداری کی فہرست</p>`;
  const result = await repair('ur', html);
  expect(result.ids).toContain('broken-syllable.break-all');
  expect(result.after).toEqual([]);
});

test('a font for the script goes behind the font of the design', async () => {
  const file = readFileSync(
    new URL('../../../data/cache/fonts/NotoSans-Regular.ttf', import.meta.url),
  );
  const face = `<style>@font-face{font-family:Design;src:url(data:font/ttf;base64,${file.toString('base64')})}</style>`;
  const html = `${face}<h1 data-key="title" style="font-family:Design,serif">आपका कार्ट</h1>`;
  const result = await repair('hi', html);
  expect(result.ids).toEqual(['missing-glyphs.fallback']);
  expect(result.css).toBe(
    '[data-key="title"]:lang(hi) {\n  font-family: "Design", "Noto Sans Devanagari", serif;\n}',
  );
  expect(result.reasons).toEqual([
    'Letters that Design does not have come from Noto Sans Devanagari, and not from the device.',
    'The page does not load Noto Sans Devanagari yet. It also needs an @font-face rule for it.',
  ]);
});

test('says nothing where a style sheet cannot help', () => {
  const message = { id: 'untranslated.source', params: {} };
  const place = { message } as Parameters<typeof cssFix>[1][number];
  const none = cssFix({ id: 'one', language: 'hi', message } as Finding, [place], () => {
    throw new Error('Nothing to measure.');
  });
  expect(none).toBeUndefined();
});
