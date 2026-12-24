import { words } from '@akshar/script';

/** The script of most letters in a text, or undefined when it has no letters. */
export function scriptOfText(text: string): string | undefined {
  const letters = new Map<string, number>();
  for (const { script, text: word } of words(text)) {
    letters.set(script, (letters.get(script) ?? 0) + word.length);
  }
  return [...letters].sort((a, b) => b[1] - a[1])[0]?.[0];
}
