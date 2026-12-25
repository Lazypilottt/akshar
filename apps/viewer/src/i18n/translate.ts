import { en as englishFindings, type FindingCatalog } from '@akshar/checkers/messages';
import type { ReactNode } from 'react';
import { en, type Catalog, type Message, type MessageKey } from './en';

export type Params = Record<string, string | number>;

/** Everything that the viewer says in one language. */
export interface Texts {
  catalog: Catalog;
  findings: FindingCatalog;
}

export interface Translate {
  (key: MessageKey, params?: Params): string;
  /** The same with elements as values, for example a quote that is in another language. */
  rich: (key: MessageKey, params: Record<string, ReactNode>) => ReactNode[];
  locale: string;
  findings: FindingCatalog;
}

const PARAM = /\{(\w+)\}/;

export function createTranslate(
  locale: string,
  { catalog, findings }: Texts = { catalog: en, findings: englishFindings },
): Translate {
  const plural = new Intl.PluralRules(locale);
  const number = new Intl.NumberFormat(locale);
  const template = (key: MessageKey, n: unknown) => {
    const message: Message = catalog[key];
    if (typeof message === 'string') return message;
    return message[plural.select(Number(n)) === 'one' ? 'one' : 'other'];
  };
  // Every second part is the name of a value.
  const partsOf = (key: MessageKey, params: Record<string, ReactNode>) =>
    template(key, params['n'])
      .split(PARAM)
      .map((part, index) => {
        if (index % 2 === 0) return part;
        const value = params[part];
        if (value === undefined) return `{${part}}`;
        return typeof value === 'number' ? number.format(value) : value;
      });
  const translate = (key: MessageKey, params: Params = {}) => partsOf(key, params).join('');
  return Object.assign(translate, { rich: partsOf, locale, findings });
}
