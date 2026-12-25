import { createTranslate, type Texts, type Translate } from './translate';

/** The languages of the viewer itself. */
export const LOCALES = ['en', 'hi', 'ta'] as const;
export type Locale = (typeof LOCALES)[number];

/** Only the language that is shown is loaded. English is always there. */
const TEXTS: Partial<Record<Locale, () => Promise<{ default: Texts }>>> = {
  hi: () => import('./hi'),
  ta: () => import('./ta'),
};

export const loadTranslate = async (locale: Locale): Promise<Translate> =>
  createTranslate(locale, (await TEXTS[locale]?.())?.default);

const KEY = 'akshar.language';
const isLocale = (value: string | null): value is Locale =>
  (LOCALES as readonly (string | null)[]).includes(value);

/** The language that the reader chose. English for everybody else, whatever the browser says. */
export function storedLocale(): Locale {
  try {
    const value = localStorage.getItem(KEY);
    return isLocale(value) ? value : 'en';
  } catch {
    return 'en'; // Storage can be blocked, for example inside some CI artifact viewers.
  }
}

export function storeLocale(locale: Locale): void {
  try {
    localStorage.setItem(KEY, locale);
  } catch {
    // The choice then lasts until the page closes.
  }
}
