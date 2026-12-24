import { createContext, use, useMemo, type ReactNode } from 'react';
import { en, type Catalog, type Message, type MessageKey } from './en';

export type { MessageKey } from './en';
export type Params = Record<string, string | number>;
export type Translate = (key: MessageKey, params?: Params) => string;

const CATALOGS: Record<string, Catalog> = { en };

export function createTranslate(locale: string, catalog: Catalog = CATALOGS[locale] ?? en) {
  const plural = new Intl.PluralRules(locale);
  const number = new Intl.NumberFormat(locale);
  return (key: MessageKey, params: Params = {}): string => {
    const message: Message = catalog[key];
    const text =
      typeof message === 'string'
        ? message
        : message[plural.select(Number(params['n'])) === 'one' ? 'one' : 'other'];
    return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
      const value = params[name];
      return value === undefined ? whole : typeof value === 'number' ? number.format(value) : value;
    });
  };
}

const TranslateContext = createContext<Translate>(createTranslate('en'));
export const useT = () => use(TranslateContext);

export function I18nProvider({ locale, children }: { locale: string; children: ReactNode }) {
  const translate = useMemo(() => createTranslate(locale), [locale]);
  return <TranslateContext value={translate}>{children}</TranslateContext>;
}
