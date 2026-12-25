import { en as englishFindings, renderMessage } from '@akshar/checkers/messages';
import { describe, expect, it, test } from 'vitest';
import { createTranslate } from '../src/i18n';
import { en, type Message } from '../src/i18n/en';
import hi from '../src/i18n/hi';
import ta from '../src/i18n/ta';
import { dateOf, dayOf, languageName } from '../src/report/names';

it('fills in parameters, formats numbers and picks plurals', () => {
  const catalog = {
    ...en,
    close: 'Close {name}',
    'nav.wall': { one: '{n} finding', other: '{n} findings' },
  };
  const t = createTranslate('en', { catalog, findings: englishFindings });
  expect(t('close', { name: 'the sheet' })).toBe('Close the sheet');
  expect(t('nav.wall', { n: 1 })).toBe('1 finding');
  expect(t('nav.wall', { n: 1234 })).toBe('1,234 findings');
  expect(t.rich('close', { name: 1234 })).toEqual(['Close ', '1,234', '']);
});

/** Everything that a catalogue says, with a name for each text. */
function textsOf({ catalog, findings }: Pick<typeof hi, 'catalog' | 'findings'>) {
  const parts = Object.entries(findings).filter(([, part]) => typeof part !== 'function');
  const messages: [string, Message | Record<string, string>][] = [
    ...Object.entries(catalog),
    ...parts.flatMap(([part, texts]) =>
      Object.entries(texts as Record<string, Message>).map(([id, message]): [string, Message] => [
        `${part} ${id}`,
        message,
      ]),
    ),
  ];
  return new Map(
    messages.flatMap(([id, message]): [string, string][] =>
      typeof message === 'string'
        ? [[id, message]]
        : Object.entries(message).map(([form, text]) => [`${id} ${form}`, text]),
    ),
  );
}
const paramsOf = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([name]) => name).sort();
/** Parts that are left out when a value is unknown, by the values that they need. */
const optionalOf = (text: string) =>
  [...text.matchAll(/\[([^\]]*)\]/g)].map(([, part]) => paramsOf(part!).join()).sort();

const english = textsOf({ catalog: en, findings: englishFindings });
/** Names, code and units, which have no translation. */
const LATIN =
  /\b(Akshar|akshar (run|report)|Android|Chrome|Chromium|CSS|Enter|Firefox|GPOS|GSUB|i18next|Intl\.NumberFormat|NFKC|Noto Sans|Noto Serif|OpenType|PDF|allowWords|@?font-face|min-height|min-width|px|select|text-overflow: ellipsis|word-break: break-all|1\.x)\b/g;

/** Texts in which nothing is left to translate. */
const NAMES_ONLY = new Set(['fonts.noto', 'inspect.title']);

describe.each([
  ['Hindi', hi, /\p{Script=Devanagari}/u],
  ['Tamil', ta, /\p{Script=Tamil}/u],
])('%s', (_, texts, script) => {
  const translated = textsOf(texts);

  test('has every text, with the same values in it', () => {
    expect([...translated.keys()]).toEqual([...english.keys()]);
    for (const [id, text] of translated) {
      // Tamil and Hindi may leave out the number where English counts one thing.
      expect(paramsOf(text), id).toEqual(paramsOf(english.get(id)!));
      expect(optionalOf(text), id).toEqual(optionalOf(english.get(id)!));
    }
  });

  test('is in its own script, without words that were forgotten', () => {
    for (const [id, text] of translated) {
      const rest = text.replace(/\{\w+\}/g, '').replace(LATIN, '');
      expect(rest, id).not.toMatch(/\p{Script=Latin}/u);
      if (!NAMES_ONLY.has(id)) expect(rest, id).toMatch(script);
      expect(text, id).toBe(text.normalize('NFC'));
    }
  });
});

test('Tamil names of languages change before a noun', () => {
  const message = {
    id: 'untranslated.source',
    params: { role: 'button', text: 'Pay', language: 'kn' },
  };
  const { cause, fix } = renderMessage(message, { catalog: ta.findings, locale: 'ta' });
  expect(cause).toBe('ஆங்கிலத் திரையில் உள்ள அதே உரை கன்னட மொழித் திரையிலும் உள்ளது.');
  expect(fix).toMatch(/^கன்னட மொழிபெயர்ப்பைச் சேருங்கள்/);
  expect(languageName(createTranslate('ta', ta), 'kn')).toBe('கன்னடம்');
});

test('dates are written the way of the language', () => {
  const time = new Date(2026, 11, 24, 14, 30).toISOString();
  expect(dateOf(createTranslate('en'), time)).toBe('24 December 2026 at 14:30');
  expect(dateOf(createTranslate('hi', hi), time)).toBe('24 दिसंबर 2026 को 14:30 बजे');
  expect(dayOf(createTranslate('ta', ta), '2027-01-05')).toBe('5 ஜனவரி, 2027');
});
