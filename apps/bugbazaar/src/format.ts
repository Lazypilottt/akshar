import { DIGITS, getLanguage, LOCALES } from '@akshar/script';

/*
 * Numbers, money and dates come from the pinned CLDR data, not from Intl. Chromium's Intl has no
 * data for Assamese and Odia, and prints Punjabi dates as "2026 M12 24".
 */

const locale = (lang: string) => LOCALES[lang] ?? LOCALES['en']!;

export function toDigits(text: string, system: string): string {
  const digits = [...(DIGITS[system] ?? DIGITS['latn']!)];
  return text.replace(/[0-9]/g, (digit) => digits[Number(digit)]!);
}

export const localDigits = (text: string, lang: string) =>
  toDigits(text, locale(lang).numberingSystem);

export function groupDigits(value: number, style: 'indian' | 'western'): string {
  const text = String(value);
  if (style === 'western') return text.replace(/\B(?=(\d{3})+$)/g, ',');
  return text.replace(/\B(?=(\d{2})*\d{3}$)/g, ',');
}

export const formatNumber = (value: number, lang: string) =>
  localDigits(groupDigits(value, 'indian'), lang);

/**
 * Rupees, with the symbol where CLDR puts it for this language in India. After Urdu letters the
 * bidirectional rules would move the symbol to the other side of the number (UAX #9, rule W2), so
 * right-to-left languages get a left-to-right mark in front.
 */
export function formatMoney(value: number, lang: string): string {
  const pattern = locale(lang).india.currencyPattern;
  const space = /¤\s/.test(pattern) ? '\u00a0' : '';
  const mark = getLanguage(lang)?.direction === 'rtl' ? '\u200e' : '';
  return `${mark}₹${space}${formatNumber(value, lang)}`;
}

/** A date such as 2026-12-24 in the language's long format. */
export function formatDate(iso: string, lang: string, monthsFrom = lang): string {
  const [year, month, day] = iso.split('-') as [string, string, string];
  const { dateFormats } = locale(lang);
  const text = dateFormats['long']!.replace('MMMM', '\u0001')
    .replace('y', year)
    .replace('d', String(Number(day)));
  return localDigits(text, lang).replace(
    '\u0001',
    locale(monthsFrom).months.wide[Number(month) - 1]!,
  );
}
