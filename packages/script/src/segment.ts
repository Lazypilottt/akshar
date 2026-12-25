/**
 * Splits text into grapheme clusters and orthographic syllables (akshars).
 *
 * Grapheme clusters follow UAX #29, Unicode 18, rules GB3 to GB13. Syllables follow the W3C
 * Indic Layout Requirements, "ABNF based definition of Indic orthographic syllable":
 *
 *   V[m] | {CH}C[v][m] | CH
 *
 * V is an independent vowel, C a consonant with or without a nukta, H the virama, v a vowel sign
 * and m a modifier such as the anusvara. UAX #29 already gives this for six scripts through rule
 * GB9c. The rules marked "Tailoring" below add what it leaves out.
 */
import {
  conjunctBreakOf,
  graphemeBreakOf,
  isPictographic,
  joiningTypeOf,
  scriptOf,
  syllabicCategoryOf,
} from './unicode';

export interface Segment {
  text: string;
  /** UTF-16 offsets. */
  start: number;
  end: number;
}

const ZWJ = 0x200d;

/** Grapheme_Cluster_Break. Hangul syllables are computed, all other values are looked up. */
function breakClass(codePoint: number): string | undefined {
  if (codePoint >= 0xac00 && codePoint <= 0xd7a3) {
    return (codePoint - 0xac00) % 28 === 0 ? 'LV' : 'LVT';
  }
  return graphemeBreakOf(codePoint);
}

const isControl = (type: string | undefined) =>
  type === 'Control' || type === 'CR' || type === 'LF';

/** Which classes may follow a class within a Hangul syllable: GB6, GB7 and GB8. */
const HANGUL: Record<string, string[]> = {
  L: ['L', 'V', 'LV', 'LVT'],
  LV: ['V', 'T'],
  V: ['V', 'T'],
  LVT: ['T'],
  T: ['T'],
};

/** Decides whether `next` belongs to the segment that so far holds the characters `before`. */
type Joins = (before: readonly number[], next: number, after: number | undefined) => boolean;

/** The rules of UAX #29. */
const inOneGrapheme: Joins = (before, next) => {
  const last = before.at(-1)!;
  const left = breakClass(last);
  const right = breakClass(next);
  if (left === 'CR' && right === 'LF') return true; // GB3
  if (isControl(left) || isControl(right)) return false; // GB4, GB5
  if (HANGUL[left ?? '']?.includes(right ?? '')) return true; // GB6, GB7, GB8
  if (right === 'Extend' || right === 'ZWJ' || right === 'SpacingMark') return true; // GB9, GB9a
  if (left === 'Prepend') return true; // GB9b
  if (conjunctBreakOf(next) === 'Consonant') {
    const linker = before.findLast((char) => conjunctBreakOf(char) !== 'Extend');
    if (linker !== undefined && conjunctBreakOf(linker) === 'Linker') return true; // GB9c
  }
  if (last === ZWJ && isPictographic(next)) {
    const symbol = before.findLast((char, i) => i < before.length - 1 && !isExtend(char));
    return symbol !== undefined && isPictographic(symbol) !== undefined; // GB11
  }
  // GB12, GB13: flags are pairs of letters.
  if (left !== 'Regional_Indicator' || right !== left) return false;
  return before.filter((char) => breakClass(char) === left).length % 2 === 1;
};

const isExtend = (codePoint: number) => breakClass(codePoint) === 'Extend';

/** Letters that had a chillu or khanda ta form before Unicode 4.1 and 5.1 gave it a character. */
const DEAD_WITH_ZWJ = new Set([
  0x09a4, // Bengali ta
  0x0d15, // Malayalam ka
  0x0d23, // Malayalam nna
  0x0d28, // Malayalam na
  0x0d30, // Malayalam ra
  0x0d32, // Malayalam la
  0x0d33, // Malayalam lla
]);

/** Tailoring for one script. `undefined` leaves the decision to UAX #29. */
type Tailoring = (...args: Parameters<Joins>) => boolean | undefined;

const isConsonant = (codePoint: number) => syllabicCategoryOf(codePoint) === 'Consonant';
const isVirama = (codePoint: number) => syllabicCategoryOf(codePoint) === 'Virama';

