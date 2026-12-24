import { scriptOf, scriptsOf } from './unicode';

export interface Word {
  text: string;
  /** UTF-16 offsets. */
  start: number;
  end: number;
  /** ISO 15924 code of its letters. */
  script: string;
}

/**
 * Splits text into words of one script. Marks, joiners and characters that several scripts share
 * stay with the word they follow; spaces, digits and punctuation separate words.
 */
export function words(text: string): Word[] {
  const found: Word[] = [];
  let word: Word | undefined;
  let position = 0;
  for (const char of text) {
    const codePoint = char.codePointAt(0)!;
    const start = position;
    position += char.length;
    const script = scriptOf(codePoint);
    if (/\p{L}|\p{M}|\p{Cf}/u.test(char)) {
      const shared = script === 'Zyyy' || script === 'Zinh';
      const joins = word && (shared || script === word.script);
      const fits = !shared || !word || script === 'Zinh' || accepts(codePoint, word.script);
      if (joins && fits) {
        word!.end = position;
        word!.text += char;
        continue;
      }
      if (!shared) {
        word = { text: char, start, end: position, script };
        found.push(word);
        continue;
      }
    }
    word = undefined;
  }
  return found;
}

/** Joiners and other invisible characters go with any script. */
const accepts = (codePoint: number, script: string) => {
  const scripts = scriptsOf(codePoint);
  return scripts[0] === 'Zyyy' || scripts.includes(script);
};
