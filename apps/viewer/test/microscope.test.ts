import { readFileSync } from 'node:fs';
import type { Shaping } from '@akshar/capture/schema';
import { LANGUAGES, syllabicCategoryOf } from '@akshar/script';
import { Font } from '@akshar/script/shape';
import { describe, expect, test } from 'vitest';
import { createTranslate } from '../src/i18n';
import { arrange, changedKeys, movedKeys, type Syllable } from '../src/microscope/layout';
import { describeStep } from '../src/microscope/words';

const t = createTranslate('en');
const file = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url));
const fonts = new Map<string, Font>();
const fontOf = (name: string) => {
  const font =
    fonts.get(name) ?? new Font(file(`data/cache/fonts/${name.replaceAll(' ', '')}-Regular.ttf`));
  fonts.set(name, font);
  return font;
};
const ROLES: Record<string, Syllable['characters'][number]['role']> = {
  ...{ Consonant: 'consonant', Consonant_Dead: 'consonant', Virama: 'virama' },
};

/** One syllable as the check writes it, with outlines from the Noto font of the language. */
function build(code: string, text: string): { syllable: Syllable; shapes: Shaping } {
  const { script, font: name } = LANGUAGES.find((item) => item.code === code)!;
  const font = fontOf(name);
  const list: Shaping['shapes'] = [];
  const index = new Map<number, number>();
  const shapeOf = (id: number) => {
    if (index.has(id)) return index.get(id)!;
    const { path } = font.outline(id);
    const points = Array.from(path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g), ([, x, y]) => [+x!, +y!]);
    if (points.length === 0) return undefined;
    const [xs, ys] = [points.map(([x]) => x!), points.map(([, y]) => y!)];
    const ink = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
    index.set(id, list.push({ font: 0, path, ink: [...ink] }) - 1);
    return index.get(id)!;
  };
  const steps = font.trace(text, { script, language: code }).map((step) => ({
    ...step,
    glyphs: step.glyphs.map(({ id, ...glyph }) => ({ ...glyph, shape: shapeOf(id) })),
  }));
  const characters = Array.from(text, (char) => ({
    char,
    role: ROLES[syllabicCategoryOf(char.codePointAt(0)!) ?? ''] ?? ('mark' as const),
  }));
  return {
    syllable: { text, script, characters, font: 0, steps } as Syllable,
    shapes: {
      ...{ schemaVersion: '1.0', language: code, shapes: list, syllables: [], findings: {} },
      fonts: [{ family: name, source: 'web', unitsPerEm: font.outline(0).unitsPerEm }],
    },
  };
}

test('of a changed order, only what really moved is named', () => {
  const same = () => 1;
  expect(movedKeys([1, 2, 3, 4], [4, 1, 2, 3], same)).toEqual(new Set([4]));
  expect(movedKeys([1, 2, 3], [2, 3, 1], same)).toEqual(new Set([1]));
  expect(movedKeys([1, 2], [2, 1], (key) => key)).toEqual(new Set([1]));
  expect(movedKeys([1, 2], [2, 1], (key) => -key + 3)).toEqual(new Set([2]));
  expect(movedKeys([1, 2, 3], [1, 2, 3], same)).toEqual(new Set());
});

const NAMES: Record<string, string> = {
  ...{ hi: 'devanagari', bn: 'bengali', pa: 'gurmukhi', gu: 'gujarati', or: 'odia' },
  ...{ ta: 'tamil', te: 'telugu', kn: 'kannada', ml: 'malayalam', ur: 'arabic' },
};
describe.each(Object.entries(NAMES))('every syllable of the list for %s', (code, name) => {
  const syllables = file(`packages/script/test/syllables/${name}.txt`)
    .toString()
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .flatMap((line) => line.split(' ; ')[0]!.split('÷'))
    .map((part) => part.replaceAll('<ZWJ>', '\u200d').replaceAll('<ZWNJ>', '\u200c').trim())
    .filter(Boolean);
  const built = [...new Set(syllables)].map((text) => build(code, text));

  test('stays inside the drawing, and its tiles do not overlap', () => {
    for (const { syllable, shapes } of built) {
      const { shapes: drawn, box } = arrange(syllable, shapes);
      syllable.steps.forEach((step, index) => {
        const areas = drawn
          .filter(({ places }) => places[index]!.visible)
          .map(({ ink, places }) => {
            const { x, y } = places[index]!;
            return {
              left: x + ink.left,
              right: x + ink.right,
              top: y + ink.top,
              y: y + ink.bottom,
            };
          })
          .sort((a, b) => a.left - b.left);
        expect(areas).toHaveLength(step.glyphs.length);
        for (const { left, right, top, y } of areas) {
          expect(left, syllable.text).toBeGreaterThanOrEqual(box.x);
          expect(right, syllable.text).toBeLessThanOrEqual(box.x + box.width);
          expect(top, syllable.text).toBeGreaterThanOrEqual(box.y);
          expect(y, syllable.text).toBeLessThanOrEqual(box.y + box.height);
        }
        if (step.kind === 'place') return;
        for (const [i, area] of areas.slice(1).entries()) {
          expect(area.left, syllable.text).toBeGreaterThan(areas[i]!.right);
        }
      });
      for (const { places } of drawn) {
        expect(places.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
      }
    }
  });

  test('has a title and a complete sentence for every step', () => {
    for (const { syllable } of built) {
      syllable.steps.forEach((step, index) => {
        const { title, text, rules } = describeStep(t, syllable, index);
        expect(title, syllable.text).toMatch(/^[A-Z]/);
        expect(text, syllable.text).toMatch(/^\S.*\.$/s);
        expect(`${title}${text}`, syllable.text).not.toMatch(/[{}]|undefined/);
        expect(rules).toEqual(step.rules ?? []);
        if (step.kind === 'reorder') expect(changedKeys(syllable, index).size).toBeGreaterThan(0);
      });
    }
  });
});

const sentences = (code: string, text: string) => {
  const { syllable } = build(code, text);
  return syllable.steps.map((_, index) =>
    describeStep(t, syllable, index)
      .text.replace(/[\u2068\u2069]/g, '')
      .replaceAll('\u2009', ''),
  );
};
test('says what moves, what joins and what splits', () => {
  expect(sentences('hi', 'क्षि')).toEqual([
    'The text has 4 characters here, in the order in which people say them.',
    expect.stringContaining('belong together'),
    '◌ि moves to the front. It is written in another place than it is said.',
    'क, ◌्, and ष become one shape. These letters always have this shape together.',
    '◌ि gets another shape. The shape is made to fit the letter beside it.',
    'Every shape gets its place. This is what readers see.',
  ]);
  expect(sentences('hi', 'र्क')[3]).toBe(
    'र+◌् moves to the end. It is written in another place than it is said.',
  );
  expect(sentences('ta', 'கொ')[1]).toBe(
    'The vowel sign ◌ொ has 2 parts that stand in different places, so it is taken apart.',
  );
  expect(sentences('ml', 'ക്ര')[3]).toBe(
    '◌്+ര moves to the front. It is written in another place than it is said.',
  );
  expect(sentences('hi', 'ि')).toEqual([
    'The text has one character here.',
    expect.stringContaining('dotted circle takes the place of the letter'),
    '◌ि moves to the front. It is written in another place than it is said.',
    'Every shape gets its place. This is what readers see.',
  ]);
});
