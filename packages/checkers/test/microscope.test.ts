import { expect, test } from 'vitest';
import { shaping, type Run, type Screen } from '@akshar/capture/schema';
import { group } from '../src';
import { Microscope, roleOf } from '../src/microscope';
import { fixtures } from './fixture';

const check = fixtures();

/** What the Microscope says about the first finding of a page with one text. */
async function look(language: string, html: string) {
  const problems = await check(language, html);
  const { layout } = await check.layout(language, html);
  const screen = { id: 'a', route: 'home', language } as Screen;
  const run = { routes: [], languages: [language], screens: [screen] } as Pick<
    Run,
    'routes' | 'languages' | 'screens'
  >;
  const [finding] = group(run, [{ screen, problem: problems[0]!, source: undefined }]);
  const microscope = new Microscope(language);
  microscope.add(finding!, layout);
  const file = shaping.parse(JSON.parse(JSON.stringify(microscope)));
  const { syllables, start } = file.findings[finding!.id]!;
  const parts = syllables.map((index) => file.syllables[index]!);
  return { file, finding: finding!, parts, start: parts[start]! };
}

test('a finding has the steps of every syllable of its text, each once', async () => {
  const { file, parts, start } = await look('hi', '<p>2026-12-24 की हिंदी की क्रिया</p>');
  expect(parts.map(({ text }) => text)).toEqual(['की', 'हिं', 'दी', 'क्रि', 'या']);
  expect(file.fonts).toEqual([
    { family: 'Noto Sans Devanagari', source: 'system', unitsPerEm: 1000 },
  ]);
  // The finding is about a date, so the syllable with the most to see comes first.
  expect(start.text).toBe('क्रि');
  expect(start.characters.map(({ role }) => role)).toEqual([
    'consonant',
    'virama',
    'consonant',
    'vowel-sign',
  ]);
  const last = start.steps.at(-1)!;
  expect(last.kind).toBe('place');
  expect(last.glyphs.every(({ shape, x, y }) => shape! >= 0 && x! >= 0 && y !== undefined)).toBe(
    true,
  );
  const [left, bottom, right, top] = file.shapes[last.glyphs[0]!.shape!]!.ink;
  expect(left).toBeLessThan(right);
  expect(bottom).toBeLessThan(top);
});

test('it starts with the syllable that the finding is about', async () => {
  // This one has a dot below and a vowel above, so it reaches furthest.
  const cut = '<p style="height:20px;overflow:hidden;font-size:24px">कल हिंदी बड़ी है</p>';
  expect((await look('hi', cut)).start.text).toBe('ड़ी');
  const loose = await look('hi', '<p>संग्रह के िलए क्रिया</p>');
  expect(loose.start.text).toBe('ि');
  expect(loose.start.steps.map(({ kind }) => kind)).toEqual([
    ...['characters', 'circle', 'reorder', 'place'],
  ]);
});

test('of a cut syllable it shows the part on the screen and the whole', async () => {
  const { finding, parts, start } = await look(
    'hi',
    '<p style="white-space:pre-line">नए उत्\nपाद</p>',
  );
  expect(finding.class).toBe('broken-syllable');
  expect(parts.map(({ text }) => text)).toEqual(['न', 'ए', 'उ', 'त्', 'त्पा', 'पा', 'द']);
  expect(start.text).toBe('त्पा');
});

test('characters without a font show the boxes that the reader sees', async () => {
  // The archaic shrii came with Unicode 17, and no Noto font here has it.
  const { finding, start, file } = await look('te', '<p>నా \u0c5c</p>');
  expect(finding.message.id).toBe('missing-glyphs.boxes');
  expect(start.text).toBe('\u0c5c');
  expect(start.characters).toEqual([{ char: '\u0c5c', role: 'letter', missing: true }]);
  const [box] = start.steps.at(-1)!.glyphs;
  expect(file.shapes[box!.shape!]!.path).not.toBe('');
});

test('texts without letters of an Indian script have no steps', async () => {
  const { layout } = await check.layout('hi', '<p>Only English 12</p>');
  const microscope = new Microscope('hi');
  const finding = { id: 'x', message: { params: {} }, class: 'untranslated' } as never;
  microscope.add(finding, layout);
  expect(microscope.isEmpty).toBe(true);
});

test('every character has a role in plain words', () => {
  expect([...'कअि़्ं\u200dکَ'].map(roleOf)).toEqual([
    ...['consonant', 'vowel', 'vowel-sign', 'virama', 'nukta', 'mark', 'joiner', 'letter', 'mark'],
  ]);
});