/**
 * Tailoring: a virama joins the next consonant, also in scripts that GB9c does not cover. A
 * joiner or non-joiner after the virama keeps the two apart: these scripts have no half letters
 * that a joiner could ask for, so the virama is shown.
 */
const conjuncts: Tailoring = (before, next) =>
  isVirama(before.at(-1)!) && isConsonant(next) ? true : undefined;

/**
 * Tailoring: consonant, virama and ZWJ are an older spelling of a chillu or of khanda ta. These
 * letters end a syllable, just like the characters that replaced them.
 */
const deadConsonants: Tailoring = (before, next) => {
  const [consonant, virama, joiner] = before.slice(-3);
  const dead = joiner === ZWJ && isVirama(virama!) && DEAD_WITH_ZWJ.has(consonant!);
  return dead && isConsonant(next) ? false : undefined;
};

/**
 * Tailoring: the pulli of Tamil only silences a consonant and does not join it to the next. The
 * exceptions are க்ஷ, and ஸ்ரீ and ஶ்ரீ, which the Indic Layout Requirements list as syllables.
 */
const tamil: Tailoring = (before, next, after) => {
  const [consonant, virama] = before.slice(-2);
  if (virama === undefined || !isVirama(virama)) return undefined;
  const ksha = consonant === 0x0b95 && next === 0x0bb7;
  const shri =
    (consonant === 0x0bb8 || consonant === 0x0bb6) && next === 0x0bb0 && after === 0x0bc0;
  return ksha || shri ? true : undefined;
};

/**
 * Tailoring: the Kannada signs jihvamuliya and upadhmaniya stand on top of the next letter. And
 * after ra, a joiner asks for ra in full with the next letter below it, in place of a reph.
 */
const kannada: Tailoring = (before, next, after) => {
  if (!isConsonant(next)) return undefined;
  const [consonant, virama, joiner] = before.slice(-3);
  if (joiner === ZWJ && isVirama(virama!) && consonant === 0x0cb0) return true;
  const stacks = syllabicCategoryOf(before.at(-1)!) === 'Consonant_With_Stacker';
  return stacks || conjuncts(before, next, after);
};

/**
 * Tailoring: Urdu has no akshars. The unit that must stay whole is a run of joined letters. It
 * ends after a letter that does not connect to the next one, such as alef, dal, re or waw.
 */
const arabic: Tailoring = (before, next) => {
  const joining = (codePoint: number) => joiningTypeOf(codePoint) ?? 'U';
  const last = before.findLast((char) => joining(char) !== 'T');
  if (last === undefined) return undefined;
  return 'DCL'.includes(joining(last)) && 'DCR'.includes(joining(next)) ? true : undefined;
};

const TAILORINGS: Record<string, Tailoring | undefined> = {
  Beng: deadConsonants,
  Mlym: deadConsonants,
  Guru: conjuncts,
  Knda: kannada,
  Taml: tamil,
  Arab: arabic,
};

const TATWEEL = 0x0640;

const inOneSyllable: Joins = (...at) => {
  // The tatweel, which stretches a joined word, belongs to several scripts and so to none.
  const script = at[1] === TATWEEL ? 'Arab' : scriptOf(at[1]);
  return TAILORINGS[script]?.(...at) ?? inOneGrapheme(...at);
};

function split(text: string, joins: Joins): Segment[] {
  const segments: Segment[] = [];
  let before: number[] = [];
  let start = 0;
  for (let i = 0; i < text.length;) {
    const next = text.codePointAt(i)!;
    const end = i + (next > 0xffff ? 2 : 1);
    if (before.length > 0 && !joins(before, next, text.codePointAt(end))) {
      segments.push({ text: text.slice(start, i), start, end: i });
      before = [];
      start = i;
    }
    before.push(next);
    i = end;
  }
  if (before.length > 0) segments.push({ text: text.slice(start), start, end: text.length });
  return segments;
}

/** Extended grapheme clusters: what UAX #29 calls a user-perceived character. */
export const graphemes = (text: string): Segment[] => split(text, inOneGrapheme);

/**
 * Orthographic syllables: the smallest pieces that a line break, a shortened text or letter
 * spacing may part. Text in other scripts is split into grapheme clusters.
 */
export const syllables = (text: string): Segment[] => split(text, inOneSyllable);
