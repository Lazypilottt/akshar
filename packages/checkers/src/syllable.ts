import type { CapturedText, Rect } from '@akshar/capture/schema';
import { scriptOf, syllables, type Segment } from '@akshar/script';
import { looseMarks } from '@akshar/script/shape';
import { bottom, params, right, shortSelector, type Checker, type Problem } from './types';
import { DOTS } from './wording';

/**
 * In these scripts fewer than 2 in 1,000 words end in a virama, counted in the translations of
 * MediaWiki. In Tamil, Telugu, Kannada and Malayalam many words do, so there it proves nothing,
 * except when the whole word is a single dead consonant.
 */
const NO_FINAL_VIRAMA = new Set(['Deva', 'Beng', 'Guru', 'Gujr', 'Orya']);
const VIRAMA = /[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0BCD\u0C4D\u0CCD\u0D4D]$/;
function endsInHalfSyllable(text: string): boolean {
  if (!VIRAMA.test(text)) return false;
  const [word = ''] = /\S*$/.exec(text)!;
  return word.length === 2 || NO_FINAL_VIRAMA.has(scriptOf(text.codePointAt(text.length - 1)!));
}

/** The syllable that a position parts. */
const partedAt = (text: string, at: number): Segment | undefined =>
  syllables(text).find(({ start, end }) => start < at && at < end);

/** Class 5: a shortened text that ends in the middle of a syllable. */
export const cutSyllable: Checker = ({ capture, language, wording, typeset }) => {
  const problems: Problem[] = [];
  for (const text of capture.texts) {
    const common = { role: text.role, text: text.text, language: language.code, key: text.key };
    const code = cutByCode(text, wording);
    if (code) {
      problems.push({
        class: 'cut-syllable',
        severity: 'serious',
        text,
        area: text.lines.at(-1)?.box ?? text.box,
        message: { id: 'cut-syllable.code', params: params({ ...common, ...code }) },
      });
      continue;
    }
    const end = text.visibleEnd === undefined ? undefined : typeset(text).visibleEnd;
    const part = end === undefined ? undefined : partedAt(text.text, end);
    if (!part || !text.clipX) continue;
    const from = Math.max(text.box.x, text.clipX.from);
    problems.push({
      class: 'cut-syllable',
      severity: 'minor',
      text,
      area: { ...text.box, x: from, width: Math.min(right(text.box), text.clipX.to) - from },
      message: {
        id: 'cut-syllable.browser',
        params: params({
          ...{ ...common, syllable: part.text, shown: text.text.slice(part.start, end) },
          ...{ room: text.clipX.to - text.clipX.from, place: shortSelector(text.clipX.selector) },
        }),
      },
    });
  }
  return problems;
};

/** Whether the app itself cut the text, which shows in the dots or in the message. */
function cutByCode({ text, key }: CapturedText, wording: Parameters<Checker>[0]['wording']) {
  const start = text.replace(DOTS, '');
  // Without dots, only the message of this very element shows that something is missing.
  const dots = start !== text;
  if (start === '' || (dots && wording.hasDots(text))) return undefined;
  const parts = wording.beginningWith(start, key, dots).map((full) => partedAt(full, start.length));
  if (parts.length === 0) {
    if (!dots || !endsInHalfSyllable(start)) return undefined;
    return { shown: syllables(start).at(-1)!.text };
  }
  // When the text can come from several, all of them have to be cut in a syllable.
  if (!parts.every((part) => part !== undefined)) return undefined;
  return { syllable: parts[0]!.text, shown: start.slice(parts[0]!.start) };
}

/** Class 6: a line that breaks in the middle of a syllable. */
export const brokenSyllable: Checker = ({ capture, language, wording }) => {
  const problems: Problem[] = [];
  for (const text of capture.texts) {
    text.lines.slice(1).forEach((line, index) => {
      const before = text.text.slice(0, line.start);
      const after = text.text.slice(line.start);
      const start = before.trimEnd();
      const gap = before.slice(start.length) + /^\s*/.exec(after)![0];
      const next = after.trimStart();
      const full = start + next;
      const byCode = gap !== '';
      if (byCode) {
        if (!/^\n+$/.test(gap)) return;
        const certain = looseMarks(next)[0] === 0 || endsInHalfSyllable(start);
        if (!(wording.isBreakInWord(start, next, text.key) ?? certain)) return;
      }
      const part = partedAt(full, start.length);
      if (!part) return;
      const id = byCode
        ? 'broken-syllable.code'
        : text.style.wordBreak === 'break-all'
          ? 'broken-syllable.break-all'
          : 'broken-syllable.narrow';
      problems.push({
        class: 'broken-syllable',
        severity: 'serious',
        text,
        area: around(text.lines[index]!.box, line.box),
        message: {
          id,
          params: params({
            ...{ role: text.role, text: full.replace(/\n+/g, ' '), key: text.key },
            ...{ language: language.code, syllable: part.text },
            ...{ shown: start.slice(part.start), rest: full.slice(start.length, part.end) },
            place: shortSelector(text.frame?.selector ?? text.selector),
          }),
        },
      });
    });
  }
  return problems;
};

function around(upper: Rect, lower: Rect): Rect {
  const x = Math.min(upper.x, lower.x);
  const width = Math.max(right(upper), right(lower)) - x;
  return { x, y: upper.y, width, height: bottom(lower) - upper.y };
}
