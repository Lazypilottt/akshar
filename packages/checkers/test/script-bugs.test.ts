import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { fingerprint, Wording } from '../src';
import { brief, fixtures } from './fixture';

const check = fixtures();
const SCREEN = { route: 'home', language: 'hi' } as Parameters<typeof fingerprint>[1];
const ids = async (...args: Parameters<typeof check>) =>
  brief(await check(...args)).map(([id, , text]) => [id, text]);

test('a mark without a letter shows a dotted circle', async () => {
  const [first, ...rest] = await check('hi', '<p>गंभीर संग्रह के िलए</p>');
  expect(rest).toEqual([]);
  expect(first!.message).toMatchObject({
    id: 'shaping.loose-mark',
    params: { sign: 'ि', code: 'U+093F' },
  });
  expect(await ids('kn', '<p>ನಿಮ್ಮ ಕ ಾರ್ಟ್</p>')).toEqual([['shaping.loose-mark', 'ನಿಮ್ಮ ಕ ಾರ್ಟ್']]);
  expect(await ids('ta', '<p>ஆர்டர்கள ்</p>')).toEqual([['shaping.loose-mark', 'ஆர்டர்கள ்']]);
  // A vowel sign after the anusvara.
  const [late] = await check('hi', '<p>कंिमत</p>');
  expect(late!.message.params).toMatchObject({ sign: 'ि' });
  // A page about writing shows the circle on purpose.
  expect(await ids('hi', '<p>◌ि और ◌ी</p>')).toEqual([]);
});

test('a vowel typed as two characters shows a dotted circle', async () => {
  const [vowel] = await check('hi', '<p>अोस और ओस</p>');
  expect(vowel!.message).toMatchObject({ id: 'shaping.vowel', params: { right: 'ओ' } });
});

test('Urdu in fixed letter shapes does not join', async () => {
  const [problem] = await check('ur', '<p style="line-height:3">ﺁﭖ ﮎﮮ ﺁﺭﮈﺭ</p>');
  expect(problem!.message).toMatchObject({
    id: 'shaping.letter-forms',
    params: { right: 'آپ کے آرڈر' },
  });
  expect(await ids('ur', '<p style="line-height:3">نبی ﷺ نے ﴿فرمایا﴾</p>')).toEqual([]);
});

test('a browser that breaks lines everywhere breaks syllables', async () => {
  const css = 'width:60px;word-break:break-all';
  // Letters that Chromium takes for two, but which are written as one.
  const problems = await check('ur', `<p style="${css};line-height:3">خریداری کی فہرست</p>`);
  expect(problems.map(({ message }) => message.id)).toContain('broken-syllable.break-all');
  expect(await ids('hi', `<p style="${css}">खरीदारी की सूची</p>`)).toEqual([]);
  expect(await ids('ur', '<p style="width:60px;line-height:3">خریداری کی فہرست</p>')).toEqual([]);
});

test('a line break in the text is a bug only inside a word', async () => {
  const wrap = (text: string) => `<p style="white-space:pre-line">${text}</p>`;
  const wording = new Wording({ a: 'ऑफ़र और नए उत्पाद', b: 'आप کے آرڈر', c: 'خریداری' });
  const found = async (language: string, text: string, known?: Wording) =>
    (await check(language, wrap(text), undefined, [], known)).map(({ message }) => [
      message.id,
      message.params['syllable'],
    ]);
  // A virama at the end of the line, or a vowel sign at the start of the next, says it all.
  expect(await found('hi', 'ऑफ़र और नए उत्\nपाद')).toEqual([['broken-syllable.code', 'त्पा']]);
  expect(await found('ta', 'கமலம் ந\nிறம்')).toContainEqual(['broken-syllable.code', 'நி']);
  // Tamil words can end in a virama, and Urdu words in a letter that joins the next.
  expect(await found('ta', 'கமலம்\nநிறம்')).toEqual([]);
  expect(await found('ur', 'خر\nیداری')).toEqual([]);
  expect(await found('ur', 'خری\nداری', wording)).toEqual([['broken-syllable.code', 'ید']]);
  expect(await found('hi', 'ऑफ़र और\nनए उत्पाद', wording)).toEqual([]);
  expect(await found('hi', 'ऑफ़र और नए उ\nत्पाद', wording)).toEqual([]);
});

test('a text that the app shortened is compared with its message', async () => {
  const wording = new Wording({
    long: 'कमल ब्रोच, पीतल का',
    wait: 'खोज रहे हैं…',
    name: '{name} ब्रोच',
  });
  const cut = async (language: string, text: string, known?: Wording, key = 'long') =>
    (await check(language, `<p data-key="${key}">${text}</p>`, undefined, [], known)).map(
      ({ message: { id, params } }) => [id, params['syllable'], params['shown']],
    );
  expect(await cut('hi', 'कमल ब्र…', wording)).toEqual([['cut-syllable.code', 'ब्रो', 'ब्र']]);
  expect(await cut('hi', 'कमल ब्र...', wording, 'other')).toHaveLength(1);
  expect(await cut('hi', 'कमल ब्र', wording)).toHaveLength(1);
  expect(await cut('hi', 'कमल ब्र', wording, 'other')).toEqual([]);
  expect(await cut('hi', 'कमल ब्रो…', wording)).toEqual([]);
  expect(await cut('hi', 'खोज रहे हैं…', wording)).toEqual([]);
  // Without the message, only a virama proves the cut, and not in every script.
  expect(await cut('hi', 'कमल ब्…')).toEqual([['cut-syllable.code', undefined, 'ब्']]);
  expect(await cut('hi', 'कमल ब्र…')).toEqual([]);
  expect(await cut('kn', 'ಅಪ್‌ಲೋಡ್…')).toEqual([]);
});

