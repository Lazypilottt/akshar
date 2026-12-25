import * as hb from 'harfbuzzjs';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { LANGUAGES } from '../src/index';
import { Font, isInvisible, type Step } from '../src/shape';

const file = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url));
const noto = (name: string) => file(`data/cache/fonts/${name.replaceAll(' ', '')}-Regular.ttf`);
const nameOf: Record<string, string> = {
  ...{ Deva: 'devanagari', Beng: 'bengali', Guru: 'gurmukhi', Gujr: 'gujarati', Orya: 'odia' },
  ...{ Taml: 'tamil', Telu: 'telugu', Knda: 'kannada', Mlym: 'malayalam', Arab: 'arabic' },
};
const scripts = LANGUAGES.filter(
  ({ script }, index) => LANGUAGES.findIndex((other) => other.script === script) === index,
);

/** The syllables that fluent readers will check, see segment.test.ts. */
const syllablesOf = (script: string) => [
  ...new Set(
    file(`packages/script/test/syllables/${nameOf[script]!}.txt`)
      .toString()
      .split('\n')
      .filter((line) => line && !line.startsWith('#'))
      .flatMap((line) => line.split(' ; ')[0]!.split('÷'))
      .map((part) => part.replaceAll('<ZWJ>', '\u200d').replaceAll('<ZWNJ>', '\u200c').trim())
      .filter(Boolean),
  ),
];

describe.each(scripts.map(({ script, code, font }) => [script, code, font]))(
  'the steps for %s',
  (script, language, name) => {
    const data = noto(name);
    const font = new Font(data);
    const plain = new hb.Font(new hb.Face(new hb.Blob(data)));
    const cases = syllablesOf(script).map((text) => ({
      text,
      steps: font.trace(text, { script, language }),
    }));
    const isDrawn = (id: number) => id === 0 || font.ink(id) !== undefined;

    test('end with what HarfBuzz draws', () => {
      expect(cases.length).toBeGreaterThan(10);
      for (const { text, steps } of cases) {
        const drawn = font.shape(text, { script, language }).filter(({ id }) => isDrawn(id));
        const { kind, glyphs } = steps.at(-1)!;
        expect(kind).toBe('place');
        expect(
          glyphs.map(({ id, x, y }) => ({ id, x, y })),
          text,
        ).toEqual(drawn.map(({ id, x, y }) => ({ id, x, y })));
      }
    });

    test('only show what HarfBuzz had at that time', () => {
      for (const { text, steps } of cases) {
        const buffer = new hb.Buffer();
        buffer.addText(text);
        buffer.setScript(script);
        buffer.setLanguage(language);
        buffer.setDirection(script === 'Arab' ? hb.Direction.RTL : hb.Direction.LTR);
        const states = hb
          .shapeWithTrace(plain, buffer, [], 0, hb.TracePhase.DONT_STOP)
          .map(({ t }) => (t as { g?: number }[]).flatMap(({ g }) => g ?? []));
        const isShown = (id: number) =>
          isDrawn(id) || [...text].some((char) => plain.glyph(char.codePointAt(0)!) === id);
        let from = 0;
        for (const { kind, glyphs } of steps.slice(0, -1)) {
          if (!/reorder|substitute|circle/.test(kind) || glyphs.some(({ id }) => id < 0)) continue;
          const ids = glyphs.map(({ id }) => id).join();
          const at = states.findIndex(
            (state, index) =>
              index >= from &&
              (state.filter(isDrawn).join() === ids || state.filter(isShown).join() === ids),
          );
          expect(at, `${text}: ${kind} ${ids}`).toBeGreaterThanOrEqual(from);
          from = at;
        }
      }
    });

    test('say where every shape comes from', () => {
      for (const { text, steps } of cases) {
        const characters = [...text];
        steps.forEach(({ glyphs }, index) => {
          const keys = glyphs.map(({ key }) => key);
          expect(new Set(keys).size, text).toBe(keys.length);
          const before = new Set(steps[index - 1]?.glyphs.map(({ key }) => key));
          for (const { key, from, of } of glyphs) {
            for (const parent of from) expect(before.has(parent), text).toBe(true);
            if (index > 0 && of.length > 0 && from.length === 0) {
              expect(before.has(key), text).toBe(true);
            }
          }
          const shown = new Set(glyphs.flatMap(({ of }) => of));
          characters.forEach((char, at) => {
            if (!isInvisible(char.codePointAt(0)!)) expect(shown.has(at), text).toBe(true);
          });
        });
      }
    });
  },
);

