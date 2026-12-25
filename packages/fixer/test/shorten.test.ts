import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { expect, test } from 'vitest';
import {
  FONT_PROFILES,
  NoAnswer,
  notoFonts,
  type BackTask,
  type CompareTask,
  type Provider,
  type ShortenTask,
} from '@akshar/capture';
import { fixes as schema, SCHEMA_VERSION, type Fixes, type Meaning } from '@akshar/capture/schema';
import { group } from '@akshar/checkers';
import { fixtures } from '../../checkers/test/fixture';
import { questionsFor, suggestCss, suggestTranslations } from '../src';

const check = fixtures();

const EN = { go: 'Sign out', hello: 'Order of {name}', cut: 'Save', copy: 'Save' };
const HI = {
  go: 'साइन आउट करें',
  hello: '{name} का नया ऑर्डर',
  cut: 'बदलाव सहेज कर रखें',
  copy: 'बदलाव सहेज कर रखें',
};
/** What the screen shows in the placeholder. It must never be sent. */
const PERSON = 'आदित्य';
const CSS = 'width:90px;white-space:nowrap;overflow:hidden';
const button = (key: string | undefined, text: string, width = 90) =>
  `<button ${key ? `data-key="${key}"` : ''} style="font:20px 'Noto Sans';line-height:2;padding:0;border:0;display:block;${CSS};width:${width}px">${text}</button>`;

/** A checked run of one screen in the way that "akshar run" leaves it. */
async function makeRun(html: string, english: string) {
  const folder = await mkdtemp(join(tmpdir(), 'akshar-fix-'));
  const { problems, capture, screen } = await check.inspect('hi', html, english);
  for (const part of ['captures', 'messages', 'fonts']) await mkdir(join(folder, part));
  const noto = await notoFonts(FONT_PROFILES.noto);
  const systemFonts: Record<string, string> = {};
  for (const { postScriptName } of capture.texts.flatMap((text) => text.fonts)) {
    const file = `fonts/${postScriptName}.ttf`;
    systemFonts[postScriptName] = file;
    await cp(join(noto, basename(file)), join(folder, file));
  }
  const write = (file: string, value: unknown) =>
    writeFile(join(folder, file), JSON.stringify(value));
  const run = {
    ...{ schemaVersion: SCHEMA_VERSION, name: 'Shop', mode: 'translations', allowWords: [] },
    ...{ configHash: 'x', startedAt: new Date().toISOString(), baseURL: 'http://localhost' },
    ...{ sourceLanguage: 'en', languages: ['hi'], systemFonts, fontProfiles: ['noto'] },
    viewports: [{ name: 'phone', width: 360, height: 640, scale: 1 }],
    engines: [{ name: 'chromium', version: '1' }],
    messages: { en: 'messages/en.json', hi: 'messages/hi.json' },
    routes: [{ id: 'home', name: 'Home', path: '/', state: 'menu open' }],
    screens: [{ ...screen, capture: 'captures/hi.json' }],
  };
  await write('run.json', run);
  await write('captures/hi.json', capture);
  await write('messages/en.json', EN);
  await write('messages/hi.json', HI);
  const source = undefined;
  const findings = group(
    run as unknown as Parameters<typeof group>[0],
    problems.map((problem) => ({ screen, problem, source })),
  );
  await write('findings.json', { schemaVersion: SCHEMA_VERSION, findings, inCode: [] });
  return { folder, findings };
}

/** Answers from lists, and keeps every question. */
function fake(rounds: string[][], meanings: Record<string, Meaning> = {}) {
  const asked: (ShortenTask | BackTask | CompareTask)[] = [];
  const provider: Provider = {
    name: 'Fake',
    shorten: (task) => {
      asked.push(task);
      return Promise.resolve(rounds.shift() ?? []);
    },
    translateBack: (task) => {
      asked.push(task);
      return Promise.resolve(task.texts.map((text) => `back of ${text}`));
    },
    compare: (task) => {
      asked.push(task);
      return Promise.resolve(
        task.texts.map((text) => meanings[text.replace('back of ', '')] ?? 'same'),
      );
    },
  };
  return { provider, asked };
}
const savedIn = async (folder: string) =>
  schema.parse(JSON.parse(await readFile(join(folder, 'fixes.json'), 'utf8'))) as Fixes;

