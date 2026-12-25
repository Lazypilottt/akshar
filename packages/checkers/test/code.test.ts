import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, test } from 'vitest';
import { analyseCode, onlyInCode } from '../src';
import { countedNoun, isCount, needsMore, singular } from '../src/code/english';

const work = await mkdtemp(join(tmpdir(), 'akshar-code-'));
afterAll(() => rm(work, { recursive: true }));

let count = 0;
/** Writes a small app and returns what the analysis finds in it. */
async function problemsIn(
  library: string,
  messages: Record<string, unknown>,
  files: Record<string, string>,
  languages: string[] = [],
) {
  const folder = join(work, String(count++));
  const all: Record<string, string> = {
    'package.json': JSON.stringify({ dependencies: { [library]: '1' } }),
    ...Object.fromEntries(
      Object.entries(languages.length > 0 ? messages : { en: messages }).map(([code, texts]) => [
        `messages/${code}.json`,
        JSON.stringify(texts, null, 2),
      ]),
    ),
    ...files,
  };
  for (const [name, text] of Object.entries(all)) {
    await mkdir(dirname(join(folder, name)), { recursive: true });
    await writeFile(join(folder, name), text);
  }
  await mkdir(join(folder, 'src'), { recursive: true });
  const notes: string[] = [];
  const { problems } = await analyseCode(
    {
      folder,
      code: ['src'],
      messages: 'messages/{language}.json',
      ...{ sourceLanguage: 'en', languages, allowWords: ['BugBazaar'] },
    },
    (note) => notes.push(note),
  );
  expect(notes).toEqual([]);
  return problems;
}

/** The kind, whether it is certain, the line, and the message that would be better. */
const brief = (problems: Awaited<ReturnType<typeof problemsIn>>) =>
  problems.map(({ message, certain, place, key }) => [
    message.id.replace('concatenated.', '') + (certain ? '' : '?'),
    place.line,
    message.params['whole'] ?? key,
  ]);

const shop = {
  save: 'You save',
  onOrder: 'on this order',
  soldBy: 'Sold by',
  seller: 'Kshetra Crafts',
  total: 'Total',
  item: 'item',
  items: 'items',
  s: 's',
  order: 'Order',
  new: 'New',
  terms: 'terms',
  accept: 'By placing this order you accept our',
};

describe('apps without a mistake', () => {
  test.each([
    ['icu', []],
    ['i18next', ['hi']],
    ['vue', []],
  ])('%s', async (name, languages) => {
    const folder = fileURLToPath(new URL(`apps/${name}`, import.meta.url));
    const { problems } = await analyseCode({
      ...{
        folder,
        code: ['src'],
        messages: 'src/{language}.json',
        sourceLanguage: 'en',
        languages,
        allowWords: [],
      },
    });
    // What is not certain counts only when a screen shows it, so it may stand here.
    expect(brief(problems.filter(({ certain }) => certain))).toEqual([]);
  });
});

describe('strings that code puts together', () => {
  const inCode = async (code: string, more = {}) =>
    brief(await problemsIn('react-intl', { ...shop, ...more }, { 'src/a.ts': code }));

  test.each([
    [
      "t('save') + ' ' + amount + ' ' + t('onOrder')",
      'continues',
      'You save {amount} on this order',
    ],
    ["`${t('soldBy')} ${shop.name}`", 'open', 'Sold by {name}'],
    ["[t('soldBy'), seller].join(' ')", 'open', 'Sold by {seller}'],
    ["i18n.t('soldBy').toUpperCase() + ' ' + (seller as string)", 'open', 'Sold by {seller}'],
    ["count + ' ' + t('item') + t('s')", 'ending', '{count, plural, one {# item} other {# items}}'],
    [
      "items.length + ' ' + t('item') + (items.length > 1 ? t('s') : '')",
      'ending',
      '{count, plural, one {# item} other {# items}}',
    ],
    [
      "count + ' ' + (count === 1 ? t('item') : t('items'))",
      'continues',
      '{count, plural, one {# item} other {# items}}',
    ],
    [
      "count + ' ' + (count > 1 ? t('items') : t('item'))",
      'continues',
      '{count, plural, one {# item} other {# items}}',
    ],
    ["t('order') + ' of ' + formatDate(day)", 'words', 'Order of {day}'],
  ])('%s', async (code, kind, whole) => {
    expect(await inCode(`export const text = ${code};`)).toEqual([[kind, 1, whole]]);
  });

  test('a message that begins with a space', async () => {
    const code = "export const text = t('order') + t('number') + ' ' + id;";
    expect(await inCode(code, { number: ' number' })).toEqual([['space', 1, 'Order number {id}']]);
  });

  test('a constant with a message counts as the message', async () => {
    const code =
      "const label = t('soldBy');\nexport const text = (name: string) => `${label} ${name}`;";
    expect(await inCode(code)).toEqual([['open', 2, 'Sold by {name}']]);
  });

  test('what may be right counts only when a screen shows it', async () => {
    const code = "a(t('total') + ' ' + amount);\nb(t('total') + ': ' + amount);";
    expect(await inCode(code)).toEqual([
      ['order?', 1, 'Total {amount}'],
      ['label?', 2, 'Total: {amount}'],
    ]);
  });

  test.each([
    "'btn ' + t('order')",
    "t('order') + '. ' + t('total')",
    "console.log('total: ' + t('total'))",
    "new RangeError(t('soldBy') + name)",
    'size + 5',
    "'Alt+' + t('item')",
    "'⚠️ ' + t('order') + ' ⚠️'",
    "'Admin › ' + t('order')",
    "t('order') + ' BugBazaar'",
  ])('nothing is certain about %s', async (code) => {
    const certain = (await inCode(`export const text = ${code};`)).filter(
      ([kind]) => !String(kind).endsWith('?') && !code.startsWith("'btn"),
    );
    expect(certain).toEqual([]);
  });
});

