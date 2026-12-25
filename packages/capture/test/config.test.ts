import { describe, expect, test } from 'vitest';
import { configHash, resolveConfig, type AksharConfig } from '../src/config';
import { BASE_FAMILIES } from '../src/font-profiles';
import { parseFontFaces } from '../src/fonts';
import { isLocal, parseRobots } from '../src/politeness';
import { addressFor } from '../src/run';

const base: AksharConfig = {
  baseURL: 'http://localhost:3000',
  routes: ['/', '/cart?step=2'],
  languages: ['en', 'hi'],
  switchLanguage: { by: 'query', name: 'lang' },
};
const resolve = (changes: Partial<AksharConfig> = {}) =>
  resolveConfig({ ...base, ...changes }, '/app');

describe('config', () => {
  test('fills in the defaults and keeps the source language out of the list', () => {
    const config = resolve();
    expect(config.languages).toEqual(['hi']);
    expect(config.sourceLanguage).toBe('en');
    expect(config.out).toBe('/app/.akshar');
    expect(config.viewports.map((v) => [v.width, v.scale])).toEqual([
      [360, 2],
      [390, 2],
      [1280, 1],
    ]);
  });

  test('explains what is wrong, and where', () => {
    expect(() => resolve({ languages: ['Hindi'] })).toThrow(
      /languages\.0: must be a language code/,
    );
    expect(() => resolve({ baseURL: 'localhost:3000' })).toThrow(/baseURL: must be an http/);
    expect(() => resolve({ routes: [] })).toThrow('at least one route');
    expect(() => resolveConfig({ ...base, langages: [] }, '/app')).toThrow(/langages/);
    expect(() => resolve({ fontProfiles: [{ name: 'noto', viewports: ['watch'] }] })).toThrow(
      'no viewport called "watch"',
    );
  });

  test('a phone with few fonts can be given others', () => {
    const fonts = (profile: NonNullable<AksharConfig['fontProfiles']>[number]) =>
      resolve({ fontProfiles: [profile] }).fontProfiles[0]!.fonts;
    expect(fonts('low-end-android')).toEqual([...BASE_FAMILIES, 'Noto Sans Devanagari']);
    expect(fonts({ name: 'low-end-android', viewports: ['phone'] })).toEqual([
      ...BASE_FAMILIES,
      'Noto Sans Devanagari',
    ]);
    expect(fonts({ name: 'low-end-android', fonts: ['Noto Sans Tamil'] })).toEqual([
      ...BASE_FAMILIES,
      'Noto Sans Tamil',
    ]);
    expect(fonts({ name: 'low-end-android', fonts: [] })).toEqual(BASE_FAMILIES);

    expect(() => fonts({ name: 'low-end-android', fonts: ['Arial'] })).toThrow(
      /fontProfiles\.0\.fonts\.0: .*"Noto Sans Tamil"/,
    );
    expect(() => fonts({ name: 'noto', fonts: ['Noto Sans Tamil'] })).toThrow(
      'can only be chosen for low-end-android',
    );
    expect(() => resolve({ fontProfiles: ['noto', { name: 'noto' }] })).toThrow(
      '"noto" is there twice',
    );
  });

  test('the hash changes with what is captured, not with how fast', () => {
    const hash = configHash(resolve(), 'translations');
    expect(configHash(resolve({ concurrency: 1, out: 'elsewhere' }), 'translations')).toBe(hash);
    expect(configHash(resolve({ languages: ['ta'] }), 'translations')).not.toBe(hash);
    expect(configHash(resolve(), 'pseudo')).not.toBe(hash);
    const withSteps = (steps: () => Promise<void>) =>
      configHash(resolve({ routes: [{ path: '/', states: [{ name: 'x', steps }] }] }), 'pseudo');
    expect(withSteps(async () => undefined)).not.toBe(withSteps(async () => void 1));
  });
});

test('asks for shorter translations only when the config says whom and which model', () => {
  expect(resolve().fixer).toBeUndefined();
  const fixer = { provider: 'claude', model: 'some-model' } as const;
  expect(resolve({ fixer }).fixer).toMatchObject(fixer);
  expect(() => resolve({ fixer: { provider: 'claude' } })).toThrow('model');
  // Whom to ask does not change what is captured.
  expect(configHash(resolve({ fixer }), 'translations')).toBe(
    configHash(resolve(), 'translations'),
  );
});

test('puts the language where the app expects it', () => {
  const address = (switchLanguage: AksharConfig['switchLanguage']) =>
    addressFor(resolve({ switchLanguage }), '/cart?step=2', 'hi');
  expect(address({ by: 'query', name: 'lang' })).toBe('http://localhost:3000/cart?step=2&lang=hi');
  expect(address({ by: 'path' })).toBe('http://localhost:3000/hi/cart?step=2');
  expect(address({ by: 'path', template: '{path}/{language}', values: { hi: 'hi_IN' } })).toBe(
    'http://localhost:3000/cart?step=2/hi_IN',
  );
  expect(address({ by: 'cookie', name: 'lang' })).toBe('http://localhost:3000/cart?step=2');
});

describe('politeness', () => {
  test('knows which addresses are on this machine or network', () => {
    for (const host of [
      'localhost:80',
      '127.0.0.1',
      '[::1]:3000',
      'app.localhost',
      '192.168.1.5',
    ]) {
      expect(isLocal(`http://${host}/`), host).toBe(true);
    }
    for (const host of ['example.org', 'localhost.example.org', '172.40.0.1']) {
      expect(isLocal(`https://${host}/`), host).toBe(false);
    }
  });

  test('follows robots.txt: the longest rule wins, and allow wins a tie', () => {
    const allowed = parseRobots(`
      User-agent: other
      Disallow: /
      User-agent: *
      Disallow: /account   # private
      Allow: /account/help
      Disallow: /*.pdf$
      Disallow:
    `);
    expect(['/', '/account', '/account/help', '/a.pdf', '/a.pdf?x'].map(allowed)).toEqual([
      true,
      false,
      true,
      false,
      true,
    ]);
    const own = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: Akshar\nAllow: /\n');
    expect(own('/')).toBe(true);
    expect(parseRobots('')('/anything')).toBe(true);
  });
});

test('reads font faces from the text of a style sheet', () => {
  const css = `@font-face{font-family:'My Font';font-weight:700;unicode-range:U+900-97F;
    src:local('x'),url(../f/a.woff2) format('woff2')} @font-face { font-family: Bare; src: local(y) }`;
  expect(parseFontFaces(css, 'https://cdn.example/css/a.css')).toEqual([
    {
      family: 'My Font',
      weight: '700',
      style: 'normal',
      unicodeRange: 'U+900-97F',
      url: 'https://cdn.example/f/a.woff2',
    },
  ]);
});
