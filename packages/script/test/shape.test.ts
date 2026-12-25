import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { LANGUAGES } from '../src/index';
import { readFont } from '../src/read-font';
import { Font, looseMarks, pieces } from '../src/shape';

const file = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url));
const noto = (name: string) => new Font(file(`data/cache/fonts/${name}.ttf`));
const latin = noto('NotoSans-Regular');
const devanagari = noto('NotoSansDevanagari-Regular');
const hindi = { script: 'Deva', language: 'hi' };
const PLANTED = 'apps/bugbazaar/src/plants/fonts';

describe('a font', () => {
  test('without a script has no characters, no rules and draws boxes', () => {
    expect(latin.has(0x0915)).toBe(false);
    expect(latin.joins('Deva')).toBe(false);
    expect(latin.shape('कीट', hindi).every((glyph) => glyph.id === 0)).toBe(true);
    expect(latin.has(0x200d), 'a joiner needs no glyph').toBe(true);
  });

  test.each(LANGUAGES.map(({ name, font, script }) => [name, font, script]))(
    'for %s has the letters and the rules to join them',
    (_, font, script) => {
      expect(noto(`${font.replaceAll(' ', '')}-Regular`).joins(script)).toBe(true);
    },
  );

  test('that lost its rules is found out, also when some other rules are left', async () => {
    const plain = readdirSync(new URL(`../../../${PLANTED}`, import.meta.url)).filter((name) =>
      /Plain.*(Devanagari|Malayalam|Bengali).*Regular/.test(name),
    );
    expect(plain).toHaveLength(3);
    for (const name of plain) {
      const font = await readFont(file(`${PLANTED}/${name}`));
      const script = /Deva/.test(name) ? 'Deva' : /Malay/.test(name) ? 'Mlym' : 'Beng';
      expect(font.joins(script), name).toBe(false);
    }
  });

  test('that is no font is refused', async () => {
    await expect(readFont(new TextEncoder().encode('<!doctype html>'))).rejects.toThrow(
      'not a font file',
    );
  });

  test('can be read many at a time', async () => {
    const names = readdirSync(new URL(`../../../${PLANTED}`, import.meta.url)).slice(0, 8);
    const fonts = await Promise.all(names.map((name) => readFont(file(`${PLANTED}/${name}`))));
    fonts.forEach((font, index) => expect(names[index]).toContain(font.postScriptName));
  });
});

describe('laying out text', () => {
  test('joins letters and tells which characters a glyph stands for', () => {
    const glyphs = devanagari.shape('क्षमा', hindi);
    expect(glyphs.map(({ start }) => start)).toEqual([0, 3, 3]);
    expect(glyphs.every(({ id }) => id !== 0 && !devanagari.isDottedCircle(id))).toBe(true);
    expect(glyphs[1]!.x).toBeCloseTo(glyphs[0]!.advance);
  });

  test('shows where a mark has no letter', () => {
    const glyphs = devanagari.shape('के िलए', hindi);
    const circles = glyphs.filter(({ id }) => devanagari.isDottedCircle(id));
    // The space before the mark is part of the same cluster.
    expect(circles.map(({ start }) => start)).toEqual([2]);
  });

  test('measures the painted area of a letter', () => {
    const [ka] = devanagari.shape('क', hindi);
    const [kii] = devanagari.shape('की', hindi).slice(-1);
    expect(devanagari.ink(ka!.id)!.top).toBeCloseTo(0.65, 1);
    expect(devanagari.ink(kii!.id)!.top).toBeGreaterThan(devanagari.ink(ka!.id)!.top);
    expect(latin.ink(latin.shape(' ', { script: 'Latn', language: 'en' })[0]!.id)).toBeUndefined();
    expect(devanagari.outline(ka!.id)).toMatchObject({
      path: expect.stringMatching(/^M/) as string,
      unitsPerEm: 1000,
    });
  });
});

describe('pieces of a text', () => {
  const choose = (part: string) =>
    [latin, devanagari].find((font) => [...part].every((c) => font.has(c.codePointAt(0)!)));
  const split = (text: string) =>
    pieces(text, choose).map(({ start, end, script, font }) => [
      text.slice(start, end),
      script,
      font?.postScriptName,
    ]);

  test('part by script and by font', () => {
    expect(split('Tata की चाय')).toEqual([
      ['Tata ', 'Latn', 'NotoSans-Regular'],
      ['की', 'Deva', 'NotoSansDevanagari-Regular'],
      [' ', 'Deva', 'NotoSans-Regular'],
      ['चाय', 'Deva', 'NotoSansDevanagari-Regular'],
    ]);
  });

  test('never part a syllable, and have no font for letters that no font has', () => {
    const choosy = pieces('कर्म', (part) => (part.includes('म') ? undefined : 1));
    expect(choosy).toEqual([
      { start: 0, end: 1, script: 'Deva', font: 1 },
      { start: 1, end: 4, script: 'Deva', font: undefined },
    ]);
    expect(split('தமிழ்')).toEqual([['தமிழ்', 'Taml', undefined]]);
  });

  test('keep invisible characters with the text before them', () => {
    expect(split('की\nचाय')).toHaveLength(1);
    expect(split('\u200e₹50')).toHaveLength(1);
  });
});

test('marks without a letter are found in any font', () => {
  expect(looseMarks('के िलए')).toEqual([2]);
  expect(looseMarks('ஆர்டர்கள ்')).toEqual([8]);
  expect(looseMarks('ि')).toEqual([0]);
  expect(looseMarks('हिंदी, हिन्दी ◌ि और A\u0301')).toEqual([]);
});
