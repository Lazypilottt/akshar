import { expect, test } from 'vitest';
import { expansion, pseudo } from '@akshar/pseudo';
import { brief, fixtures } from './fixture';

const check = fixtures();
const button = (text: string, css: string) =>
  `<button style="font:inherit;box-sizing:border-box;padding:0;border:1px solid;white-space:nowrap;${css}">${text}</button>`;
const stress = (language: string, text: string, css: string) =>
  check.stress(language, button(pseudo(text, language), css), button(text, css));

test('a box that is too narrow for long translations is a risk, with numbers to check', async () => {
  const { half, most } = expansion('Sign out', 'hi')!;
  const [problem, ...more] = await stress('hi', 'Sign out', 'width:80px');
  expect(more).toEqual([]);
  expect(problem).toMatchObject({ class: 'length-risk', severity: 'minor' });
  const { text, need, usual, room, english } = problem!.message.params as Record<string, number>;
  expect(problem!.message.id).toBe('length-risk.width');
  // The report quotes the English text, because nobody can read the other one.
  expect(text).toBe('Sign out');
  expect(room).toBe(78);
  expect(english).toBeLessThanOrEqual(78);
  expect(need).toBeGreaterThan(78);
  expect(Math.abs(usual! - (need! * half) / most)).toBeLessThan(1);
});

test('it is serious when not even a usual translation fits', async () => {
  expect(brief(await stress('ta', 'Sign out', 'width:80px'))).toEqual([
    ['length-risk.width', 'serious', pseudo('Sign out', 'ta')],
  ]);
});

test('a box that grows with its text is fine, in every language', async () => {
  for (const language of ['hi', 'bn', 'pa', 'gu', 'or', 'ta', 'te', 'kn', 'ml', 'ur']) {
    expect(brief(await stress(language, 'Sign out', 'line-height:2.8')), language).toEqual([]);
  }
});

test('what the text says is not checked', async () => {
  const html = '<p>[ङ्रीर्छृ ₹1,450,000 on 12/24/2026]</p>';
  expect(brief(await check.stress('hi', html, html))).toEqual([]);
  expect(brief(await check('hi', html, html)).length).toBeGreaterThan(0);
});