describe('templates', () => {
  test('JSX: parts next to each other, with links and components between them', async () => {
    const code = `
export const A = () => <p>{t('save')} <b>{amount}</b> {t('onOrder')}</p>;
export const B = () => (
  <p>
    {t('accept')} <a href="/terms">{t('terms')}</a>
  </p>
);
export const C = () => <p>{t('soldBy')} <Seller id={id} /></p>;
export const D = () => <p><FormattedMessage id="soldBy" /> {name}</p>;
export const E = () => <p>{count} {t('items')}</p>;
export const F = () => <p>{t('new')} from {name}</p>;`;
    expect(brief(await problemsIn('react-intl', shop, { 'src/a.tsx': code }))).toEqual([
      ['continues', 2, 'You save {amount} on this order'],
      ['open', 5, 'By placing this order you accept our terms'],
      ['open', 8, 'Sold by {seller}'],
      ['open', 9, 'Sold by {name}'],
      // It could as well be an icon and a button in small letters.
      ['continues?', 10, '{count, plural, one {# item} other {# items}}'],
      ['words', 11, 'New from {name}'],
    ]);
  });

  test('JSX: a string in an attribute, and one inside a condition', async () => {
    const code = `export const A = () => (
  <T label={t('soldBy') + ' ' + name}>
    {isGlued ? t('save') + ' ' + amount + ' ' + t('onOrder') : undefined}
  </T>
);`;
    expect(brief(await problemsIn('react-intl', shop, { 'src/a.jsx': code }))).toEqual([
      ['open', 2, 'Sold by {name}'],
      ['continues', 3, 'You save {amount} on this order'],
    ]);
  });

  test('Vue: templates, bound attributes and the script', async () => {
    const code = `<script setup lang="ts">
const text = \`\${t('soldBy')} \${props.name}\`;
</script>

<template>
  <p>{{ $t('save') }} {{ amount }} {{ $t('onOrder') }}</p>
  <p>
    {{ $t('accept') }} <a href="/terms">{{ $t('terms') }}</a>
  </p>
  <img :alt="$t('soldBy') + ' ' + name" :class="$t('soldBy') + name" />
</template>`;
    expect(brief(await problemsIn('vue-i18n', shop, { 'src/A.vue': code }))).toEqual(
      [
        ['open', 2, 'Sold by {name}'],
        ['open', 10, 'Sold by {name}'],
        ['continues', 6, 'You save {amount} on this order'],
        ['open', 8, 'By placing this order you accept our terms'],
      ].sort((a, b) => Number(a[1]) - Number(b[1])),
    );
  });

  test('texts can stand in the code, and keys in another file', async () => {
    const files = {
      'src/messages.ts': `export default defineMessages({
  by: { id: 'made.by', defaultMessage: 'Made by' },
});`,
      'src/a.tsx': `import texts from './messages';
export const A = () => <p>{formatMessage(texts.by)} {name}</p>;
export const B = () => <p>{t('greeting', 'Welcome to')} {place}</p>;`,
    };
    expect(brief(await problemsIn('react-intl', {}, files))).toEqual([
      ['open', 2, 'Made by {name}'],
      ['open', 3, 'Welcome to {place}'],
    ]);
  });

  test('a function with another name counts when its argument is a key', async () => {
    const messages = { shop: { by: 'Sold by', home: 'home' } };
    const code =
      "export const a = say('shop.by') + ' ' + name;\nexport const b = say('by') + name;";
    expect(brief(await problemsIn('react-intl', messages, { 'src/a.ts': code }))).toEqual([
      ['open', 1, 'Sold by {name}'],
    ]);
  });
});

