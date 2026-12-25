import { expect, test } from 'vitest';
import type { Screen } from '@akshar/capture/schema';
import { fingerprint, group, renderMessage } from '../src';
import { brief, fixtures } from './fixture';

const check = fixtures();
const screen = (id: string, route = 'home'): Screen => ({
  ...{ id, route, language: 'hi', viewport: 'phone', engine: 'chromium', fonts: 'noto', url: '' },
  ...{ status: 'ok', width: 360, height: 640, texts: 0 },
});
const run = {
  routes: ['home', 'cart'].map((id) => ({ id, name: id, path: `/${id}` })),
  languages: ['hi'],
  screens: [screen('a'), screen('b'), screen('c', 'cart')],
};
const css = 'width:60px;overflow:hidden;white-space:nowrap';

test('numbers and dates become findings of class 8', async () => {
  const problems = await check('hi', '<p>₹145,000</p><p>2026-12-24</p><p>₹1,45,000</p>');
  expect(brief(problems)).toEqual([
    ['format.grouping', 'minor', '₹145,000'],
    ['format.date-iso', 'minor', '2026-12-24'],
  ]);
});

test('one place on many screens is one finding, and the worst screen speaks for it', async () => {
  const html = (width: number) =>
    `<p data-key="k" style="overflow:hidden;line-height:${width}px;font-size:40px">कीटों की</p>`;
  const [mild] = await check('hi', html(38));
  const [bad] = await check('hi', html(24));
  expect([mild!.severity, bad!.severity]).toEqual(['minor', 'serious']);
  const findings = group(run, [
    { screen: run.screens[0]!, problem: mild!, source: undefined },
    { screen: run.screens[1]!, problem: bad!, source: undefined },
    { screen: run.screens[2]!, problem: mild!, source: undefined },
  ]);
  expect(findings.map((f) => [f.route, f.severity, f.occurrences.map((o) => o.screen)])).toEqual([
    ['home', 'serious', ['b', 'a']],
    ['cart', 'minor', ['c']],
  ]);
  expect(findings[0]!.cause).toContain(
    'The line height is only 24\u00a0px at a font size of 40\u00a0px',
  );
});

test('the advised line height is enough at every size of the window', async () => {
  const [problem] = await check(
    'hi',
    '<p style="overflow:hidden;line-height:24px;font-size:40px">कीटों</p>',
  );
  const needs = (minimum: number) => ({
    ...problem!,
    message: { ...problem!.message, params: { ...problem!.message.params, minimum } },
  });
  const [finding] = group(run, [
    { screen: run.screens[0]!, problem: needs(1.6), source: undefined },
    { screen: run.screens[1]!, problem: needs(1.7), source: undefined },
  ]);
  expect(finding!.fix).toContain('a line height of at least 1.7');
  expect(finding!.occurrences.map(({ message }) => message.params['minimum'])).toEqual([1.7, 1.7]);
});

test('the fingerprint does not depend on positions', async () => {
  const box = (before: string) => `${before}<p id="name" style="${css}">बहुत लंबा नाम</p>`;
  const [first] = await check('hi', box(''));
  const [second] = await check('hi', box('<h1>ऊपर कुछ और</h1>'));
  expect(second!.area).not.toEqual(first!.area);
  expect(fingerprint(second!, screen('a'))).toBe(fingerprint(first!, screen('b')));
  expect(fingerprint(second!, screen('a'))).not.toBe(fingerprint(first!, screen('c', 'cart')));
});

test('messages leave out what is not known and shorten long texts between words', () => {
  const base = { role: 'button', language: 'hi', need: 1234.4, room: 80, place: '#a' };
  const text = 'एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह';
  const { title, cause } = renderMessage({ id: 'overflow.cut', params: { ...base, text } });
  expect(title).toBe('Button “एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह …” is cut off');
  expect(cause).toBe('The Hindi text is 1,234.4\u00a0px wide, but only 80\u00a0px are visible.');
  const known = renderMessage({ id: 'overflow.cut', params: { ...base, text: 'x', english: 60 } });
  expect(known.cause).toMatch(/visible\. English is 60\u00a0px wide\.$/);
});
