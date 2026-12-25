import { checkFormats, getLanguage, words, type Word } from '@akshar/script';
import { languageNames } from './language-names';
import { params, type Checker, type Problem } from './types';

/** Web and mail addresses, handles, folders, and words with digits in them, such as 4K or A4. */
const ADDRESSES =
  /\S+@\S+|@\w+|(?<!\S)(?:~|\.{1,2}|[A-Z]:)?(?:[/\\][\w.-]+){2,}[/\\]?|https?:\/\/\S+|\b[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b(?:\/\S*)?|\b\w*\d\w*\b/giu;
/** Units are written in Latin letters in all languages. */
const UNITS = /^(?:kg|g|mg|km|m|cm|mm|l|ml|kb|mb|gb|tb|kbps|mbps|px|am|pm)$/i;
/** Short words in capitals are names or abbreviations: UPI, OTP, PIN. */
const ABBREVIATION = /^\p{Lu}{1,5}s?$/u;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A name on its own. Many languages join endings to it: Akshar becomes "Aksharൽ" in Malayalam. */
const whole = (name: string) => {
  const letter = /(?!\p{Script=Latin})\p{L}/u.test(name) ? '[\\p{L}\\p{M}]' : '\\p{Script=Latin}';
  return `(?<!${letter})${escape(name)}(?!${letter})`;
};

/** Class 7: text that is not translated, in the wrong script, or a mix of scripts. */
export const untranslated: Checker = ({ capture, language, sourceOf, allowWords }) => {
  // The longest first, so that "Akshar" does not take the first word of "akshar run".
  const names = allowWords.toSorted((a, b) => b.length - a.length).map(whole);
  const allowed = names.length > 0 ? new RegExp(names.join('|'), 'giu') : undefined;
  // Same length, so that offsets stay right.
  const blank = (text: string) => ' '.repeat(text.length);
  const problems: Problem[] = [];
  const isLanguageName = languageNames(capture.texts);

  for (const text of capture.texts) {
    // A part marked with its own lang attribute is in another language on purpose.
    const own = getLanguage(text.lang)?.code ?? text.lang;
    if (text.lang !== capture.lang && own !== language.code) continue;
    if (isLanguageName(text)) continue;

    let rest = text.text.replace(ADDRESSES, blank);
    if (allowed) rest = rest.replace(allowed, blank);
    // English month names are reported once, as a wrong date.
    for (const issue of checkFormats(text.text, language.code)) {
      if (issue.problem === 'english-month') {
        rest = rest.slice(0, issue.start) + blank(issue.found) + rest.slice(issue.end);
      }
    }
    const all = words(rest);
    const native = all.filter((word) => word.script === language.script);
    const foreign = all.filter((word) => word.script !== language.script && !harmless(word));
    if (foreign.length === 0) continue;

    const other = foreign.find((word) => word.script !== 'Latn');
    const add = (
      id: `untranslated.${'source' | 'latin' | 'script' | 'mixed'}`,
      severity: Problem['severity'],
      values: Record<string, string> = {},
    ) =>
      problems.push({
        class: 'untranslated',
        severity,
        text,
        area: text.box,
        message: {
          id,
          params: params({
            ...{ role: text.role, text: text.text, key: text.key },
            ...{ language: language.code, script: language.script, ...values },
          }),
        },
      });

    if (native.length > 0) {
      const share = foreign.length / (foreign.length + native.length);
      const list = [...new Set(foreign.map((word) => word.text))].join(', ');
      add('untranslated.mixed', other || share >= 0.5 ? 'serious' : 'minor', { words: list });
    } else if (other) {
      add('untranslated.script', 'serious', { foundScript: other.script });
    } else {
      const same = sourceOf(text)?.text === text.text;
      add(same ? 'untranslated.source' : 'untranslated.latin', 'serious');
    }
  }
  return problems;
};

const harmless = ({ text, script }: Word) =>
  script === 'Latn' && (text.length < 2 || UNITS.test(text) || ABBREVIATION.test(text));