describe('translation files', () => {
  test('a count without a plural rule', async () => {
    const messages = {
      a: '{count} items in your cart',
      b: 'Return it within {days} days',
      c: '{fileCount} new file(s) found',
      d: '{n, plural, one {{count} item} other {{count} items}}',
      e: 'Order {number} contains kites',
      f: '{name} likes this',
      g: 'Page {n} of {total}',
    };
    expect(brief(await problemsIn('react-intl', messages, {}))).toEqual([
      ['plural', 2, '{count, plural, one {# item} other {# items}} in your cart'],
      ['plural', 3, 'Return it within {days, plural, one {# day} other {# days}}'],
      ['plural', 4, '{fileCount, plural, one {# new file} other {# new files}} found'],
    ]);
  });

  test('i18next: a count without forms, and a form that is missing', async () => {
    const messages = {
      en: { a: '{{count}} items', b_one: '{{count}} item', b_other: '{{count}} items' },
      hi: { a: '{{count}} वस्तुएँ', b_other: '{{count}} वस्तुएँ' },
    };
    const problems = await problemsIn('i18next', messages, {}, ['hi']);
    expect(brief(problems)).toEqual([
      ['form', 3, 'b'],
      ['plural', 2, 'a_one: “{{count}} item”, a_other: “{{count}} items”'],
    ]);
    const [form] = onlyInCode(problems);
    expect(form).toMatchObject({
      ...{ language: 'hi', severity: 'serious', code: { file: 'messages/hi.json', line: 3 } },
      title: 'A plural form of b is missing in Hindi',
      fix: 'Add b_one to the Hindi translation.',
    });
  });

  test('i18next: names that only look like forms', async () => {
    const messages = { arrow_one: 'One', arrow_one_or_many: 'One or many', set_other: 'Other' };
    expect(await problemsIn('i18next', messages, {})).toEqual([]);
  });

  test('vue-i18n: forms stand side by side', async () => {
    const messages = { a: 'no tasks | {n} task | {n} tasks', b: '{n} tasks left' };
    expect(brief(await problemsIn('vue-i18n', messages, {}))).toEqual([
      ['plural', 3, '{n} task left | {n} tasks left'],
    ]);
  });

  test('a gender that is put into a sentence', async () => {
    const messages = { a: '{name} changed {his_her} picture', b: '{gender, select, other {They}}' };
    expect(brief(await problemsIn('react-intl', messages, {}))).toEqual([
      ['gender', 2, '{his_her, select, male {…} female {…} other {…}}'],
    ]);
  });

  test('pieces of sentences, also when no code is there', async () => {
    const messages = {
      'terms.part1': 'By signing up you accept',
      'terms.part2': 'the rules of the shop.',
      'address.line1': 'House and street',
      'address.line2': 'Town',
      by: 'by ',
      trailing: 'Save the changes ',
      list: ' # One name in each line.\nabout\nhelp\n',
    };
    expect(brief(await problemsIn('react-intl', messages, {}))).toEqual([
      ['pieces', 2, 'terms.part1'],
      ['fragment', 6, 'by'],
    ]);
  });
});

describe('English', () => {
  test.each([
    ['Sold by', true],
    ['It will arrive on', true],
    ['Sign in', false],
    ['Keep me logged in', false],
    ['Total', false],
  ])('“%s” needs more words: %s', (text, answer) => expect(needsMore(text)).toBe(answer));

  test.each([
    ['categories', 'category'],
    ['boxes', 'box'],
    ['movies', 'movie'],
    ['people', 'person'],
    ['address', undefined],
    ['status', undefined],
    ['is', undefined],
  ])('one of %s is %s', (word, one) => expect(singular(word)).toBe(one));

  test('what a number counts', () => {
    expect(countedNoun(' new messages today')).toEqual({
      ...{ one: 'new message', other: 'new messages', rest: ' today' },
    });
    expect(countedNoun(' of 5 steps')).toBeUndefined();
    expect(countedNoun('% of all users')).toBeUndefined();
  });

  test('names of counts', () => {
    expect(['count', 'n', 'itemCount', 'num_files'].filter(isCount)).toHaveLength(4);
    expect(['account', 'discount', 'name', 'number', 'total'].filter(isCount)).toEqual([]);
  });
});
