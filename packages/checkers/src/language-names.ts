import type { CapturedText } from '@akshar/capture/schema';
import { LANGUAGES } from '@akshar/script';

/** The same name with a region, with Arabic vowel signs, or with marks for the direction. */
const plain = (name: string) =>
  name
    .replace(/\(.*?\)|[\u064B-\u0652\p{Cf}]/gu, '')
    .trim()
    .toLowerCase();

/** What languages are called in their own language, for all codes of two letters that CLDR has. */
function ownNames(): string[] {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const codes = Array.from(letters).flatMap((a) => Array.from(letters, (b) => a + b));
  return Intl.DisplayNames.supportedLocalesOf(codes).flatMap((code) => {
    const name = new Intl.DisplayNames([code], { type: 'language', fallback: 'none' }).of(code);
    // Alone, this one is more often a country.
    return name && name !== 'Indonesia' ? [name] : [];
  });
}

let names: Set<string> | undefined;
const allNames = () =>
  (names ??= new Set(
    [...LANGUAGES.flatMap((item) => [item.name, item.nativeName]), 'हिंदी', ...ownNames()].map(
      plain,
    ),
  ));

/** Entries of one list have the same selector, apart from their numbers. */
const listOf = ({ selector }: CapturedText) => selector.replace(/:nth-of-type\(\d+\)/g, '');

/**
 * Finds the names in a menu of languages. Each stands there in its own language, so that its
 * readers can find it. In a list with several known names, the others are names as well.
 */
export function languageNames(texts: CapturedText[]): (text: CapturedText) => boolean {
  const isKnown = (text: CapturedText) => allNames().has(plain(text.text));
  const lists = Map.groupBy(texts, listOf);
  const menus = new Set(
    Array.from(lists)
      .filter(([, items]) => {
        const known = items.filter(isKnown).length;
        return known >= 3 && known >= items.length / 2;
      })
      .map(([list]) => list),
  );
  return (text) => isKnown(text) || menus.has(listOf(text));
}
