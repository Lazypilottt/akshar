import type { CapturedText, Rect } from '@akshar/capture/schema';
import { graphemes, isLetterScript, scriptOf, syllables } from '@akshar/script';
import { brokenVowels, looseMarks } from '@akshar/script/shape';
import { params, type Checker, type Problem } from './types';
import type { Typeset } from './typeset';

/**
 * Characters for one fixed shape of an Arabic letter. Unicode has them only for old systems.
 * Ligatures that stand for whole words, such as ﷺ, and the ornate parentheses are normal text.
 */
const FIXED_FORMS = /[\uFB50-\uFBB1\uFBD3-\uFD3D\uFD50-\uFDEF\uFE70-\uFEFC]+/g;

/** Class 3: letters and marks that do not join as they should. */
export const shaping: Checker = ({ capture, language, typeset }) => {
  const problems: Problem[] = [];
  for (const text of capture.texts) {
    const common = { role: text.role, text: text.text, language: language.code, key: text.key };
    const add = (
      id: `shaping.${'loose-mark' | 'vowel' | 'font-rules' | 'letter-forms'}`,
      values: Record<string, string>,
      more: Partial<Problem> = {},
    ) =>
      problems.push({
        ...{ class: 'shaping', severity: 'serious', text, area: text.box },
        message: { id, params: params({ ...common, ...values }) },
        ...more,
      });

    const layout = typeset(text);
    const [loose] = marksWithoutLetter(text.text, layout);
    if (loose !== undefined) {
      const sign = String.fromCodePoint(text.text.codePointAt(loose)!);
      const code = sign.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0');
      add('shaping.loose-mark', { sign, code: `U+${code}` }, { area: lineOf(text, loose) });
      continue;
    }
    const [vowel] = brokenVowels(text.text);
    if (vowel) {
      const { start, typed, right } = vowel;
      add('shaping.vowel', { typed, right }, { area: lineOf(text, start) });
      continue;
    }
    const forms = text.text.match(FIXED_FORMS);
    if (forms) {
      add('shaping.letter-forms', { found: forms[0], right: text.text.normalize('NFKC') });
      continue;
    }
    const broken = layout.pieces.find(({ font, script, start, end }) => {
      if (!font || font.font.joins(script)) return false;
      const parts = syllables(text.text.slice(start, end)).map((part) => part.text);
      return parts.some((part) => (script === 'Arab' ? part.length > 1 : hasConjunct(part)));
    });
    if (broken) {
      const { family } = broken.font!;
      const place = `font ${family} ${broken.script}`;
      add('shaping.font-rules', { family, script: broken.script }, { severity: 'critical', place });
    }
  }
  return problems;
};

/** Two consonants or more, which most scripts of India write as one shape. */
const hasConjunct = (syllable: string) => (syllable.match(/\p{Lo}/gu)?.length ?? 0) > 1;

/** Marks that stand alone, and marks to which HarfBuzz had to add a dotted circle. */
function marksWithoutLetter(text: string, layout: Typeset): number[] {
  const circles = layout.lines
    .flat()
    .filter(({ font, id, start }) => font.isDottedCircle(id) && text[start] !== '\u25CC')
    .map(({ font, start }) => {
      // The circle has the position of its cluster. The mark is the one with which it appears.
      const cluster = graphemes(text.slice(start))[0]!.text;
      const scripts = Array.from(cluster, (char) => scriptOf(char.codePointAt(0)!));
      const script = scripts.find(isLetterScript) ?? 'Zyyy';
      const shaping = { script, language: layout.text.lang };
      const hasCircle = (length: number) =>
        font.shape(cluster.slice(0, length), shaping).some(({ id }) => font.isDottedCircle(id));
      const length = Array.from(cluster, (_, i) => i + 1).find(hasCircle) ?? 1;
      return start + length - 1;
    });
  const lone = looseMarks(text).map((start) => start + text.slice(start).search(/\p{M}/u));
  return [...lone, ...circles].sort((a, b) => a - b);
}

const lineOf = (text: CapturedText, at: number): Rect =>
  text.lines.find(({ start, end }) => start <= at && at < end)?.box ?? text.box;
