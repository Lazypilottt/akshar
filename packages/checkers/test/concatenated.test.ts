import { expect, test } from 'vitest';
import type { CapturedText, CodeProblem } from '@akshar/capture/schema';
import { CodeOnScreen, onlyInCode } from '../src';
import { judge } from '../src/code/judge';
import { findJoinsIn } from '../src/code/source';

const english: Record<string, string> = {
  save: 'You save',
  onOrder: 'on this order',
  item: 'item',
  s: 's',
  by: 'Sold by',
  accept: 'By signing up you accept our',
  terms: 'terms',
  total: 'Total',
};
const hindi: Record<string, string> = {
  save: 'आप बचाते हैं',
  onOrder: 'इस ऑर्डर पर',
  item: 'वस्तु',
  s: 'एँ',
  by: 'विक्रेता',
  accept: 'साइन अप करके आप स्वीकार करते हैं हमारी',
  terms: 'शर्तें',
  total: 'कुल',
};

/** The problems in a piece of code, and which texts of a screen show them. */
function onScreen(code: string, texts: string[], whole: string[] = []) {
  const problems = findJoinsIn('a.tsx', code, (key) => key in english).flatMap((join) =>
    judge(join, ({ key }) => ({ keys: [key], text: english[key] }), 'icu'),
  );
  const seen = new Set<CodeProblem>();
  const screen = new CodeOnScreen(problems, hindi, english, seen);
  const captured = texts.map((text) => ({ text }) as CapturedText);
  const found = captured.flatMap(({ text }, index) =>
    screen.at(captured, index, (one) => whole.includes(one.text)) ? [text] : [],
  );
  return { found, unseen: problems.filter((problem) => !seen.has(problem)).length };
}

test('one text, with any value and any white space', () => {
  const code = "t('save') + ' ' + amount + ' ' + t('onOrder')";
  const texts = ['आप बचाते हैं ₹1,250 इस ऑर्डर पर', 'आप बचाते\nहैं  ₹5 इस ऑर्डर पर', 'आप बचाते हैं'];
  expect(onScreen(code, texts)).toEqual({ found: texts.slice(0, 2), unseen: 0 });
});

test('a language without a translation shows the source language', () => {
  const { found } = onScreen("t('by') + ' ' + name", ['विक्रेता अ', 'Sold by अ']);
  expect(found).toEqual(['विक्रेता अ']);
  const screen = new CodeOnScreen(
    findJoinsIn('a.ts', "t('by') + ' ' + name", () => true).flatMap((join) =>
      judge(join, ({ key }) => ({ keys: [key], text: english[key] }), 'icu'),
    ),
    {},
    english,
    new Set(),
  );
  expect(screen.at([{ text: 'Sold by अ' } as CapturedText], 0, () => false)).toBeDefined();
});

test('a part that is not always there', () => {
  const code = "count + ' ' + t('item') + (count === 1 ? '' : t('s'))";
  expect(onScreen(code, ['१ वस्तु', '४ वस्तुएँ', 'वस्तु']).found).toEqual(['१ वस्तु', '४ वस्तुएँ']);
});

test('a text that is one whole message is left alone', () => {
  const code = "t('total') + ' ' + amount";
  expect(onScreen(code, ['कुल राशि', 'कुल ₹5'], ['कुल राशि']).found).toEqual(['कुल ₹5']);
});

test('parts in elements of their own, one after the other', () => {
  const code = "const A = <p>{t('accept')} <a>{t('terms')}</a></p>;";
  expect(onScreen(code, ['शर्तें', hindi['accept']!, 'शर्तें'])).toEqual({
    ...{ found: [hindi['accept']!], unseen: 0 },
  });
  expect(onScreen(code, [hindi['accept']!, 'कुछ और', 'शर्तें']).found).toEqual([]);
});

test('a value in an element of its own may be missing', () => {
  const code = "const A = <p>{t('save')} <b>{amount}</b> {t('onOrder')}</p>;";
  const [save, onOrder] = [hindi['save']!, hindi['onOrder']!];
  expect(onScreen(code, [save, '₹5', onOrder]).found).toEqual([save]);
  expect(onScreen(code, [save, onOrder]).found).toEqual([save]);
});

test('a mistake that no screen shows is listed on its own, and keeps its name', () => {
  const problems = (code: string) =>
    findJoinsIn('a.ts', code, () => true).flatMap((join) =>
      judge(join, ({ key }) => ({ keys: [key], text: english[key] }), 'icu'),
    );
  const [first] = onlyInCode(problems("t('by') + ' ' + name"));
  const [second] = onlyInCode(problems("\n\nt('by') + ' ' + name"));
  expect(first).toMatchObject({ code: { file: 'a.ts', line: 1 }, text: 'Sold by {name}' });
  // The line changes often, so it is not part of the name.
  expect(second).toMatchObject({ code: { line: 3 }, id: first!.id });
  // What may be right is only a finding when a screen shows it.
  expect(onlyInCode(problems("t('total') + ' ' + amount"))).toEqual([]);
});
