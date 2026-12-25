import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { LANGUAGES, scriptOf, syllables, words } from '@akshar/script';
import { brokenVowels, Font, looseMarks, pieces, textWidth } from '@akshar/script/shape';
import { CLOSE, englishWidth, expansion, isPseudo, OPEN, pseudo } from '../src';
import { TABLES } from '../src/generated/tables';

const cache = new URL('../../../data/cache/', import.meta.url);
const fontOf = (family: string) =>
  new Font(readFileSync(new URL(`fonts/${family.replaceAll(' ', '')}-Regular.ttf`, cache)));
const messagesOf = (language: string) =>
  JSON.parse(readFileSync(new URL(`corpus/mediawiki/${language}.json`, cache), 'utf8')) as Record<
    string,
    unknown
  >;
const shop = JSON.parse(
  readFileSync(new URL('../../../apps/bugbazaar/src/messages/en.json', import.meta.url), 'utf8'),
) as Record<string, string>;
const latin = fontOf('Noto Sans');
/** Texts of the demo shop, and some of other lengths. */
const TEXTS = [
  ...Object.values(shop)
    .map((text) => text.trim())
    .filter((text) => /\p{L}{2}/u.test(text) && !text.includes('{')),
  ...['OK', 'Go', 'Yes', 'Buy', 'Log out', 'A longer sentence, to see how more words look like.'],
];

describe.each(LANGUAGES)('stress text in $name', ({ code, script, font: family }) => {
  const font = fontOf(family);
  const results = TEXTS.map((text) => ({ text, fake: pseudo(text, code) }));

  test('is as wide as nine of ten translations are', () => {
    for (const { text, fake } of results) {
      const target = englishWidth(text) * expansion(text, code)!.most;
      const width = textWidth(fake, [latin, font], code)!;
      // A single syllable between two marks can be wider than a very short word needs.
      if (target < 2) expect(Math.abs(width - target), text).toBeLessThan(0.35);
      else expect(Math.abs(width / target - 1), `${text}: ${fake}`).toBeLessThan(0.05);
    }
  });

  test('has only complete syllables, and joins cleanly', () => {
    const known = new Set(TABLES[code]!.syllables.map(([text]) => text));
    for (const { fake } of results) {
      expect(fake.startsWith(OPEN) && fake.endsWith(CLOSE)).toBe(true);
      const parts = syllables(fake).map((part) => part.text);
      const letters = parts.filter((part) => scriptOf(part.codePointAt(0)!) === script);
      expect(letters.length).toBeGreaterThan(0);
      for (const part of letters) expect(known.has(part), `${part} in ${fake}`).toBe(true);
      expect([...looseMarks(fake), ...brokenVowels(fake)]).toEqual([]);
      for (const piece of pieces(fake, () => font).filter((item) => item.script === script)) {
        const { start, end } = piece;
        const glyphs = font.shape(fake, { script, language: code, start, end });
        const inFont = (at: number) => font.has(fake.codePointAt(at)!);
        expect(glyphs.some(({ id }) => font.isDottedCircle(id))).toBe(false);
        expect(glyphs.some(({ id, start: at }) => id === 0 && inFont(at))).toBe(false);
      }
    }
  });

  test('has no real words', () => {
    const real = new Set(
      Object.values(messagesOf(code))
        .filter((text) => typeof text === 'string')
        .flatMap((text) => words(text).map((word) => word.text)),
    );
    const found = results.flatMap(({ fake }) => words(fake).filter(({ text }) => real.has(text)));
    expect(found.map(({ text }) => text)).toEqual([]);
  });
});

test('the same text always gives the same result, and other texts another one', () => {
  expect(pseudo('Add to cart', 'hi')).toBe(pseudo('  Add to\n cart ', 'hi'));
  expect(pseudo('Add to cart', 'hi')).not.toBe(pseudo('Add to card', 'hi'));
  expect(pseudo('Add to cart', 'hi')).not.toBe(pseudo('Add to cart', 'mr'));
});

test('numbers, amounts, addresses and chosen names stay as they are', () => {
  for (const text of ['₹1,45,000', '12 × 3', '→', 'me@example.com']) {
    expect(pseudo(text, 'ta')).toBe(text);
  }
  const fake = pseudo('Order 12 from BugBazaar, today', 'ta', { keep: ['BugBazaar'] });
  expect(fake).toMatch(/^\[\S.* 12 \S.* BugBazaar, \S.*\]$/);
  expect(words(fake).filter(({ script }) => script === 'Latn')).toHaveLength(1);
  expect(isPseudo(fake)).toBe(true);
  expect(isPseudo('Order 12')).toBe(false);
});

test('says when a language has no table', () => {
  expect(() => pseudo('Hello', 'fr')).toThrow('no stress text for the language "fr"');
  expect(expansion('Hello', 'fr')).toBeUndefined();
});
