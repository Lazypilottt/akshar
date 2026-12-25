import {
  createContext,
  use,
  useEffect,
  useMemo,
  useState,
  type ComponentPropsWithoutRef,
  type ElementType,
  type ReactNode,
} from 'react';
import { createIntl, createIntlCache } from 'react-intl';
import { getLanguage } from '@akshar/script';
import { MESSAGES } from './messages';
import { plantedRule, plantedStyle, plantedText, writeValue } from './plants/mechanisms';
import { findPlant, plantsFor } from './plants/registry';
import type { Value } from './values';

interface Shop {
  lang: string;
  path: string;
  go: (path: string) => void;
  setLang: (lang: string) => void;
}

const ShopContext = createContext<Shop | null>(null);
export const useShop = () => use(ShopContext)!;

function savedLanguage(): string {
  const asked = new URLSearchParams(location.search).get('lang');
  const lang = asked ?? localStorage.getItem('bugbazaar.lang') ?? 'en';
  return MESSAGES[lang] ? lang : 'en';
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState(savedLanguage);
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const onPop = () => setPath(location.pathname);
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = getLanguage(lang)?.direction ?? 'ltr';
    localStorage.setItem('bugbazaar.lang', lang);
  }, [lang]);
  const shop = useMemo<Shop>(
    () => ({
      lang,
      path,
      setLang: (next) => {
        const url = new URL(location.href);
        url.searchParams.set('lang', next);
        history.replaceState(null, '', url);
        setLang(next);
      },
      go: (next) => {
        history.pushState(null, '', next + location.search);
        setPath(next);
        scrollTo(0, 0);
      },
    }),
    [lang, path],
  );
  return <ShopContext value={shop}>{children}</ShopContext>;
}

const cache = createIntlCache();
const intls = Object.fromEntries(
  Object.entries(MESSAGES).map(([lang, messages]) => [
    lang,
    createIntl({ locale: 'en', messages, onError: () => undefined }, cache),
  ]),
);

export type Values = Record<string, Value>;

/** Returns the finished text of a message, without any plant. */
export function useMessage() {
  const { lang } = useShop();
  return (id: string, values: Values = {}) => formatMessage(lang, id, values);
}

/** Returns a value written the right way for the current language. */
export function useWrite() {
  const { lang } = useShop();
  return (value: Value) => writeValue(value, lang);
}

function formatMessage(
  lang: string,
  id: string,
  values: Values,
  write = lang,
  how?: Parameters<typeof writeValue>[2],
) {
  const params: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(values)) {
    params[name] =
      name === 'n' && value.kind === 'number'
        ? value.value
        : value.kind === 'text'
          ? (MESSAGES[lang]?.[value.id] ?? value.id)
          : writeValue(value, write, how);
  }
  if (!MESSAGES[lang]?.[id]) return Object.values(params).join(' ');
  return intls[lang]!.formatMessage({ id }, params);
}

type TProps<Tag extends ElementType> = {
  /** Message key. Shown on the element as data-i18n, so that findings can name it. */
  id: string;
  as?: Tag;
  values?: Values;
  /** Replaces the message, for text that is put together in code. */
  children?: string | undefined;
} & Omit<ComponentPropsWithoutRef<Tag>, 'id' | 'children'>;

/** Every visible text goes through here, and so does every planted bug except the concatenated ones. */
export function T<Tag extends ElementType = 'span'>({
  id,
  as,
  values = {},
  children,
  style,
  ...rest
}: TProps<Tag>) {
  const { lang, path } = useShop();
  const Element: ElementType = as ?? 'span';
  const how = findPlant(lang, path, id)?.how;
  const from = how?.mechanism === 'language' ? how.from : lang;
  const right = children ?? formatMessage(from, id, values, lang, how);
  const text = how ? plantedText(how, right) : right;
  return (
    <Element data-i18n={id} style={{ ...style, ...(how && plantedStyle(how)) }} {...rest}>
      {text}
    </Element>
  );
}

/** The CSS mistakes of the other languages, which sleep in the style sheet of the English shop. */
export function SleepingPlants() {
  const { lang, path } = useShop();
  if (lang !== 'en') return null;
  const rules = plantsFor(path)
    .filter((plant) => plantedStyle(plant.how))
    .map((plant) => plantedRule(`:root:lang(${plant.language}) ${plant.selector}`, plant.how));
  return <style>{rules.join('\n')}</style>;
}

/** True when the sentence at this place is planted as glued-together pieces. */
export function useConcatenated(id: string): boolean {
  const { lang, path } = useShop();
  return findPlant(lang, path, id)?.how.mechanism === 'concatenated';
}

export function Link({
  to,
  className,
  children,
}: {
  to: string;
  className?: string;
  children: ReactNode;
}) {
  const { go, path } = useShop();
  return (
    <a
      href={to + location.search}
      className={className}
      aria-current={path === to ? 'page' : undefined}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey) return;
        event.preventDefault();
        go(to);
      }}
    >
      {children}
    </a>
  );
}
