import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { graphemes, syllables } from '../src/index';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ucd = (file: string) => read(`../../../data/cache/ucd/${file}`);
const join = (segments: { text: string }[]) => segments.map(({ text }) => text).join('÷');

test('grapheme clusters pass the complete test file of Unicode', () => {
  const lines = ucd('GraphemeBreakTest.txt')
    .split('\n')
    .map((line) => line.split('#')[0]!.trim())
    .filter(Boolean);
  expect(lines.length).toBeGreaterThan(600);
  for (const line of lines) {
    const clusters = line
      .split('÷')
      .map((cluster) => cluster.match(/[0-9A-F]+/g)?.map((hex) => parseInt(hex, 16)))
      .filter((codes) => codes !== undefined)
      .map((codes) => String.fromCodePoint(...codes));
    expect(
      graphemes(clusters.join('')).map(({ text }) => text),
      line,
    ).toEqual(clusters);
  }
});

describe('syllables', () => {
  // The word lists that the Unicode consortium checked with experts of each script.
  test.each(['Bengali', 'Devanagari', 'Gujarati', 'Malayalam', 'Odia', 'Telugu'])(
    'agree with the word list of Unicode for %s',
    (script) => {
      const words = ucd(`TestSegmenter-${script}.txt`)
        .split('\n')
        // Two lines are commented out in the lists, and two others end with a stray mark.
        .filter((line) => !/^\uFEFF?#/.test(line))
        .map((line) => line.split(';')[2]?.trim().replace(/÷$/, ''))
        .filter((word) => word !== undefined);
      expect(words.length).toBeGreaterThan(10);
      expect(words.map((word) => join(syllables(word.replaceAll('÷', ''))))).toEqual(words);
    },
  );

  // Each line: a text with ÷ between its syllables, then what is tricky about it.
  const files = readdirSync(new URL('syllables/', import.meta.url));
  test.each(files)('split the tricky cases in %s', (file) => {
    const lines = read(`syllables/${file}`)
      .replaceAll('<ZWJ>', '\u200D')
      .replaceAll('<ZWNJ>', '\u200C')
      .split('\n')
      .filter((line) => line && !line.startsWith('#'));
    expect(lines.length).toBeGreaterThan(10);
    for (const line of lines) {
      const [expected, reason] = line.split(';').map((part) => part.trim());
      expect(reason, `${line} needs a reason`).toBeTruthy();
      expect.soft(join(syllables(expected!.replaceAll('÷', ''))), reason).toBe(expected);
    }
  });

  test('cover the text from start to end', () => {
    const text = 'नमस्ते, world! 🇮🇳 ₹1,25,000';
    const found = syllables(text);
    expect(found.map(({ text }) => text).join('')).toBe(text);
    for (const { text: part, start, end } of found) expect(text.slice(start, end)).toBe(part);
    expect(syllables('')).toEqual([]);
  });
});
