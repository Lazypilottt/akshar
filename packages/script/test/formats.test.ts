import { describe, expect, test } from 'vitest';
import { checkFormats, groupInLakhs, LANGUAGES, LOCALES } from '../src';

const problems = (text: string, language: string) =>
  checkFormats(text, language).map(({ problem, found, expected }) => [problem, found, expected]);

test('groups in lakhs and crores', () => {
  expect(['5', '999', '1000', '145000', '12345678'].map(groupInLakhs)).toEqual([
    '5',
    '999',
    '1,000',
    '1,45,000',
    '1,23,45,678',
  ]);
});

describe('numbers', () => {
  test('grouping in thousands is wrong from one lakh on', () => {
    expect(problems('कुल ₹145,000', 'hi')).toEqual([['grouping', '145,000', '1,45,000']]);
    expect(problems('மொத்தம் 1,234,567.50', 'ta')).toEqual([
      ['grouping', '1,234,567.50', '12,34,567.50'],
    ]);
    expect(problems('एकूण ₹१४५,०००', 'mr')).toEqual([['grouping', '१४५,०००', '१,४५,०००']]);
    expect(problems('₹1,45,000, 12,345, 99,999 और 145000', 'hi')).toEqual([]);
  });
  test('Kannada and Urdu may use both ways, as in CLDR', () => {
    for (const language of ['kn', 'ur']) {
      expect(problems('₹145,000 ₹1,45,000', language), language).toEqual([]);
    }
  });
  test('digits of two systems in one number', () => {
    expect(problems('৳ ১৪5', 'bn')).toEqual([['mixed-digits', '১৪5', '১৪৫']]);
    expect(problems('24 ದಿನ, ೨೪ ದಿನ', 'kn')).toEqual([]);
  });
  test('digits of another script', () => {
    expect(problems('மொத்தம் १२', 'ta')).toEqual([['foreign-digits', '१२', '12']]);
    expect(problems('۱۲ ١٢ 12', 'ur')).toEqual([]);
  });
  test('the rupee sign goes in front', () => {
    expect(problems('മൊത്തം 1,540₹', 'ml')).toEqual([['symbol-after', '1,540₹', '₹1,540']]);
    expect(problems('মুঠ ১,৫৪০ ₹', 'as')).toEqual([['symbol-after', '১,৫৪০ ₹', '₹১,৫৪০']]);
    expect(problems('₹500, ₹700', 'hi')).toEqual([]);
  });
});

describe('dates', () => {
  test('month first, when it is certain', () => {
    expect(problems('১১/২৪/২০২৬', 'bn')).toEqual([['date-order', '১১/২৪/২০২৬', '২৪/১১/২০২৬']]);
    expect(problems('24/11/2026 05/06/2026 1/2', 'hi')).toEqual([]);
    expect(problems('नवंबर 24, 2026 को', 'hi')).toEqual([
      ['date-order', 'नवंबर 24, 2026', '24 नवंबर 2026'],
    ]);
  });
  test('dates the way computers store them', () => {
    expect(problems('2026-11-18', 'pa')).toEqual([['date-iso', '2026-11-18', '18 ਨਵੰਬਰ 2026']]);
    expect(problems('98765-43210 2026-27', 'pa')).toEqual([]);
  });
  test('English month names next to a number', () => {
    expect(problems('24 November 2026', 'te')).toEqual([
      ['english-month', 'November', LOCALES['te']!.months.wide[10]],
    ]);
    expect(problems('May I help? 5 Marching', 'te')).toEqual([]);
  });
});

test('accepts dates and numbers written the way CLDR writes them, in every language', () => {
  for (const { code } of LANGUAGES) {
    const { dateFormats, months } = LOCALES[code]!;
    const long = dateFormats['long']!.replace('MMMM', () => months.wide[10]!)
      .replace(/\bd\b/, '24')
      .replace(/\by\b/, '2026');
    expect(problems(long, code), long).toEqual([]);
  }
});
