import { expect, test } from 'vitest';
import type { FailureClass, Finding, Screen } from '@akshar/capture/schema';
import { evaluate, findingsIn, formatEvaluation, type Plant } from '../src/eval';

const run = {
  routes: [
    { id: 'home', name: 'Home', path: '/' },
    { id: 'cart', name: 'Cart', path: '/cart' },
  ],
  languages: ['hi', 'ta'],
  mode: 'translations' as const,
  fontProfiles: ['noto'],
  screens: [],
};
const plant = (id: string, changes: Partial<Plant> = {}): Plant => ({
  ...{ id, class: 1, language: 'hi', route: '/', selector: '[data-i18n="a"]' },
  ...{ description: `The bug ${id}.`, also: [], ...changes },
});
const finding = (changes: Partial<Finding> = {}): Finding => ({
  ...{ id: 'x', class: 'overflow', severity: 'serious', route: 'home', language: 'hi' },
  ...{ selector: '#root > p [data-i18n="a"]', text: 'x', message: { id: 'x', params: {} } },
  ...{ title: 'Title', cause: 'Cause.', fix: 'Fix.', occurrences: [], ...changes },
});
const checked: FailureClass[] = ['overflow', 'clipping'];

test('a finding matches a planted bug by route, language, class and element', () => {
  const plants = [plant('one'), plant('two', { selector: '[data-i18n="b"]', class: 2 })];
  const { scores, total, missed, falseAlarms } = evaluate(run, [finding()], plants, checked);
  expect(scores.map((s) => [s.class, s.planted, s.found, s.recall, s.precision])).toEqual([
    ['overflow', 1, 1, 1, 1],
    ['clipping', 1, 0, 0, undefined],
  ]);
  expect(total).toMatchObject({ planted: 2, found: 1, recall: 0.5, precision: 1 });
  expect(missed.map((p) => p.id)).toEqual(['two']);
  expect(falseAlarms).toEqual([]);
});

test('everything else is a false alarm, also the wrong class at the right place', () => {
  const wrong = [
    finding({ class: 'clipping' }),
    finding({ language: 'ta' }),
    finding({ route: 'cart' }),
    finding({ selector: '[data-i18n="c"]' }),
  ];
  const { total, falseAlarms } = evaluate(run, [finding(), ...wrong], [plant('one')], checked);
  expect(falseAlarms).toEqual(wrong);
  expect(total.precision).toBe(1 / 5);
});

test('a side effect that the list names is neither right nor wrong', () => {
  const plants = [plant('one', { also: [2] })];
  const { total } = evaluate(run, [finding(), finding({ class: 'clipping' })], plants, checked);
  expect(total).toMatchObject({ found: 1, falseAlarms: 0, precision: 1 });
});

test('in a run with stress text, a box that is too narrow is a risk', () => {
  const plants = [
    plant('narrow', { mode: 'both' }),
    plant('tight', { class: 10, mode: 'pseudo', selector: '[data-i18n="b"]' }),
    plant('text', { class: 7 }),
  ];
  const stress = { ...run, mode: 'pseudo' as const };
  const risk = finding({ class: 'length-risk' });
  const result = evaluate(stress, [risk], plants, ['clipping', 'length-risk']);
  expect(result.scores[1]).toMatchObject({ planted: 2, found: 1, falseAlarms: 0 });
  expect(result.missed.map((item) => item.id)).toEqual(['tight']);
  expect(result.skipped.map((item) => item.reason)).toEqual(['stress text does not show it']);
});

test('bugs that this run cannot show are listed with the reason, not counted', () => {
  const plants = [
    plant('language', { language: 'te' }),
    plant('screen', { route: '/orders' }),
    plant('mode', { class: 10, mode: 'pseudo' }),
    plant('font', { profile: 'low-end-android' }),
    plant('class', { class: 9 }),
  ];
  const result = evaluate(run, [], plants, checked);
  expect(result.total).toMatchObject({ planted: 0, recall: undefined, precision: undefined });
  expect(result.skipped.map((item) => item.reason)).toEqual([
    'its language is not in this run',
    'its screen is not in this run',
    'it shows only in a run with stress text',
    'it needs the font profile low-end-android',
    'its class has no checker yet',
  ]);
  expect(formatEvaluation(result)).toContain('| all | 0 | 0 | 0 | – | – |');
});

test('a bug that needs few fonts must not show with others', () => {
  const place = (screen: string) => ({ screen }) as Finding['occurrences'][number];
  const screens = ['noto', 'low-end-android'].map((fonts) => ({ id: fonts, fonts }) as Screen);
  const both = { ...run, fontProfiles: ['noto', 'low-end-android'], screens };
  const plants = [plant('font', { profile: 'low-end-android' })];
  const only = finding({ occurrences: [place('low-end-android')] });
  expect(evaluate(both, [only], plants, checked)).toMatchObject({ missed: [], falseAlarms: [] });
  const everywhere = finding({ occurrences: [place('low-end-android'), place('noto')] });
  expect(evaluate(both, [everywhere], plants, checked)).toMatchObject({
    missed: plants,
    falseAlarms: [everywhere],
  });
});

test('every browser is scored on its own', () => {
  const place = (screen: string) => ({ screen }) as Finding['occurrences'][number];
  const screens = ['chromium', 'webkit'].map((engine) => ({ id: engine, engine }));
  const both = finding({ id: 'both', occurrences: [place('chromium'), place('webkit')] });
  const one = finding({ id: 'one', occurrences: [place('chromium')] });
  const seen = findingsIn('webkit', { screens } as never, [both, one]);
  expect(seen).toEqual([{ ...both, occurrences: [place('webkit')] }]);
});