/** The steps in short: the kind, the rules, and the characters behind each shape. */
const short = (text: string, steps: Step[]) =>
  steps.map(({ kind, rules, glyphs }) => {
    const parts = glyphs.map(({ of }) => of.map((index) => [...text][index]).join('+') || '◌');
    return `${kind}${rules ? ` ${rules.join('+')}` : ''}: ${parts.join(' ')}`;
  });

/** Checked by hand against the descriptions of the scripts in the OpenType specification. */
test.each([
  [
    'hi',
    'क्षि',
    'The short i goes to the front, and क, ् and ष have one shape',
    ['reorder: ि क ् ष', 'substitute akhn: ि क+्+ष', 'substitute pres: ि क+्+ष'],
  ],
  [
    'hi',
    'र्क',
    'An r before another consonant becomes the hook above, and stands last',
    ['substitute rphf: र+् क', 'reorder: क र+्'],
  ],
  ['bn', 'কো', 'The o has a part on each side', ['split: ক ো ো', 'reorder: ো ক ো']],
  ['pa', 'ਕ੍ਰ', 'An r after a consonant goes below it', ['substitute blwf: ਕ ੍+ਰ']],
  ['gu', 'ક્ષ', 'These two have one shape', ['substitute akhn: ક+્+ષ']],
  ['or', 'କ୍ଷ', 'These two have one shape', ['substitute akhn: କ+୍+ଷ']],
  ['ta', 'கொ', 'The o has a part on each side', ['split: க ொ ொ', 'reorder: ொ க ொ']],
  ['te', 'క్ష', 'These two have one shape', ['substitute akhn: క+్+ష']],
  ['kn', 'ರ್ಕ', 'An r stands after the letter', ['substitute rphf: ರ+್ ಕ', 'reorder: ಕ ರ+್']],
  ['ml', 'ക്ര', 'An r goes to the front', ['substitute pref: ക ്+ര', 'reorder: ്+ര ക']],
  ['ur', 'با', 'Each letter takes the form for its place', ['substitute ccmp+fina+init: ب ب ا']],
])('%s %s: %s', (code, text, _, expected) => {
  const { script, font } = LANGUAGES.find((language) => language.code === code)!;
  const steps = short(text, new Font(noto(font)).trace(text, { script, language: code }));
  const characters = [...text].join(' ');
  expect(steps.slice(0, -1).filter((step) => !/^(characters|syllable)/.test(step))).toEqual(
    expect.arrayContaining(expected),
  );
  expect(steps[0]).toBe(`characters: ${characters}`);
});

test('a mark without a letter gets a dotted circle', () => {
  const steps = new Font(noto('Noto Sans Devanagari')).trace('ि', {
    script: 'Deva',
    language: 'hi',
  });
  expect(short('ि', steps)).toEqual(['characters: ि', 'circle: ◌ ि', 'reorder: ि ◌', 'place: ि ◌']);
});

test('characters that the font does not have stay boxes', () => {
  const steps = new Font(noto('Noto Sans Tamil')).trace('क्ष', { script: 'Deva', language: 'hi' });
  expect(steps.map(({ kind }) => kind)).toEqual(['characters', 'syllable', 'place']);
  expect(steps.at(-1)!.glyphs.map(({ id }) => id)).toEqual([0, 0, 0]);
});
