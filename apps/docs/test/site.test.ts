import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FAILURE_CLASSES } from '@akshar/capture/schema';
import { describe, expect, test } from 'vitest';
import { en } from '../../viewer/src/i18n/en';
import { parts } from '../src/lib/language';
import { resolveLink } from '../src/lib/markdown';
import { settings } from '../src/lib/settings';
import { PAGES } from '../src/lib/site';

const src = 'apps/docs/src';
const read = (path: string) => readFileSync(path, 'utf8');

describe('the pages', () => {
  test('each have a file', () => {
    for (const { id, file } of PAGES)
      expect(existsSync(file ?? `${src}/content/${id}.mdx`), id).toBe(true);
  });

  test('cover every kind of bug, with the name that the report uses', () => {
    const kinds = PAGES.filter(({ id }) => id.startsWith('bugs/'));
    expect(kinds.map(({ id }) => id.slice(5)).toSorted()).toEqual([...FAILURE_CLASSES].toSorted());
    for (const { id, name } of kinds)
      expect(name, id).toBe(en[`kind.${id.slice(5)}` as keyof typeof en]);
  });

  test('describe every setting', () => {
    const page = read(`${src}/content/configuration.mdx`);
    const named = [...page.matchAll(/<Settings[\s\S]*?\/>/g)].flatMap(([list]) =>
      [...list.matchAll(/'(\w+)'/g)].map(([, name]) => name),
    );
    expect(named.toSorted()).toEqual([...settings.keys()].toSorted());
    for (const { name, text } of settings.values()) expect(text, name).not.toBe('');
  });
});

test('settings have the names that a config may have', () => {
  const schema = /const schema = z\.strictObject\(\{\n([\s\S]*?)\n\}\);/.exec(
    read('packages/capture/src/config.ts'),
  )![1]!;
  const names = [...schema.matchAll(/^ {2}(\w+):/gm)].map(([, name]) => name);
  expect([...settings.keys()].toSorted()).toEqual(names.toSorted());
  expect(settings.get('switchLanguage')).toEqual({
    name: 'switchLanguage',
    type: '{ by, … }',
    text: 'How the app is told which language to show.',
    required: true,
  });
});

test('links between files lead to a page of the site, or else to GitHub', () => {
  const link = (href: string, file = 'docs/accuracy.md') => resolveLink(href, file, '/akshar/');
  expect(link('low-end-phones.md#where-it-works')).toBe('/akshar/low-end-phones/#where-it-works');
  expect(link('docs/accuracy.md', 'CONTRIBUTING.md')).toBe('/akshar/accuracy/');
  expect(link('../apps/bugbazaar/planted.yaml')).toBe(
    'https://github.com/Lazypilottt/akshar/blob/main/apps/bugbazaar/planted.yaml',
  );
  expect(link('/bugs/clipping/')).toBe('/akshar/bugs/clipping/');
  for (const same of ['#results', 'https://example.com/a', 'mailto:a@example.com'])
    expect(link(same)).toBe(same);
});

test('parts of a text say their language', () => {
  expect(parts('No word')).toEqual([{ text: 'No word' }]);
  expect(parts('Text “நன்றி, மீண்டும்” is cut')).toEqual([
    { text: 'Text “' },
    { text: 'நன்றி, மீண்டும்', lang: 'ta' },
    { text: '” is cut' },
  ]);
  expect(parts('धन्यवाद', 'mr')).toEqual([{ text: 'धन्यवाद', lang: 'mr' }]);
  expect(parts('धन्यवाद', 'ta')).toEqual([{ text: 'धन्यवाद', lang: 'hi' }]);
});

const styled = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
  (file) => /\.(css|astro)$/.test(file) && !file.endsWith('tokens.css'),
);
test.each(styled)('%s uses tokens only', (file) => {
  const text = read(join(src, file));
  const css = file.endsWith('.css')
    ? text
    : [...text.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(([, inside]) => inside).join('\n');
  const raw = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@media[^{]*/g, '')
    .match(/#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch)a?\(|\b\d*\.?\d+(px|rem|ms|s)\b/gi);
  expect(raw).toBeNull();
});