test('messages are matched around their placeholders', () => {
  const wording = new Wording(
    {
      a: 'कमल',
      b: 'कमला रोड',
      address: '{house} स्टेशन रोड, रायपूर',
      many: '{count, plural, one {# कीट} other {# कीटों}} की सूची',
      rich: 'सब <b>कीटों की सूची</b> देखें',
      only: '{name}',
      dots: '{name} खोज रहे हैं…',
    },
    ['कमलिनी', 'कमली…'],
  );
  expect(wording.beginningWith('कमल', undefined, true)).toEqual(['कमल', 'कमला रोड', 'कमलिनी']);
  expect(wording.beginningWith('कमल', 'b', true)).toEqual(['कमला रोड']);
  expect(wording.beginningWith('१२ स्टेशन रोड, रायप', undefined, true)).toEqual([
    '१२ स्टेशन रोड, रायपूर',
  ]);
  expect(wording.beginningWith('कीटों की सू', undefined, true)).toEqual(['कीटों की सूची']);
  // The value of a placeholder is not in the message.
  expect(wording.beginningWith('बाज़ार', 'only', false)).toEqual([]);
  expect(wording.hasDots('हम खोज रहे हैं…')).toBe(true);
  // This fits {name}, but the dots are not in the message.
  expect(wording.hasDots('कोई भी पाठ…')).toBe(false);
  expect(wording.isBreakInWord('12 स्टेश', 'न रोड, रायपूर', 'address')).toBe(true);
  expect(wording.isBreakInWord('12 स्टेशन', 'रोड, रायपूर', 'address')).toBe(false);
  expect(wording.isBreakInWord('1', '2 स्टेशन रोड, रायपूर', 'address')).toBeUndefined();
});

/** One of the broken fonts of the demo shop. */
function brokenFont(name: string, family: string, more = '') {
  const file = new URL(`../../../apps/bugbazaar/src/plants/fonts/${name}.woff2`, import.meta.url);
  const data = readFileSync(file).toString('base64');
  return `<style>@font-face { font-family: ${family}; src: url(data:font/woff2;base64,${data}); ${more} }
    p { font-family: ${family}, serif; line-height: 2 }</style>`;
}

test('a web font without the letters, or with only some of them, is reported once', async () => {
  const latin = brokenFont('BazaarDisplay-NotoSans-Bold', 'Display');
  const twice = await check('hi', `${latin}<p>नया</p><p>पुराना</p>`);
  expect(brief(twice)).toEqual([
    ['missing-glyphs.fallback', 'minor', 'नया'],
    ['missing-glyphs.fallback', 'minor', 'पुराना'],
  ]);
  // Two texts, but one mistake in the style sheet.
  expect(new Set(twice.map((problem) => fingerprint(problem, SCREEN))).size).toBe(1);

  const some = brokenFont('BazaarSubset-NotoSansTamil-Regular', 'Subset');
  const [mixed] = await check('ta', `${some}<p>அமைப்புகள்</p>`);
  expect(mixed!.message).toMatchObject({
    id: 'missing-glyphs.mixed',
    params: { family: 'Subset', found: 'ப', script: 'Taml' },
  });
  // Naming a font of the system is a choice, and other languages do not need the letters.
  const named = `${latin}<p style="font-family: Display, 'Noto Sans Devanagari'">नया</p>`;
  expect(await ids('hi', named)).toEqual([]);
  expect(await ids('hi', `${latin}<p style="font-family: serif, Display">नया</p>`)).toEqual([]);
});

test('a web font that lost its rules does not join letters', async () => {
  const plain = brokenFont('BazaarPlain-NotoSansTelugu-Regular', 'Plain');
  expect(brief(await check('te', `${plain}<p>పెద్ద సేకరణ</p>`))).toEqual([
    ['shaping.font-rules', 'critical', 'పెద్ద సేకరణ'],
  ]);
});

test('a font file that did not arrive is reported', async () => {
  const lost = `<style>@font-face { font-family: Lost; src: url(http://127.0.0.1:9/lost.woff2) }
    p { font-family: Lost, sans-serif }</style><p>नया</p>`;
  expect(await ids('hi', lost)).toEqual([['missing-glyphs.not-loaded', 'नया']]);
});

test('characters that no font has are boxes', async () => {
  expect(await ids('hi', '<p style="font-family:Unknown">कीट</p>')).toEqual([]);
  expect(await ids('hi', '<p>कीट \u{1F98B} → ✓ ★ ↵</p>')).toEqual([]);
  // An icon whose font is gone.
  const [symbol] = await check('hi', '<p>कीट \uE001</p>');
  expect(symbol!.message.id).toBe('missing-glyphs.symbol');
  const [egypt] = await check('ta', '<p>பூச்சி ᚠ</p>');
  expect(egypt!.message.params['found']).toBe('ᚠ');
});

test('the dots of the browser can stand in a syllable too', async () => {
  const box = (text: string, width: number) =>
    `<p style="width:${width}px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;line-height:3">${text}</p>`;
  const cut = async (language: string, text: string, width: number) =>
    (await check(language, box(text, width))).flatMap(({ message: { id, params } }) =>
      id === 'cut-syllable.browser' ? [[params['syllable'], params['shown']]] : [],
    );
  expect(await cut('ur', 'کیڑوں نے بنایا', 90)).toEqual([['نے', 'ن']]);
  expect(await cut('ur', 'کیڑوں نے بنایا', 70)).toEqual([]);
});
