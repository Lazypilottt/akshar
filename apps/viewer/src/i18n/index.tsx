import { createContext, use, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { loadTranslate, storeLocale, type Locale } from './locale';
import { createTranslate, type Translate } from './translate';

export type { MessageKey } from './en';
export { LOCALES, loadTranslate, storedLocale, type Locale } from './locale';
export { createTranslate, type Params, type Translate } from './translate';

const TranslateContext = createContext<Translate>(createTranslate('en'));
export const useT = () => use(TranslateContext);

type Choose = (locale: Locale) => Promise<void>;
const ChooseContext = createContext<Choose>(() => Promise.resolve());
/** Changes the language of the viewer. Rejects when the texts do not load. */
export const useChooseLocale = () => use(ChooseContext);

export function I18nProvider({ initial, children }: { initial: Translate; children: ReactNode }) {
  const [translate, setTranslate] = useState(() => initial);
  const wanted = useRef<Locale>(undefined);
  const choose = useCallback(async (locale: Locale) => {
    wanted.current = locale;
    const next = await loadTranslate(locale);
    // A later choice wins, also when its texts were there first.
    if (wanted.current !== locale) return;
    storeLocale(locale);
    setTranslate(() => next);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.lang = translate.locale;
  }, [translate]);
  return (
    <ChooseContext value={choose}>
      <TranslateContext value={translate}>{children}</TranslateContext>
    </ChooseContext>
  );
}
