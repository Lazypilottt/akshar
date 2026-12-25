import type { Capture, CapturedText } from '@akshar/capture/schema';

/**
 * Pairs texts of two languages of one screen: by message key where the app marks it, otherwise by
 * the place in the page. Repeated keys, as in lists, are counted.
 */
export function pairTexts(source: Capture | undefined) {
  if (!source) return () => undefined;
  const number = (texts: CapturedText[]) => {
    const counts = new Map<string, number>();
    return texts.map((text) => {
      const name = text.key ?? text.selector;
      const count = counts.get(name) ?? 0;
      counts.set(name, count + 1);
      return `${name} ${count}`;
    });
  };
  const places = new Map(number(source.texts).map((name, index) => [name, source.texts[index]!]));
  const cache = new WeakMap<Capture, string[]>();
  return (text: CapturedText, capture: Capture) => {
    const names = cache.get(capture) ?? number(capture.texts);
    cache.set(capture, names);
    return places.get(names[text.index]!);
  };
}
