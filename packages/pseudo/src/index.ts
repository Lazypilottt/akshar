/**
 * Stress text: visibly fake text in an Indian script, as wide as nine of ten translations of the
 * English text are. It shows where a translation will not fit before there is one.
 */
import { LATIN, LENGTHS, TABLES } from './generated/tables';

/** Marks around every fake text. All fonts have them, and a missing one shows a cut text. */
export const OPEN = '[';
export const CLOSE = ']';

const SPACE = LATIN[' ']! / 1000;
const MARKS = (LATIN[OPEN]! + LATIN[CLOSE]!) / 1000;
/** For characters that are not in the table, about the width of a wide letter. */
const UNKNOWN = 0.6;

/** The languages for which there is stress text. */
export const STRESS_LANGUAGES: readonly string[] = Object.keys(TABLES);

/** The width of an English text in Noto Sans, in units of the font size. */
export const englishWidth = (text: string): number =>
  Array.from(text).reduce((sum, char) => sum + (LATIN[char] ?? UNKNOWN * 1000), 0) / 1000;

/**
 * How many times wider than English a translation is: at the median, and at the 90th percentile.
 * Undefined for languages without a table.
 */
export function expansion(
  text: string,
  language: string,
): { half: number; most: number } | undefined {
  const table = TABLES[language];
  if (!table) return undefined;
  const [half, most] = table.ratios[LENGTHS.findIndex((length) => text.length <= length)]!;
  return { half, most };
}

/** Always the same numbers between 0 and 1 for the same text. */
function randomFrom(seed: string): () => number {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0)!, 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

type Syllable = readonly [text: string, width: number];

/** Fake words that together are as wide as asked, with spaces between them. */
function fakeWords(width: number, language: string, random: () => number): string {
  const { syllables, word } = TABLES[language]!;
  // Real texts have long words too, and those are what does not fit into a narrow box.
  const typical = (word[0] + word[1]) / 2;
  const count = Math.max(1, Math.round((width + SPACE) / (typical + SPACE)));
  const parts = Array.from({ length: count }, () => 0.6 + random() * 0.8);
  const total = parts.reduce((sum, part) => sum + part, 0);
  let left = width - (count - 1) * SPACE;
  const words = parts.map((part, index) => {
    const last = index === count - 1;
    const wanted = last ? left : (part / total) * (width - (count - 1) * SPACE);
    const [text, used] = fakeWord(wanted, syllables, random, language);
    left -= used;
    return text;
  });
  return words.join(' ');
}

/** One fake word, as close to a width as the syllables allow. */
function fakeWord(
  width: number,
  syllables: readonly Syllable[],
  random: () => number,
  language: string,
): Syllable {
  const usual = syllables[Math.floor(syllables.length / 2)]![1];
  const chosen: Syllable[] = [];
  let left = width;
  // Letters of Urdu join, so a word is one piece of the table there.
  while (language !== 'ur' && left > 2.5 * usual) {
    const fitting = syllables.filter(([, used]) => used < left - usual);
    const next = fitting[Math.floor(random() * fitting.length)]!;
    chosen.push(next);
    left -= next[1];
  }
  chosen.push(...closest(left, syllables, language === 'ur' ? 1 : 2, random));
  return [chosen.map(([text]) => text).join(''), chosen.reduce((sum, [, used]) => sum + used, 0)];
}

/** The one or two syllables that come closest to a width. A random start gives variety. */
function closest(
  width: number,
  syllables: readonly Syllable[],
  most: 1 | 2,
  random: () => number,
): Syllable[] {
  const start = Math.floor(random() * syllables.length);
  const at = (index: number) => syllables[(start + index) % syllables.length]!;
  let best: Syllable[] = [at(0)];
  let gap = Infinity;
  for (let i = 0; i < syllables.length; i++) {
    const first = at(i);
    // Close is enough, or the same pair would end most words.
    const alone = Math.abs(first[1] - width);
    if (alone < gap - 0.02) [best, gap] = [[first], alone];
    for (let j = 0; most === 2 && j < syllables.length; j++) {
      const distance = Math.abs(first[1] + at(j)[1] - width);
      if (distance < gap - 0.02) [best, gap] = [[first, at(j)], distance];
    }
  }
  return best;
}

export interface PseudoOptions {
  /** Words that stay as they are, such as names of brands. */
  keep?: readonly string[];
}

/** Numbers, amounts, codes and addresses are the same in every translation. */
const SAME = /\d|@|:\/\//;

/**
 * Turns an English text into stress text. The same text always gives the same result. A text
 * without letters comes back unchanged.
 */
export function pseudo(text: string, language: string, { keep = [] }: PseudoOptions = {}): string {
  const table = TABLES[language];
  if (!table) throw new Error(`There is no stress text for the language "${language}".`);
  const kept = new Set(keep.flatMap((words) => words.split(/\s+/)));
  const trimmed = text.trim().replace(/\s+/g, ' ');
  // The app's own language is English. Other scripts are names of languages, as a rule.
  const stays = (word: string) =>
    !/\p{Script=Latin}/u.test(word) ||
    SAME.test(word) ||
    kept.has(word.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''));
  const words = trimmed.split(' ');
  if (words.every(stays)) return text;

  const groups: { stays: boolean; words: string[] }[] = [];
  for (const word of words) {
    const last = groups.at(-1);
    if (last && last.stays === stays(word)) last.words.push(word);
    else groups.push({ stays: stays(word), words: [word] });
  }
  const widthOf = (group: { words: string[] }) => englishWidth(group.words.join(' '));
  const sum = (list: typeof groups) => list.reduce((all, group) => all + widthOf(group), 0);
  const fixed = sum(groups.filter((group) => group.stays));
  const target = englishWidth(trimmed) * expansion(trimmed, language)!.most;
  const room = Math.max(0, target - MARKS - fixed - (groups.length - 1) * SPACE);
  const replaced = sum(groups.filter((group) => !group.stays));
  const random = randomFrom(`${language} ${trimmed}`);
  const result = groups.map((group) =>
    group.stays
      ? group.words.join(' ')
      : fakeWords((room * widthOf(group)) / replaced, language, random),
  );
  return OPEN + result.join(' ') + CLOSE;
}

/** Whether a text is stress text already. */
export const isPseudo = (text: string): boolean => {
  const trimmed = text.trim();
  return trimmed.startsWith(OPEN) && trimmed.endsWith(CLOSE);
};