test('keeps only what fits, is sound and says the same', async () => {
  const { folder, findings } = await makeRun(button('go', HI.go), button('go', EN.go));
  expect(findings.map(({ message }) => message.id)).toEqual(['overflow.cut']);
  const { css } = await suggestCss(folder);
  expect(css).toHaveLength(1);

  const { provider, asked } = fake(
    [
      // Too wide; the same again; not Hindi; a sign without its letter; empty.
      ['अभी साइन आउट करें', HI.go, 'Exit', 'ि बाहर', ''],
      ['लॉग आउट', 'बाहर', 'जाएँ'],
    ],
    { बाहर: 'different', 'लॉग आउट': 'close' },
  );
  const result = await suggestTranslations(folder, { provider });
  expect(await savedIn(folder)).toEqual(result);
  // The rules for the style sheet are still there.
  expect(result.css).toEqual(css);
  expect(result.provider).toEqual({ name: 'Fake' });
  const [fix, ...more] = result.translations;
  expect(more).toEqual([]);
  expect(fix).toMatchObject({
    ...{ language: 'hi', key: 'go', source: 'Sign out', current: HI.go },
    findings: [findings[0]!.id],
    dropped: { wide: 1, broken: 4, meaning: 1 },
  });
  expect(fix!.candidates.map(({ text, meaning }) => [text, meaning])).toEqual([
    ['जाएँ', 'same'],
    ['लॉग आउट', 'close'],
  ]);
  for (const { size } of fix!.candidates) expect(size.need).toBeLessThanOrEqual(size.room);

  // The second question says what was too long; whoever translates back does not see the original.
  const [first, second, back] = asked as [ShortenTask, ShortenTask, BackTask];
  expect(first).toMatchObject({ screen: 'Home, menu open', role: 'button', tooLong: [] });
  expect(first.length.most).toBeLessThan(first.length.now);
  expect(second.tooLong).toEqual(['अभी साइन आउट करें']);
  expect(JSON.stringify(back)).not.toContain('Sign out');
  expect(back.texts).toEqual(['लॉग आउट', 'बाहर', 'जाएँ']);
});

test('what fits by measure fits in the browser', async () => {
  const { folder } = await makeRun(button('go', HI.go), button('go', EN.go));
  const words = ['लॉग आउट', 'साइन आउट', 'बाहर जाएँ', 'निकलें', 'बाहर निकलें', 'ऐप से निकलें'];
  const { translations } = await suggestTranslations(folder, fake([words]));
  const fitting = translations[0]!.candidates.map(({ text }) => text);
  for (const word of words) {
    const problems = await check('hi', button('go', word), button('go', EN.go));
    expect(problems.length === 0, word).toBe(fitting.includes(word));
  }
});

test('sends the message, and never what the screen shows in it', async () => {
  const html = button('hello', HI.hello.replace('{name}', PERSON), 120);
  const { folder } = await makeRun(html, button('hello', 'Order of Aditya', 120));
  const { provider, asked } = fake([['{name}: ऑर्डर', '{नाम}: ऑर्डर', 'ऑर्डर']]);
  const { translations } = await suggestTranslations(folder, {
    provider,
    glossary: { hi: { Order: 'ऑर्डर', Cart: 'कार्ट' }, ta: { Order: 'ஆர்டர்' } },
    tone: 'friendly',
  });
  expect(translations[0]!.candidates.map(({ text }) => text)).toEqual(['{name}: ऑर्डर']);
  expect(translations[0]!.dropped.broken).toBe(2);
  expect(asked[0]).toMatchObject({
    ...{ source: EN.hello, current: HI.hello, tone: 'friendly' },
    glossary: { Order: 'ऑर्डर' },
  });
  expect(JSON.stringify(asked)).not.toContain(PERSON);
  const shown = await questionsFor(folder, { provider, tone: 'friendly' });
  expect(shown).toHaveLength(1);
});

test('says which texts it leaves out', async () => {
  // Without a key, the words themselves have to lead to one message.
  const html =
    button(undefined, HI.go) + button(undefined, HI.cut) + button('hello', 'कोई दूसरा पाठ यहाँ', 90);
  const english = button(undefined, EN.go) + button(undefined, EN.cut) + button('hello', 'Other');
  const { folder, findings } = await makeRun(html, english);
  expect(findings).toHaveLength(3);
  const notes: string[] = [];
  const { translations } = await suggestTranslations(folder, fake([['लॉग आउट']]), {
    onNote: (note) => notes.push(note),
  });
  expect(translations.map(({ key }) => key)).toEqual(['go']);
  expect(notes).toHaveLength(2);
  expect(notes.join('\n')).toContain('not the only one with these words');
  expect(notes.join('\n')).toContain('The screen shows something other than hello');
});

test('keeps what is done when the provider fails', async () => {
  const html = button('go', HI.go) + button('hello', HI.hello.replace('{name}', PERSON));
  const english = button('go', EN.go) + button('hello', 'Order');
  const { folder } = await makeRun(html, english);
  const { provider } = fake([]);
  const notes: string[] = [];
  const answers = (error: Error): Provider => ({
    ...provider,
    shorten: ({ source }) =>
      source === EN.go ? Promise.resolve(['लॉग आउट']) : Promise.reject(error),
  });
  const result = await suggestTranslations(
    folder,
    { provider: answers(new NoAnswer('Declined.')) },
    {
      onNote: (note) => notes.push(note),
    },
  );
  expect(result.translations.map(({ key }) => key)).toEqual(['go']);
  expect(notes).toEqual(['Nothing for hi hello: Declined.']);

  const failing = suggestTranslations(folder, { provider: answers(new Error('No network.')) });
  await expect(failing).rejects.toThrow('No network.');
  const saved = await savedIn(folder);
  expect(saved.translations.map(({ key }) => key)).toEqual(['go']);
  expect(saved.css.length).toBeGreaterThan(0);
});
